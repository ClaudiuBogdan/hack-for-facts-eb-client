import { createFileRoute } from '@tanstack/react-router';
import { msg } from '@lingui/core/macro';
import { translatorFor } from '@/lib/i18n';
import { NOINDEX_FOLLOW_HEAD } from '@/lib/page-head';
import { validateMapsHubSearch } from '@/features/maps-hub/navigation/maps-search';

export const Route = createFileRoute('/maps/editor/')({
  // A reader's own tool, drawn in the browser: never a page of the index (GSC-001). Its title in the request's own
  // language: the shared Lingui instance may hold another request's.
  head: ({ match }) => ({
    meta: [{ title: translatorFor(match.context.locale, match.pathname)._(msg`Maps – Transparenta.eu`) }, ...NOINDEX_FOLLOW_HEAD.meta],
  }),
  validateSearch: validateMapsHubSearch,
});
