import { createFileRoute } from "@tanstack/react-router";
import { pnrrViewRedirect } from "@/features/pnrr/lib/pnrr-view-redirect";

export const Route = createFileRoute("/pnrr_/surse")({
  beforeLoad: ({ context }) => {
    throw pnrrViewRedirect({ view: "overview", locale: context.locale });
  },
});
