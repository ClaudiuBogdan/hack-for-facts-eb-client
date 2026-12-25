import { msg } from '@lingui/core/macro';
import { createFileRoute } from '@tanstack/react-router';
import { getSiteUrl } from '@/config/env';
import { translatorFor } from '@/lib/i18n';
import { buildRouteHead } from '@/lib/page-head';

export const Route = createFileRoute('/maps/datasets/public/$publicId')({
  ssr: false,
  // Drawn in the browser only, so the server's head says what kind of page it is, and it is kept out of search
  // (GSC-001 T10).
  head: ({ match }) => {
    const { locale } = match.context;
    const t = translatorFor(locale, match.pathname);
    return buildRouteHead({
      siteUrl: match.context.siteUrl ?? getSiteUrl(),
      path: match.pathname,
      locale,
      indexable: false,
      title: `${t._(msg`Public data series`)} — Transparenta.eu`,
      description: t._(msg`Values by place, published by a reader for the maps on Transparenta.eu.`),
    });
  },
});
