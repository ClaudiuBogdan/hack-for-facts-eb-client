import { newestKey } from '@/lib/disclosure-key'
import { graphqlQuery } from '@/lib/graphql/graphql-client'
import {
  awardYearOf,
  buyerCodeOf,
  institutionYear,
  isFrameworkKind,
  isRankable,
  offersYear,
  pairOf,
  readableWinners,
  type InstitutionYear,
  type OffersYear,
  type Pair,
  type PairSeries,
} from '../lib/contract-award-context'
import type { CategoryPlace } from '../lib/contract-award-context-text'
import type { ContractAward } from '../lib/contract-award-model'
import { cpvKey } from '../lib/direct-purchase-model'
import { DIRECT_COMPARABLE_FROM } from '../lib/home-model'
import {
  AWARD_PAIR_SERIES,
  awardCategoryResponseSchema,
  awardPairsResponseSchema,
  awardYearResponseSchema,
  PROCUREMENT_AWARD_CATEGORY_QUERY,
  PROCUREMENT_AWARD_YEAR_QUERY,
  procurementAwardPairsQuery,
} from './graphql/procurement-award-context-queries'
import { readConsistent } from './procurement-contract-award-api'

/** What stands around one contract award, read in the browser once the award is there: each part on its own, never the award's. */

/** A list's first page: the most a reader who is not signed in is given. */
const PAGE = 50
/** The firms of a joint win the page compares. */
const PAIRS_MAX = 4
/** Firms in one question; the next ones are asked about once it is answered. */
const PAIRS_ASKED_TOGETHER = 2

/** An amount as served; none is null, never zero. */
const amountOf = (text: string | null): number | null => (text === null || !Number.isFinite(Number(text)) ? null : Number(text))

export interface AwardYearRead {
  /** Null when the analysis abstains: nothing is said of the year. */
  readonly year: InstitutionYear | null
  readonly offers: OffersYear | null
}

/** The award's own population in its year. Without a role the analysis counts purchases: ordinary contracts and orders, never a ceiling. */
const populationOf = (award: ContractAward, year: number) => ({ grain: 'contract', year, ...(isFrameworkKind(award.contractKind) ? { frameworkRole: 'framework_ceiling' } : {}) })

/** One answer, asked for once more when the data was republished under it; the switch off is said as such (`readConsistent`). */
function ask<T>(
  schema: { readonly parse: (data: unknown) => T },
  query: string,
  variables: Record<string, unknown>,
  options: NonNullable<Parameters<typeof graphqlQuery>[2]>,
): Promise<T> {
  return readConsistent(
    () => graphqlQuery<unknown>(query, variables, options).then((data) => schema.parse(data)),
    () => true,
    options.signal,
  )
}

/** The institution's year around the award. Only for an award whose year can be read (`canReadYear`). */
export async function fetchAwardYear(award: ContractAward, signal?: AbortSignal): Promise<AwardYearRead> {
  const cui = buyerCodeOf(award)
  const year = awardYearOf(award)
  if (cui === null || year === null) return { year: null, offers: null }
  const variables = { cui, from: `${year}-01-01`, to: `${year}-12-31`, scope: { ...populationOf(award, year), authorityCui: cui }, size: PAGE }
  const { marks, offers } = await ask(awardYearResponseSchema, PROCUREMENT_AWARD_YEAR_QUERY, variables, { operationName: 'ProcurementAwardYear', signal })
  // An award that may not stand in a ranking is in none, whatever the list holds for it.
  const items = isRankable(award) ? marks.items : marks.items.filter((item) => item.id !== award.recordId)
  const rows = items.map((item) => ({ id: item.id, day: item.date, title: item.title, amount: amountOf(item.valueRon) }))
  return {
    year: marks.total === null ? null : institutionYear({ id: award.recordId, year, marks: { total: Number(marks.total), rows } }),
    offers: offersYear({ rows: offers.items.map((item) => ({ kind: item.contractKind, offers: item.offersReceived })), total: offers.total, kind: award.contractKind }),
  }
}

