import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/**
 * The sitting's name, built from its served date and chamber: the page's h1 and its head (title, description) read
 * the same message, so the two never disagree. The served title is never used: the API serves it in English for the
 * Chamber („Sittings of the Chamber of Deputies of December 7, 2026") and letter-spaced for the Senate („S T E N O G R
 * A M Aședinței …"). One whole message per chamber, so a translation can put the genitive where its language wants it.
 *
 * Kept free of the parliament schemas: the route head loads it at start-up (`-route-tree-weight.test.ts`).
 */
export function sittingHeadingMessage(chamber: string | null | undefined, day: string | null | undefined): MessageDescriptor {
  if (day) {
    if (chamber === 'camera_deputatilor') return msg`Ședința Camerei Deputaților din ${day}`
    if (chamber === 'senat') return msg`Ședința Senatului din ${day}`
    if (chamber === 'comun') return msg`Ședința comună a Camerei Deputaților și Senatului din ${day}`
    return msg`Ședința din plen din ${day}`
  }
  if (chamber === 'camera_deputatilor') return msg`Ședința Camerei Deputaților, fără dată în sursă`
  if (chamber === 'senat') return msg`Ședința Senatului, fără dată în sursă`
  if (chamber === 'comun') return msg`Ședința comună a Camerei Deputaților și Senatului, fără dată în sursă`
  return msg`Ședință din plen, fără dată în sursă`
}

/** Whether the page may call a sitting's text the full text: never for the Senate, whose texts can stop before the end. */
export function promisesFullText(chamber: string | null | undefined): boolean {
  return chamber !== 'senat'
}

/**
 * „7 decembrie 2026" / „7 December 2026": the day in the sitting's name, from the served `YYYY-MM-DD`, in UTC, so the
 * server's render and the browser's agree. `undefined` for a missing or malformed date: the name then says so.
 */
export function formatSittingHeadingDay(date: string | null | undefined, locale: string): string | undefined {
  const day = date ? /^(\d{4})-(\d{2})-(\d{2})$/u.exec(date) : null
  if (!day) return undefined
  const value = new Date(Date.UTC(Number(day[1]), Number(day[2]) - 1, Number(day[3])))
  if (Number.isNaN(value.getTime())) return undefined
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(value)
}
