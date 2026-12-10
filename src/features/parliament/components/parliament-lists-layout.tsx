import type { ReactNode } from 'react'
import { useRouterState } from '@tanstack/react-router'
import { parliamentSectionOfPath } from '../lib/parliament-sections'
import { ParliamentListFramePending } from './parliament-list-frame'
import { ParliamentSectionBar } from './parliament-section-bar'
import { ParliamentToTopButton } from './parliament-to-top-button'

/**
 * The six Parliament lists' page (owner, 9 Dec 2026): the section bar first, pinned, then the list. The lists' layout
 * route draws it, so the bar stays mounted while the reader moves from list to list: only the part under it changes.
 */
export function ParliamentListsLayout({ children }: { readonly children: ReactNode }) {
  return (
    <div className="relative min-h-screen w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <ParliamentSectionBar />
      {children}
      {/* One mount for the six lists: it stays as the reader moves from list to list. */}
      <ParliamentToTopButton />
    </div>
  )
}

/** The lists' page while the layout's own code loads: the bar, and the list's title over a pulse. */
export function ParliamentListsLayoutPending() {
  const section = useRouterState({ select: (state) => parliamentSectionOfPath(state.location.pathname) })
  return <ParliamentListsLayout>{section && section !== 'principal' ? <ParliamentListFramePending section={section} /> : null}</ParliamentListsLayout>
}
