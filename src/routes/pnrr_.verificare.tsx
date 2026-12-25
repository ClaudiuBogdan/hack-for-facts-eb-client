import { createFileRoute } from "@tanstack/react-router";
import { pnrrViewRedirect } from "@/features/pnrr/lib/pnrr-view-redirect";

export const Route = createFileRoute("/pnrr_/verificare")({
  beforeLoad: ({ context }) => {
    throw pnrrViewRedirect({ view: "anomalies", locale: context.locale });
  },
});
