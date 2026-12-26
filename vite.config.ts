import { preloadableRouteLoaders, routeSplitGroups } from './config/route-code-splitting'
import { shareImageWorkerPlugin } from "./config/share-image-worker-plugin";
import path from "path";
import http from "http";
import https from "https";
import { execFileSync } from "node:child_process";

import { defineConfig, loadEnv } from "vite";
import babel from "@rolldown/plugin-babel";
import react from "@vitejs/plugin-react";
import mdx from "@mdx-js/rollup";
import remarkFrontmatter from "remark-frontmatter";
import remarkMdxFrontmatter from "remark-mdx-frontmatter";
import remarkGfm from "remark-gfm";
import checker from "vite-plugin-checker";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { sentryVitePlugin } from "@sentry/vite-plugin";
import { sentryTanstackStart } from "@sentry/tanstackstart-react/vite";
import tailwindcss from "@tailwindcss/vite";
import { lingui, linguiTransformerBabelPreset } from "@lingui/vite-plugin";
import { nitro } from "nitro/vite";
import fs from "fs";
import { createChallengeStepSectionsPlugin } from "./config/challenge-step-sections-plugin";
import { createLocalePartsPlugin } from './config/locale-parts-plugin'
import { createScriptChainPlugin } from "./config/script-chain-plugin";
import { createSafariRegexFixPlugin } from "./config/safari-regex-fix-plugin";
import { createStudiesDraftsPlugin } from "./config/studies-drafts-plugin";

const getHttpsConfig = () => {
  if (String(process.env.HTTPS_ENABLED) !== "true") {
    return
  }
  try {
    return {
      // Generate ssl certs using ./ssl.sh
      key: fs.readFileSync(path.resolve(__dirname, "localhost-key.pem")),
      cert: fs.readFileSync(path.resolve(__dirname, "localhost-cert.pem")),
    }
  } catch (_e) {
    console.warn('Run ./ssl.sh to generate the local certs')
    return undefined
  }
}

const esmExtensionFixesPlugin = () => ({
  name: "esm-extension-fixes",
  enforce: "pre" as const,
  transform(code: string, id: string) {
    if (
      !code.includes("lodash/memoize") &&
      !code.includes("@visx/drag/lib/")
    ) {
      return null;
    }
    if (!id.match(/\.(cjs|mjs|js|jsx|ts|tsx)$/)) return null;
    let updated = code.replace(
      /lodash\/memoize(?!\.js)/g,
      "lodash/memoize.js",
    );
    updated = updated.replace(
      /@visx\/drag\/lib\/([A-Za-z0-9_/-]+)(?!\.js)/g,
      "@visx/drag/lib/$1.js",
    );
    if (updated === code) return null;
    return { code: updated, map: null };
  },
});

// Modules that do nothing on import but define components, so the bundler may
// drop the ones an import leaves unused. The data-trust barrel re-exports the
// provenance drawer, whose copy button pulls framer-motion: a page importing
// only a badge from the barrel shipped motion too (2026-10-27 audit, PERF-018:
// 47 KB of /legislation's 76 KB route code). Without a `sideEffects` field,
// the bundler has to keep every module a barrel names.
const SIDE_EFFECT_FREE_MODULE = /\/src\/components\/data-trust\/[^/?]+\.tsx?(?:\?|$)/;

const sideEffectFreeModulesPlugin = () => ({
  name: "side-effect-free-modules",
  transform(_code: string, id: string) {
    return SIDE_EFFECT_FREE_MODULE.test(id) ? { moduleSideEffects: false as const } : null;
  },
});

const getContentLocale = (id: string) => {
  if (id.includes('.en.mdx')) {
    return 'en';
  }
  if (id.includes('.ro.mdx')) {
    return 'ro';
  }
  return null;
};

const getContentManualChunk = (id: string) => {
  const normalizedId = id.replace(/\\/g, '/');
  const locale = getContentLocale(normalizedId);
  if (!locale) {
    return undefined;
  }

  if (normalizedId.includes('/src/content/learning/modules/')) {
    return `learning-content-${locale}`;
  }

  if (normalizedId.includes('/src/content/challenges/steps/')) {
    return `challenge-step-content-${locale}`;
  }

  return undefined;
};

