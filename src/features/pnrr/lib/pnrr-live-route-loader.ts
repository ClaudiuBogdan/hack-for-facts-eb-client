import type { QueryClient } from "@tanstack/react-query";
import { createLogger } from "@/lib/logger";
import { withDeadline } from "@/lib/ssr/deadline-signal";
import { shouldBlockLoaderForSsr } from "@/lib/ssr/loader-blocking";
import {
  PNRR_RELEASE_LANES,
  type PnrrLiveRelease,
} from "@/schemas/pnrr-live";
import { pnrrApi } from "../api/pnrr-api";
import {
  pnrrLiveStatusQueryOptions,
} from "../hooks/use-pnrr-live-data";

/**
 * The `/pnrr` route's read of the active release. On the server the loader
 * reads it through the same query options the page's hooks use, so the router
 * hydrates it into the browser cache; the page's figures are the dashboard's
 * own read (`loadPnrrDashboardRoute`). A read that fails or passes the
 * deadline is left out of the cache: the page reads it in the browser and
 * shows its own loading or error state, and the render goes out `no-store`;
 * without its release, the overview tab is a 503. On a client navigation the
 * loader starts the release read and returns at once.
 */

/** TanStack Start sends no HTML until loaders settle. */
export const PNRR_SSR_DEADLINE_MS = 1_500;

const logger = createLogger("pnrr-live-route-loader");

/** What the document head may say, taken only from the active release. */
export type PnrrLiveHeadFacts = {
  readonly releaseId: string;
  readonly releaseState: PnrrLiveRelease["state"];
  readonly mipeProjectsAsOf: string | null;
  readonly ordsPaymentsCaptureAsOf: string | null;
};

export type PnrrLiveRouteLoaderData = {
  /** `false` when a server read failed and the browser reads it again. */
  readonly seeded: boolean;
  readonly head: PnrrLiveHeadFacts | null;
};

const laneAsOf = (release: PnrrLiveRelease, lane: string): string | null =>
  release.lanes.find((candidate) => candidate.lane === lane)?.asOf ?? null;

export function buildPnrrLiveHeadFacts(release: PnrrLiveRelease): PnrrLiveHeadFacts {
  return {
    releaseId: release.releaseId,
    releaseState: release.state,
    mipeProjectsAsOf: laneAsOf(release, PNRR_RELEASE_LANES.mipeProjects),
    ordsPaymentsCaptureAsOf: laneAsOf(
      release,
      PNRR_RELEASE_LANES.ordsPaymentsCapture,
    ),
  };
}

function readCachedHeadFacts(
  queryClient: QueryClient,
): PnrrLiveHeadFacts | null {
  const status = queryClient.getQueryData(
    pnrrLiveStatusQueryOptions().queryKey,
  );
  return status ? buildPnrrLiveHeadFacts(status.pnrrCurrentRelease) : null;
}

export async function loadPnrrLiveRelease({
  queryClient,
  blockForSsr = shouldBlockLoaderForSsr(),
  deadlineMs = PNRR_SSR_DEADLINE_MS,
}: {
  readonly queryClient: QueryClient;
  readonly blockForSsr?: boolean;
  readonly deadlineMs?: number;
}): Promise<PnrrLiveRouteLoaderData> {
  const statusOptions = pnrrLiveStatusQueryOptions();

  if (!blockForSsr) {
    void queryClient.prefetchQuery(statusOptions);
    return { seeded: true, head: readCachedHeadFacts(queryClient) };
  }

  const signal = withDeadline(undefined, deadlineMs);

  try {
    const status = await queryClient.ensureQueryData({
      ...statusOptions,
      queryFn: () => pnrrApi.status(signal),
      retry: false,
    });
    return { seeded: true, head: buildPnrrLiveHeadFacts(status.pnrrCurrentRelease) };
  } catch (error) {
    logger.warn("PNRR release read for SSR failed", {
      error: error instanceof Error ? error.message : String(error),
    });
    queryClient.removeQueries({ queryKey: statusOptions.queryKey, exact: true });
    return { seeded: false, head: null };
  }
}
