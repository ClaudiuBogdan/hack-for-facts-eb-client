import { useEffect } from 'react'
import { useElementScrollRestoration, useLocation } from '@tanstack/react-router'

/** The history entries of this page load, each with what it asked for, that had it on the page. */
const REACHED = new Set<string>()

/**
 * Whether the reader comes back to the very start of the page, left there, under an address that asks for a provision
 * further down (`asked`: the text and its `?nod=`). A page at the top looks the same when a link has just opened it, and
 * then the provision is to be landed on. The router's record of places does not tell the two apart alone: it also holds
 * the top for an entry a link opened that was left, or loaded again, before its text had come. So the entry must have
 * had the provision on the page (`onPage`) as well. To be read as a text is opened: later it follows the address.
 */
export function useLeftAtStart(asked: string, onPage: () => boolean): boolean {
  const key = useLocation({ select: (location) => location.state.__TSR_key })
  const place = useElementScrollRestoration({ getElement: () => window })
  const entry = `${key ?? ''} ${asked}`
  useEffect(() => {
    if (onPage()) REACHED.add(entry)
  })
  return place?.scrollY === 0 && REACHED.has(entry)
}
