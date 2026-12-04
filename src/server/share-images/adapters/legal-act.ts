// The act image's data adapter (legislation-plan.md §4.2): the page's own act read, then what the page's head shows —
// status, type and issuer, the citation, the head's facts — in the image's language. The act's own texts (the AI
// summary, the subject) only for an act known to be open (`LEGAL_ACT_TEXT_OPEN`, §3).
import { fetchLegalActDetail } from '@/features/legal/api/legal-act-api'
import { cleanSummaryText, headPublication } from '@/features/legal/lib/act-facts'
import { formatLegalDate } from '@/features/legal/lib/legal-format'
import { legalActTypeLabel, legalIssuerLabel, legalStatusLabel } from '@/features/legal/lib/legal-vocabulary'
import { LEGAL_ACT_TEXT_OPEN } from '@/features/legal/seo/legal-act-seo'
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
    inForce: 'În vigoare din',
    cited: 'citări primite',
    ai: 'Rezumat generat de AI din textul actului, nu textul legii',
    digits: 'ro-RO',
  },
  en: {
    section: 'Legislation',
    source: 'Legislative Portal',
    published: (issue: number) => `Published in Monitorul Oficial no. ${issue}`,
    publishedUndated: 'Published in Monitorul Oficial',
    inForce: 'In force since',
    cited: 'citations received',
    ai: 'AI-generated summary of the act (in Romanian), not the law',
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
 * The card's model, from the act as the page read it. `subject` is the act's masthead subject: the API serves no field
 * for it yet (server item b), so the adapter passes none. Labels the page owns (type, issuer, status) come from the
 * page's vocabulary in the active language; the image's own words from `TEXT`.
 */
export function legalActShareModel({ act, locale, textOpen, subject }: {
  readonly act: LegalActDetail
  readonly locale: ShareImageLocale
  readonly textOpen: boolean
  readonly subject: string | null
}): LegalActShareModel {
  const text = TEXT[locale]
  const type = act.actType.trim()
  const kind = [type === '' ? null : legalActTypeLabel(type), act.issuerSlug ? legalIssuerLabel(act.issuerSlug) : null].filter((part): part is string => part !== null).join(' · ')
  const status = act.status === null || act.status === 'necunoscut' ? null : { word: legalStatusLabel(act.status), ...MARKS[act.status] }
  const publication = headPublication(act)
  const facts: Figure[] = []
  if (publication !== null) {
    facts.push(publication.issueDate === null
      ? { label: text.publishedUndated, value: `nr. ${publication.issueNumber}` }
      : { label: text.published(publication.issueNumber), value: formatLegalDate(publication.issueDate, locale), wrap: true })
  }
  if (act.entryIntoForce) facts.push({ label: text.inForce, value: formatLegalDate(act.entryIntoForce, locale) })
  const description = textOpen ? cleanSummaryText(act.summary?.description ?? null) : null
  const ownSubject = textOpen && subject !== null && subject.trim() !== '' ? subject.trim() : null
  return {
    section: text.section,
    period: act.actYear === null ? '' : String(act.actYear),
    source: text.source,
    kind,
    status,
    citation: act.displayCitation,
    subject: ownSubject,
    summary: description === null ? null : { text: description, label: text.ai },
    cited: act.inDegree !== null && act.inDegree > 0 ? { label: text.cited, value: new Intl.NumberFormat(text.digits).format(act.inDegree) } : null,
    facts,
  }
}

/** The page's read; nothing to draw (the static image) for an act the API does not have or cannot name. */
export async function loadLegalActShare({ params, locale, signal }: {
  readonly params: { readonly actId: string }
  readonly locale: ShareImageLocale
  readonly signal: AbortSignal
}): Promise<LegalActShareModel | null> {
  const act = await fetchLegalActDetail(params.actId, signal)
  if (act === null || act.displayCitation.trim() === '') return null
  // The page's labels (type, issuer, status) read the request's Lingui state: this request's, in the image's language.
  await dynamicActivate(locale)
  return legalActShareModel({ act, locale, textOpen: LEGAL_ACT_TEXT_OPEN, subject: null })
}