/** The award among the country's contracts of its kind, in its year: by CPV class, or by division where the code stops there. Null when nothing can be said. */
export async function fetchCategoryPlace(award: ContractAward, signal?: AbortSignal): Promise<CategoryPlace | null> {
  const code = cpvKey(award.cpvCode)
  const year = awardYearOf(award)
  if (code === null || year === null || !isRankable(award)) return null
  const byClass = code[3] !== '0'
  const named = byClass ? `${code.slice(0, 4)}0000` : `${code.slice(0, 2)}000000`
  const scope = { ...populationOf(award, year), ...(byClass ? { cpvClass: named } : { cpvDivision: code.slice(0, 2) }) }
  const raw = await ask(awardCategoryResponseSchema, PROCUREMENT_AWARD_CATEGORY_QUERY, { scope, codes: [named], size: PAGE }, { operationName: 'ProcurementAwardCategory', signal })
  // No total: the analysis abstains, and nothing is said of the category.
  if (raw.records.total === null) return null
  const own = raw.records.items.find((item) => item.id === award.recordId)
  const last = amountOf(raw.records.items[raw.records.items.length - 1]?.valueRon ?? null)
  // Equal amounts share a place, as in the institution's list: one more than the larger ones, also past the page's end.
  const amount = own ? amountOf(own.valueRon) : award.amountLei === last ? last : null
  const larger = raw.records.items.filter((item) => amount !== null && (amountOf(item.valueRon) ?? 0) > amount).length
  const name = raw.names[0]
  return { name: name ? { ro: name.labelRo, en: name.labelEn } : null, total: Number(raw.records.total), rank: amount === null ? null : larger + 1, wider: named !== code }
}

export interface AwardPair {
  readonly code: string
  readonly pair: Pair
}

/** The winners compared: the ones whose supplier page is shown, the first few of a large group. */
export const comparedWinners = (award: ContractAward) => readableWinners(award).slice(0, PAIRS_MAX)

/** Each such winner's dealings with the institution since 2018, by year; a winner the API gives no figures for is left out. A few winners a question, one question after another. */
export async function fetchAwardPairs(award: ContractAward, signal?: AbortSignal): Promise<readonly AwardPair[]> {
  const cui = buyerCodeOf(award)
  const winners = comparedWinners(award)
  if (cui === null || winners.length === 0) return []
  // D6: the read sends the winners' codes; it is not sent once a newer publication than the one they were read under is seen.
  const seen = newestKey()
  const pairs: AwardPair[] = []
  for (let from = 0; from < winners.length; from += PAIRS_ASKED_TOGETHER) {
    pairs.push(...(await readPairs(award, cui, winners.slice(from, from + PAIRS_ASKED_TOGETHER), seen, signal)))
  }
  return pairs
}

async function readPairs(award: ContractAward, cui: string, winners: ReturnType<typeof comparedWinners>, seen: string | null, signal?: AbortSignal): Promise<readonly AwardPair[]> {
  const variables = Object.fromEntries(
    winners.flatMap(({ code }, index) => [
      [`contracts${index}`, { grain: 'contract', frameworkRole: 'all', authorityCui: cui, supplierCui: code }],
      [`frameworks${index}`, { grain: 'contract', frameworkRole: 'framework_ceiling', authorityCui: cui, supplierCui: code }],
      [`direct${index}`, { grain: 'direct_acquisition', authorityCui: cui, supplierCui: code }],
    ]),
  )
  const raw = await ask(awardPairsResponseSchema, procurementAwardPairsQuery(winners.length), variables, {
    operationName: 'ProcurementAwardPairs',
    signal,
    ...(seen === null ? {} : { disclosureSeen: seen }),
  })
  const to = award.awardsAsOf ? Number(award.awardsAsOf.slice(0, 4)) : new Date().getFullYear()
  // No block is no answer: unknown, never „none".
  const seriesOf = (key: string): PairSeries => {
    const block = raw[key]?.[0]
    return {
      answered: block !== undefined && block.meta.answerability !== 'abstained',
      points: (block?.points ?? []).map((point) => ({ bucket: point.bucket, value: amountOf(point.value) })),
    }
  }
  return winners.flatMap(({ code }, index) => {
    const [all, frameworks, direct, directLei] = AWARD_PAIR_SERIES.map(({ alias }) => seriesOf(`${alias}${index}`)) as [PairSeries, PairSeries, PairSeries, PairSeries]
    const pair = pairOf({ all, frameworks, direct, directLei, from: DIRECT_COMPARABLE_FROM, to })
    return pair ? [{ code, pair }] : []
  })
}
