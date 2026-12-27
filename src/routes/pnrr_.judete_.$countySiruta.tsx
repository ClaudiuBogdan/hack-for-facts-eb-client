import { createFileRoute, notFound } from "@tanstack/react-router";
import { pnrrViewRedirect } from "@/features/pnrr/lib/pnrr-view-redirect";

export const Route = createFileRoute("/pnrr_/judete_/$countySiruta")({
  beforeLoad: ({ params, context }) => {
    if (!/^[0-9]{1,16}$/.test(params.countySiruta)) {
      throw notFound();
    }
    // The dashboard map opens counties by mnemonic, not SIRUTA: land on the map.
    throw pnrrViewRedirect({ view: "map", locale: context.locale });
  },
});
