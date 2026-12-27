import { createFileRoute, redirect } from "@tanstack/react-router";
import { t } from "@lingui/core/macro";
import { getSiteUrl } from "@/config/env";
import { createNoStoreHeaders, createPublicPageCacheHeaders } from "@/lib/http-cache";
import { buildRouteHead } from "@/lib/page-head";
import { shouldBlockLoaderForSsr } from "@/lib/ssr/loader-blocking";
import { parseStatisticsHubSearch, parseStatisticsTerritoryHubSearch } from "@/schemas/statistics-search";
import type { StatisticsHubData } from "@/schemas/statistics";

export type StatisticsHubLoaderData = {
  /** Present on the server render only; the page's own query supplies it in the browser. */
  readonly hub?: StatisticsHubData;
  /** The request's origin, for the canonical: the same on the server and in the browser. */
};

/**
 * The hub read happens on the server, kept there for ten minutes and past
 * that served while one read refreshes it (`statistics-hub-ssr.ts`), and
 * seeds the page's query. Sections fail independently inside the read and
 * are named in `failures`; a read with a failed section is not kept. In the
 * browser the read runs under the page's own key: a hover preload fills the
 * cache the click then draws from, and a read the cache already holds is not
 * made again.
 */
export const Route = createFileRoute("/ins/")({
  validateSearch: parseStatisticsHubSearch,
  // The retired landing shared `?loc=<siruta>` links to its „Locul tău"
  // band; that place now has its own page.
  beforeLoad: ({ location }) => {
    const asked = location.search as Record<string, unknown>;
    const raw = asked.loc;
    const siruta =
      typeof raw === "number"
        ? String(raw)
        : typeof raw === "string"
          ? raw.trim()
          : undefined;
    if (siruta && /^\d{1,6}$/.test(siruta)) {
      throw redirect({
        to: "/ins/teritorii/$siruta",
        params: { siruta },
        // What the place's page reads of the address: its period, and the language.
        search: {
          ...(parseStatisticsTerritoryHubSearch({ period: asked.period }).period ? { period: asked.period as string } : {}),
          ...(asked.lang === "en" ? { lang: "en" as const } : {}),
        },
        replace: true,
      });
    }
  },
  // Under the server's deadline: a section that does not answer in time
  // fails like one that answered wrong, and the browser reads it again.
  loader: async ({ context }): Promise<StatisticsHubLoaderData> => {
    if (!shouldBlockLoaderForSsr()) {
      // Imported here, not at the top: the route tree must not carry the feature's API (docs/route-contracts.md).
      const { statisticsHubQueryOptions } = await import("@/features/statistics/hooks/use-statistics-hub");
      void context.queryClient.prefetchQuery(statisticsHubQueryOptions()).catch(() => undefined);
      return {};
    }
    // Fetched directly, not through the query client: a query created on the
    // server is dehydrated with the server's `dataUpdatedAt`, so a copy served
    // from a shared cache past the figures' stale time would read again on
    // mount. The loader's data seeds the page's query with the client's clock.
    const { readStatisticsHubForSsr } = await import("@/features/statistics/api/statistics-hub-ssr");
    return { hub: await readStatisticsHubForSsr() };
  },
  // A render with a failed section is not worth caching for everyone: it is
  // served once and the next request reads again. The document is rendered
  // in the language the locale cookie names, so a shared cache keys on it.
  headers: ({ loaderData }) =>
    !loaderData?.hub || loaderData.hub.failures.length > 0
      ? createNoStoreHeaders()
      : createPublicPageCacheHeaders({
          canonicalHtml: true,
          sharedMaxAgeSeconds: 600,
          staleWhileRevalidateSeconds: 3600,
          vary: ["Accept-Encoding", "Cookie"],
        }),
  // Indexed under its own address in the request's language, whatever its maps show: a map's series or county is a
  // view of the same page (GSC-001 T2).
  head: ({ match }) =>
    buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: "/ins",
      locale: match.context.locale,
      indexable: true,
      title: `${t`Statistici INS`} — Transparenta.eu`,
      description: t`Statistica oficială a României, pe înțelesul tuturor: salarii, inflație, șomaj și populație, pentru țară, județe și fiecare localitate, din datele INS.`,
    }),
});
