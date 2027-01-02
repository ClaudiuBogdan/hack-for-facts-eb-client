import { i18n } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { formatNgoNumber } from '@/features/ngos/hub/ngo-format'
import type { NgoRegistrySummary } from '@/features/ngos/hub/registry-summary-types'
import { headlineParts } from '../model'
import { SPECIAL_GROUPS, type Activity, type Conflict, type Reason, type SignalKind, type SignalValue, type Source, type SpecialGroup, type Trend } from './finder-contract'
import { finderKey, EMPTY_FINDER, type FinderQuery, type IncomeBand } from './finder-search'
import type { Relation } from './own-list/own-list'

/** The finder in words: every value of its contract, its filters as phrases, and what its file could not do. */

export function organizationsText(count: number): string {
  return plural(count, { one: '# organizație', few: '# organizații', other: '# de organizații' })
}

/** A word the page has no text for yet. */
export function unknownWord(): string {
  return t`Necunoscut`
}

const ACTIVITY: Readonly<Record<Activity, () => string>> = {
  active: () => t`Activă`,
  probably_active: () => t`Probabil activă`,
  inactive: () => t`Inactivă`,
  unclear: () => t`Neclară`,
}
export const activityLabel = (activity: Activity | null): string => (activity ? ACTIVITY[activity]() : unknownWord())

const ACTIVITIES_LABEL: Readonly<Record<Activity, () => string>> = {
  // Said of organisations: „Active" alone is another page's English word.
  active: () => i18n._(msg({ message: 'Active', context: 'organizații' })),
  probably_active: () => t`Probabil active`,
  inactive: () => i18n._(msg({ message: 'Inactive', context: 'organizații' })),
  unclear: () => t`Neclare`,
}
/** The level as many organisations have it: the filter's option and the figure's name. */
export const activitiesLabel = (activity: Activity): string => ACTIVITIES_LABEL[activity]()

/**
 * What puts an organisation on a level, in a few words; `years` are the loaded ones, newest first. Where the question
 * finds only organisations with a linked CIF (`linked`), a missing link is no reason for an unclear one.
 */
export function activityBasis(activity: Activity, years: readonly number[], linked: boolean): string {
  const [last, before] = years
  switch (activity) {
    case 'active':
      return last ? t`cu venituri în ${last}` : t`cu venituri în ultimul an`
    case 'probably_active':
      return before ? t`cu venituri în ${before} sau active la ANAF` : t`active la ANAF`
    case 'inactive':
      return t`dizolvate, în lichidare sau radiate`
    case 'unclear':
      return linked ? t`nu avem date suficiente` : t`de obicei fiindcă nu am legat încă un CIF`
  }
}

const REASON: Readonly<Record<Reason, () => string>> = {
  status_disagrees: () => t`Intrările organizației din registru au stări diferite.`,
  status_not_recognised: () => t`Registrul folosește o stare pe care nu o recunoaștem.`,
  no_approved_cui: () => t`Nu am legat încă un CIF de această organizație, deci nu îi știm veniturile și starea la ANAF.`,
  no_recent_statement: () => t`Nu avem situații financiare pentru ultimii doi ani.`,
  income_not_usable: () => t`Veniturile sunt necompletate, neevaluate sau de verificat.`,
  no_income: () => t`Situațiile financiare pe care le avem din ultimii doi ani nu au venituri peste zero.`,
}
export const reasonText = (reason: Reason): string => REASON[reason]()

const TREND: Readonly<Record<Trend, () => string>> = {
  rising: () => t`în creștere`,
  falling: () => t`în scădere`,
  mixed: () => t`fără o direcție clară`,
}
export const trendLabel = (trend: Trend): string => TREND[trend]()

/** A relation as the filter and the rows name it: the user's own label, or the list's name for a row without one. */
export function relationLabel({ word, label }: Relation): string {
  if (word === 'none') return t`Fără legătură`
  return label ?? t`În listă`
}

/** „din lista mea („Membru” sau „Partener”)", „fără legătură cu lista mea", or both. */
function relationPhrase(relations: readonly Relation[]): string {
  const labels = relations.filter(({ word }) => word !== 'none')
  if (labels.length === 0) return t`fără legătură cu lista mea`
  const names = either(labels.map((relation) => `„${relationLabel(relation)}”`))
  const on = labels.some(({ label }) => label !== null) ? t`din lista mea (${names})` : t`din lista mea`
  return labels.length < relations.length ? t`${on} sau fără legătură cu ea` : on
}

