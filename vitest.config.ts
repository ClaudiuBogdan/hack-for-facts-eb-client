/// <reference types="vitest" />
import { shareImageWorkerPlugin } from "./config/share-image-worker-plugin";
import os from "node:os";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { lingui } from "@lingui/vite-plugin";
import path from "path";
import { createChallengeStepSectionsPlugin } from "./config/challenge-step-sections-plugin";
import { createLocalePartsPlugin } from './config/locale-parts-plugin'
import { createScriptChainPlugin } from "./config/script-chain-plugin";

const ciTestWorkers = Math.min(
  6,
  Math.max(2, Math.ceil(os.availableParallelism() * 0.75))
);

export default defineConfig({
  plugins: [
    shareImageWorkerPlugin(),
    createChallengeStepSectionsPlugin(),
    createLocalePartsPlugin(),
    createScriptChainPlugin(),
    lingui({ configPath: "lingui.runtime.config.ts" }),
    react(),
  ],
  test: {
    globals: true,
    // These in-process renders use the server's synchronous asset reader.
    alias: { '#classification-trees': path.resolve(__dirname, 'src/lib/classification-trees.server.ts') },
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
    unstubGlobals: true,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: true,
    maxWorkers: process.env.CI ? ciTestWorkers : 2,
    coverage: {
      reporter: ["text", "json", "html"],
      exclude: ["node_modules/", "src/test/setup.ts"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@lingui/core/macro": path.resolve(
        __dirname,
        "./src/test/mocks/lingui-core-macro.ts"
      ),
      "@lingui/react/macro": path.resolve(
        __dirname,
        "./src/test/mocks/lingui-react-macro.tsx"
      ),
      "@lingui/core": path.resolve(
        __dirname,
        "./src/test/mocks/lingui-core.ts"
      ),
      "@lingui/react": path.resolve(
        __dirname,
        "./src/test/mocks/lingui-react.tsx"
      ),
    },
  },
});
