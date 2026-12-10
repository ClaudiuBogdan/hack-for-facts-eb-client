import { useEffect, useRef } from 'react'
import { Link } from '@tanstack/react-router'
import { cn } from '@/lib/utils'
import { PARLIAMENT_EXACT_PATH_ACTIVE } from '../lib/parliament-bar'
import { parliamentSiteKeys } from '../lib/parliament-list-address'
import type { ParliamentListPath } from '../lib/parliament-sections'

export type ParliamentTab =
  | 'hub'
  | 'voturi'
  | 'stenograme'
  | 'grupuri'
  | 'proiecte'
  | 'comisii'
  | 'agenda'

/**
 * The old shell's tab row, kept on the pages that still wear the shell (an agenda day, a sitting, a speech, a
 * stenogram's 404) until they are redesigned. Each entry links to the section's own address (9 Dec 2026).
 */
type TabEntry = {
  readonly id: ParliamentTab
  readonly label: string
  readonly to: '/parlament' | ParliamentListPath
}

const TABS: ReadonlyArray<TabEntry> = [
  { id: 'hub', to: '/parlament', label: 'Prezentare' },
  { id: 'voturi', to: '/parlament/voturi', label: 'Voturi' },
  { id: 'stenograme', to: '/parlament/stenograme', label: 'Stenograme' },
  { id: 'proiecte', to: '/parlament/proiecte', label: 'Proiecte' },
  { id: 'grupuri', to: '/parlament/grupuri', label: 'Parlamentari' },
  // Committees had NO entry here at all: /parlament/comisii was reachable only
  // from a link on another page, so a browse surface over 499 bodies was
  // effectively unlisted.
  { id: 'comisii', to: '/parlament/comisii', label: 'Comisii' },
  // The orders of business have been in prod since June with no way to reach
  // them: 1,296 agendas over 2,110 sittings, and no route, no tab, no link.
  { id: 'agenda', to: '/parlament/agenda', label: 'Ordinea de zi' },
]

type Props = {
  readonly activeTab: ParliamentTab
}

/**
 * Section navigation of the old shell: links to the sections' own addresses. Each keeps the language and nothing else.
 * Prezentare (`/parlament`) is current only on its own path: the router's prefix match would mark it on every page
 * under it.
 */
export function ParliamentTabNav({ activeTab }: Props) {
  const activeRef = useRef<HTMLAnchorElement>(null)

  // Bring the ACTIVE tab into view on mount. The row scrolls horizontally, and
  // with six tabs the later ones sit off-screen on a phone — landing on
  // /parlament/comisii showed a nav whose visible tabs were all inactive, so
  // the page appeared to belong to no section at all. `nearest` leaves the
  // desktop case, where everything already fits, untouched.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
  }, [activeTab])

  return (
    <nav
      className="flex min-w-0 items-end gap-1 overflow-x-auto hide-scrollbar"
      aria-label="Secțiuni Parlament"
    >
      {TABS.map((tab) => {
        const isActive = tab.id === activeTab
        return (
          <Link
            key={tab.id}
            ref={isActive ? activeRef : undefined}
            to={tab.to}
            search={parliamentSiteKeys as never}
            activeOptions={tab.to === '/parlament' ? PARLIAMENT_EXACT_PATH_ACTIVE : undefined}
            className={cn(
              'relative whitespace-nowrap px-4 py-3 text-base transition-colors sm:px-5',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus',
              isActive
                ? 'font-bold text-parliament-fg'
                : 'font-normal text-parliament-frame-muted hover:text-parliament-fg',
            )}
          >
            {tab.label}
            <span
              className={cn(
                'absolute bottom-0 left-0 right-0 h-[3px] bg-parliament-fg transition-opacity',
                isActive ? 'opacity-100' : 'opacity-0',
              )}
              aria-hidden
            />
          </Link>
        )
      })}
    </nav>
  )
}
