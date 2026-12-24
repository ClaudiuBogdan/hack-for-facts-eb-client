import { msg } from "@lingui/core/macro";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { getSiteUrl } from "@/config/env";
import { translatorFor } from "@/lib/i18n";
import { buildRouteHead } from "@/lib/page-head";

export const Route = createFileRoute("/pnrr_/proiecte_/$projectKey")({
  ssr: false,
  beforeLoad: ({ params }) => {
    if (params.projectKey.length < 1 || params.projectKey.length > 512) {
      throw notFound();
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
      title: `${t._(msg`PNRR project`)} — Transparenta.eu`,
      description: t._(msg`The value, stage and dates of a project in the National Recovery and Resilience Plan (PNRR), as reported by MIPE.`),
    });
  },
});
