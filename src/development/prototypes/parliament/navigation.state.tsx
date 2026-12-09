import type { MouseEvent, ReactNode } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarDays, Landmark, MessageSquareText, ScrollText, UsersRound, Vote, type LucideIcon } from 'lucide-react'

/**
 * The prototype's own state, kept in the address so a view can be shared: the look, the screen, the section
 * and (for the record screen) the vote. The navigation model is the harness's variant (`?v=a|b|c`).
 */

export type NavModel = 'a' | 'b' | 'c'
export type NavLook = 'hub' | 'skin'
export type NavScreen = 'principal' | 'sectiune' | 'vot'
export type SectionId = 'voturi' | 'stenograme' | 'proiecte' | 'grupuri' | 'comisii' | 'agenda'

export type NavSection = {
  readonly id: SectionId
  /** The name in the bar today. */
  readonly label: string
  /** The list's title today (an `h2` under the main page's `h1`), word for word; here it is the page's `h1`. */
  readonly title: string
  /** The list's description today, word for word. */
  readonly description: string
  readonly icon: LucideIcon
  /** The address the section would have (owner, 8 Dec 2026: one address per section). */
  readonly address: string
  /** The address it has today. */
  readonly today: string
}

/** Today's names, in today's order; renaming or reordering them is a separate decision. */
export const SECTIONS: readonly NavSection[] = [
  {
    id: 'voturi',
    label: 'Voturi',
    title: 'Voturile din Parlament',
    description: 'Divizările din Camera Deputaților, Senat și ședințele comune, într-o singură listă — de la cea mai recentă.',
    icon: Vote,
    address: '/parlament/voturi',
    today: '/parlament?tab=voturi',
  },
  {
    id: 'stenograme',
    label: 'Stenograme',
    title: 'Stenogramele Parlamentului',
    description: 'Transcrierile oficiale ale dezbaterilor din plen — ședință cu ședință, sau intervenție cu intervenție.',
    icon: MessageSquareText,
    address: '/parlament/stenograme',
    today: '/parlament/stenograme',
  },
  {
    id: 'proiecte',
    label: 'Proiecte',
    title: 'Proiecte de lege',
    description: 'Proiectele și propunerile legislative din Parlament, cu etapa la care au ajuns — caută după titlu sau după număr.',
    icon: ScrollText,
    address: '/parlament/proiecte',
    today: '/parlament?tab=proiecte',
  },
  {
    id: 'grupuri',
    label: 'Grupuri',
    title: 'Parlamentari',
    description: 'Deputații și senatorii, cu grupul din care fac parte și județul pe care îl reprezintă.',
    icon: UsersRound,
    address: '/parlament/grupuri',
    today: '/parlament?tab=grupuri',
  },
  {
    id: 'comisii',
    label: 'Comisii',
    title: 'Comisii parlamentare',
    description: 'Comisiile permanente, speciale și comune ale celor două Camere — componență, conducere și proiectele repartizate.',
    icon: Landmark,
    address: '/parlament/comisii',
    today: '/parlament/comisii',
  },
  {
    id: 'agenda',
    label: 'Ordinea de zi',
    title: 'Ordinea de zi',
    description: 'Ce și-a propus plenul Camerei Deputaților să ia în discuție, ședință cu ședință, din 2001 până azi.',
    icon: CalendarDays,
    address: '/parlament/agenda',
    today: '/parlament/agenda',
  },
]

export function sectionById(id: SectionId): NavSection {
  return SECTIONS.find((section) => section.id === id) ?? SECTIONS[0]
}

export type NavState = {
  readonly look: NavLook
  readonly screen: NavScreen
  readonly section: NavSection
  /** `<chamber>~<voteId>` of the vote on the record screen, when a row was clicked. */
  readonly vote: string | undefined
}

const SECTION_IDS = new Set<string>(SECTIONS.map((section) => section.id))

/** Reads the prototype's keys; anything unreadable falls back to the default view. */
export function useNavState(): NavState {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const look: NavLook = search.aspect === 'skin' ? 'skin' : 'hub'
  const screen: NavScreen = search.ecran === 'sectiune' || search.ecran === 'vot' ? search.ecran : 'principal'
  const sectionId = typeof search.sectiune === 'string' && SECTION_IDS.has(search.sectiune) ? (search.sectiune as SectionId) : 'voturi'
  const vote = typeof search.vot === 'string' && search.vot.includes('~') ? search.vot : undefined
  return { look, screen, section: sectionById(sectionId), vote }
}

