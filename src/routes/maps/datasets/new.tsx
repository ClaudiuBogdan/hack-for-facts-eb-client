import { createFileRoute } from '@tanstack/react-router';
import { msg } from '@lingui/core/macro';
import { translatorFor } from '@/lib/i18n';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';
import { validateSeriesPageSearch } from '@/features/maps-hub/navigation/maps-search';

export const Route = createFileRoute('/maps/datasets/new')({
  // A reader's own tool, drawn in the browser: never a page of the index (GSC-001).
  head: ({ match }) => ({
    meta: [{ title: translatorFor(match.context.locale, match.pathname)._(msg`New data series – Transparenta.eu`) }, ...NOINDEX_FOLLOW_HEAD.meta],
  }),
  ssr: false,
  // Avoid a hydration timer updating the router before its first commit.
  pendingMinMs: 0,
  validateSearch: validateSeriesPageSearch,
});
