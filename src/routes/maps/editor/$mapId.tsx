import { createFileRoute } from '@tanstack/react-router';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';
import { warmAdvancedAnalyticsMapResources } from '@/features/advanced-map-analytics/analytics-map-warmup';

export const Route = createFileRoute('/maps/editor/$mapId')({
  // A reader's own tool, drawn in the browser: never a page of the index (GSC-001).
  head: () => NOINDEX_FOLLOW_HEAD,
  ssr: false,
  loader: async ({ context, preload }) => {
    const warming = warmAdvancedAnalyticsMapResources({
      queryClient: context.queryClient,
    });
    // A hover's preload waits for it: the map's code then arrives inside the
    // router's quiet preload (src/lib/route-code-warmup.ts), where a failed
    // fetch leaves the page being read alone and makes the click a page load.
    // A visit does not wait.
    if (preload) await warming;
  },
});