const GROUP: Readonly<Record<SpecialGroup, () => string>> = {
  religious: () => t`culte și asociații religioase`,
  hunting_fishing: () => t`vânătoare și pescuit`,
  inter_municipal: () => t`dezvoltare intercomunitară`,
  mutual_aid: () => t`ajutor reciproc`,
  breeders_growers: () => t`crescători și cultivatori`,
  owners_tenants: () => t`proprietari și chiriași`,
}

/** A row's mark: what it rests on, then the group. Its type and its name only point to it, so it is never said as a fact. */
export function groupText(group: SpecialGroup): string {
  const name = GROUP[group]()
  return t`grup după tip sau nume: ${name}`
}

/** The six groups, one after another. */
export const groupNames = (): string => SPECIAL_GROUPS.map((group) => GROUP[group]()).join(', ')

/** How many of the question are in the six groups, whether they are shown, and which the groups are. */
export function groupsText(count: number, hidden: boolean): string {
  const names = groupNames()
  return hidden
    ? plural(count, {
        one: `Am ascuns una care pare, după tipul din registru sau după nume, din unul dintre cele șase grupuri aparte: ${names}.`,
        few: `Am ascuns # care par, după tipul din registru sau după nume, din unul dintre cele șase grupuri aparte: ${names}.`,
        other: `Am ascuns # care par, după tipul din registru sau după nume, din unul dintre cele șase grupuri aparte: ${names}.`,
      })
    : plural(count, {
        one: `Una pare, după tipul din registru sau după nume, din unul dintre cele șase grupuri aparte: ${names}.`,
        few: `# par, după tipul din registru sau după nume, din unul dintre cele șase grupuri aparte: ${names}.`,
        other: `# par, după tipul din registru sau după nume, din unul dintre cele șase grupuri aparte: ${names}.`,
      })
}

const CONFLICT: Readonly<Record<Conflict, () => string>> = {
  registrationDate: () => t`data din registru`,
  name: () => t`numele`,
  category: () => t`forma`,
  status: () => t`starea`,
  publicUtility: () => t`utilitatea publică`,
  county: () => t`județul`,
  locality: () => t`localitatea`,
}
export const conflictLabel = (conflict: Conflict): string => CONFLICT[conflict]()

const SOURCE: Readonly<Record<Source, () => string>> = {
  ngo_register: () => t`Registrul național ONG`,
  finance_ministry: () => t`Ministerul Finanțelor`,
  tax_office: () => t`ANAF`,
}
export const sourceLabel = (source: Source | null): string => (source ? SOURCE[source]() : unknownWord())

export function signalKindLabel(kind: SignalKind | null, year: number | null): string {
  if (kind === 'registry_status') return t`Starea în registru`
  if (kind === 'tax_registration') return t`Starea la ANAF`
  if (kind === 'statement') return year ? t`Situația financiară pe ${year}` : t`Situația financiară`
  return unknownWord()
}

const SIGNAL: Readonly<Record<SignalValue, () => string>> = {
  registered: () => t`înregistrată`,
  dissolved: () => t`dizolvată`,
  in_liquidation: () => t`în lichidare`,
  struck_off: () => t`radiată`,
  status_disagrees: () => t`stări diferite`,
  status_not_recognised: () => t`stare nerecunoscută`,
  income_above_zero: () => t`venituri peste zero`,
  income_zero: () => t`venituri zero`,
  income_negative: () => t`venituri negative`,
  income_flagged: () => t`venituri de verificat`,
  income_not_assessed: () => t`venituri neevaluate`,
  income_blank: () => t`venituri necompletate`,
  none_served: () => t`nu o avem`,
  tax_active: () => t`activă`,
  tax_inactive: () => t`declarată inactivă`,
  tax_winding_up_or_suspended: () => t`în lichidare sau suspendată`,
  tax_not_registered: () => t`neînregistrată`,
  tax_not_known: () => t`fără date`,
  no_approved_cui: () => t`fără CIF legat`,
}
export const signalValueLabel = (value: SignalValue | null): string => (value ? SIGNAL[value]() : unknownWord())

/** Why no statement is there; never that none was filed. */
export function noStatementText(): string {
  return t`Nu avem nicio situație financiară a organizației. Poate lipsi din fișierele încărcate, poate fi reținută fiindcă două copii oficiale diferă, sau CIF-ul a fost legat după ultima încărcare.`
}

