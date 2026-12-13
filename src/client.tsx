import { prepareChartLink } from '@/lib/prepare-chart-link'
import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { StartClient } from "@tanstack/react-start/client";
import { i18n } from "@lingui/core";
import { activateLanguageForHydration } from "@/lib/i18n-hydration";
import { getUserLocale } from "@/lib/utils";
import { getReactRootErrorHandlers } from "@/lib/sentry";
import { env } from "@/config/env";
import { getAuthToken, normalizeAuthRedirectSearch, waitForClerk } from "@/lib/auth";
import { configureBrowserApi } from "@/lib/api/request-credentials";
import { registerChunkErrorHandler } from "@/lib/chunk-recovery";

const hasWindow = typeof window !== "undefined";

async function bootstrap() {
  const userLocale = hasWindow ? getUserLocale() : "ro";

  if (hasWindow) {
    if (env.VITE_CLERK_PUBLISHABLE_KEY) {
      normalizeAuthRedirectSearch();
      configureBrowserApi({
        localProxy: import.meta.env.DEV,
        proxyGraphql: import.meta.env.DEV && Boolean(import.meta.env.VITE_API_PROXY_TARGET),
        waitForClerk,
        getBearer: getAuthToken,
      });
    }
    registerChunkErrorHandler();
    // Without its catalog the page stays as the server rendered it, or loads afresh.
    const [ready] = await Promise.all([
      activateLanguageForHydration(userLocale, window.location.pathname),
      prepareChartLink(window.location),
    ])
    if (!ready) return;
  } else {
    i18n.load(userLocale, {});
    i18n.activate(userLocale);
  }

  startTransition(() => {
    hydrateRoot(
      document,
      <StrictMode>
        <StartClient />
      </StrictMode>,
      getReactRootErrorHandlers(),
    );
  });
}

void bootstrap();
