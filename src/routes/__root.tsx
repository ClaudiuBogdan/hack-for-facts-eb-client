import { unpackSearch } from '@/lib/compressed-search'
import { prepareChartLink } from '@/lib/prepare-chart-link'
import type { ReactNode } from "react";
import { createRootRouteWithContext, redirect, Scripts } from "@tanstack/react-router";
import GlobalErrorPage from "@/components/errors/GlobalErrorPage";
import { NotFoundPage } from "@/components/errors/not-found-page";
import { i18n } from "@lingui/core";
import { globalSearchSchema } from "@/lib/global-search-schema";
import type { RouterContext } from "@/router-context";
import appCss from "@/index.css?url";
import interLatinFont from "@/assets/fonts/inter-latin.woff2?url";
import { env, getRuntimeConfigBootstrapScript, getSiteUrl } from "@/config/env";
import { shareCardFor, shareCardMeta, type ShareCardId } from "@/lib/share-cards";
import { siteOrganizationId } from "@/lib/site-organization";
import {
  DEFAULT_LOCALE,
  dynamicActivate,
  addsTextsOnIntent,
  preloadCatalogs,
  normalizeLocale,
  resolveLocale,
} from "@/lib/i18n";
import { AppShell } from "@/components/app/app-shell";
import { AppHeadContent } from "@/components/app/app-head-content";
import { ScriptChainPreloads } from "@/components/app/script-chain-preloads";
import { StartRecoveryScript } from "@/components/app/start-recovery-script";
import {
  THEME_COOKIE_NAME,
  type ResolvedTheme,
} from "@/components/theme/theme-provider";
import { createNoStoreHeaders } from "@/lib/http-cache";
import { readSiteUrl } from "@/lib/ssr/page-response";
import {
  readCookieValue,
  readRequestCookie,
  readUserCurrencyPreference,
  readUserInflationAdjustedPreference,
} from "@/lib/user-preferences";
import { serializeForInlineScript } from "@/lib/inline-script-json";
import { readDismissedNotices } from "@/components/data-trust/page-notice-cookie";

const ANONYMOUS_CROSS_ORIGIN = "anonymous" as const;
const DEFAULT_THEME: ResolvedTheme = "light";

export const Route = createRootRouteWithContext<RouterContext>()({
  validateSearch: globalSearchSchema,
  ssr: true,
  headers: () => createNoStoreHeaders(),
  beforeLoad: async ({ location, cause, preload }) => {
    // The address alone decides the language (owner, 3 Dec 2026): never a cookie or storage.
    const locale = resolveLocale({ pathname: location.pathname, searchStr: location.searchStr });
    // A client navigation into the other language (an English page's plain link) loads a full document, as the
    // toggle does: some components do not re-translate in place. Only a navigation after the first load (the root
    // match stays); a first load, on the server or in the browser, activates the address's language. A hover
    // preload never gets here for such a link (`switchesLanguage` in route-code-warmup).
    if (cause === "stay" && !preload) {
      const active = normalizeLocale(i18n.locale);
      if (active !== null && active !== locale) return loadAsDocument(location.href);
    }
    await Promise.all([
      // The router follows a redirect met on intent itself, past `quietRoutePreloads`: the target's texts are added here,
      // ahead of its code.
      preload && !addsTextsOnIntent(locale, location.pathname)
        ? preloadCatalogs({ locale, pathname: location.pathname })
        : dynamicActivate(locale, { pathname: location.pathname }),
      prepareChartLink({ pathname: location.pathname, search: location.searchStr }),
    ])

    // Back after a reload and navigate({ href }) can parse a chart before its codec arrives.
    // Re-enter only when the token now decodes. A damaged link must never redirect to itself.
    const search: Record<string, unknown> = location.search
    if (location.pathname.startsWith('/charts/') && search.z !== undefined && search.chart === undefined && unpackSearch(search).z === undefined) {
      throw redirect({ href: location.href, replace: true })
    }

    // Read theme from cookie for SSR (prevents FOUC)
    const themeCookie = await readThemeCookie();
    const ssrTheme = resolveThemeFromCookie(themeCookie);
    const ssrCurrency = await readUserCurrencyPreference();
    const ssrInflationAdjusted = await readUserInflationAdjustedPreference();
    // Read on every navigation, so a notice dismissed on one page stays hidden on the next.
    const dismissedNotices = await readDismissedNotices();

    // The locale this request resolved, for a route's `head` (`translatorFor`
    // in lib/i18n), and the site's address for its canonical. `getSiteUrl()`
    // falls back to another address on the server than in the browser, which
    // then adds a second canonical.
    const siteUrl = await readSiteUrl();
    return { ssrTheme, ssrCurrency, ssrInflationAdjusted, locale, siteUrl, dismissedNotices };
  },
  // After `beforeLoad`: TypeScript reads the context's type from it, in this order. When the root's `beforeLoad` failed
  // there is no language, and the head is Romanian.
  head: ({ matches, match }) => getGlobalHead({ card: shareCardFor(matches[matches.length - 1]?.routeId), english: match.context.locale === "en" }),
  errorComponent: ({ error }) => <GlobalErrorPage error={error} />,
  notFoundComponent: NotFoundPage,
  shellComponent: RootDocument,
  component: RootComponent,
});

