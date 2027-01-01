import { foldSlug } from './text-fold'

/** The part of a bill's procedural step this reads. */
export interface BillTextStep {
  readonly sourceBillKey?: string
  readonly position: number
  readonly eventDate: string | null
  readonly description: string | null
  readonly docs: unknown
  readonly rowKind?: string | null
  readonly parentPosition?: number | null
  readonly stepKind?: string | null
}

/** A form of the bill's own text, in the words of the source. */
export interface BillText {
  readonly url: string
  readonly label: string
}

type TextKind = 'initiator' | 'adopted' | 'sent' | 'promulgated'
interface DatedText extends BillText {
  readonly kind: TextKind
  /** The day of its step, or empty: before every day. */
  readonly date: string
}

const TEXT_KINDS: readonly (readonly [TextKind, RegExp])[] = [
  ['initiator', /^forma-initiatorului/],
  ['adopted', /^forma-adoptata-de-(senat|camera|ambele-camere)/],
  ['sent', /^forma-(pentru|trimisa-la)-promulgare/],
  ['promulgated', /^forma-promulgata/],
]

function filesOf(docs: unknown): readonly { readonly href: string; readonly text: string }[] {
  if (!Array.isArray(docs)) return []
  return docs.flatMap((doc: { href?: unknown; text?: unknown } | null) =>
    typeof doc?.href === 'string' && /^https?:\/\//i.test(doc.href)
      ? [{ href: doc.href, text: typeof doc.text === 'string' ? doc.text.trim() : '' }]
      : [],
  )
}

/** Every file the source itself names a form of the bill, with the day of its step. */
function textsOf(events: readonly BillTextStep[]): readonly DatedText[] {
  const stepKey = (event: BillTextStep, position: number) => `${event.sourceBillKey ?? ''}#${position}`
  const dayOf = new Map(events.map((event) => [stepKey(event, event.position), event.eventDate]))
  return events.flatMap((event) => {
    const isFileRow = event.rowKind === 'attachment'
    const parentDay = event.parentPosition != null ? dayOf.get(stepKey(event, event.parentPosition)) : null
    return filesOf(event.docs).flatMap(({ href, text }) => {
      const words = text || (isFileRow ? (event.description ?? '').trim() : '')
      const kind = TEXT_KINDS.find(([, pattern]) => pattern.test(foldSlug(words)))?.[0]
      return kind ? [{ kind, url: href, label: words.charAt(0).toUpperCase() + words.slice(1), date: event.eventDate ?? parentDay ?? '' }] : []
    })
  })
}

/**
 * The bill's own text as it stands, or nothing when our data does not hold it (PARL-KV8H).
 *
 * The documents list cannot say it: it has no days, mixes in reports and letters, and some of its labels are wrong. The
 * steps can: the source names each file there ("forma adoptată de Senat") on a dated step. The day alone does not
 * decide, because the second chamber files the initiator's form again after the first adopted a changed text.
 */
export function currentBillText({
  events,
  isLaw,
  carriedFinalVoteDays,
}: {
  readonly events: readonly BillTextStep[]
  readonly isLaw: boolean
  /** The days (YYYY-MM-DD) of the final votes on adopting the bill that had more votes for than against. */
  readonly carriedFinalVoteDays: readonly string[]
}): BillText | undefined {
  const texts = textsOf(events)
  const newest = (kind: TextKind) => texts.filter((text) => text.kind === kind).reduce<DatedText | undefined>((last, text) => (last && last.date >= text.date ? last : text), undefined)
  const pick = ({ url, label }: DatedText): BillText => ({ url, label })

  const promulgated = newest('promulgated')
  if (promulgated) return pick(promulgated)
  const sent = newest('sent')
  // Sent for promulgation and not a law: challenged, sent back, rejected or waiting. That text may no longer stand.
  if (sent && !isLaw) return undefined
  const text = isLaw ? sent : (newest('adopted') ?? newest('initiator'))
  if (!text) return undefined
  // A chamber adopted a text that our data does not hold, or may have: more votes for than against is no adoption by
  // itself (an organic law needs more), so the bill's own steps decide, and a vote counts only on a day they are silent on.
  const adoptedOn = events.filter((event) => event.stepKind === 'adopted').map((event) => event.eventDate ?? '')
  const decidedOn = new Set(events.filter((event) => event.stepKind === 'adopted' || event.stepKind === 'rejected').map((event) => event.eventDate))
  const superseded = [...adoptedOn, ...carriedFinalVoteDays.filter((day) => !decidedOn.has(day))].some((day) => text.kind === 'initiator' || day > text.date)
  return superseded ? undefined : pick(text)
}