const BAND: Readonly<Record<IncomeBand, () => string>> = {
  zero: () => t`0 lei`,
  'under-10k': () => t`Sub 10 mii`,
  '10k-100k': () => t`10–100 mii`,
  '100k-1m': () => t`100 mii–1 mil.`,
  '1m-10m': () => t`1–10 mil.`,
  'over-10m': () => t`Peste 10 mil.`,
}
export const bandLabel = (band: IncomeBand): string => BAND[band]()

const BAND_PHRASE: Readonly<Record<IncomeBand, () => string>> = {
  zero: () => t`cu venituri de 0 lei`,
  'under-10k': () => t`cu venituri sub 10.000 de lei`,
  '10k-100k': () => t`cu venituri între 10.000 și 100.000 de lei`,
  '100k-1m': () => t`cu venituri între 100.000 și 1 milion de lei`,
  '1m-10m': () => t`cu venituri între 1 și 10 milioane de lei`,
  'over-10m': () => t`cu venituri de peste 10 milioane de lei`,
}

// ────────────────────────────────────────────────────── the question ──

/** One advanced filter as the headline says it, and the question without it. */
export interface FilterPhrase {
  readonly key: string
  /** Neighbours belong to the county's phrase; the rest follow the question, each after a comma. */
  readonly afterCounty: boolean
  readonly text: string
  readonly next: FinderQuery
}

export function filterPhrases(query: FinderQuery): readonly FilterPhrase[] {
  const phrases: FilterPhrase[] = []
  const add = (key: string, text: string, without: Partial<FinderQuery>, afterCounty = false) => phrases.push({ key, afterCounty, text, next: { ...query, ...without } })
  if (query.neighbours) add('neighbours', t`și din județele vecine`, { neighbours: false }, true)
  if (query.locality !== null) {
    const place = query.locality
    add('locality', t`din localitatea „${place}”`, { locality: null })
  }
  if (query.cui !== null) {
    const code = query.cui
    add('cui', t`cu CIF-ul ${code}`, { cui: null })
  }
  if (query.activity.length > 0) add('activity', levelsPhrase(query.activity), { activity: [] })
  if (query.income !== null) add('income', BAND_PHRASE[query.income](), { income: null })
  if (query.trend !== null) {
    const trend = trendLabel(query.trend)
    add('trend', t`cu venituri ${trend}`, { trend: null })
  }
  if (query.hideGroups) add('groups', t`fără grupurile aparte`, { hideGroups: false })
  if (query.relation.length > 0) add('relation', relationPhrase(query.relation), { relation: [] })
  return phrases
}

/** „active sau probabil active". */
const levelsPhrase = (levels: readonly Activity[]): string => either(levels.map((level) => activitiesLabel(level).toLocaleLowerCase('ro-RO')))

/** The names as alternatives: „unu, doi sau trei". */
function either(names: readonly string[]): string {
  const last = names[names.length - 1] ?? ''
  if (names.length < 2) return last
  const first = names.slice(0, -1).join(', ')
  return t`${first} sau ${last}`
}

/** The whole question on one line, for the pinned bar. */
export function finderTitle(query: FinderQuery, counties: NgoRegistrySummary['counties']): string {
  const phrases = filterPhrases(query)
  const placed = phrases.filter((phrase) => phrase.afterCounty).map((phrase) => ` ${phrase.text}`)
  const plain = headlineParts(query, counties).map((part) => part.before + part.text + (part.role === 'county' ? placed.join('') : ''))
  return [plain.join(''), ...phrases.filter((phrase) => !phrase.afterCounty).map((phrase) => phrase.text)].join(', ')
}

/** Whether the question finds only organisations with a linked CIF: by the CIF itself, by their income, or by the user's list. */
export function asksLinked(query: FinderQuery): boolean {
  const listed = query.relation.length > 0 && query.relation.every(({ word }) => word !== 'none')
  return query.cui !== null || query.income !== null || query.trend !== null || listed
}

export function isEmptyFinder(query: FinderQuery): boolean {
  return finderKey(query) === finderKey(EMPTY_FINDER)
}

// ────────────────────────────────────────────────────────── the notes ──

export function tooManyRowsText(rowCount: number | null, limit: number | null): string {
  if (rowCount === null || limit === null) return t`Selecția are prea multe rânduri pentru un fișier. Restrânge-o cu filtrele.`
  const rows = formatNgoNumber(rowCount)
  const most = formatNgoNumber(limit)
  return t`Selecția are ${rows} de rânduri, iar un fișier poate avea cel mult ${most}. Restrânge-o cu filtrele.`
}
