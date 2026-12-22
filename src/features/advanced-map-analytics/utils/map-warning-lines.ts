import { i18n } from '@lingui/core'
import { plural, t } from '@lingui/core/macro'
import { budgetCoverageTexts, warningText } from '@/features/map-viewer/model/map-viewer-warnings'
import { formatCount } from '@/features/maps-hub/utils/maps-format'
import type { MapSeriesWarning } from '@/lib/map-series/interfaces'

export interface MapWarningLine {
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

function textWithPlaces(warning: MapSeriesWarning, places: string): string | null {
  if (places && warning.type === 'divide_by_zero') return t`Some values divide by zero and are left out: ${places}.`
  if (places && warning.type === 'undefined_merge_result') return t`Some values could not be calculated: ${places}.`
  return warningText(warning)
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
  if (type === 'sparse_coverage' && typeof details?.definedCount === 'number' && typeof details.totalCount === 'number') {
    const [count, total] = [details.definedCount, details.totalCount].map((value) => formatCount({ value, locale: i18n.locale }))
    return { problems: [t`Few UATs have a value for this series: ${count} of ${total}.`], notes: [] }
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
  placeName,
}: {
  readonly warnings: readonly MapSeriesWarning[]
  readonly seriesLabel: (seriesId: string) => string | undefined
  readonly placeName: (sirutaCode: string) => string | undefined
}): MapWarningLines {
  const placesByProblem = new Map<string, { readonly warning: MapSeriesWarning; readonly codes: Set<string> }>()
  for (const warning of warnings) {
    // A filter rule's own line („Rule 1 is invalid: …”) repeats what the check behind it found.
    if (warning.details?.ruleId !== undefined && warning.type !== 'value_filter_invalid_rule') continue
    const key = [warning.type, warning.seriesId, warning.sirutaCode ? '' : warning.message].join('::')
    const entry = placesByProblem.get(key) ?? { warning, codes: new Set<string>() }
    if (warning.sirutaCode) entry.codes.add(warning.sirutaCode)
    placesByProblem.set(key, entry)
  }

  const problems = new Map<string, MapWarningLine>()
  const notes = new Map<string, MapWarningLine>()
  for (const { warning, codes } of placesByProblem.values()) {
    const names = [...codes].map(placeName).filter((name): name is string => Boolean(name))
    const texts = textsOf(warning, names.length > 0 ? placesText(names, names.length === codes.size) : '')
    const title = sectionOf(warning) ?? ((warning.seriesId && seriesLabel(warning.seriesId)) || t`Data series`)
    for (const text of texts.problems) if (text) problems.set(`${title}::${text}`, { title, text })
    for (const text of texts.notes) notes.set(`${title}::${text}`, { title, text })
  }
  return { problems: [...problems.values()], notes: [...notes.values()] }
}
