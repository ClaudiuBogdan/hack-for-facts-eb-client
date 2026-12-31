import type { QueryClient } from "@tanstack/react-query";
import { createIsomorphicFn } from "@tanstack/react-start";
import { createLogger } from "@/lib/logger";
import { shouldBlockLoaderForSsr } from "@/lib/ssr/loader-blocking";
import { markResponseDegraded } from "@/lib/ssr/page-response";
import type { PnrrSearchState } from "@/schemas/pnrr";
import type { PnrrServerOverview } from "../workers/pnrr-worker-types";
import {
  loadPnrrLiveOverviewRoute,
  type PnrrLiveRouteLoaderData,
} from "./pnrr-live-route-loader";
import {
  buildPnrrOverviewSearchKey,
  pnrrOverviewQueryKey,
} from "./pnrr-overview-request";

/**
 * The `/pnrr` route's reads. The active release and its publisher-reported
 * MIPE totals come through the release loader (for the head and the visible
 * source dates); the dashboard overview comes from the web server's release
 * model in memory only, so the render never waits for a snapshot and never
 * reads project rows.
 *
 * On the overview tab, a render without that overview, or whose release could
 * not be read, goes out as a 503 (`markResponseDegraded`): the page keeps its
 * frame, its text and its own head, the browser reads the figures, and a
 * crawler comes back instead of keeping a page without them. When only the
 * separate read of the totals fails, the page has its figures from the overview
 * and stays a 200, `no-store`. A withheld release is a complete answer and
 * stays a 200. The other tabs stay a 200 too: only the browser reads their rows.
 */

const logger = createLogger("pnrr-dashboard-route-loader");

/**
 * When a crawler may come back after the 503. The figures were there 6 to 21 seconds after a server's start (30 and 31
 * December 2026), and a read of them that failed is tried again after 30 seconds.
 */
const OVERVIEW_RETRY_AFTER_SECONDS = 30;

export type PnrrDashboardRouteLoaderData = PnrrLiveRouteLoaderData & {
  /** With a 503 only: its `Retry-After`. */
  readonly retryAfterSeconds?: number;
};

type ServerOverviewInput = {
  readonly search: Partial<PnrrSearchState>;
  readonly releaseId: string;
};

const readServerOverview = createIsomorphicFn()
  .client(
    async (_input: ServerOverviewInput): Promise<PnrrServerOverview | null> =>
      null,
  )
  .server(
    async (input: ServerOverviewInput): Promise<PnrrServerOverview | null> => {
      const { readPnrrOverviewForSsr } = await import(
        "@/server/handlers/pnrr-overview"
      );
      return readPnrrOverviewForSsr(input.search, input.releaseId);
    },
  );

export async function loadPnrrDashboardRoute({
  queryClient,
  search,
  includeOverview,
  blockForSsr = shouldBlockLoaderForSsr(),
  readOverview = readServerOverview,
}: {
  readonly queryClient: QueryClient;
  /** The overview's data filters (the SEO-normalised page search). */
  readonly search: Partial<PnrrSearchState>;
  /** Only the overview tab shows the overview. */
  readonly includeOverview: boolean;
  readonly blockForSsr?: boolean;
  readonly readOverview?: (
    input: ServerOverviewInput,
  ) => Promise<PnrrServerOverview | null>;
}): Promise<PnrrDashboardRouteLoaderData> {
  const live = await loadPnrrLiveOverviewRoute({ queryClient, blockForSsr });
  if (!blockForSsr || !includeOverview) return live;
  if (!live.head) {
    await markResponseDegraded();
    return { ...live, retryAfterSeconds: OVERVIEW_RETRY_AFTER_SECONDS };
  }

  const releaseId =
    live.head.releaseState !== "abstained" ? live.head.releaseId : null;

  if (!releaseId) return live;

  let overview: PnrrServerOverview | null = null;
  try {
    overview = await readOverview({ search, releaseId });
  } catch (error) {
    logger.warn("PNRR dashboard overview for SSR failed", {
      releaseId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  // Built from another release, it must not be shown under this one.
  if (!overview || overview.fileSetId !== releaseId) {
    await markResponseDegraded();
    return { ...live, seeded: false, retryAfterSeconds: OVERVIEW_RETRY_AFTER_SECONDS };
  }

  queryClient.setQueryData(
    pnrrOverviewQueryKey(releaseId, buildPnrrOverviewSearchKey(search)),
    overview,
  );
  return live;
}