// The client's only named chunks: the MDX content, one per locale and kind.
// A named group also takes in every dependency of its modules that no other
// group claims (`includeDependenciesRecursively`, on by default), and any
// chunk that needs one of those then imports the whole group. That is how
// `react/jsx-runtime` came to live in the English challenge content, and
// `react` in Clerk, `clsx` and `use-sync-external-store` in recharts: every
// page loaded all three. MDX modules are leaves reached only through dynamic
// imports, so their group can leave its dependencies to the automatic
// chunking without creating a chunk cycle. Libraries get no named groups:
// each lands in the chunks of the pages that import it.
const CLIENT_CODE_SPLITTING = {
  groups: [
    {
      name: (id: string) => getContentManualChunk(id) ?? null,
      includeDependenciesRecursively: false,
    },
  ],
};


export default defineConfig(({ mode }) => {
  // Proxy best practices: https://vite.dev/config/server-options
  // Cookie handling: https://github.com/sagemathinc/http-proxy-3
  // Origin header security: https://github.com/vitejs/vite/issues/17562
  const markdown = mdx({
    remarkPlugins: [remarkFrontmatter, remarkMdxFrontmatter, remarkGfm],
  });
  // Keep config-time env loading narrow. An empty prefix loads every value from
  // `.env` and the parent shell, which can expose unrelated credentials in Vite
  // debug output even though they are not part of the browser runtime config.
  const env = loadEnv(mode, process.cwd(), ["VITE_", "DEBUG_PROXY"]);
  const shouldPrepareSentrySourcemaps =
    mode === "production" && process.env.SENTRY_SOURCEMAPS === "true";
  const shouldGenerateSentrySourcemaps =
    mode === "production" && shouldPrepareSentrySourcemaps;
  const sentryRelease = process.env.SENTRY_RELEASE ?? process.env.VITE_APP_VERSION;
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || env.VITE_API_URL;

  // Keep-alive agent for connection reuse (better performance)
  // Use http or https agent based on target protocol
  const proxyAgent = apiProxyTarget
    ? apiProxyTarget.startsWith("https")
      ? new https.Agent({ keepAlive: true, maxSockets: 50 })
      : new http.Agent({ keepAlive: true, maxSockets: 50 })
    : undefined;

  interface ProxyInstance {
    on(event: 'error', listener: (error: Error, req: http.IncomingMessage, res: http.ServerResponse) => void): void
    on(event: 'proxyReq', listener: (proxyReq: unknown, req: http.IncomingMessage) => void): void
  }

  const configureProxy = (proxyInstance: ProxyInstance) => {
    proxyInstance.on("error", (error: Error, _req: http.IncomingMessage, res: http.ServerResponse) => {
      console.error("[Proxy Error]", error.message);
      if (res && !res.headersSent) {
        res.writeHead(502, { "Content-Type": "application/json" });
      }
      if (res) {
        res.end(JSON.stringify({ error: "proxy_error", message: error.message }));
      }
    });

    // Debug logging (enable with DEBUG_PROXY=true)
    if (env.DEBUG_PROXY === "true") {
      proxyInstance.on("proxyReq", (_proxyReq: unknown, req: http.IncomingMessage) => {
        console.log("[Proxy]", req.method, req.url);
      });
    }
  };

  const proxy = apiProxyTarget
    ? {
      "/graphql": {
        target: apiProxyTarget,
        changeOrigin: true,
        secure: true,
        proxyTimeout: 120_000,
        timeout: 120_000,
        agent: proxyAgent,
        xfwd: true,
        cookieDomainRewrite: { "*": "" },
        cookiePathRewrite: { "*": "/" },
        configure: configureProxy,
      },
      "/api": {
        target: apiProxyTarget,
        changeOrigin: true,
        secure: true,
        proxyTimeout: 120_000,
        timeout: 120_000,
        agent: proxyAgent,
        xfwd: true,
        cookieDomainRewrite: { "*": "" },
        cookiePathRewrite: { "*": "/" },
        configure: configureProxy,
      },
    }
    : undefined;

  return ({
    plugins: [
      {
        name: 'md-404-dev-middleware',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const url = req.url || '/';
            try {
              const parsed = new URL(url, 'http://localhost');
              const pathname = decodeURIComponent(parsed.pathname);
              const rawStudy = pathname.startsWith('/src/features/studies/content/') && parsed.searchParams.has('raw');
              if (pathname.endsWith('.md') && !rawStudy && !pathname.startsWith('/studii/')) {
                const rel = pathname.startsWith('/') ? pathname.slice(1) : pathname;
                const filePath = path.resolve(__dirname, 'public', rel);
                if (!fs.existsSync(filePath)) {
                  res.statusCode = 404;
                  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
                  res.end('Not Found');
                  return;
                }
              }
            } catch {
              // If URL parsing fails, let Vite handle it
            }
            next();
          });
        },
      },
      shareImageWorkerPlugin(),
      esmExtensionFixesPlugin(),
      sideEffectFreeModulesPlugin(),
      createSafariRegexFixPlugin(),
      createChallengeStepSectionsPlugin(),
      createStudiesDraftsPlugin(),
      createLocalePartsPlugin(),
      createScriptChainPlugin(),
      lingui({ configPath: "lingui.runtime.config.ts" }),
      tanstackStart({ router: { codeSplittingOptions: { splitBehavior: routeSplitGroups } } }),
      preloadableRouteLoaders(),
      nitro({
        preset: "node_server",
        handlers: [
          {
            route: "/readyz",
            method: "GET",
            handler: path.resolve(__dirname, "src/server/readiness.ts"),
          },
          {
            route: "/.well-known/api-catalog",
            method: "GET",
            handler: path.resolve(__dirname, "src/server/agent/api-catalog.ts"),
          },
          {
            route: "/.well-known/ai-catalog.json",
            method: "GET",
            handler: path.resolve(__dirname, "src/server/agent/ai-catalog.ts"),
          },
          {
            route: "/.well-known/ard.json",
            method: "GET",
            handler: path.resolve(__dirname, "src/server/agent/ai-catalog.ts"),
          },
        ],
        routeRules: {
          "/.well-known/mcp/server-card.json": { headers: { "access-control-allow-origin": "*" } },
          "/.well-known/agent-skills/**": { headers: { "access-control-allow-origin": "*" } },
          "/ai/openapi.json": { headers: { "access-control-allow-origin": "*" } },
        },
        // Runtime crawler switches (robots for dev only, the UA log in dev and prod): see
        // src/server/crawl-guard/crawl-guard.ts. Off unless the env sets them.
        // The TDM reservation header is on in every environment: src/server/tdm-reservation.
        plugins: [
          path.resolve(__dirname, "src/server/crawl-guard/nitro-plugin.ts"),
          path.resolve(__dirname, "src/server/tdm-reservation/nitro-plugin.ts"),
          path.resolve(__dirname, "src/server/http-error-log.ts"),
          path.resolve(__dirname, "src/server/keep-alive.ts"),
        ],
        // Start handles these routes before Vite's proxy. Opt in using the
        // existing dev proxy setting; Nitro never includes devProxy in builds.
        devProxy: env.VITE_API_PROXY_TARGET ? {
          "/api/**": {
            target: env.VITE_API_PROXY_TARGET,
            changeOrigin: true,
            // This is a server-to-server hop; keep the browser same-origin.
            headers: { origin: "" },
          },
          "/graphql": {
            target: env.VITE_API_PROXY_TARGET,
            changeOrigin: true,
            headers: { origin: "" },
          },
        } : {},
        alias: {
          "lodash/memoize": "lodash/memoize.js",
        },
      }),
      {
        enforce: 'pre' as const,
        ...markdown,
        // The MDX plugin discards query strings before filtering. Keep explicit
        // raw Markdown imports as text for the study reader and its source checks.
        transform(value: string, id: string) {
          if (/\.mdx?\?(?:[^&]*&)*raw(?:&|$)/.test(id)) return;
          return markdown.transform(value, id);
        },
      },
      babel({
        presets: [linguiTransformerBabelPreset()],
      }),
      react(),
      tailwindcss(),
      checker({
        typescript: true,
      }),
      ...(shouldPrepareSentrySourcemaps ? sentryTanstackStart({
        org: process.env.SENTRY_ORG,
        project: process.env.SENTRY_PROJECT,
        authToken: process.env.SENTRY_AUTH_TOKEN,
        // The build inserts Debug IDs; Docker prepares the private upload copy.
        // Keep the framework plugin active without noisy no-auth upload warnings.
        silent: true,
        telemetry: false,
        release: {
          name: sentryRelease,
          inject: false,
          create: false,
          finalize: false,
          setCommits: false,
          deploy: false,
        },
        sourcemaps: {
          // Keep production sourcemaps available for the Docker artifact step,
          // which preserves the runtime Debug IDs and uploads private artifacts later.
          disable: "disable-upload",
          // TanStack Start + Nitro outputs assets under .output.
          assets: [
            "./.output/public/assets/**",
          ],
        },
      }) : []),
      ...(shouldPrepareSentrySourcemaps && process.env.SENTRY_ARTIFACTS_DIR ? [{
        name: "stage-private-sentry-assets",
        applyToEnvironment: (environment: { name: string }) => environment.name === "client",
        writeBundle: {
          order: "post" as const,
          sequential: true,
          handler({ dir }: { dir?: string }) {
            if (!dir) throw new Error("Missing Vite client output directory for Sentry artifacts");
            const assets = path.resolve(dir, "assets");
            execFileSync(process.execPath, [
              path.resolve(__dirname, "scripts/prepare-sentry-artifacts.mjs"),
              assets,
              process.env.SENTRY_ARTIFACTS_DIR!,
            ], { stdio: "inherit" });
            // Nitro indexes static files after the client build; remove maps
            // now so it never registers a route to a deleted file.
            for (const file of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
              if (file.isFile() && file.name.endsWith(".map")) {
                fs.unlinkSync(path.join(file.parentPath, file.name));
              }
            }
          },
        },
      }] : []),
    ],
    // Workers are bundled separately and do not inherit the top-level Vite plugins.
    // Instrument them before Vite hashes their final output, not on the upload copy.
    worker: {
      // A worker must not publish a draft study's content either (config/studies-drafts-plugin.ts).
      plugins: () => [
        createStudiesDraftsPlugin(),
        shouldPrepareSentrySourcemaps ? sentryVitePlugin({
          silent: true,
          telemetry: false,
          release: { inject: false, create: false, finalize: false, setCommits: false, deploy: false },
          sourcemaps: { disable: "disable-upload" },
        }) : [],
      ],
    },
    // Static assets will be fingerprinted by Vite and can be cached long-term by the browser/CDN
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
        "lodash/memoize": "lodash/memoize.js",
      },
    },
    server: {
      // Bind IPv4 loopback explicitly. The default ("localhost") resolves to
      // [::1] only on macOS, and `tailscale serve` proxies to 127.0.0.1:3000 —
      // so the tailnet hostname 502s unless we listen here.
      host: env.VITE_DEV_HOST || "127.0.0.1",
      headers: {
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp",
      },
      allowedHosts: env.VITE_ALLOWED_HOST ? [env.VITE_ALLOWED_HOST] : [],
      https: getHttpsConfig(),
      proxy,
    },
    build: {
      // Limit output to ES2022 syntax for Safari 16+ / Chrome 100+ / Firefox 100+.
      // Without this, esbuild defaults to `esnext` which may emit syntax or rely on
      // APIs unavailable in older mobile Safari, causing lazy-loaded chunks to fail
      // at evaluation time (Sentry 81e7b5c2: `Error: undefined` on iOS 16.1.2).
      target: 'es2022',
      // Sentry injection needs sourceMappingURL references to pair JS assets with maps.
      // Docker copies maps into private upload artifacts and removes them from served output.
      sourcemap: shouldGenerateSentrySourcemaps,
      chunkSizeWarningLimit: 1500,
      rollupOptions: {
        output: {
          manualChunks(id) {
            return getContentManualChunk(id);
          },
        },
      },
    },
    // SSR configuration - bundle packages that have import issues when externalized
    ssr: {
      noExternal: [
        'decimal.js-light',
        'lodash',
        'recharts',
        'recharts-scale',
        'd3-scale',
        'd3-array',
        'd3-format',
        'd3-interpolate',
        'd3-time',
        'd3-time-format',
        'd3-color',
        'd3-path',
        'd3-shape',
      ],
    },
    // Client chunking. `codeSplitting` takes precedence over the top-level
    // `manualChunks` merged in here (rolldown warns that it ignores it, as it
    // already does for Nitro's own server build); SSR keeps that function.
    environments: {
      client: {
        build: {
          rollupOptions: {
            output: {
              codeSplitting: CLIENT_CODE_SPLITTING,
              // Start preloads every split option of the matched route. Give loader chunks a name
              // the head can recognise on both sides of hydration (head-preloads.ts).
              chunkFileNames: ({ facadeModuleId }) => facadeModuleId?.includes('?tsr-split=loader') ? 'assets/route-loader-[name]-[hash].js' : 'assets/[name]-[hash].js',
            },
          },
        },
      },
    },
  });
});
