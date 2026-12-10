import { DisclosureWatch, PublicationScope } from "@/features/procurement/hooks/use-disclosure-watch";
import { useEffect, useSyncExternalStore } from "react";
import { Outlet, useLocation, useRouter, useRouterState } from "@tanstack/react-router";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { I18nProvider } from "@lingui/react";
import { i18n } from "@lingui/core";
import { removeDefaultPreferenceCookies } from "@/lib/user-preferences";
import { getUserLocale } from "@/lib/utils";
import { setRootLang } from "@/lib/document-root";
import { hasAnalyticsConsent, onConsentChange } from "@/lib/consent";
import { useSentryConsent } from "@/hooks/useSentryConsent";
import { AuthProvider, authKey } from "@/lib/auth";
import { authStore } from "@/lib/auth/auth-store";
import { cleanupSentry, initSentry } from "@/lib/sentry";
import { ThemeProvider, type ResolvedTheme } from "@/components/theme/theme-provider";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/sidebar/app-sidebar";
import { Toaster } from "sonner";
import { ErrorProvider } from "@/contexts/ErrorContext";
import { AppFooter } from "@/components/footer/AppFooter";
import { NavigationProgress } from "@/components/app/navigation-progress";
import { APP_TOAST_OFFSET_CLASS, APP_TOASTER_PROPS } from "@/components/app/app-toaster";
import { useWarmRouteCodeOnIntent } from "@/hooks/use-warm-route-code";
import { FeedbackFab } from "@/components/feedback/FeedbackFab";
import { PageNotice } from "@/components/data-trust/page-notice";
import { pageNoticeScope } from "@/components/data-trust/page-notice-scope";
import { ConsentCardHost } from "@/features/privacy/components/consent-card-host";
import { MobileBottomDock } from "@/components/mobile/mobile-bottom-dock";
import { shouldHideMobileBottomDock } from "@/components/mobile/mobile-bottom-dock-visibility";
import { isFullHeightPage } from "@/components/app/full-height-page";
import { Analytics } from "@/lib/analytics";
import { cn } from "@/lib/utils";
import type { Currency } from "@/schemas/charts";

type AppShellProps = {
  queryClient: QueryClient;
  /** Theme resolved during SSR from cookie, used to prevent FOUC */
  ssrTheme?: ResolvedTheme;
  /** Currency resolved during SSR from cookie, used for hydration-safe global controls */
  ssrCurrency?: Currency;
  /** Inflation preference resolved during SSR from cookie, used for hydration-safe global controls */
  ssrInflationAdjusted?: boolean;
};

