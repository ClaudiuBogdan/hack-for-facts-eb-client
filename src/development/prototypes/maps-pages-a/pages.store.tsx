import { createContext, use, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import {
  manyMaps,
  manySeries,
  NOW_ISO,
  SEED_DRAFTS,
  SEED_MAPS,
  SEED_PUBLIC_SERIES,
  SEED_SERIES,
  type LocalDraft,
  type MapItem,
  type SeriesItem,
} from './pages.data'

/**
 * The prototype's state and its address. Everything a reader could share is in the search (screen, list, filters);
 * the account's content is page state seeded from `pages.data.ts`, so deletes, copies and saves work until a reload.
 */

export const SCREENS = ['harti', 'serii', 'serie-noua', 'serie', 'editor', 'harta-lipsa', 'serie-lipsa'] as const
export type Screen = (typeof SCREENS)[number]
export const STATES = ['ok', 'gol', 'incarcare', 'eroare', 'multe'] as const
export type DataState = (typeof STATES)[number]

export interface ProtoSearch {
  readonly screen?: Screen
  readonly stare?: DataState
  /** The data-series list: mine (default) or the public ones (R13-I16: in the address). */
  readonly lista?: 'publice'
  /** A saved series' id, a local draft's id, or a map's id. */
  readonly id?: string
  /** "Doar completate": `1` on, `0` off; absent = the page's default. */
  readonly completate?: string
  readonly q?: string
  readonly judet?: string
  readonly vedere?: 'harta'
  /** The series was opened from this map: its way back leads there (R13-C1). */
  readonly din?: string
  /** A dialog or menu open on load, for screenshots and deep links. */
  readonly deschis?: string
  readonly telefon?: string
}

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : typeof value === 'number' ? String(value) : undefined

export function readSearch(raw: Readonly<Record<string, unknown>>): ProtoSearch {
  const screen = asString(raw.screen)
  const stare = asString(raw.stare)
  return {
    screen: SCREENS.find((item) => item === screen),
    stare: STATES.find((item) => item === stare),
    lista: raw.lista === 'publice' ? 'publice' : undefined,
    id: asString(raw.id),
    completate: asString(raw.completate),
    q: asString(raw.q),
    judet: asString(raw.judet),
    vedere: raw.vedere === 'harta' ? 'harta' : undefined,
    din: asString(raw.din),
    deschis: asString(raw.deschis),
    telefon: asString(raw.telefon),
  }
}

export function useProtoSearch(): ProtoSearch {
  return readSearch(useSearch({ strict: false }) as Readonly<Record<string, unknown>>)
}

/** Keys that belong to one screen and must not follow the reader to another. */
const SCREEN_KEYS = ['id', 'completate', 'q', 'judet', 'vedere', 'din', 'deschis', 'lista'] as const

/** The search for a move to another screen: the switch's state (`stare`, `telefon`) stays, the screen's keys go. */
export function screenSearch(previous: Readonly<Record<string, unknown>>, next: ProtoSearch): Record<string, unknown> {
  const kept: Record<string, unknown> = { ...previous }
  for (const key of SCREEN_KEYS) delete kept[key]
  return { ...kept, ...next }
}

type Guard = (proceed: () => void) => boolean

interface Store {
  readonly maps: readonly MapItem[]
  readonly series: readonly SeriesItem[]
  readonly drafts: readonly LocalDraft[]
  readonly setMaps: (update: (maps: readonly MapItem[]) => readonly MapItem[]) => void
  readonly setSeries: (update: (series: readonly SeriesItem[]) => readonly SeriesItem[]) => void
  readonly setDrafts: (update: (drafts: readonly LocalDraft[]) => readonly LocalDraft[]) => void
  /** The open editor's leave guard: returns true when it took over (it shows the leave dialog). */
  readonly guardRef: { current: Guard | null }
}

const StoreContext = createContext<Store | null>(null)

export function ProtoStoreProvider({ many, children }: Readonly<{ many: boolean; children: ReactNode }>) {
  const [maps, setMapsState] = useState<readonly MapItem[]>(() => (many ? [...SEED_MAPS, ...manyMaps()] : SEED_MAPS))
  const [series, setSeriesState] = useState<readonly SeriesItem[]>(() =>
    many ? [...SEED_SERIES, ...manySeries(), ...SEED_PUBLIC_SERIES] : [...SEED_SERIES, ...SEED_PUBLIC_SERIES],
  )
  const [drafts, setDraftsState] = useState<readonly LocalDraft[]>(SEED_DRAFTS)
  const guardRef = useRef<Guard | null>(null)
  const store: Store = {
    maps,
    series,
    drafts,
    setMaps: (update) => setMapsState((current) => update(current)),
    setSeries: (update) => setSeriesState((current) => update(current)),
    setDrafts: (update) => setDraftsState((current) => update(current)),
    guardRef,
  }
  return <StoreContext value={store}>{children}</StoreContext>
}

export function useStore(): Store {
  const store = use(StoreContext)
  if (!store) throw new Error('maps-pages-a: the store is missing')
  return store
}

const PROTOTYPE_PATH = 'maps-pages-a/pages'

/** Move to another screen of the prototype, through the open editor's leave guard. */
export function useGo() {
  const navigate = useNavigate()
  const { guardRef } = useStore()
  return (next: ProtoSearch, { guarded = true, replace = false }: { guarded?: boolean; replace?: boolean } = {}): Promise<void> => {
    const proceed = () =>
      navigate({
        to: '/development/$',
        params: { _splat: PROTOTYPE_PATH },
        search: ((previous: Record<string, unknown>) => screenSearch(previous, next)) as never,
        replace,
      })
    if (guarded && guardRef.current?.(() => void proceed())) return Promise.resolve()
    return proceed()
  }
}

/** Change keys of the current screen's address (filters), keeping the rest. */
export function useSetSearch() {
  const navigate = useNavigate()
  return (patch: Readonly<Record<string, string | undefined>>) =>
    void navigate({
      to: '/development/$',
      params: { _splat: PROTOTYPE_PATH },
      search: ((previous: Record<string, unknown>) => ({ ...previous, ...patch })) as never,
      replace: true,
      resetScroll: false,
    })
}

/** A real link to another screen (open in a new tab works), through the leave guard on a plain click. */
export function ProtoLink({
  to,
  className,
  children,
  ...rest
}: Readonly<{ to: ProtoSearch; className?: string; children: ReactNode; 'aria-label'?: string; 'aria-current'?: 'page' }>) {
  const go = useGo()
  const { guardRef } = useStore()
  return (
    <Link
      to="/development/$"
      params={{ _splat: PROTOTYPE_PATH }}
      search={((previous: Record<string, unknown>) => screenSearch(previous, to)) as never}
      className={className}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
        if (!guardRef.current) return
        event.preventDefault()
        void go(to)
      }}
      {...rest}
    >
      {children}
    </Link>
  )
}

const UNDO_MS = 8000

/**
 * A delete that can be taken back: the item leaves the list at once and an undo notice stays 8 s. In the real page
 * the DELETE is sent when the notice closes, so "Anulează" never needs a restore endpoint.
 */
export function removeWithUndo<T extends { readonly id: string }>({
  item,
  set,
  message,
}: {
  item: T
  set: (update: (items: readonly T[]) => readonly T[]) => void
  message: string
}) {
  let index = -1
  set((items) => {
    index = items.findIndex((entry) => entry.id === item.id)
    return items.filter((entry) => entry.id !== item.id)
  })
  toast(message, {
    duration: UNDO_MS,
    action: {
      label: 'Anulează',
      onClick: () =>
        set((items) => {
          if (items.some((entry) => entry.id === item.id)) return items
          const next = [...items]
          next.splice(index < 0 ? 0 : Math.min(index, next.length), 0, item)
          return next
        }),
    },
  })
}

let copyCounter = 0
/** A fresh id for a copy or a new draft (a counter: the prototype has no server). */
export function nextId(prefix: string): string {
  copyCounter += 1
  return `${prefix}-${copyCounter}`
}

export const nowIso = () => NOW_ISO
