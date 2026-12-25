import { createFileRoute } from "@tanstack/react-router";
import { pnrrViewRedirect } from "@/features/pnrr/lib/pnrr-view-redirect";

export const Route = createFileRoute("/pnrr_/organizatii")({
  beforeLoad: ({ context }) => {
    throw pnrrViewRedirect({ view: "beneficiaries", locale: context.locale });
  },
});
