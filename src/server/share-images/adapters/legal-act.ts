// The act image's data adapter (legislation-plan.md §4.2): the page's own act read, then what the page's head shows —
// status, type and issuer, the citation, the head's facts — in the image's language. An OPEN act's served subject
// (§12); the AI summary only with the text switch (`LEGAL_ACT_TEXT_OPEN`, still off).
import { fetchLegalActDetail } from '@/features/legal/api/legal-act-api'
import { readLegalActAccess } from '@/features/legal/api/legal-act-access-api'
import { legalActAccess } from '@/features/legal/seo/legal-act-access'
import { LEGAL_CHANGES_KNOWN_UNTIL } from '@/features/legal/lib/act-data-limit'
import { cleanSummaryText, headPublication } from '@/features/legal/lib/act-facts'
import { formatLegalDate } from '@/features/legal/lib/legal-format'
import { legalActTypeLabel, legalIssuerLabel, legalStatusLabel } from '@/features/legal/lib/legal-vocabulary'
import { LEGAL_ACT_TEXT_OPEN, publicCitation } from '@/features/legal/seo/legal-act-seo'
import { dynamicActivate } from '@/lib/i18n'
import type { LegalActDetail, LegalActStatus } from '@/schemas/legal'
import type { ShareImageLocale } from '../types'
import type { Figure } from '../templates/parts'
import type { LegalActShareModel, LegalActStatusMark } from '../templates/legal-act'

const TEXT = {
  ro: {
    section: 'Legislație',
    source: 'Portalul legislativ',
    published: (issue: number) => `Publicat în Monitorul Oficial nr. ${issue}`,
    publishedUndated: 'Publicat în Monitorul Oficial',
    // The day it entered into force, never „în vigoare din": on a card alone that reads as in force today.
    inForce: 'Intrare în vigoare',
    cited: 'citări primite',
    ai: 'Rezumat generat de AI din textul actului, nu textul legii',
    typeYear: (type: string, year: number) => `${type} din ${year}`,
    digits: 'ro-RO',
  },
  en: {
    section: 'Legislation',
    source: 'Legislative Portal',
    published: (issue: number) => `Published in Monitorul Oficial no. ${issue}`,
    publishedUndated: 'Published in Monitorul Oficial',
    inForce: 'Entry into force',
    cited: 'citations received',
    ai: 'AI-generated summary of the act (in Romanian), not the law',
    typeYear: (type: string, year: number) => `${type} of ${year}`,
    digits: 'en-GB',
  },
} as const

/** The page's status marks (`legal-status-badge.tsx`, MARK): the same shape and tone beside the same word. */
const MARKS: Readonly<Record<Exclude<LegalActStatus, 'necunoscut'>, Pick<LegalActStatusMark, 'shape' | 'tone'>>> = {
  'in-vigoare': { shape: 'full', tone: 'live' },
  modificat: { shape: 'amended', tone: 'live' },
  'abrogat-partial': { shape: 'half', tone: 'partial' },
  suspendat: { shape: 'ring', tone: 'partial' },
  abrogat: { shape: 'ring', tone: 'blocked' },
  'iesit-din-vigoare': { shape: 'ring', tone: 'quiet' },
}

/**
 * The status the card may draw. While later repeals and amendments may be missing it draws only an end: the card has no
 * line for that limit, and is often seen without the page (owner, 22 December 2026).
 */
function drawnStatus(status: LegalActStatus | null): LegalActStatusMark | null {
  if (status === null || status === 'necunoscut') return null
  if (LEGAL_CHANGES_KNOWN_UNTIL !== null && status !== 'abrogat' && status !== 'iesit-din-vigoare') return null
  return { word: legalStatusLabel(status), ...MARKS[status] }
}

/**
 * The card's model, from the act as the page read it. `subject` is the act's masthead subject as the server serves it
 * for an OPEN act (`LegalDocument.subject`, its guards applied), or null: never read from the rendered text. Labels the
 * page owns (type, issuer, status) come from the page's vocabulary in the active language; the image's own words from
 * `TEXT`.
 */
export function legalActShareModel({ act, locale, textOpen, subject }: {
  readonly act: LegalActDetail
  readonly locale: ShareImageLocale
  readonly textOpen: boolean
  readonly subject: string | null
}): LegalActShareModel {
  const text = TEXT[locale]
  const type = act.actType.trim()
  const typeLabel = legalActTypeLabel(type === '' ? 'unknown' : type)
  const kind = [type === '' ? null : typeLabel, act.issuerSlug ? legalIssuerLabel(act.issuerSlug) : null].filter((part): part is string => part !== null).join(' · ')
  // The head's rule (`publicCitation`): an act with no number is named by its type and year while acts are not known
  // to be open, its citation carrying words of the act.
  const citation = publicCitation({ citation: act.displayCitation }, textOpen) ?? (act.actYear === null ? typeLabel : text.typeYear(typeLabel, act.actYear))
  // The incoming total the page states (`inLinks.totalCount`, null where the stored column lags the rows), never the raw column.
  const cited = act.inLinks?.totalCount ?? null
  const publication = headPublication(act)
  const facts: Figure[] = []
  if (publication !== null) {
    facts.push(publication.issueDate === null
      ? { label: text.publishedUndated, value: `nr. ${publication.issueNumber}` }
      : { label: text.published(publication.issueNumber), value: formatLegalDate(publication.issueDate, locale), wrap: true })
  }
  if (act.entryIntoForce) facts.push({ label: text.inForce, value: formatLegalDate(act.entryIntoForce, locale) })
  // The AI summary only with the text switch; the subject as given: the caller passes an OPEN act's served one, or none.
  const description = textOpen ? cleanSummaryText(act.summary?.description ?? null) : null
  const ownSubject = subject !== null && subject.trim() !== '' ? subject.trim() : null
  return {
    section: text.section,
    period: act.actYear === null ? '' : String(act.actYear),
    source: text.source,
    kind,
    status: drawnStatus(act.status),
    citation,
    subject: ownSubject,
    summary: description === null ? null : { text: description, label: text.ai },
    cited: cited !== null && cited > 0 ? { label: text.cited, value: new Intl.NumberFormat(text.digits).format(cited) } : null,
    facts,
  }
}

/** The page's reads; nothing to draw (the section card) for an act the API does not have, or one closed to indexing. */
export async function loadLegalActShare({ params, locale, signal }: {
  readonly params: { readonly actId: string }
  readonly locale: ShareImageLocale
  readonly signal: AbortSignal
}): Promise<LegalActShareModel | null> {
  const [act, read] = await Promise.all([fetchLegalActDetail(params.actId, signal), readLegalActAccess(params.actId, signal)])
  // A person-marked act, or one without a signal, has no card of its own (the section card), as its page has no head of
  // its own (legislation-plan.md §12). A signal that could not be read has failed above: no card either.
  const access = legalActAccess(read)
  if (act === null || !access.indexable) return null
  // The page's labels (type, issuer, status) read the request's Lingui state: this request's, in the image's language.
  await dynamicActivate(locale, { pathname: `/legislation/acts/${params.actId}` })
  return legalActShareModel({ act, locale, textOpen: LEGAL_ACT_TEXT_OPEN, subject: access.open ? access.subject : null })
}
