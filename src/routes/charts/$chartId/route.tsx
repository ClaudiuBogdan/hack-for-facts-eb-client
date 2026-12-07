import { createFileRoute, Link, Outlet, redirect } from "@tanstack/react-router";
import { Trans } from "@lingui/react/macro";
import { chartUrlStateSchema } from "@/schemas/chart-search";

type GetChartsStore = typeof import("@/components/charts/chartsStore").getChartsStore;

/** The charts store, once loaded: the loader brings it alongside the editor's code, so entering never waits on it. */
let getChartsStore: GetChartsStore | undefined;

/**
 * An address whose path kept the route's placeholder, or a value that was never an id: what a link published with
 * its params missing would read (`/charts/$chartId`, `/charts/undefined`). Nothing is ever saved under one.
 */
const PLACEHOLDER_IDS: ReadonlySet<string> = new Set(["", "$chartId", "undefined", "null"]);

function isChartIdPlaceholder(chartId: string): boolean {
    return PLACEHOLDER_IDS.has(chartId.trim());
}

/** No id to open a chart under: a placeholder, or `new` (the route that creates an empty chart). */
function isReservedChartId(chartId: string): boolean {
    return isChartIdPlaceholder(chartId) || chartId.trim() === "new";
}

/**
 * The editor and every shared view of it: drawn in the browser from the address's own chart, with no curated public
 * page behind it, so no address of it belongs in a search index (owner, 7 Dec 2026, gsc-duplicates-20261207). Its
 * links are still followed; no canonical is named.
 */
const ROBOTS = { name: "robots", content: "noindex,follow" };

export const Route = createFileRoute("/charts/$chartId")({
    ssr: false,
    validateSearch: chartUrlStateSchema,
    component: RouteComponent,
    head: () => ({ meta: [ROBOTS] }),
    // A placeholder link that carries a chart opens it under the chart's own id; one with nothing to draw goes to the
    // list. Before `onEnter`, so nothing is saved under the placeholder.
    // A chart itself saved under a reserved id (by the code before this guard) gets a fresh id rather than being lost.
    beforeLoad: ({ params, search }) => {
        if (!isChartIdPlaceholder(params.chartId)) return;
        if (search.z === undefined && search.chart.series.length > 0) {
            const chartId = isReservedChartId(search.chart.id) ? crypto.randomUUID() : search.chart.id;
            throw redirect({ to: "/charts/$chartId", params: { chartId }, search: { ...search, chart: { ...search.chart, id: chartId } }, replace: true });
        }
        const { lang } = search as { readonly lang?: unknown };
        throw redirect({ to: "/charts", search: lang === "en" ? { lang: "en" } : {}, replace: true });
    },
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
