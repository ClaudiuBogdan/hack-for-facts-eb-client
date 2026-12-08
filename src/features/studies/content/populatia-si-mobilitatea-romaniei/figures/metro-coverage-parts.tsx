import { useLingui } from '@lingui/react/macro'
import { formatStudyPercent } from '../../../lib/study-format'
import type { StudyLocale } from '../../../registry/study-types'
import { localized } from '../../../registry/study-types'
import { STUDY_PLACE_ROLE } from '../../../components/study-theme'
import { METRO_COVERAGE_LEGEND, METRO_COVERAGE_ROWS, type MetroCoverageRow } from './metro-coverage-data'

/** The part of the territory a reader chose to read alone; null is the municipalities and their surroundings together. */
export type MetroCoverageFocus = 'cores' | 'surroundings' | null

/**
 * The one skeleton both views of the figure are made of. The interactive view
 * takes the static view's place in the same box, so a class that changes a
 * height lives here and nowhere else: the key row (plain entries in the static
 * view, the same entries as buttons in the interactive one), the four rows and
 * the scale.
 */
const LAYOUT = {
  root: 'flex h-full flex-col justify-center gap-6',
  key: 'flex flex-wrap gap-x-2 gap-y-1.5 text-xs',
  keyItem: 'flex min-h-9 items-center gap-2 rounded-md border px-2.5 text-left',
  keyButton:
    'cursor-pointer border-border transition-colors hover:border-foreground/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden aria-pressed:border-foreground aria-pressed:bg-muted',
  swatch: 'size-3 shrink-0 rounded-xs',
  rows: 'flex flex-col gap-5',
  row: 'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-2',
  measure: 'text-sm leading-5 font-medium',
  reference: 'font-normal text-muted-foreground',
  value: 'text-lg leading-5 font-semibold tabular-nums',
  track: 'relative col-span-2 h-7 overflow-hidden rounded-xs',
  segment: 'absolute inset-y-0 transition-opacity duration-200',
  coreLabel: 'flex items-center border-r border-background px-2 text-xs font-medium tabular-nums',
  scale: 'relative h-4 text-xs text-muted-foreground tabular-nums',
} as const

/** The scale's stops and where each label sits: the ends flush with the bar, the rest centred on their mark. */
const SCALE_STOPS = [
  { stop: 0, position: 'left-0' },
  { stop: 25, position: 'left-1/4 -translate-x-1/2' },
  { stop: 50, position: 'left-1/2 -translate-x-1/2' },
  { stop: 75, position: 'left-3/4 -translate-x-1/2' },
  { stop: 100, position: 'right-0' },
] as const

function Swatch({ role }: { readonly role: keyof typeof STUDY_PLACE_ROLE }) {
  return <span className={`${LAYOUT.swatch} ${STUDY_PLACE_ROLE[role].fill}`} aria-hidden="true" />
}

/**
 * The key. Without `onToggle` it is a plain key, hidden from assistive
 * technology because every row already names its parts in text. With it, the
 * two parts of the territory are toggle buttons: press one to read it alone,
 * press it again to return to the two together.
 */
function MetroCoverageKey({
  locale,
  focus,
  onToggle,
}: {
  readonly locale: StudyLocale
  readonly focus: MetroCoverageFocus
  readonly onToggle?: (part: Exclude<MetroCoverageFocus, null>) => void
}) {
  const { t } = useLingui()
  const cores = localized(METRO_COVERAGE_LEGEND.cores, locale)
  const surroundings = localized(METRO_COVERAGE_LEGEND.surroundings, locale)
  const rest = (
    <span className={`${LAYOUT.keyItem} border-transparent`}>
      <Swatch role="rest" />
      {localized(METRO_COVERAGE_LEGEND.rest, locale)}
    </span>
  )
  if (!onToggle) {
    return (
      <div className={LAYOUT.key} aria-hidden="true">
        <span className={`${LAYOUT.keyItem} border-transparent`}>
          <Swatch role="core" />
          {cores}
        </span>
        <span className={`${LAYOUT.keyItem} border-transparent`}>
          <Swatch role="surroundings" />
          {surroundings}
        </span>
        {rest}
      </div>
    )
  }
  return (
    <div role="group" aria-label={t`Evidențiază o parte a teritoriului`} className={LAYOUT.key}>
      <button type="button" aria-pressed={focus === 'cores'} onClick={() => onToggle('cores')} className={`${LAYOUT.keyItem} ${LAYOUT.keyButton}`}>
        <Swatch role="core" />
        {cores}
      </button>
      <button type="button" aria-pressed={focus === 'surroundings'} onClick={() => onToggle('surroundings')} className={`${LAYOUT.keyItem} ${LAYOUT.keyButton}`}>
        <Swatch role="surroundings" />
        {surroundings}
      </button>
      {rest}
    </div>
  )
}

function valueFor(row: MetroCoverageRow, focus: MetroCoverageFocus): number {
  if (focus === 'cores') return row.cores
  if (focus === 'surroundings') return row.surroundings
  return row.total
}

/**
 * The figure's drawing: the key, one bar per measure on a 0–100% scale (the
 * whole bar is the whole country) and the scale. The municipalities' share is
 * written on their segment; the number at the end of each row's label is the
 * share of whatever the reader is looking at.
 */
export function MetroCoverageChart({
  locale,
  focus,
  onToggle,
}: {
  readonly locale: StudyLocale
  readonly focus: MetroCoverageFocus
  readonly onToggle?: (part: Exclude<MetroCoverageFocus, null>) => void
}) {
  const coresOpacity = focus === 'surroundings' ? 'opacity-25' : 'opacity-100'
  const surroundingsOpacity = focus === 'cores' ? 'opacity-25' : 'opacity-100'
  return (
    <div className={LAYOUT.root}>
      <MetroCoverageKey locale={locale} focus={focus} onToggle={onToggle} />
      <ol className={LAYOUT.rows}>
        {METRO_COVERAGE_ROWS.map((row) => (
          <li key={row.key} className={LAYOUT.row}>
            <span className={LAYOUT.measure}>
              {localized(row.measure, locale)} <span className={LAYOUT.reference}>· {localized(row.reference, locale)}</span>
            </span>
            <span className={LAYOUT.value}>{formatStudyPercent(valueFor(row, focus), locale)}</span>
            <span className="sr-only">
              {localized(METRO_COVERAGE_LEGEND.cores, locale)}: {formatStudyPercent(row.cores, locale)}
            </span>
            <div className={`${LAYOUT.track} ${STUDY_PLACE_ROLE.rest.fill}`} aria-hidden="true">
              <div
                className={`${LAYOUT.segment} ${STUDY_PLACE_ROLE.surroundings.fill} ${surroundingsOpacity}`}
                style={{ left: `${row.cores}%`, width: `${row.surroundings}%` }}
              />
              <div
                className={`${LAYOUT.segment} left-0 ${LAYOUT.coreLabel} ${STUDY_PLACE_ROLE.core.fill} ${STUDY_PLACE_ROLE.core.on} ${coresOpacity}`}
                style={{ width: `${row.cores}%` }}
              >
                {formatStudyPercent(row.cores, locale)}
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className={LAYOUT.scale} aria-hidden="true">
        {SCALE_STOPS.map(({ stop, position }) => (
          <span key={stop} className={`absolute top-0 ${position}`}>
            {stop}%
          </span>
        ))}
      </div>
    </div>
  )
}
