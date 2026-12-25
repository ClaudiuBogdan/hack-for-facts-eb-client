import { createFileRoute } from "@tanstack/react-router";
import { normalizePnrrCui } from "@/features/pnrr/lib/pnrr-route-validation";
import { pnrrViewRedirect } from "@/features/pnrr/lib/pnrr-view-redirect";

/** The dashboard's projects tab is the projects page. */
export const Route = createFileRoute("/pnrr_/proiecte")({
  beforeLoad: ({ search, context }) => {
    // As the address wrote it: digits arrive as a number, and it may be no CUI at all.
    const { beneficiaryCui: cui } = search as { readonly beneficiaryCui?: unknown };
    throw pnrrViewRedirect({
      view: "projects",
      locale: context.locale,
      beneficiaryCui: typeof cui === "string" || typeof cui === "number" ? normalizePnrrCui(String(cui)) : null,
    });
  },
});
