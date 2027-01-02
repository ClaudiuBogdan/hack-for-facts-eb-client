import { plural, t } from '@lingui/core/macro'
import { budgetCoverageTexts, knownWarningText } from '@/features/map-viewer/model/map-viewer-warnings'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'
import { isRefusedSeriesWarning } from '@/lib/map-series/refused-series'

export interface MapWarningLine {
  readonly key: string
  /** The series (or the panel's section) it is about. */
  readonly title: string
  readonly text: string
}

export interface MapWarningLines {
  /** What the author may want to fix: counted in the panel. */
  readonly problems: readonly MapWarningLine[]
  /** Worth knowing, nothing to fix: never counted as a warning. */
  readonly notes: readonly MapWarningLine[]
}

const PLACES_NAMED = 3

/** „Abrud, Turda”; the library keeps only the first places of a problem, so a longer list says there are others. */
function placesText(names: readonly string[], complete: boolean): string {
  const named = names.slice(0, PLACES_NAMED).join(', ')
  return complete && names.length <= PLACES_NAMED ? named : t`${named} and others`
}

/** Each place's name, with its county where several places share the name („Fântânele (Arad)”). */
export function placeNamesByCode(places: Iterable<readonly [string, { readonly uatName: string; readonly countyName: string }]>): ReadonlyMap<string, string> {
  const named = [...places].filter(([, { uatName }]) => uatName)
  const uses = new Map<string, number>()
  for (const [, { uatName }] of named) uses.set(uatName, (uses.get(uatName) ?? 0) + 1)
  return new Map(named.map(([code, { uatName, countyName }]) => [code, (uses.get(uatName) ?? 0) > 1 && countyName ? `${uatName} (${countyName})` : uatName]))
}

/** Why a group has no per-inhabitant value: `calculation.ts` gives the reason. */
function groupWithoutValueText(reason: unknown): string {
  if (reason === 'calculated_per_capita') return t`A series calculated per inhabitant can’t be added up by group. Group the series it is calculated from.`
  if (reason === 'source_filtered_member' || reason === 'source_unavailable_member') return t`Some groups have no value because data is missing for some of their members.`
  return t`Population is missing for some UATs.`
}

const unknownWarningText = () => t`The data came with a warning that this page can’t explain yet.`

function textWithPlaces(warning: MapSeriesWarning, places: string): string | null {
  if (places && warning.type === 'divide_by_zero') return t`Some values divide by zero and are left out: ${places}.`
  if (places && warning.type === 'undefined_merge_result') return t`Some values could not be calculated: ${places}.`
  const known = knownWarningText(warning)
  // Never the message itself: the library's and the server's are English, with ids.
  return known === undefined ? unknownWarningText() : known
}

/** INS cells that carry a value; any other status is a place without one. */
const INS_WITH_VALUE = new Set(['VALUE', 'OBSERVATION'])

/** What the author of a refused series has to do: choose a data set, choose again what the API no longer accepts, or take growth off. */
function refusedSeriesText({ type, details }: MapSeriesWarning, hasDataset: boolean): string {
  if (type === 'BUDGET_MAP_SELECTION_REFUSED') {
    return details?.reason === 'show_period_growth' ? t`Growth (%) can’t be shown on a map. Turn off “Show growth (%)” for this series.` : unknownWarningText()
  }
  return hasDataset
    ? t`The saved INS selection is invalid. Edit its period, source coordinates or unit.`
    : t`Select an INS dataset to display this series.`
}

