import { useEffect, useRef } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import type { MessageDescriptor } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { CalendarDays, Landmark, MessageSquareText, ScrollText, UsersRound, Vote, type LucideIcon } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'
import {
  PARLIAMENT_LIST_SECTIONS,
  PARLIAMENT_MAIN_LABEL,
  parliamentSectionOfPath,
  type ParliamentListSectionId,
  type ParliamentSectionId,
} from '../lib/parliament-sections'

const ICONS: Readonly<Record<ParliamentListSectionId, LucideIcon>> = {
  voturi: Vote,
  stenograme: MessageSquareText,
  proiecte: ScrollText,
  grupuri: UsersRound,
  comisii: Landmark,
  agenda: CalendarDays,
}

type BarEntry = {
  readonly id: ParliamentSectionId
  readonly to: '/parlament' | (typeof PARLIAMENT_LIST_SECTIONS)[number]['path']
  readonly label: MessageDescriptor
  readonly icon?: LucideIcon
}

const PARLIAMENT_BAR_ENTRIES: readonly BarEntry[] = [
  { id: 'principal', to: '/parlament', label: PARLIAMENT_MAIN_LABEL },
  ...PARLIAMENT_LIST_SECTIONS.map((section) => ({ id: section.id, to: section.path, label: section.label, icon: ICONS[section.id] })),
]

/** A bar link keeps only the site's own key, the language: a list's filters or a record's view mean nothing elsewhere. */
const siteKeys = (previous: Record<string, unknown>): Record<string, unknown> => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

/** A link is current by its path alone, whatever the address's filters; `/parlament` is not current on its lists. */
const EXACT_PATH = { exact: true, includeSearch: false } as const

const ITEM_CLASS = 'relative inline-flex h-12 items-center gap-2 px-2.5 text-sm focus-visible:-outline-offset-2'

/**
 * The section the address belongs to. It reads the path alone, so the bar does not re-render on a filter, a page or a
 * sort (a bare `useLocation()` re-rendered the landing's bar on every search change, 100+ ms a click).
 */
function useCurrentSection(): ParliamentSectionId | undefined {
  return useRouterState({ select: (state) => parliamentSectionOfPath(state.location.pathname) })
}

/**
 * Parliament's section bar (owner, 9 Dec 2026): the main page and the six lists, the hubs' pinned bar
 * (`HomeSectionNav`) with links to pages. The current entry says `aria-current="page"` and is underlined. Pinned at the
 * top of the six lists; on the main page it follows the head and pins once scrolled past. On a phone the row scrolls
 * sideways and brings the current entry to its middle; the row alone moves, never the window.
 */
export function ParliamentSectionBar({ className }: { readonly className?: string }) {
  const { i18n } = useLingui()
  const current = useCurrentSection()
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const element = list.current
    const link = element?.querySelector<HTMLElement>('[aria-current="page"]')
    // `scrollIntoView` would scroll the window too.
    if (element && link) element.scrollTo({ left: link.offsetLeft - (element.clientWidth - link.offsetWidth) / 2 })
  }, [current])

  return (
    <nav aria-label={t`Secțiunile Parlamentului`} className={cn('sticky top-0 z-20 border-b bg-background/90 backdrop-blur', className)} data-parliament-bar>
      <RuledFrame className="flex items-center gap-6 py-0">
        <span className="hidden min-w-0 truncate text-sm font-semibold tracking-tight text-foreground md:block md:max-w-72">{t`Parlament`}</span>
        <ol ref={list} className="relative -mx-2.5 flex min-w-0 scroll-smooth overflow-x-auto motion-reduce:scroll-auto md:ml-auto md:mr-0">
          {PARLIAMENT_BAR_ENTRIES.map((entry) => {
            const isCurrent = entry.id === current
            const Icon = entry.icon
            return (
              <li key={entry.id} className="shrink-0">
                <Link
                  to={entry.to}
                  search={siteKeys as never}
                  activeOptions={EXACT_PATH}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={cn(
                    ITEM_CLASS,
                    'transition-colors hover:text-foreground',
                    'after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:bg-primary after:opacity-0 motion-safe:after:transition-opacity',
                    isCurrent ? 'text-foreground after:opacity-100' : 'text-muted-foreground',
                  )}
                >
                  {Icon ? <Icon aria-hidden="true" className="size-4 shrink-0 text-primary" /> : null}
                  {i18n._(entry.label)}
                </Link>
              </li>
            )
          })}
        </ol>
      </RuledFrame>
    </nav>
  )
}