export type NavTarget =
  | { readonly screen: 'principal' }
  | { readonly screen: 'sectiune'; readonly section: SectionId }
  | { readonly screen: 'vot'; readonly vote?: string }

function patchFor(target: NavTarget): Record<string, string | undefined> {
  if (target.screen === 'principal') return { ecran: undefined, sectiune: undefined, vot: undefined }
  if (target.screen === 'sectiune') return { ecran: 'sectiune', sectiune: target.section, vot: undefined }
  return { ecran: 'vot', sectiune: 'voturi', vot: target.vote }
}

/** The address a target would have on the real site, for the prototype's own caption. */
export function realAddress(state: NavState): string {
  if (state.screen === 'principal') return '/parlament'
  if (state.screen === 'sectiune') return state.section.address
  // A vote page keeps today's address. Without a clicked row the screen shows the Chamber's latest vote.
  const vote = parseVoteKey(state.vote)
  return vote ? `/parlament/voturi/${vote.chamber}/${vote.voteId}` : '/parlament/voturi/camera/<ultimul vot>'
}

const ACTIVE_WHEN_SAME_SCREEN = { exact: true, includeSearch: true } as const

/**
 * A link that moves inside the prototype: it changes the screen and keeps the model and the look. Like a real
 * link between pages, it adds a history entry and returns the page to the top.
 */
export function ProtoLink({
  to,
  className,
  children,
  ariaCurrent,
  onNavigate,
  keepScroll = false,
}: {
  readonly to: NavTarget
  readonly className?: string
  readonly children: ReactNode
  readonly ariaCurrent?: 'page'
  readonly onNavigate?: () => void
  /** Leave the page where it is scrolled (a tab change under a head of constant height). */
  readonly keepScroll?: boolean
}) {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  return (
    <Link
      to="."
      search={{ ...search, ...patchFor(to) } as never}
      hash=""
      resetScroll={!keepScroll}
      // The router marks a link current when its search is PART of the address's, which every link back to the main
      // page is; `exact` asks for the whole search to match, so only the screen being shown is marked.
      activeOptions={ACTIVE_WHEN_SAME_SCREEN}
      className={className}
      aria-current={ariaCurrent}
      onClick={onNavigate}
    >
      {children}
    </Link>
  )
}

/** A link that changes one of the prototype's own keys (look, model) and stays on the same screen. */
export function ProtoSwitch({ patch, active, children }: { readonly patch: Record<string, string | undefined>; readonly active: boolean; readonly children: ReactNode }) {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  return (
    <Link
      to="."
      search={{ ...search, ...patch } as never}
      hash=""
      resetScroll={false}
      activeOptions={ACTIVE_WHEN_SAME_SCREEN}
      aria-pressed={active}
      className={
        active
          ? 'inline-flex min-h-8 items-center rounded-md bg-foreground px-2.5 text-xs font-semibold text-background'
          : 'inline-flex min-h-8 items-center rounded-md border px-2.5 text-xs font-medium text-foreground hover:bg-muted'
      }
    >
      {children}
    </Link>
  )
}

/**
 * Wraps parts of the real pages whose links lead to the real `/parlament…` addresses (a vote card, a resource
 * card): a click on any link inside goes to `to` in the prototype instead, so the reader stays in the model being
 * tried. Keyboard activation of a link fires a click too, so it is covered.
 */
export function Reroute({
  to,
  className,
  children,
}: {
  /** Where a click goes; a function chooses by the clicked link's own address (a breadcrumb has several). */
  readonly to: NavTarget | ((href: string) => NavTarget)
  readonly className?: string
  readonly children: ReactNode
}) {
  const navigate = useNavigate()
  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null
    if (!link) return
    event.preventDefault()
    event.stopPropagation()
    const target = typeof to === 'function' ? to(link.getAttribute('href') ?? '') : to
    void navigate({ to: '.', search: ((previous: Record<string, unknown>) => ({ ...previous, ...patchFor(target) })) as never, hash: '' })
  }
  return (
    <div className={className} onClickCapture={onClickCapture}>
      {children}
    </div>
  )
}

/** `<chamber>~<voteId>`: letters on both sides of `~`, so the router never reads it as a number. */
export function voteKey(chamber: string, voteId: string): string {
  return `${chamber}~${voteId}`
}

export function parseVoteKey(key: string | undefined): { readonly chamber: 'camera' | 'senat'; readonly voteId: string } | undefined {
  if (!key) return undefined
  const at = key.indexOf('~')
  const chamber = key.slice(0, at)
  const voteId = key.slice(at + 1)
  if ((chamber !== 'camera' && chamber !== 'senat') || !voteId) return undefined
  return { chamber, voteId }
}
