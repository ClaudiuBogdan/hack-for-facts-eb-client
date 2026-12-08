import type { MouseEvent, ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { cn } from '@/lib/utils'

/**
 * The prototype's stand-in for the router. One prototype page plays four routes, so the path is a search value here:
 *
 * | `s=`             | real address                                   |
 * |------------------|------------------------------------------------|
 * | `maps`           | `/maps/editor` (the hub, Hărți)                |
 * | `series`         | `/maps/datasets` (the hub, Serii de date)      |
 * | `series-new`     | `/maps/datasets/new?draftId=…`                 |
 * | `series-edit`    | `/maps/datasets/$datasetId`                    |
 * | `map`            | `/maps/editor/$mapId` (its head only)          |
 * | `map-missing`    | `/maps/editor/<unknown>`                       |
 * | `series-missing` | `/maps/datasets/<unknown>`                     |
 *
 * Every other key is the page's own search, as it would be on the real route (`scope`, `q`, `sort`, `filled`, …), plus
 * the prototype's demo keys (`state`, `chrome`, `dirty`, `invalid`, `leave`).
 */

export const PROTOTYPE_ID = 'maps-pages/pages'

export type Screen = 'maps' | 'series' | 'series-new' | 'series-edit' | 'map' | 'map-missing' | 'series-missing'
export type DemoState = 'normal' | 'empty' | 'loading' | 'error' | 'many'

export type ProtoSearch = Readonly<Record<string, unknown>>

const SCREENS: readonly Screen[] = ['maps', 'series', 'series-new', 'series-edit', 'map', 'map-missing', 'series-missing']
const STATES: readonly DemoState[] = ['normal', 'empty', 'loading', 'error', 'many']

// The router JSON-parses search values: `filled=1` arrives as a number, `filled=true` as a boolean.
export const isOn = (value: unknown) => value === 1 || value === true || value === '1' || value === 'true'
export const isOff = (value: unknown) => value === 0 || value === false || value === '0' || value === 'false'
export const text = (value: unknown) => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '')

export function useProtoSearch() {
  const search = useSearch({ strict: false }) as ProtoSearch
  const screen = SCREENS.includes(search.s as Screen) ? (search.s as Screen) : 'maps'
  const state = STATES.includes(search.state as DemoState) ? (search.state as DemoState) : 'normal'
  return { search, screen, state }
}

/** The keys that survive a move to another screen: the variant, the demo state, the frame and the language (R13-I9). */
function carried(previous: ProtoSearch): Record<string, unknown> {
  return { v: previous.v, state: previous.state, chrome: previous.chrome, telefon: previous.telefon, cadru: previous.cadru, lang: previous.lang }
}

export type Go = (screen: Screen, params?: Readonly<Record<string, unknown>>, options?: { readonly replace?: boolean }) => void

/** Moves to a screen; `params` are that screen's own search keys. */
export function useGo(): Go {
  const navigate = useNavigate()
  return (screen, params, options) =>
    void navigate({
      to: '/development/$',
      params: { _splat: PROTOTYPE_ID },
      search: ((previous: ProtoSearch) => ({ ...carried(previous), s: screen, ...params })) as never,
      replace: options?.replace,
      resetScroll: !options?.replace,
    })
}

/** Changes the current screen's own search keys (filters, sort, tab), in place. */
export function usePatchSearch() {
  const navigate = useNavigate()
  return (patch: Readonly<Record<string, unknown>>) =>
    void navigate({
      to: '/development/$',
      params: { _splat: PROTOTYPE_ID },
      search: ((previous: ProtoSearch) => ({ ...previous, ...patch })) as never,
      replace: true,
      resetScroll: false,
    })
}

/** A real link to a screen: middle-click and "open in a new tab" work, as they will on the real routes. */
export function ScreenLink({
  screen,
  params,
  className,
  children,
  ...rest
}: Readonly<{
  screen: Screen
  params?: Readonly<Record<string, unknown>>
  className?: string
  children: ReactNode
  'aria-label'?: string
  'aria-current'?: 'page'
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
}>) {
  return (
    <Link
      to="/development/$"
      params={{ _splat: PROTOTYPE_ID }}
      search={((previous: ProtoSearch) => ({ ...carried(previous), s: screen, ...params })) as never}
      className={className}
      {...rest}
    >
      {children}
    </Link>
  )
}

// ---------------------------------------------------------------------------------------------------------------------
// The dev-only switch

const SCREEN_LINKS: ReadonlyArray<readonly [string, Screen, Readonly<Record<string, unknown>>?]> = [
  ['Hărți', 'maps'],
  ['Serii de date', 'series'],
  ['Serie nouă', 'series-new', { draftId: 'd-new' }],
  ['Ciornă cu valori', 'series-new', { draftId: 'd-somaj' }],
  ['Serie salvată', 'series-edit', { id: 's-asistenta' }],
  ['Serie din hartă', 'series-edit', { id: 's-biblioteci', from: 'm-metro' }],
  ['Editor hartă', 'map', { id: 'm-metro' }],
  ['404 hartă', 'map-missing', { id: 'nu-exista' }],
  ['404 serie', 'series-missing', { id: 'nu-exista' }],
]

function Chip({ active, children, onClick }: Readonly<{ active?: boolean; children: ReactNode; onClick?: () => void }>) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn('rounded border px-2 py-0.5 whitespace-nowrap', active ? 'bg-foreground text-background' : 'hover:bg-muted')}
    >
      {children}
    </button>
  )
}

/** Moves between the screens and the states; `chrome=0` hides it (for the screenshots). */
export function SwitchBar({ onReset }: Readonly<{ onReset: () => void }>) {
  const { search, screen, state } = useProtoSearch()
  const go = useGo()
  const patch = usePatchSearch()
  if (isOff(search.chrome)) return null
  const phone = isOn(search.telefon)
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 border-b bg-muted/30 px-3 py-1.5 text-xs" data-proto-switch="">
      <span className="text-muted-foreground">Ecran</span>
      {SCREEN_LINKS.map(([label, target, params]) => (
        <Chip
          key={label}
          active={screen === target && (params === undefined || Object.entries(params).every(([key, value]) => search[key] === value))}
          onClick={() => go(target, params)}
        >
          {label}
        </Chip>
      ))}
      <span className="ml-2 text-muted-foreground">Stare</span>
      {STATES.map((key) => (
        <Chip key={key} active={state === key} onClick={() => patch({ state: key === 'normal' ? undefined : key })}>
          {{ normal: 'normal', empty: 'gol', loading: 'încărcare', error: 'eroare', many: 'multe rânduri' }[key]}
        </Chip>
      ))}
      <span className="ml-2 text-muted-foreground">Cadru</span>
      <Chip active={phone} onClick={() => patch({ telefon: phone ? undefined : 1 })}>
        telefon 360
      </Chip>
      <Chip onClick={onReset}>reia datele</Chip>
    </div>
  )
}
