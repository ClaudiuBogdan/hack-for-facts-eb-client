import type { LegalActRejectedBy, LegalActRepeal, LegalActStatus } from '@/schemas/legal'
import { actName } from './act-name'
import { repealingLawName } from './act-reviewed-repeals'
import { localIsoDate } from './legal-format'

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/u

const rec = (value: unknown): Record<string, unknown> => (value !== null && typeof value === 'object' ? (value as Record<string, unknown>) : {})
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null)

/** The repealing act under a name a reader knows, or null when it is not public or has no name. */
function mapRepealingAct(value: unknown): LegalActRepeal['by'] {
  const act = rec(value)
  const id = act['actId']
  if (typeof id !== 'string' && typeof id !== 'number') return null
  const actId = String(id)
  const citation = text(act['displayCitation'])
  const name = repealingLawName(actId) ?? (citation === null ? null : actName(citation, text(rec(act['canonical'])['den'])))
  return name === null ? null : { actId, name }
}

/** `LegalAct.repeal` as the pages use it; anything without a day that is a day is no repeal. */
export function mapRepeal(value: unknown): LegalActRepeal | null {
  const raw = rec(value)
  const from = text(raw['from'])
  return from !== null && ISO_DAY.test(from) ? { from, by: mapRepealingAct(raw['by']) } : null
}

/** `LegalAct.rejectedBy` as the pages use it: the law that rejected the ordinance, under its name. */
export const mapRejectedBy = (value: unknown): LegalActRejectedBy | null => mapRepealingAct(value)

/**
 * What the page may say of a repeal: it `happened` for an act shown as repealed, it is `ahead` for any other act while
 * the day has not come. The server turns the status on the day itself, so a day that has come on an act not shown as
 * repealed is an answer kept since before it: nothing is said, the status beside it would deny it.
 */
export function repealSaid(repeal: LegalActRepeal | null | undefined, status: LegalActStatus | null, today: string = localIsoDate()): 'happened' | 'ahead' | null {
  if (!repeal) return null
  if (status === 'abrogat') return 'happened'
  return repeal.from > today ? 'ahead' : null
}
