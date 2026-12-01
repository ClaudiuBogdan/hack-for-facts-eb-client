import React, { useCallback } from 'react';
import { Label } from '@/components/ui/label';
import { Chart, defaultYearRange } from '@/schemas/charts';
import { chartYearBounds } from '@/schemas/chart-defaults';
import { chartDataYears } from '../../hooks/chart-shown-periods';
import { chartReadSeriesIds } from '@/lib/chart-calculation-utils';
import { useChartData } from '../../hooks/useChartData';
import { SettingsCard } from './SettingsCard';
import { getChartTypeIcon } from '../../utils';
import { ChartTypeSelect } from './ChartTypeSelect';
import { ColorPicker } from './ColorPicker';
import { ToggleSwitch } from './ToggleSwitch';
import { YearRangeSlider } from './YearRangeSlider';
import { t } from '@lingui/core/macro';

interface GlobalSettingsCardProps {
    chart: Chart;
    onUpdateChart: (updates: Partial<Chart>) => void;
}

export const GlobalSettingsCard = React.memo(({ chart, onUpdateChart }: GlobalSettingsCardProps) => {
    const handleConfigChange = useCallback((updates: Partial<Chart['config']>) => {
        onUpdateChart({ config: { ...chart.config, ...updates } });
    }, [chart.config, onUpdateChart]);

    const handleYearRangeChange = useCallback((newRange: [number, number]) => {
        handleConfigChange({ yearRange: { start: newRange[0], end: newRange[1] } });
    }, [handleConfigChange]);
    const handleAllYears = useCallback(() => handleConfigChange({ yearRange: undefined }), [handleConfigChange]);

    // The slider offers the years the chart's data holds (INS reaches back to the 1990s, companies to 2008), and keeps
    // a saved range inside it. The same read as the chart page's, so it comes from the cache. Before any data: the
    // budget years. No range means every year the data holds.
    const { dataSeriesMap } = useChartData({ chart });
    const dataYears = dataSeriesMap ? chartDataYears(dataSeriesMap, chartReadSeriesIds(chart.series)) : null;
    const saved = chartYearBounds(chart.config.yearRange);
    const minYear = Math.min(dataYears?.first ?? defaultYearRange.start, saved.start ?? Number.POSITIVE_INFINITY);
    const maxYear = Math.max(dataYears?.last ?? defaultYearRange.end, saved.end ?? Number.NEGATIVE_INFINITY);
    const startYear = saved.start ?? minYear;
    const endYear = saved.end ?? maxYear;
    const allYears = saved.start === undefined && saved.end === undefined;

    return (
        <SettingsCard
            icon={getChartTypeIcon(chart.config.chartType)}
            title={t`Global Chart Settings`}
            description={t`Default settings that apply to all series (can be overridden per series)`}
        >
            <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2">
                        <Label>{t`Chart Type`}</Label>
                        <ChartTypeSelect
                            value={chart.config.chartType}
                            onValueChange={(value) => handleConfigChange({ chartType: value })}
                        />
                    </div>
                    <div className="space-y-2">
                        <Label htmlFor="default-color">{t`Default Color`}</Label>
                        <ColorPicker
                            value={chart.config.color}
                            onChange={(value) => handleConfigChange({ color: value })}
                        />
                    </div>
                </div>
                <YearRangeSlider
                    value={[startYear, endYear]}
                    onChange={handleYearRangeChange}
                    min={minYear}
                    max={maxYear}
                    allYears={allYears}
                    onAllYears={handleAllYears}
                />
                <div className="grid grid-cols-2 gap-4">
                    <ToggleSwitch id="show-grid-lines" label={t`Show Grid Lines`} checked={chart.config.showGridLines ?? false} onCheckedChange={(checked) => handleConfigChange({ showGridLines: checked })} />
                    <ToggleSwitch id="show-legend" label={t`Show Legend`} checked={chart.config.showLegend ?? false} onCheckedChange={(checked) => handleConfigChange({ showLegend: checked })} />
                    <ToggleSwitch id="show-data-labels" label={t`Show Data Labels`} checked={chart.config.showDataLabels ?? false} onCheckedChange={(checked) => handleConfigChange({ showDataLabels: checked })} />
                    <ToggleSwitch id="show-relative-values" label={t`Show Relative Values (%)`} checked={chart.config.showRelativeValues ?? false} onCheckedChange={(checked) => handleConfigChange({ showRelativeValues: checked })} />
                    <ToggleSwitch id="show-tooltip" label={t`Show Tooltip`} checked={chart.config.showTooltip ?? false} onCheckedChange={(checked) => handleConfigChange({ showTooltip: checked })} />
                    <ToggleSwitch id="show-annotations" label={t`Show Annotations`} checked={chart.config.showAnnotations ?? false} onCheckedChange={(checked) => handleConfigChange({ showAnnotations: checked })} />
                    <ToggleSwitch id="edit-annotations" label={t`Edit Annotations`} checked={chart.config.editAnnotations ?? false} onCheckedChange={(checked) => handleConfigChange({ editAnnotations: checked })} />
                </div>
            </div>
        </SettingsCard>
    );
});
