import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { Trans } from "@lingui/react/macro";
import { chartUrlStateSchema } from "@/schemas/chart-search";

type GetChartsStore = typeof import("@/components/charts/chartsStore").getChartsStore;

/** The charts store, once loaded: the loader brings it alongside the editor's code, so entering never waits on it. */
let getChartsStore: GetChartsStore | undefined;

export const Route = createFileRoute("/charts/$chartId")({
    ssr: false,
    validateSearch: chartUrlStateSchema,
    component: RouteComponent,
    // In parallel with the editor's chunk, and only until the store has arrived: an edit (a search change) does not wait on it.
    loader: async () => {
        if (getChartsStore || typeof window === "undefined") return;
        ({ getChartsStore } = await import("@/components/charts/chartsStore"));
    },
    // After the loader: the URL's chart is saved before the first edit. A preload never saves.
    onEnter: ({ params, search }) => {
        // A link whose chart could not be read shows only that; nothing is saved under this id.
        if (search.z !== undefined) return { ...search };

        if (search.chart.id !== params.chartId) {
            search.chart.id = params.chartId;
        }

        getChartsStore?.().saveChartToLocalStorage(search.chart);

        return {
            ...search,
        }
    },
});

function RouteComponent() {
    // A damaged link shows the notice alone: no empty chart to edit in its place, so nothing can be lost or saved.
    const damaged = Route.useSearch({ select: (search) => search.z !== undefined });
    return damaged ? <DamagedChartLink /> : <Outlet />;
}

/** The address held a compressed chart that could not be read: most often a link cut short when it was copied. */
function DamagedChartLink() {
    return (
        <div className="mx-auto w-full max-w-5xl px-4 py-8 md:px-6">
            <p role="alert" className="text-sm text-destructive">
                <Trans>This chart link is damaged or incomplete, so its chart could not be read. Ask for the link again, or copy it in full.</Trans>
            </p>
            <Link to="/charts" className="mt-3 inline-block text-sm font-medium underline underline-offset-4">
                <Trans>Charts</Trans>
            </Link>
        </div>
    );
}
