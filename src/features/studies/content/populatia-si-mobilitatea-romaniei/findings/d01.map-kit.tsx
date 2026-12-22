import { cssColor, MAP_INKS, GRID, LINE_WIDTH, peopleRadius, type MapState } from './map-style'
import { D01_WORDS, PLACE_GROUPS, count, percent, type GroupKey } from './d01.data'
import { FRAME_LANDMARKS, FRAME_OUTLINE } from './d01.morph.frame'

/** The country's outline as vector, over the canvas: drawn by the server, crisp at any size, themed by CSS. */
export function MapOutline() {
  return (
    <svg viewBox={`0 0 ${GRID.width} ${GRID.height}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
      <path d={FRAME_OUTLINE} fill="none" stroke={cssColor(MAP_INKS.outline)} strokeWidth={LINE_WIDTH.outline} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

/** The capital's name sits under its circle, clear of Constanța's on a phone. */
const BELOW = new Set(['București'])

function percentOf(value: number, whole: number): string {
  return `${((value / whole) * 100).toFixed(2)}%`
}

/** City names beside the largest circles; shown only while circles are sized by residents. */
export function Landmarks({ visible }: { readonly visible: boolean }) {
  return (
    <div className={`pointer-events-none absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none ${visible ? 'opacity-100 delay-700' : 'opacity-0'}`} aria-hidden="true">
      {FRAME_LANDMARKS.map(({ name, x, y, residents }) => {
        const r = peopleRadius(residents)
        const below = BELOW.has(name)
        const toLeft = x > GRID.width * 0.72
        const top = percentOf(below ? y + r : y, GRID.height)
        const style = below
          ? { left: percentOf(x, GRID.width), top }
          : toLeft
            ? { right: percentOf(GRID.width - x + r, GRID.width), top }
            : { left: percentOf(x + r, GRID.width), top }
        return (
          <span
            key={name}
            style={style}
            className={`absolute ${below ? '-translate-x-1/2 translate-y-0.5' : '-translate-y-1/2'} rounded-sm bg-background/85 px-1 text-xs leading-4 font-medium whitespace-nowrap text-foreground`}
          >
            {name}
          </span>
        )
      })}
    </div>
  )
}

/**
 * The three groups with their share under the current measure. Each row is a
 * button: choosing it leaves only that group on the map; again shows all.
 */
export function GroupPicker({ state, focus, onFocus }: {
  readonly state: MapState
  readonly focus: GroupKey | null
  readonly onFocus: (key: GroupKey | null) => void
}) {
  const measure = state === 'places' ? 'units' : 'residents'
  return (
    <div className="mt-4">
      <ul className="flex flex-col">
        {PLACE_GROUPS.map((group) => {
          const pressed = focus === group.key
          return (
            <li key={group.key}>
              <button
                type="button"
                aria-pressed={pressed}
                onClick={() => onFocus(pressed ? null : group.key)}
                className={`grid w-full grid-cols-[auto_4.5rem_minmax(0,1fr)] items-baseline gap-x-2.5 rounded-sm px-2 py-1.5 text-left text-sm leading-5 transition-[opacity,background-color] duration-200 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none ${focus !== null && !pressed ? 'opacity-45' : ''} ${pressed ? 'bg-muted' : ''}`}
              >
                <span className="size-3 translate-y-0.5 rounded-full" style={{ backgroundColor: cssColor(MAP_INKS.groups[group.key]) }} aria-hidden="true" />
                <span className="font-semibold tabular-nums">{percent(group[measure])}</span>
                <span className="text-muted-foreground">{D01_WORDS.short[group.key](count(group.units))}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 px-2 text-xs leading-5 text-muted-foreground">{D01_WORDS.pickHint}</p>
    </div>
  )
}