/**
 * The document, around everything the root renders: the app, and the error
 * page when the root itself fails, which renders in place of `RootComponent`
 * (ERR-002). Its `beforeLoad` context is then missing, so the theme falls back.
 */
function RootDocument({ children }: { readonly children: ReactNode }) {
  const ssrTheme = Route.useRouteContext({ select: (context) => context.ssrTheme as ResolvedTheme | undefined });

  return (
    <html lang={i18n.locale || DEFAULT_LOCALE} className={ssrTheme ?? DEFAULT_THEME}>
      <head>
        <AppHeadContent />
      </head>
      <body>
        {children}
        <StartRecoveryScript />
        {/* After the page, so the stylesheet is in before the preloads start (`script-chain.ts`). */}
        <ScriptChainPreloads />
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient, ssrTheme, ssrCurrency, ssrInflationAdjusted } =
    Route.useRouteContext();

  return (
    <AppShell
      queryClient={queryClient}
      ssrTheme={ssrTheme}
      ssrCurrency={ssrCurrency}
      ssrInflationAdjusted={ssrInflationAdjusted}
    />
  );
}

/** The site's head. `card` is the share card of the page asked, `english` whether its address is English. */
function getGlobalHead({ card, english }: { readonly card: ShareCardId; readonly english: boolean }) {
  const site = getSiteUrl();
  const title = "Transparenta.eu";
  const description =
    "Explore Romania public finance data with charts, maps, and analytics.";
  const fontPreloads = import.meta.env.PROD
    ? [
        {
          rel: "preload",
          // The Latin core every page is written in (`styles/fonts.css`); the full font loads only for other scripts.
          href: interLatinFont,
          as: "font",
          type: "font/woff2",
          crossOrigin: ANONYMOUS_CROSS_ORIGIN,
        },
      ]
    : [];
  // Better Stack status widget (only in production and when configured)
  const statusWidgetScripts =
    env.VITE_APP_ENVIRONMENT === "production" &&
    env.VITE_BETTER_STACK_STATUS_WIDGET_ID
      ? [
          {
            src: "https://uptime.betterstack.com/widgets/announcement.js",
            "data-id": env.VITE_BETTER_STACK_STATUS_WIDGET_ID,
            async: true,
          },
        ]
      : [];
  return {
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, viewport-fit=cover" },
      { name: "theme-color", content: "#0f172a" },
      // Chrome's WebMCP origin trial (agents' page tools, SEO/agent pilot S4): only where the domain's token is configured.
      ...(env.VITE_WEBMCP_ORIGIN_TRIAL_TOKEN ? [{ httpEquiv: "origin-trial", content: env.VITE_WEBMCP_ORIGIN_TRIAL_TOKEN }] : []),
      { title },
      { name: "description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: title },
      {
        property: "og:title",
        content: `${title} - Romania Public Finance Data`,
      },
      { property: "og:description", content: description },
      // The picture a shared link shows: the card of the page's section, in the language of its address (the root's
      // `beforeLoad` reads it there, never from a cookie). A page with a card of its own sets all of these tags.
      ...shareCardMeta({ card, locale: english ? "en" : "ro", siteUrl: site }),
      {
        name: "twitter:title",
        content: `${title} - Romania Public Finance Data`,
      },
      { name: "twitter:description", content: description },
      {
        name: "keywords",
        content:
          "execuții bugetare, extranet anaf, anaf, executii bugetare, bugetul statului, transparență bugetară, transparenta bugetara, analiză bugetară, analiza bugetara, cheltuieli publice, venituri publice, buget local, buget județean, UAT, hartă cheltuieli, harta cheltuieli, vizualizare buget, vizualizare date, finanțe publice, finante publice, România, Romania",
      },
    ],
    links: [
      { rel: "icon", type: "image/png", sizes: "48x48", href: "/favicon.png" },
      // The agents' guide to the site (llmstxt.org): the standard discovery link,
      // in place of the made-up `ai:*` meta tags this head used to carry.
      { rel: "describedby", type: "text/plain", href: "/llms.txt" },
      ...fontPreloads,
      { rel: "stylesheet", href: appCss },
    ],
    scripts: [
      {
        type: "text/javascript",
        children: getRuntimeConfigBootstrapScript(),
      },
      // Global WebSite & FAQ JSON-LD for AI agents
      {
        type: "application/ld+json",
        children: serializeForInlineScript({
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: "Transparenta.eu",
          url: site,
          potentialAction: {
            "@type": "SearchAction",
            target: `${site}/?q={search_term_string}`,
            "query-input": "required name=search_term_string",
          },
        }),
      },
      // Organization entity to improve entity recognition and citations
      {
        type: "application/ld+json",
        children: serializeForInlineScript({
          "@context": "https://schema.org",
          "@type": "Organization",
          "@id": siteOrganizationId(),
          name: "Transparenta.eu",
          alternateName: "Romanian Budget Transparency Platform",
          url: site,
          logo: `${site}/logo.png`,
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "Data Support",
            email: "contact@transparenta.eu",
          },
        }),
      },
      // Better Stack status announcement widget (only in production to avoid test interference)
      ...statusWidgetScripts,
    ],
  };
}

/**
 * Loads `href` as a full document and never settles, so the client navigation stops here. When the router has
 * already put `href` in the address bar, a reload: replacing the address with itself plus a fragment would be a
 * same-document navigation and keep the old page on screen (language review, #1).
 */
function loadAsDocument(href: string): Promise<never> {
  const here = window.location.pathname + window.location.search + window.location.hash;
  if (here === href) window.location.reload();
  else window.location.assign(href);
  return new Promise<never>(() => {});
}

async function readThemeCookie(): Promise<string | null> {
  const requestCookieValue = await readRequestCookie(THEME_COOKIE_NAME);
  if (requestCookieValue !== null) return requestCookieValue;
  return readCookieValue(THEME_COOKIE_NAME);
}

/**
 * Resolves the theme from cookie value to a concrete theme class.
 * "system" cannot be resolved during SSR (no access to prefers-color-scheme),
 * so we default to light theme for SSR when system is selected.
 */
function resolveThemeFromCookie(cookieValue: string | null): ResolvedTheme {
  if (cookieValue === "dark") return "dark";
  if (cookieValue === "light") return "light";
  // For "system" or missing cookie, default to light during SSR
  // Client will adjust if system preference is dark
  return DEFAULT_THEME;
}
