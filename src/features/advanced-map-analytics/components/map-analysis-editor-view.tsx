import { useCallback } from 'react';
import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  MapAnalysisReport,
  type MapAnalysisReader,
  type MapAnalysisReportProps,
  type MapAnalysisShowTarget,
} from '@/features/map-analysis/components/map-analysis-report';
import type { AnalysisReportSettings } from '@/schemas/advanced-map-analytics';
import {
  useEditorAnalysisReader,
  useMapAnalysisEditorInput,
  withEditorAnalysisReader,
  withoutReaderKeysForNewDefaults,
  type MapAnalysisEditorSources,
} from './map-analysis-editor-input';
import { MapAnalysisSettingsPopover } from './map-analysis-settings-popover';

/**
 * The editor's Analiză view: the report (`MapAnalysisReport`) on the workspace's data. The reader's choices (series,
 * „față de", scale, rule) live in the editor's address, never in the map; the author's „Setări analiză" are the map's
 * `analysisReport` and only an editable map offers them.
 */

export interface MapAnalysisEditorViewProps {
  readonly sources: MapAnalysisEditorSources;
  readonly settings: AnalysisReportSettings;
  /** Present when the author may change the settings (not read-only, not a preview). */
  readonly onSettingsChange?: (next: AnalysisReportSettings) => void;
  readonly onShowOnMap: (target: MapAnalysisShowTarget) => void;
  /** Whether the editor can show such a target on its map (`MapAnalysisReportProps.canShowOnMap`). */
  readonly canShowOnMap?: MapAnalysisReportProps['canShowOnMap'];
}

export function MapAnalysisEditorView({ sources, settings, onSettingsChange, onShowOnMap, canShowOnMap }: Readonly<MapAnalysisEditorViewProps>) {
  const search = useSearch({ strict: false }) as Record<string, unknown>;
  const navigate = useNavigate();
  const reader = useEditorAnalysisReader(search);
  const input = useMapAnalysisEditorInput(sources, reader.seriesId, settings.defaultSeriesId);
  const authorK = settings.unusualK;
  const onReaderChange = useCallback(
    (next: Partial<MapAnalysisReader>) =>
      void navigate({
        to: '.',
        search: (previous: Record<string, unknown>) => withEditorAnalysisReader(previous, next, { authorK }),
        replace: true,
        resetScroll: false,
      }),
    [authorK, navigate]
  );
  // A default the author changes shows at once: the reader's key that overrode it leaves the address with the change.
  const onAuthorChange = onSettingsChange
    ? (next: AnalysisReportSettings) => {
        onSettingsChange(next);
        if (withoutReaderKeysForNewDefaults(search, settings, next) === undefined) return;
        void navigate({
          to: '.',
          search: (previous: Record<string, unknown>) => withoutReaderKeysForNewDefaults(previous, settings, next) ?? previous,
          replace: true,
          resetScroll: false,
        });
      }
    : undefined;

  return (
    <MapAnalysisReport
      input={input}
      settings={settings}
      reader={reader}
      onReaderChange={onReaderChange}
      onShowOnMap={onShowOnMap}
      canShowOnMap={canShowOnMap}
      authorControls={
        onAuthorChange ? (
          <MapAnalysisSettingsPopover
            settings={settings}
            series={input.series}
            hasGroups={(input.groups?.rows.length ?? 0) > 0}
            countyMap={input.placeKind === 'county'}
            onChange={onAuthorChange}
          />
        ) : undefined
      }
      className="mx-auto"
    />
  );
}
