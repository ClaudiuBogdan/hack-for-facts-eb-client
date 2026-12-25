import { msg } from "@lingui/core/macro";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { getSiteUrl } from "@/config/env";
import { normalizePnrrCui } from "@/features/pnrr/lib/pnrr-route-validation";
import { translatorFor } from "@/lib/i18n";
import { buildRouteHead } from "@/lib/page-head";

export const Route = createFileRoute("/pnrr_/organizatii_/$cui")({
  ssr: false,
  beforeLoad: ({ context, params }) => {
    const cui = normalizePnrrCui(params.cui);
    if (cui === null) throw notFound();
    if (cui && cui !== params.cui) {
      throw redirect({
        to: "/pnrr/organizatii/$cui",
        params: { cui },
        search: context.locale === 'en' ? { lang: 'en' as const } : undefined,
        replace: true,
      });
    }
  },
  // Kept out of search, and named by its kind alone: the server reads nothing about the record before it answers (PNRR-001).
  head: ({ match }) => {
    const { locale } = match.context;
    const t = translatorFor(locale, "/pnrr");
    return buildRouteHead({
      siteUrl: getSiteUrl(),
      path: match.pathname,
      locale,
      indexable: false,
      title: `${t._(msg`PNRR beneficiary`)} — Transparenta.eu`,
      description: t._(msg`The projects of one beneficiary of the National Recovery and Resilience Plan (PNRR), as reported by MIPE.`),
    });
  },
});
