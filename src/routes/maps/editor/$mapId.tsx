import { createFileRoute } from '@tanstack/react-router';
import { msg } from '@lingui/core/macro';
import { translatorFor } from '@/lib/i18n';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';
import { readMapsSearch } from '@/features/maps-hub/navigation/maps-search';
import { warmAdvancedAnalyticsMapResources } from '@/features/advanced-map-analytics/analytics-map-warmup';

export const Route = createFileRoute('/maps/editor/$mapId')({
  // A reader's own tool, drawn in the browser: never a page of the index (GSC-001).
  head: ({ match }) => ({
    meta: [{ title: translatorFor(match.context.locale, match.pathname)._(msg`Map – Transparenta.eu`) }, ...NOINDEX_FOLLOW_HEAD.meta],
  }),
  ssr: false,
  // An old editor link's state and the map viewport pass through; a maps key with a value it cannot hold does not.
  validateSearch: readMapsSearch,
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
