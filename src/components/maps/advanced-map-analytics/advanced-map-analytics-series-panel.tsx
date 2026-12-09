import { Plus } from 'lucide-react';
import type { MapSupportedSeries } from '@/schemas/advanced-map-analytics';
import { IconAction } from '@/features/maps-hub/components/maps-parts';
import { AdvancedMapAnalyticsSeriesList } from './advanced-map-analytics-series-list';
import { EmptyLine, PanelSection } from './panel-section-head';
import { t } from '@lingui/core/macro';

interface AdvancedMapAnalyticsSeriesPanelProps {
  series: MapSupportedSeries[];
  activeSeriesId?: string;
  selectedSeriesId?: string;
  /** Each series' unit, as the map shows it: the cards' second line. */
  unitsBySeriesId?: ReadonlyMap<string, string | undefined>;
  collapsed: boolean;
  readOnly?: boolean;
  onToggleCollapsed: (collapsed: boolean) => void;
  onAddSeries: () => void;
  onSelectSeries: (seriesId: string) => void;
  onActivate: (seriesId: string, enabled: boolean) => void;
  onMakeMain: (seriesId: string) => void;
  onEdit: (seriesId: string) => void;
  onMoveUp: (seriesId: string) => void;
  onMoveDown: (seriesId: string) => void;
  onDuplicate: (seriesId: string) => void;
  onCopy: (seriesId: string) => void;
  onDelete: (seriesId: string) => void;
  onReorder: (activeSeriesId: string, overSeriesId: string) => void;
}

/** „Serii de date”: what the map shows, the panel's first section (R13, Task 12); today's cards. */
export function AdvancedMapAnalyticsSeriesPanel({
  series,
  activeSeriesId,
  selectedSeriesId,
  unitsBySeriesId,
  collapsed,
  readOnly = false,
  onToggleCollapsed,
  onAddSeries,
  onSelectSeries,
  onActivate,
  onMakeMain,
  onEdit,
  onMoveUp,
  onMoveDown,
  onDuplicate,
  onCopy,
  onDelete,
  onReorder,
}: Readonly<AdvancedMapAnalyticsSeriesPanelProps>) {
  return (
    <PanelSection
      id="series"
      title={t`Data series`}
      count={series.length}
      collapsed={collapsed}
      onToggle={() => onToggleCollapsed(!collapsed)}
      add={
        readOnly ? null : (
          <IconAction label={t`Add a series`} onClick={onAddSeries}>
            <Plus className="size-4" aria-hidden="true" />
          </IconAction>
        )
      }
    >
      {series.length === 0 ? (
        <EmptyLine action={readOnly ? undefined : t`Add a series`} onAction={onAddSeries}>
          {t`The map shows the values of a series: budget execution, INS statistics or one of your own.`}
        </EmptyLine>
      ) : (
        <AdvancedMapAnalyticsSeriesList
          series={series}
          activeSeriesId={activeSeriesId}
          selectedSeriesId={selectedSeriesId}
          unitsBySeriesId={unitsBySeriesId}
          onSelectSeries={onSelectSeries}
          onActivate={onActivate}
          onMakeMain={onMakeMain}
          onEdit={onEdit}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
          onDuplicate={onDuplicate}
          onCopy={onCopy}
          onDelete={onDelete}
          onReorder={onReorder}
          readOnly={readOnly}
        />
      )}
    </PanelSection>
  );
}
