import { createFileRoute, notFound, useNavigate, useRouter } from '@tanstack/react-router'
import { useEffect } from 'react'
import { isUnknownShortLink, resolveShortLinkCode } from '@/lib/api/shortLinks'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { Button } from '@/components/ui/button'
import { ArrowLeft, Link2 } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head'
import { navigateShareRedirect, shareFallback } from '@/lib/share-redirect'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { shouldBlockLoaderForSsr } from '@/lib/ssr/loader-blocking'
import { markRecordUnread, type RecordUnread } from '@/lib/ssr/page-response'
import { useReadUnreadRecord } from '@/lib/ssr/use-unread-record'

type ShareData =
  | { readonly redirectUrl: string; readonly fallback: ReturnType<typeof shareFallback> }
  /** The service could not be asked: the link may be fine, so this is a 503 and the browser asks again. */
  | (RecordUnread & { readonly redirectUrl?: undefined })

/** How long the server's answer waits for the service: a page that hangs tells nobody anything. */
const SSR_DEADLINE_MS = 5_000

export const Route = createFileRoute('/share/$code')({
  head: () => NOINDEX_FOLLOW_HEAD,
  headers: () => ({ 'X-Robots-Tag': 'noindex, follow' }),
  loader: async ({ params, context }): Promise<ShareData> => {
    try {
      const urlFromServer = await resolveShortLinkCode(params.code, shouldBlockLoaderForSsr() ? withDeadline(undefined, SSR_DEADLINE_MS) : undefined);
      if (urlFromServer) {
        const redirectUrl = remapUrlToClientHost(urlFromServer);
        return { redirectUrl, fallback: shareFallback(urlFromServer, context.siteUrl) };
      }
    } catch (error) {
      console.error("Failed to resolve short link:", error);
      if (!isUnknownShortLink(error)) {
        if (!shouldBlockLoaderForSsr()) throw error;
        return markRecordUnread();
      }
    }

    throw notFound();
  },

  component: ShareRedirector,
  pendingComponent: ShareLoading,
  notFoundComponent: ShareNotFound,
});

function ShareRedirector() {
  const data = Route.useLoaderData();
  const { code } = Route.useParams();
  const { locale } = Route.useRouteContext();
  useReadUnreadRecord('recordUnread' in data ? data : undefined);
  if (data.redirectUrl !== undefined) return <ShareOpener {...data} />;
  // Waits as the page does while a link is read. Without JavaScript nothing reads it again: the link asks once more.
  return (
    <>
      <ShareLoading />
      <noscript>
        <p className="pb-6 text-center">
          <a href={`/share/${encodeURIComponent(code)}${locale === 'en' ? '?lang=en' : ''}`} className="underline">{t`Open the shared page`}</a>
        </p>
      </noscript>
    </>
  );
}

function ShareOpener({ redirectUrl, fallback }: Extract<ShareData, { readonly redirectUrl: string }>) {
  const navigate = useNavigate({ from: '/share/$code' });
  const router = useRouter();

  useEffect(() => {
    if (redirectUrl) {
      void navigateShareRedirect({
        redirectUrl,
        currentOrigin: window.location.origin,
        router,
        navigate,
        replaceLocation: (nextUrl) => window.location.replace(nextUrl),
      });
    }
  }, [redirectUrl, navigate, router]);

  return (
    <noscript>
      <div className="flex min-h-[50vh] items-center justify-center p-6">
        <Card className="w-full max-w-md text-center">
          <CardHeader>
            <h1 className="text-lg font-semibold">{t`Shared page`}</h1>
          </CardHeader>
          <CardContent className="space-y-4">
            {fallback ? (
              <>
                {fallback.chart && <p className="text-sm">{t`Turn on JavaScript to see the chart.`}</p>}
                <Button asChild className="focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background">
                  <a href={fallback.href} rel="noreferrer">{t`Open the shared page`}</a>
                </Button>
              </>
            ) : (
              <p className="text-sm">{t`This link cannot be opened here without JavaScript.`}</p>
            )}
          </CardContent>
        </Card>
      </div>
    </noscript>
  );
}


function ShareLoading() {
  return (
    <div className="min-h-[50vh] flex items-center justify-center p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="flex items-center justify-center gap-3 text-muted-foreground">
            <LoadingSpinner />
            <span>{t`Preparing your share link...`}</span>
          </div>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {t`Hang tight while we resolve and redirect you to the destination.`}
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function ShareNotFound() {
  const { locale } = Route.useRouteContext();
  return (
    <div className="min-h-[50vh] flex items-center justify-center p-6">
      <Card className="w-full max-w-md text-center">
        <CardHeader>
          <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <Link2 className="h-5 w-5" />
          </div>
          <h1 className="text-lg font-semibold">{t`Invalid or expired link`}</h1>
        </CardHeader>
        <CardContent>
          <p className="mb-4 text-sm text-muted-foreground">
            {t`The share link you are trying to access is invalid or no longer available.`}
          </p>
          <Button asChild variant="outline" className="focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background">
            <a href={locale === 'en' ? '/?lang=en' : '/'}>
              <ArrowLeft aria-hidden="true" /> {t`Go back home`}
            </a>
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}


/**
 * Re-maps a URL to use the client's current host (origin).
 * Avoids injecting the server's host into the URL.
 */
function remapUrlToClientHost(apiUrl: string) {
  if (typeof window === 'undefined') {
    return apiUrl;
  }
  try {
    const serverUrl = new URL(apiUrl);
    const clientOrigin = window.location.origin;
    return `${clientOrigin}${serverUrl.pathname}${serverUrl.search}${serverUrl.hash}`;
  } catch {
    // The shared URL is not printed (LOG-001).
    console.error('Could not remap an invalid shared URL');
    return apiUrl;
  }
}
