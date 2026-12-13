import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { AGENDA_NUMBER_KEYS } from '../lib/agenda-list-words'
import { mergeListSearch } from './parliament-list-kit'

/**
 * A link that changes the list's keys and keeps every other key, the language included: a page of the list, the
 * cleared filters. A link adds a step to the history (Back returns to the page before); a field's change replaces it
 * (`useListSearchUpdate`). A new page starts at the top (`toTop`).
 */
export function AgendaListLink({
  patch,
  className,
  children,
  toTop = false,
}: {
  readonly patch: Readonly<Record<string, string | number | undefined>>
  readonly className?: string
  readonly children: ReactNode
  readonly toTop?: boolean
}) {
  return (
    <Link
      to="/parlament/agenda"
      activeOptions={{ exact: true }}
      search={((previous: Readonly<Record<string, unknown>>) => mergeListSearch(previous, patch, AGENDA_NUMBER_KEYS)) as never}
      resetScroll={toTop}
      className={className}
    >
      {children}
    </Link>
  )
}
