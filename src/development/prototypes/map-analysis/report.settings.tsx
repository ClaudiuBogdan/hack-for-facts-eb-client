import { useId } from 'react'
import { t } from '@lingui/core/macro'
import { SlidersHorizontal } from 'lucide-react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Switch } from '@/components/ui/switch'
import { REPORT_SECTIONS, type AnalysisReportSettings, type ReportSectionKey, type ReportSeries } from './report.model'

/**
 * The editor's „Setări analiză”: what an author decides about the report (where it opens, which sections it has).
 * Readers never see it. In the prototype the choices live in the page's state; in production they are a new
 * `analysisReport` field of the map state.
 */

/** No series chosen: the select's own value for „follow the map”. */
const FOLLOW = '__follow__'
const SELECT = 'h-9 w-full gap-2 rounded-none border-foreground/25 shadow-none'

function sectionLabel(key: ReportSectionKey): string {
  if (key === 'distribution') return t`Distribuție`
  if (key === 'unusual') return t`Valori neobișnuite`
  if (key === 'groups') return t`Grupuri`
  return t`Relații`
}

export function AnalysisSettingsPopover({
  settings,
  onChange,
  series,
  hasGroups,
}: Readonly<{ settings: AnalysisReportSettings; onChange: (settings: AnalysisReportSettings) => void; series: readonly ReportSeries[]; hasGroups: boolean }>) {
  const id = useId()
  const options = series.map((entry) => ({ value: entry.id, label: entry.label }))
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="inline-flex h-9 shrink-0 items-center gap-2 border border-foreground/25 bg-background px-3 text-sm hover:bg-muted focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-foreground data-[state=open]:text-background"
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" />
          {t`Setări analiză`}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" collisionPadding={12} className="w-80 max-w-[calc(100vw-1.5rem)] space-y-4 p-4">
        <div className="space-y-1.5">
          <p id={`${id}-series`} className="text-xs text-muted-foreground">
            {t`Seria cu care se deschide`}
          </p>
          <ChoiceSelect
            value={settings.defaultSeriesId ?? FOLLOW}
            label={t`Seria cu care se deschide analiza`}
            onChange={(value) => onChange({ ...settings, defaultSeriesId: value === FOLLOW ? undefined : value })}
            groups={[{ options: [{ value: FOLLOW, label: t`Seria activă a hărții` }] }, { options }]}
            triggerClassName={SELECT}
          />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">{t`„Față de”, în Relații`}</p>
          <ChoiceSelect
            value={settings.defaultVersusId ?? FOLLOW}
            label={t`Seria implicită pentru „față de”`}
            onChange={(value) => onChange({ ...settings, defaultVersusId: value === FOLLOW ? undefined : value })}
            groups={[{ options: [{ value: FOLLOW, label: t`Automat (Populație, când există)` }] }, { options }]}
            triggerClassName={SELECT}
          />
        </div>
        <fieldset className="space-y-2 border-t pt-3">
          <legend className="sr-only">{t`Secțiunile analizei`}</legend>
          <p className="text-xs text-muted-foreground" aria-hidden="true">
            {t`Secțiuni`}
          </p>
          {REPORT_SECTIONS.map((key) => {
            const unavailable = key === 'groups' && !hasGroups
            return (
              <label key={key} className="flex min-h-8 items-center justify-between gap-3 text-sm">
                <span>
                  {sectionLabel(key)}
                  {unavailable ? <span className="block text-xs text-muted-foreground">{t`Harta nu are un set de grupuri activ.`}</span> : null}
                </span>
                <Switch
                  checked={settings.sections[key] && !unavailable}
                  disabled={unavailable}
                  onCheckedChange={(checked) => onChange({ ...settings, sections: { ...settings.sections, [key]: checked } })}
                />
              </label>
            )
          })}
        </fieldset>
        <p className="border-t pt-3 text-xs text-muted-foreground">{t`Cititorii pot alege altă serie și altă scară; ce alegi aici este punctul de pornire.`}</p>
      </PopoverContent>
    </Popover>
  )
}
