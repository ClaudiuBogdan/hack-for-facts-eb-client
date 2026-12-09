import { plural, t } from '@lingui/core/macro'
import { isOutsideDataApiUrl } from '@/lib/outside-source-url'
import type { LegalActNotice } from '@/schemas/legal'
import { portalAddress } from './act-facts'

/**
 * The act page's words for the server's notices about the act's text (`LegalAct.notices`; spec
 * `2026-12-08-legislation-act-notices-design.md`, owner's choice B, 8 December 2026).
 */

/** The notice kinds the server sends (legislation session, 8 December 2026); any other is still shown, generically. */
export const NOTICE_KINDS = {
  newerVersionNotServed: 'newer_version_not_served',
  textMayDiffer: 'text_may_differ',
  annexNotServed: 'annex_not_served',
} as const

type NoticeSentenceInput = {
  readonly notice: LegalActNotice
  /** The text shown is a version the reader chose (`?doc=`), not the page's default reading. */
  readonly chosenVersion: boolean
  readonly formatDate: (isoDate: string) => string
}

/** A positive whole count, or null: a zero, a negative, a fraction or one beyond the safe integers is never printed. */
function countOf(value: number | null): number | null {
  return value !== null && Number.isSafeInteger(value) && value > 0 ? value : null
}

/**
 * „The Portal lists a newer version than the newest one served here", named by the Portal's own label as served (never
 * parsed), else by the newest listed date; null when neither names it. Under a version the reader chose, a shorter
 * sentence that stays true there, with no count; under the default text, the count when the server gives one.
 */
function newerVersionSentence({ notice, chosenVersion, formatDate }: NoticeSentenceInput): string | null {
  const label = notice.newestListedLabel !== null && notice.newestListedLabel.trim() !== '' ? notice.newestListedLabel : null
  const date = notice.newestListedDate !== null ? formatDate(notice.newestListedDate) : null
  if (chosenVersion) {
    if (label !== null) return t`Nici cea mai nouă versiune de aici nu este ultima de pe Portal: acolo este listată ${label}.`
    if (date !== null) return t`Nici cea mai nouă versiune de aici nu este ultima de pe Portal: acolo este listată o versiune din ${date}.`
    return null
  }
  // Without a count the sentence says no number, not even „one" (data owner and Codex, 9 December 2026); with one it
  // is never more exact than the server's snapshot.
  const count = countOf(notice.newerVersions)
  if (label !== null) {
    if (count === null) return t`Portalul listează și versiuni mai noi, ultima: ${label}. Nu sunt încă disponibile aici.`
    return plural(count, {
      one: `Portalul listează și o versiune mai nouă: ${label}. Nu este încă disponibilă aici.`,
      few: `Portalul listează și # versiuni mai noi, ultima: ${label}. Nu sunt încă disponibile aici.`,
      other: `Portalul listează și # de versiuni mai noi, ultima: ${label}. Nu sunt încă disponibile aici.`,
    })
  }
  if (date !== null) {
    if (count === null) return t`Portalul listează și versiuni mai noi, ultima din ${date}. Nu sunt încă disponibile aici.`
    return plural(count, {
      one: `Portalul listează și o versiune mai nouă, din ${date}. Nu este încă disponibilă aici.`,
      few: `Portalul listează și # versiuni mai noi, ultima din ${date}. Nu sunt încă disponibile aici.`,
      other: `Portalul listează și # de versiuni mai noi, ultima din ${date}. Nu sunt încă disponibile aici.`,
    })
  }
  return null
}

/** A notice's sentence, by its kind; a kind the page does not know, or a newer version it cannot name, generically. */
export function noticeSentence(input: NoticeSentenceInput): string {
  switch (input.notice.kind) {
    case NOTICE_KINDS.newerVersionNotServed:
      return newerVersionSentence(input) ?? t`Textul de aici poate să nu fie complet sau la zi.`
    case NOTICE_KINDS.textMayDiffer:
      return t`Textul de aici poate diferi de cel de pe Portalul Legislativ.`
    case NOTICE_KINDS.annexNotServed:
      return t`Unele anexe ale actului nu sunt afișate aici.`
    default:
      return t`Textul de aici poate să nu fie complet sau la zi.`
  }
}

/**
 * Where each notice goes: the first newer-version notice inside the consolidation box when that box is on the page
 * (it names the version shown); every other notice, in the order served, as a warning under the version selector.
 */
export function splitNotices({
  notices,
  consolidationBoxShown,
}: {
  readonly notices: readonly LegalActNotice[]
  readonly consolidationBoxShown: boolean
}): { readonly inBox: LegalActNotice | null; readonly warnings: readonly LegalActNotice[] } {
  const boxIndex = consolidationBoxShown ? notices.findIndex((notice) => notice.kind === NOTICE_KINDS.newerVersionNotServed) : -1
  return {
    inBox: notices[boxIndex] ?? null,
    warnings: notices.filter((_, index) => index !== boxIndex),
  }
}

/**
 * The notice's Portal page, to check there: the act's own public page on the official Portal (`portalAddress`), over
 * https on the default port and with no credentials, never an API address on it (`/api/`, `/rest/`, a `.json`; the
 * owner's rule of 5 December 2026), which `portalAddress` alone lets through. The one guard: the act's mapper stores
 * only what it accepts (data owner and Codex, 9 December 2026), and the page and the agents' tools ask it again.
 */
export function noticePortal({ portalUrl }: Pick<LegalActNotice, 'portalUrl'>): string | null {
  const portal = portalAddress(portalUrl)
  if (portal === null || isOutsideDataApiUrl(portal)) return null
  const url = new URL(portal)
  return url.protocol === 'https:' && url.port === '' && url.username === '' && url.password === '' ? portal : null
}
