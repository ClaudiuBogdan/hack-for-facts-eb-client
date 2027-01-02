import { createRouter } from "@tanstack/react-router";
import { setupRouterSsrQueryIntegration } from "@tanstack/react-router-ssr-query";
import GlobalErrorPage from "@/components/errors/GlobalErrorPage";
import { installAuthScopeSync } from "@/lib/auth/auth-scope";
import { registerTelemetryRouteMatcher } from "@/lib/privacy/telemetry-address";
import { createQueryClient } from "@/lib/queryClient";
import { trackReaderInput } from "@/lib/reader-input";
import { paintBeforeReaderNavigation } from "@/lib/reader-navigation";
import { quietRoutePreloads } from "@/lib/route-code-warmup";
import { normalizeHrefSearch } from "@/lib/router-search";
import { parseRouterSearch, stringifyAppSearch } from "@/lib/router-search-codec";
import type { RouterContext } from "@/router-context";
import { warmServerRenderedMap } from "@/features/map-viewer/map/map-viewer-warmup";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  const queryClient = createQueryClient();

  // On a fresh navigation the SSR inline script (`tsr-scroll-restoration-v1`)
  // has already placed the page at parse time, before first paint, and the
  // router repeats that work on its first `onRendered` — which fires when
  // hydration commits, a second or more later on a heavy route. By then the
  // reader may have started scrolling, and the repeat takes their place away.
  // The initial load has no navigation to carry `resetScroll: false` and
  // `_scroll.next` has no public setter, so this predicate is the only seam.
  //
  // On a reload or a back/forward the same pass is a *correction*, not a
  // repeat: the inline script restores pre-paint against a document that is
  // still short, so a deep position clamps, and the router's pass is what puts
  // it right once the real height is in. Measured on `/entities/$cui`, which
  // grows ~1500px after first paint: skipping it there cost the reader 1800px
  // of scroll. So only `navigate` is treated as redundant, and anything else —
  // including a missing navigation entry — keeps the upstream behaviour.
  //
  // Position, not render count, decides the `navigate` case: returning false
  // skips the router's whole scroll pass, hash `scrollIntoView` included, so we
  // only skip once something has already placed the page.
  //
  // Delete this once TanStack guards the hydration render itself; router-core
  // 1.171.x and `main` both still reset unconditionally. See #7815 / #7956.
  //
  // The router also reports a render after every load, one that only reads the
  // page's loaders again (`router.invalidate`) included. The address on screen
  // is then the same, and the reader stays where they are.
  let renderedHref: string | undefined;
  const scrollRestoration = ({ location }: { readonly location: { readonly href: string } }) => {
    if (typeof window === "undefined") return true;
    if (location.href === renderedHref) return false;
    const initialRender = renderedHref === undefined;
    renderedHref = location.href;
    if (!initialRender) return true;
    const [entry] = performance.getEntriesByType("navigation");
    if ((entry as PerformanceNavigationTiming | undefined)?.type !== "navigate") {
      return true;
    }
    return window.scrollY === 0 && window.scrollX === 0;
  };

  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultErrorComponent: ({ error }) => <GlobalErrorPage error={error} />,
    parseSearch: parseRouterSearch,
    stringifySearch: stringifyAppSearch,
    // TanStack's defaults (1000ms / 500ms) meant a route's `pendingComponent`
    // effectively never rendered: `/entities/$cui` declares a skeleton yet
    // its ~1s blocking loader finished just under the threshold, so a click
    // froze the previous page with no feedback at all. Show the skeleton once
    // a navigation is visibly slow, and hold it long enough not to flicker.
    // Loader-less routes still transition instantly and never see this.
    defaultPendingMs: 200,
    defaultPendingMinMs: 300,
    // A link read on hover, focus or touch: its route's code and its
    // loaders, so the click finds the page and its data on their way. The
    // loaders only warm the query cache in the browser, so a hover costs the
    // reads the click would have made, once. Made safe to run speculatively
    // below (`quietRoutePreloads`); see `src/lib/route-code-warmup.ts`.
    defaultPreload: "intent",
    // A click soon after the hover uses what the hover read, instead of
    // reading it again in the background (the router's default stale time is
    // 0). Most loaders only warm the query cache, whose own stale times rule;
    // the few that fetch directly serve public, read-only data.
    defaultStaleTime: 30_000,
    // Enable automatic scroll-to-top on navigation
    scrollRestoration,
    // Use smooth scrolling for better UX
    scrollRestorationBehavior: "instant",
    // Scroll both window and main content area
    scrollToTopSelectors: ["window", '[role="main"]'],
  });

  const baseParseLocation = router.parseLocation.bind(router);
  router.parseLocation = (location, previousLocation) => {
    const parsed = baseParseLocation(location, previousLocation);
    if (!parsed.publicHref) return parsed;
    const normalizedPublicHref = normalizeHrefSearch(parsed.publicHref);
    if (normalizedPublicHref === parsed.publicHref) return parsed;
    return { ...parsed, publicHref: normalizedPublicHref };
  };

  if (typeof window !== "undefined") {
    warmServerRenderedMap(queryClient);
    // TEL-001: PostHog reads an address only as this router's route template (`src/lib/privacy/telemetry-address.ts`).
    registerTelemetryRouteMatcher((pathname) => {
      const [, params, foundRoute] = router.getMatchedRoutes(pathname);
      return foundRoute ? { routeId: foundRoute.id, fullPath: foundRoute.fullPath, params } : null;
    });
    quietRoutePreloads(router);
    // A navigation the reader's click or key started commits once the browser has painted the answer to it
    // (Interaction to Next Paint); see `src/lib/reader-navigation.ts`.
    trackReaderInput();
    paintBeforeReaderNavigation(router);
    // Sign-in, sign-out or another user: no gated page read for one identity is shown to another.
    installAuthScopeSync(queryClient);
  }

  setupRouterSsrQueryIntegration({ router, queryClient });

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
    context: RouterContext;
  }
}
