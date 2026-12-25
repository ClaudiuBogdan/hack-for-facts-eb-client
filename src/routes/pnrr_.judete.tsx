import { createFileRoute } from "@tanstack/react-router";
import { pnrrViewRedirect } from "@/features/pnrr/lib/pnrr-view-redirect";

/** The dashboard's map tab is the counties page. */
export const Route = createFileRoute("/pnrr_/judete")({
  beforeLoad: ({ context }) => {
    throw pnrrViewRedirect({ view: "map", locale: context.locale });
  },
});