export function AppShell({
  queryClient,
  ssrTheme,
  ssrCurrency,
  ssrInflationAdjusted,
}: AppShellProps) {
  const router = useRouter();
  // The shell reads only the path: a search-param change (a filter, the map's `?harta=`) re-renders the page, not the shell.
  const pathname = useLocation({ select: (location) => location.pathname });
  const hasSentryConsent = useSentryConsent();
  const hideMobileBottomDock = shouldHideMobileBottomDock(pathname);
  // A page that doesn't exist is no page being worked on: the not-found page shows no notice.
  const notFound = useRouterState({ select: (state) => state.matches.some((match) => match.status === "notFound" || match.globalNotFound) });
  // A full-bleed viewer fills the window under the page notice: the main area is at least the window's height (not on
  // its not-found card).
  const fullHeight = isFullHeightPage(pathname) && !notFound;
  const pageNotice = notFound ? null : pageNoticeScope(pathname);
  useWarmRouteCodeOnIntent();

  useEffect(() => {
    removeDefaultPreferenceCookies();
    const userLocale = getUserLocale();
    Analytics.capture(Analytics.EVENTS.DefaultLanguage, { locale: userLocale });
    try {
      setRootLang(userLocale);
    } catch {
      // Ignore DOM access errors during early hydration.
    }
  }, []);

  useEffect(() => {
    if (hasSentryConsent) {
      initSentry(router);
    } else {
      cleanupSentry();
    }
  }, [hasSentryConsent, router]);

  useEffect(() => {
    let lastAnalyticsConsent = hasAnalyticsConsent();

    // If the user has not consented, proactively clear any existing PostHog persistence.
    // This avoids leaving `ph_*` identifiers around from previous sessions.
    if (!lastAnalyticsConsent) {
      Analytics.clearPostHogPersistence();
    }

    const unsubscribe = onConsentChange((prefs) => {
      // When the user opts in, capture a pageview for the current page.
      // (Route-based pageviews won't fire until the next navigation.)
      if (prefs.analytics && !lastAnalyticsConsent) {
        Analytics.capturePageview();
      }

      // When the user opts out, clear PostHog cookies/localStorage identifiers.
      if (!prefs.analytics && lastAnalyticsConsent) {
        Analytics.clearPostHogPersistence();
      }

      lastAnalyticsConsent = prefs.analytics;
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthProvider publishableKey={authKey} pathname={pathname}>
      <ErrorProvider>
        <QueryClientProvider client={queryClient}>
          <I18nProvider i18n={i18n}>
            <ThemeProvider defaultTheme="light" ssrTheme={ssrTheme}>
              <SidebarProvider>
                <NavigationProgress />
                <DisclosureWatch />
                <div className="flex min-h-screen min-w-full">
                  <AppSidebar
                    initialCurrency={ssrCurrency}
                    initialInflationAdjusted={ssrInflationAdjusted}
                  />
                  {/* One main landmark: the inset is a plain <div>; the <main> below holds the page,
                      and the footer, FAB, dock and consent card stay outside it (SEO pilot, SEO-018). */}
                  <SidebarInset asChild>
                    <div>
                      <main
                        role="main"
                        className={cn(
                          "flex min-h-0 min-w-0 flex-1 flex-col md:pb-0",
                          fullHeight && "min-h-dvh",
                          // A state scene (not found, failed, sign in) is no full-bleed viewer: it sits as the 404 does.
                          "has-[[data-error-scene]]:min-h-0",
                          hideMobileBottomDock
                            ? "pb-0"
                            : "pb-[calc(env(safe-area-inset-bottom)+4.5rem)]"
                        )}
                      >
                        <div className={cn("flex min-h-full min-w-0 flex-1 flex-col [&:has([data-error-scene])>[data-page-notice]]:hidden", APP_TOAST_OFFSET_CLASS)}>
                          <AnalyticsPageviewBridge />
                          {/* Every page but the landing and the no-data ones, for now (owner, 24 November 2026); hidden under
                              a state scene (`data-error-scene`), as on the router's not-found. */}
                          {pageNotice && (
                            <div data-page-notice="">
                              <PageNotice key={pageNotice} id={pageNotice} contentClassName="mx-auto max-w-6xl px-4 md:px-6" />
                            </div>
                          )}
                          {/* D6: a retired publication's answers leave every view that shows them. */}
                          <PublicationScope>
                            <SessionOutlet />
                          </PublicationScope>
                          {/* Its direction given: left to itself, sonner reads the document's computed direction on every
                              render (`getComputedStyle`), a whole-page style recalc in the middle of a navigation. */}
                          <Toaster {...APP_TOASTER_PROPS} dir="ltr" />
                        </div>
                      </main>
                      <AppFooter />
                      <FeedbackFab />
                      <MobileBottomDock />
                      <ConsentCardHost />
                    </div>
                  </SidebarInset>
                </div>
              </SidebarProvider>
            </ThemeProvider>
          </I18nProvider>
        </QueryClientProvider>
      </ErrorProvider>
    </AuthProvider>
  );
}

function AnalyticsPageviewBridge() {
  Analytics.pageviewHook();
  return null;
}

/** Unmount account-owned route state while the new session's document loads. */
function SessionOutlet() {
  const replacing = useSyncExternalStore(authStore.subscribe, authStore.isReplacingSession, () => false);
  return replacing ? null : <Outlet />;
}