/** The texts of one warning; the counts come from its details. */
function textsOf(warning: MapSeriesWarning, places: string): { readonly problems: readonly (string | null)[]; readonly notes: readonly string[] } {
  const { type, message, details } = warning
  if (type === 'BUDGET_MAP_COVERAGE') return budgetCoverageTexts(details)
  if (type === 'population_provenance') {
    const [carried, missing, year] = [Number(details?.carried ?? 0), Number(details?.missing ?? 0), String(details?.oldestSourceYear ?? details?.year ?? '')]
    return {
      problems: missing > 0 ? [plural(missing, { one: 'Population is missing for # place.', other: 'Population is missing for # places.' })] : [],
      notes: carried > 0 ? [plural(carried, { one: `# place uses an older population, from ${year}.`, other: `# places use an older population, the oldest from ${year}.` })] : [],
    }
  }
  if (type === 'INS_MAP_COVERAGE') {
    // The server sends it with every INS series, complete or not.
    const isIncomplete = Object.entries(details?.statuses ?? {}).some(([status, count]) => !INS_WITH_VALUE.has(status) && Number(count) > 0)
    return { problems: [], notes: isIncomplete ? [t`INS has no value for some places.`] : [] }
  }
  if (type === 'UPLOADED_MAP_COVERAGE') {
    const excluded = Number(details?.excludedRows ?? 0)
    const text = plural(excluded, {
      one: '# row of the uploaded data has no place in this view of the map.',
      other: '# rows of the uploaded data have no place in this view of the map.',
    })
    return { problems: excluded > 0 ? [text] : [], notes: [] }
  }
  // No figures: the library's total is the places it has seen, not those of the map.
  if (type === 'sparse_coverage') return { problems: [t`Few places have a value for this series.`], notes: [] }
  if (type === 'missing_population') return { problems: [groupWithoutValueText(details?.reason)], notes: [] }
  if (type === 'bins_invalid_config') {
    const reason = Array.isArray(details?.errors) ? details.errors[0] : undefined
    return { problems: [typeof reason === 'string' ? `${message} ${reason}` : message], notes: [] }
  }
  // The filters and the colours say in their own message what the author has to change.
  if (sectionOf(warning)) return { problems: [message], notes: [] }
  return { problems: [textWithPlaces(warning, places)], notes: [] }
}

function sectionOf({ type }: MapSeriesWarning): string | undefined {
  if (type.startsWith('value_filter_')) return t`Filters`
  if (type.startsWith('bins_')) return t`Colours`
  return undefined
}

/**
 * The map's warnings as the editor lists them: which series, what is wrong, in the site's words. Repeats become one
 * line, which names their places.
 */
export function describeMapWarnings({
  warnings,
  seriesLabel,
  hasInsDataset,
  placeName,
}: {
  readonly warnings: readonly MapSeriesWarning[]
  readonly seriesLabel: (seriesId: string) => string | undefined
  readonly hasInsDataset: (seriesId: string) => boolean
  readonly placeName: (sirutaCode: string) => string | undefined
}): MapWarningLines {
  const placesByProblem = new Map<string, { readonly warning: MapSeriesWarning; readonly codes: Set<string> }>()
  for (const warning of warnings) {
    // A filter rule's own line („Rule 1 is invalid: …”) repeats what the check behind it found.
    if (warning.details?.ruleId !== undefined && warning.type !== 'value_filter_invalid_rule') continue
    const key = [warning.type, warning.seriesId, warning.sirutaCode ? '' : warning.message, warning.details?.reason].join('::')
    const entry = placesByProblem.get(key) ?? { warning, codes: new Set<string>() }
    if (warning.sirutaCode) entry.codes.add(warning.sirutaCode)
    placesByProblem.set(key, entry)
  }

  const problems = new Map<string, MapWarningLine>()
  const notes = new Map<string, MapWarningLine>()
  for (const { warning, codes } of placesByProblem.values()) {
    const names = [...codes].map(placeName).filter((name): name is string => Boolean(name))
    const texts =
      isRefusedSeriesWarning(warning)
        ? { problems: [refusedSeriesText(warning, hasInsDataset(warning.seriesId ?? ''))], notes: [] }
        : textsOf(warning, names.length > 0 ? placesText(names, names.length === codes.size) : '')
    const title = sectionOf(warning) ?? ((warning.seriesId && seriesLabel(warning.seriesId)) || t`Data series`)
    const add = (lines: Map<string, MapWarningLine>, text: string) => {
      const key = `${warning.seriesId ?? ''}::${title}::${text}`
      lines.set(key, { key, title, text })
    }
    for (const text of texts.problems) if (text) add(problems, text)
    for (const text of texts.notes) add(notes, text)
  }
  return { problems: [...problems.values()], notes: [...notes.values()] }
}
