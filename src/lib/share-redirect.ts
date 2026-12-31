import { prepareChartLink } from './prepare-chart-link'
const DEFAULT_ROUTER_STATE = { __TSR_index: 0 };

type RouterLocationState = {
  state?: unknown;
};

type RouterLocation = {
  location?: RouterLocationState;
};

type RouterState = {
  state?: RouterLocation;
};

type ParsedLocation = {
  href: string;
};

export type ShareRouter = RouterState & {
  parseLocation(location: unknown): ParsedLocation;
};

export type ShareNavigate = (opts: { href: string; replace?: boolean }) => unknown;

// The no-script link cannot rely on the client router to remap the destination.
// Return a site-relative path, even when the configured site has another host.
export function shareFallback(value: string, siteUrl: string | undefined) {
  if (!siteUrl || !value.trim()) return null;
  try {
    const site = new URL(siteUrl);
    const target = new URL(value, site);
    if (
      (target.protocol !== 'https:' && target.protocol !== 'http:') ||
      target.origin !== site.origin ||
      target.username || target.password || target.pathname.startsWith('//')
    ) return null;

    return {
      href: target.pathname + target.search + target.hash,
      chart: /^\/charts(?:\/|$)/u.test(target.pathname),
    };
  } catch {
    return null;
  }
}

export function buildShareRedirectHref(
  router: ShareRouter,
  redirectUrl: string,
  currentOrigin: string
): string {
  const url = new URL(redirectUrl, currentOrigin);
  const locationState = router.state?.location?.state ?? DEFAULT_ROUTER_STATE;
  const parsedLocation = router.parseLocation({
    href: `${url.pathname}${url.search}${url.hash}`,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
    state: locationState,
  });

  return parsedLocation.href;
}

export async function navigateShareRedirect(args: {
  redirectUrl: string;
  currentOrigin: string;
  router: ShareRouter;
  navigate: ShareNavigate;
  replaceLocation: (redirectUrl: string) => void;
}) {
  const { redirectUrl, currentOrigin, router, navigate, replaceLocation } = args;

  try {
    await prepareChartLink(new URL(redirectUrl, currentOrigin))
    const href = buildShareRedirectHref(router, redirectUrl, currentOrigin);
    await Promise.resolve(navigate({ href, replace: true }));
  } catch (error) {
    console.error("Router redirect failed. Falling back to hard redirect.", error);
    replaceLocation(redirectUrl);
  }
}
