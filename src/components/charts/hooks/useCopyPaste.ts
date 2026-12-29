import { useCallback, useEffect } from "react";
import { toast } from "sonner";
import { t } from "@lingui/core/macro";
import { getAdvancedMapDatasetCopyTitle } from "@/features/maps-hub/utils/copy-title";
import { CopiedSeriesSchema, Series } from "@/schemas/charts";
import { useChartStore } from "./useChartStore";
import { getAllDependencies } from "@/lib/chart-calculation-utils";
import { DataSeriesMap } from "./useChartData";

export function useCopyPasteChart(dataMap?: DataSeriesMap) {
    const { chart, setSeries } = useChartStore();

    const copyChart = useCallback(async () => {
        const clipboardData = {
            type: 'chart-copy',
            payload: {
                data: dataMap,
                chart: chart,
            },
        };
        await navigator.clipboard.writeText(JSON.stringify(clipboardData));
        toast.success(t`Chart copied`);

    }, [chart, dataMap]);

    const duplicateSeries = useCallback((seriesId: string) => {
        const seriesToDuplicate = chart.series.find(s => s.id === seriesId);
        if (!seriesToDuplicate) return;

        const duplicatedSeries = {
            ...seriesToDuplicate,
            id: crypto.randomUUID(),
            label: getAdvancedMapDatasetCopyTitle(seriesToDuplicate.label),
        };

        const seriesIndex = chart.series.findIndex(s => s.id === seriesId);
        const newSeries = [...chart.series];
        newSeries.splice(seriesIndex + 1, 0, duplicatedSeries);
        setSeries(newSeries);
    }, [chart.series, setSeries]);

    const copySeries = useCallback(async (seriesId: string) => {
        const seriesToCopy = chart.series.find(s => s.id === seriesId);
        if (!seriesToCopy) return;

        // A series that is no calculation comes back as its own dependency.
        const dependencies = getAllDependencies(seriesToCopy, chart).filter(s => s.id !== seriesToCopy.id);
        const newSeries: Series[] = [seriesToCopy, ...dependencies];

        const clipboardData = {
            type: 'chart-series-copy',
            payload: newSeries,
        };

        try {
            await navigator.clipboard.writeText(JSON.stringify(clipboardData));
            toast.success(t`Series copied`, {
                description: t`You can paste it into another chart.`,
            });
        } catch {
            toast.error(t`Copying failed`);
        }
    }, [chart]);

    useEffect(() => {
        const handlePaste = async () => {
            const text = await navigator.clipboard.readText();
            if (!text) return;

            try {
                const parsed = JSON.parse(text);
                const validated = CopiedSeriesSchema.safeParse(parsed);
                if (validated.success) {
                    const newSeriesData: Series[] = validated.data.payload;

                    const newSeriesIds = newSeriesData.map(s => s.id);
                    const prevSeries = chart.series.filter(s => !newSeriesIds.includes(s.id));

                    // Remove duplicates
                    const series = [...prevSeries, ...newSeriesData].filter((s, index, self) =>
                        index === self.findIndex((t) => t.id === s.id)
                    );
                    setSeries(series);

                    const names = newSeriesData.map(s => s.label).join(', ');
                    toast.success(t`Added to the chart: ${names}`);
                }
            } catch {
                // Ignore paste events that are not valid JSON or do not match our schema
            }
        };

        document.addEventListener('paste', handlePaste);
        return () => {
            document.removeEventListener('paste', handlePaste);
        };
    }, [chart.series, setSeries]);

    return {
        duplicateSeries,
        copySeries,
        copyChart,
    };
}