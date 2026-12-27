import type { BillShareStep } from '../api/graphql/parliament-share-queries'
import { foldText } from './text-fold'

/**
 * A bill on an ordinance of the Government approves it or rejects it, and a chamber may adopt the opposite of the title the bill was filed
 * under: what the title says, and what the steps of the record say, by one rule for whatever speaks of it.
 */
export type Stance = 'approves' | 'rejects'

const ORDINANCE = String.raw`\s+(?:unei\s+)?(?:ordonant|o\.?\s?u?\.?\s?g\b)`
const SAYS = { approves: new RegExp(`\\baprobarea${ORDINANCE}`, 'u'), rejects: new RegExp(`\\brespingerea${ORDINANCE}`, 'u') } as const
/** „Proiect de Lege privind", „Propunere legislativă pentru": the words before what a bill does. */
const OPENING = String.raw`^\W*(?:(?:proiect(?:ul)?|de|legea?|legii|propunere(?:a)?|legislativa|pentru|privind)\s+)*`
const TITLED = { approves: new RegExp(OPENING + `aprobarea${ORDINANCE}`, 'u'), rejects: new RegExp(OPENING + `respingerea${ORDINANCE}`, 'u') } as const
/** What the title of a bill on an ordinance of the Government says of it; undefined for any other bill, also one that changes a law approving one. */
export function titleStance(title: string): Stance | undefined {
  const text = foldText(title)
  return (['approves', 'rejects'] as const).find((stance) => TITLED[stance].test(text))
}
/** A chamber that let the term pass has adopted the bill as it came: the third sentence of art. 75 (2) of the Constitution, and of art. 115 (5) for ordinances. */
const TACIT = /depasirii termen|teza a iii/u
export const textOf = ({ description }: Pick<BillShareStep, 'description'>) => foldText(description ?? '').replace(/\s+/gu, ' ').trim()
export const isTacit = (step: Pick<BillShareStep, 'description'>) => TACIT.test(textOf(step))

/** What several rows say of the ordinance; „unclear" when they say both. */
export function stanceOf(rows: readonly Pick<BillShareStep, 'description'>[]): Stance | 'as it came' | 'unclear' | null {
  const texts = rows.map(textOf)
  const said = (['approves', 'rejects'] as const).filter((stance) => texts.some((text) => SAYS[stance].test(text)))
  return said.length > 1 ? 'unclear' : (said[0] ?? (rows.some(isTacit) ? 'as it came' : null))
}
