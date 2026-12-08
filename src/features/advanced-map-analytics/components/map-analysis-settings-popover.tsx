import { t } from '@lingui/core/macro';
import { SlidersHorizontal } from 'lucide-react';
import { ChoiceSelect } from '@/components/ui/choice-select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { UnusualRuleControl } from '@/features/map-analysis/components/unusual-rule-control';
import { resolveUnusualK } from '@/features/map-analysis/components/unusual-k';
import type { ReportSeries } from '@/features/map-analysis/model/input';
import {
  REPORT_SECTIONS,
  type AnalysisReportSettings,
  type ReportSectionKey,
} from '@/schemas/advanced-map-analytics';

/**
 * The editor's „Setări analiză": where the report opens (its series, its „față de" series, its unusual rule) and which
 * sections it has. Saved with the map (`analysisReport`); readers start from it and may choose otherwise.
 */

/** No series chosen: the select's own value for the report's own choice. */
const AUTOMATIC = '__automatic__';
const SELECT_CLASS = 'h-9 w-full gap-2 rounded-none border-foreground/25 shadow-none';

function sectionLabel(key: ReportSectionKey): string {
  if (key === 'distribution') return t`Distribution`;
  if (key === 'unusual') return t`Unusual values`;
  if (key === 'groups') return t`Groups`;
  return t`Relations`;
}

export interface MapAnalysisSettingsPopoverProps {
  readonly settings: AnalysisReportSettings;
  /** The series a reader may choose. */
  readonly series: readonly ReportSeries[];
  /** The map has an active group set with groups: „Grupuri" can show. */
  readonly hasGroups: boolean;
  /** A county map, which has no groups at all (sets are made of UATs). */
  readonly countyMap?: boolean;
  readonly onChange: (next: AnalysisReportSettings) => void;
}

export function MapAnalysisSettingsPopover({ settings, series, hasGroups, countyMap = false, onChange }: Readonly<MapAnalysisSettingsPopoverProps>) {
  const options = series.map((entry) => ({ value: entry.id, label: entry.label }));
  const onMap = (seriesId: string | undefined) =>
    seriesId !== undefined && series.some((entry) => entry.id === seriesId) ? seriesId : AUTOMATIC;
  const fromChoice = (value: string) => (value === AUTOMATIC ? undefined : value);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 shrink-0 items-center gap-2 border border-foreground/25 bg-background px-3 text-sm hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-foreground data-[state=open]:text-background"
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          {t`Analysis settings`}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        collisionPadding={12}
        className="max-h-[min(36rem,var(--radix-popover-content-available-height))] w-96 max-w-[calc(100vw-1.5rem)] space-y-4 overflow-y-auto p-4"
      >
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{t`The series the analysis opens on`}</p>
          <ChoiceSelect
            value={onMap(settings.defaultSeriesId)}
            label={t`The series the analysis opens on`}
            onChange={(value) => onChange({ ...settings, defaultSeriesId: fromChoice(value) })}
            groups={[{ options: [{ value: AUTOMATIC, label: t`Automatic (the map's series, when it has enough values)` }] }, { options }]}
            triggerClassName={SELECT_CLASS}
          />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{t`The series Relations compares with`}</p>
          <ChoiceSelect
            value={onMap(settings.defaultVersusId)}
            label={t`The series Relations compares with`}
            onChange={(value) => onChange({ ...settings, defaultVersusId: fromChoice(value) })}
            groups={[{ options: [{ value: AUTOMATIC, label: t`Automatic (Population, when present)` }] }, { options }]}
            triggerClassName={SELECT_CLASS}
          />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{t`How far a value must be to count as unusual`}</p>
          <UnusualRuleControl
            k={resolveUnusualK(undefined, settings.unusualK)}
            onChange={(unusualK) => onChange({ ...settings, unusualK })}
          />
        </div>
        <fieldset className="space-y-1 border-t pt-3">
          <legend className="sr-only">{t`The analysis' sections`}</legend>
          <p className="text-xs text-muted-foreground" aria-hidden="true">
            {t`Sections`}
          </p>
          {REPORT_SECTIONS.map((key) => {
            const unavailable = key === 'groups' && !hasGroups;
            return (
              <label key={key} className="flex min-h-9 items-center justify-between gap-3 text-sm">
                <span>
                  {sectionLabel(key)}
                  {unavailable ? (
                    <span className="block text-xs text-muted-foreground">
                      {countyMap ? t`A county map has no groups: group sets are made of UATs.` : t`The map has no active group set.`}
                    </span>
                  ) : null}
                </span>
                <Switch
                  checked={settings.sections[key] && !unavailable}
                  disabled={unavailable}
                  onCheckedChange={(checked) => onChange({ ...settings, sections: { ...settings.sections, [key]: checked } })}
                />
              </label>
            );
          })}
        </fieldset>
        <p className="border-t pt-3 text-xs text-muted-foreground">
          {t`Readers can choose another series, scale and rule; what you choose here is where they start.`}
        </p>
      </PopoverContent>
    </Popover>
  );
}
