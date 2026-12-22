import { count, percent, PLACE_GROUPS, type GroupKey, type PlaceGroup } from './d01.data'
import { cssColor, MAP_INKS } from './map-style'

const groupLabel = {
  top: (units: string) => `Cele mai populate ${units} orașe și comune`,
  middle: (units: string) => `Alte ${units} cu cel puțin 5.000 de locuitori`,
  small: (units: string) => `${units} cu mai puțin de 5.000 de locuitori`,
}

/** Both measures stay on a common 0–100% scale even when the map changes. */
function Share({ group, measure }: { readonly group: PlaceGroup; readonly measure: 'units' | 'residents' }) {
  const claim = group[measure]
  if (!claim.denominator || claim.numerator === undefined) throw new Error(`Missing counts for ${claim.id}`)
  return (
    <span className="grid grid-cols-[4.75rem_1fr_4.25rem] items-center gap-2 text-sm leading-6">
      <span className="text-muted-foreground">{measure === 'units' ? 'Unități' : 'Populație'}</span>
      <span aria-hidden="true" className="h-2.5 bg-foreground/5">
        <span className="block h-full" style={{ width: `${(claim.numerator / claim.denominator) * 100}%`, backgroundColor: cssColor(MAP_INKS.groups[group.key]) }} />
      </span>
      <span className="text-right font-semibold tabular-nums">{percent(claim)}</span>
    </span>
  )
}

export function GroupComparison({ focus, onFocus }: {
  readonly focus: GroupKey | null
  readonly onFocus: (value: GroupKey | null) => void
}) {
  return (
    <div>
      <p className="px-2 text-xs leading-5 text-muted-foreground @4xl/figure:text-center">Alege o grupă pentru a o evidenția pe hartă.</p>
      <ul className="mt-1 divide-y @4xl/figure:mt-3 @4xl/figure:grid @4xl/figure:grid-cols-3 @4xl/figure:divide-x @4xl/figure:divide-y-0">
        {PLACE_GROUPS.map((group) => {
          const selected = focus === group.key
          return (
            <li key={group.key}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onFocus(selected ? null : group.key)}
                className="h-full w-full cursor-pointer rounded-md px-2 py-4 text-left transition-colors hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden aria-pressed:bg-muted @4xl/figure:px-4 @4xl/figure:py-2"
              >
                <span className="mb-2 flex items-baseline gap-2 text-sm leading-5 font-semibold @4xl/figure:min-h-10 @4xl/figure:text-balance @4xl/figure:text-base">
                  <span className="size-2.5 shrink-0 rounded-full" aria-hidden="true" style={{ backgroundColor: cssColor(MAP_INKS.groups[group.key]) }} />
                  {groupLabel[group.key](count(group.units))}
                </span>
                <Share group={group} measure="units" />
                <Share group={group} measure="residents" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
