import { plural, t } from '@lingui/core/macro'
import { floorDayText } from '@/features/procurement/lib/floor-day-text'
import type {
  CompanyFinancialMeasure,
  CompanyPaymentGrain,
  FinancialSourceMetric,
  PrivateCompanyFinancialYear,
  PrivateCompanyMetricStatus,
  PrivateCompanyPublicMoney,
  PrivateCompanyStatementPublisher,
} from '@/schemas/private-company'
import type { CompanyPnrrContract } from '../api/company-pnrr-contracts'
import { caenDivisionLabel } from './caen-divisions'
import type { ActivitySelector } from './company-analytics-url'
import { legalFormIsFeminine } from './company-legal-forms'
import { count, dateText, moneyText, monthText, percent, yearRanges } from './company-profile-format'
import { caenEdition, type CompanyProfileModel, type NetPoint, type SizeClass, type StatementValues } from './company-profile-model'
import type { CompanyContractsRead, ProcurementGrainStats } from './company-procurement-read'
import { cuiStateText, statusLabelText } from './company-registry-text'
import { admittedNet, comparable, reportedNumber, reportedSummary, sameReportingForm } from './financial-qualification'
import { formatHubNumber } from './hub-format'

/**
 * The profile's sentences, each computed from the model so the page reads
 * true for a national champion, a two-person firm with a decade of losses and
 * a company that never filed a statement. None says more than the record: a
 * change is a percent only where a percent would not lie, a sum of public
 * money is a lower bound when some records carry no amount.
 */

/** A heading's scale by the name's length: registry names run from „66 Jack SRL" to seventy characters. */
export function nameLength(name: string): 'short' | 'medium' | 'long' {
  return name.length <= 20 ? 'short' : name.length <= 36 ? 'medium' : 'long'
}

/**
 * What a sentence says about the company — what it is, where, the year ONRC
 * recorded it (registered then, not necessarily founded: the head says „la
 * ONRC"), and what it declared to ANAF as its main activity — each ready to
 * stand inside the sentence; null where the record is silent. `feminine`: the
 * participle's agreement with `form`.
 */
export function companySentenceFacts(model: CompanyProfileModel): {
  readonly form: string
  readonly feminine: boolean
  readonly where: string | null
  readonly recordedYear: number | null
  readonly activity: string | null
} {
  const activity = model.mainActivity?.label
  return {
    form: model.legalFormName ?? t`Firmă`,
    feminine: legalFormIsFeminine(model.profile.legalForm),
    where: model.place.label || null,
    recordedYear: model.recordedYear,
    activity: activity ? uncapitalised(activity) : null,
  }
}

/**
 * What the profile's head says about the company's activity, in the v3
 * contract: the platform's derived selection, never a principal activity a
 * source published.
 *
 * - `selected`: an ONRC class with its exact catalog label, code and revision,
 *   and the analysis's exact selected-activity filter (with the revision);
 *   or ANAF's fiscal code, its revision unpublished, with ANAF's filter. Its
 *   `division` is the class's division in the class's own revision, when that
 *   revision's division list names it — for ANAF never (no revision).
 * - `unselected`: several classified activities and none selected: their count.
 * - `fiscal`: an older API with no selection: ANAF's code as observed, named
 *   only from its own revision.
 *
 * Null when the selection selects nothing for another reason (no qualified
 * selection, a code outside the nomenclature) or could not be read: the
 * activities band says why. No revision is ever inferred and no padded code is
 * read as a class here.
 */
export type HeadActivity =
  | {
      readonly kind: 'selected'
      readonly label: string | null
      readonly code: string
      /** `rev3` for an ONRC class; null for ANAF, which publishes none. */
      readonly revision: string | null
      readonly selector: ActivitySelector
      readonly division: string | null
    }
  | { readonly kind: 'unselected'; readonly count: number }
  | { readonly kind: 'fiscal'; readonly label: string }

export function headActivity(model: CompanyProfileModel): HeadActivity | null {
  const selection = model.selection
  if (selection) {
    const { code, revision } = selection
    if (code !== null && selection.source === 'onrc' && revision !== null && (selection.basis === 'onrc_single_class' || selection.basis === 'onrc_class_anaf_numeric_match')) {
      return { kind: 'selected', label: selection.label, code, revision, selector: { source: 'ONRC', code, revision }, division: caenDivisionLabel(code.slice(0, 2), revision) }
    }
    if (code !== null && selection.source === 'anaf' && selection.basis === 'anaf_fiscal_code') {
      return { kind: 'selected', label: selection.label, code, revision: null, selector: { source: 'ANAF', code }, division: null }
    }
    if (selection.basis === 'onrc_multiple_classes' && selection.classKeyCount > 1) return { kind: 'unselected', count: selection.classKeyCount }
    return null
  }
  if (model.selectionUnavailable) return null
  const label = model.mainActivity?.label
  return label ? { kind: 'fiscal', label: uncapitalised(label) } : null
}

/** A selected activity's source, code and revision, in the parenthesis after its label. */
export function headActivityDetail(activity: Extract<HeadActivity, { kind: 'selected' }>): string {
  const { code, revision } = activity
  if (!revision) return t`cod CAEN fiscal ANAF ${code}, revizie nepublicată`
  const edition = caenEdition(revision)
  return t`CAEN ${code}, ${edition}, din registrul ONRC`
}

/** The company in one sentence, as plain text for a head that writes it among its own (the supplier's, an enterprise's). */
export function companySentence(model: CompanyProfileModel): string {
  const { form, where, activity } = companySentenceFacts(model)
  const first = where ? t`${form} din ${where}.` : `${form}.`
  return activity ? `${first} ${t`Cod CAEN fiscal ANAF: ${activity}.`}` : first
}

export function capitalised(text: string): string {
  return text.charAt(0).toLocaleUpperCase('ro-RO') + text.slice(1)
}

/** A label inside a sentence: its first letter lower case, an acronym in it („PVC") left alone. */
function uncapitalised(text: string): string {
  const [first = '', second = ''] = text
  // „TIC" or „IT și ..." starts with an acronym: keep it.
  if (second && second === second.toLocaleUpperCase('ro-RO') && /\p{L}/u.test(second)) return text
  return first.toLocaleLowerCase('ro-RO') + text.slice(1)
}

/** The registry's status as a chip says it: the edition's consensus, or why there is none. */
export function statusText(model: CompanyProfileModel): string {
  switch (model.status.kind) {
    case 'active':
      return t`În funcțiune`
    case 'conflict':
      // Several codes may be a state and its annotations, not states that contradict each other: said neutrally.
      return t`Mai multe coduri de stare ONRC`
    case 'unqualified': {
      const state = model.registry.cuiState
      if (state === 'not_in_edition') return t`Fără profil în ediția ONRC`
      if (state !== 'in_edition') return t`Registru indisponibil`
      return t`Stare neconfirmată în registru`
    }
    default: {
      const name = statusLabelText(model.status.code, model.status.label)
      return name ? capitalised(name) : t`Stare necunoscută`
    }
  }
}

/**
 * What the registry status means for the figures below it, for a company not
 * in business or whose observations disagree; for a CUI the edition holds no
 * profile for, that this is not a legal fact; null otherwise.
 */
export function statusNotice(model: CompanyProfileModel): string | null {
  const { kind, code, label } = model.status
  if (kind === 'conflict') {
    return model.activeObservation
      ? t`Registrul are mai multe coduri de stare pentru firmă, între care „în funcțiune”; unele pot fi mențiuni, nu stări. Toate sunt listate în secțiunea Registru, niciunul nu e ales.`
      : t`Registrul are mai multe coduri de stare pentru firmă; unele pot fi mențiuni, nu stări. Toate sunt listate în secțiunea Registru, niciunul nu e ales.`
  }
  if (kind === 'unqualified') return cuiStateText(model.registry.cuiState)
  if (kind === 'active' || kind === 'other') return null
  // The status's name only when it says more than the notice („faliment", „reorganizare judiciară").
  const detail = label && !/^insolven|^dizolv/iu.test(label) ? statusLabelText(code, label) : null
  if (kind === 'struck-off') return t`Radiată din registrul comerțului: cifrele de mai jos sunt istoria ei.`
  if (kind === 'insolvency') return detail ? t`În procedura insolvenței: ${detail}.` : t`În procedura insolvenței.`
  return detail ? t`În dizolvare sau lichidare: ${detail}.` : t`În dizolvare sau lichidare.`
}

// ──────────────────────────────────────────── changes ──

/**
 * A change between two positive figures: a percent, „de N ori" past ten
 * times — a jump from 1.350 lei to a million is not „+73.974,1%" — and
 * „la fel" when nothing moved, never „+0,0%".
 */
export function changeNote(from: number | null | undefined, to: number | null | undefined, year: number): string | null {
  if (from === null || from === undefined || to === null || to === undefined || from <= 0 || to < 0) return null
  if (to === from) return t`la fel ca în ${year}`
  const ratio = to / from
  if (ratio >= 10) return t`de ${formatHubNumber(ratio, { digits: ratio < 100 ? 1 : 0 })} ori față de ${year}`
  return t`${percent(ratio - 1, true)} față de ${year}`
}

/**
 * The change of a bottom line, in words where a percent would lie: a profit
 * turning into a loss is not „-12.840%". Only between two statements
 * qualified under one policy, and only within ONE metric (`admittedNet`): two
 * net results — the only ones that can turn into a loss or reach zero — or
 * two admitted profits of held results. A profit is never compared with a
 * result, in either direction.
 */
export function netChangeNote(previous: PrivateCompanyFinancialYear | null, latest: PrivateCompanyFinancialYear): string | null {
  if (!previous || !comparable(previous, latest) || !sameReportingForm(previous, latest)) return null
  const was = admittedNet(previous)
  const is = admittedNet(latest)
  if (!was || !is || was.kind !== is.kind) return null
  const year = previous.fiscalYear
  // Two profits, both above zero: their change, and nothing about a result neither of them is.
  if (is.kind === 'profit') return changeNote(was.value, is.value, year)
  const before = was.value
  const now = is.value
  if (before === 0) return now === 0 ? t`la fel ca în ${year}` : t`în ${year}: rezultat zero`
  if (before > 0 && now <= 0) return t`în ${year}: profit de ${moneyText(before)}`
  if (before < 0 && now >= 0) return t`în ${year}: pierdere de ${moneyText(-before)}`
  return changeNote(Math.abs(before), Math.abs(now), year)
}

export function countChangeNote(from: number | null, to: number, year: number): string | null {
  if (from === null) return null
  return to === from ? t`la fel ca în ${year}` : t`${count(to - from, true)} față de ${year}`
}

/** How a positive figure moved, as the predicate of a sentence: „a crescut cu 3,8%", „a crescut de 12 ori". */
function movement(from: number, to: number): string {
  if (to === from) return t`a rămas la fel`
  const ratio = to / from
  if (ratio >= 10) return t`a crescut de ${formatHubNumber(ratio, { digits: ratio < 100 ? 1 : 0 })} ori`
  return ratio > 1 ? t`a crescut cu ${percent(ratio - 1)}` : t`a scăzut cu ${percent(1 - ratio)}`
}

// ────────────────────────────────────────── business ──

/** A measure's name; the bottom line's by what its points are (`netLineName`), the net result's when none is given. */
export function measureLabel(measure: CompanyFinancialMeasure, net?: readonly NetPoint[]): string {
  switch (measure) {
    case 'toate':
      return t`Toate`
    case 'cifra-de-afaceri':
      return t`Cifra de afaceri`
    case 'profit':
      return net ? netLineName(net) : t`Rezultat net`
    case 'salariati':
      return t`Salariați`
  }
}

/** Which metrics a bottom line's drawn points are: net results, admitted profits of held results, or both. */
function netKinds(points: readonly NetPoint[]): 'result' | 'profit' | 'both' {
  const kinds = new Set(points.filter((point) => point.value !== null).map((point) => point.kind))
  if (!kinds.has('profit')) return 'result'
  return kinds.has('result') ? 'both' : 'profit'
}

/**
 * A bottom line's name by the metrics its drawn points are: „Rezultat net",
 * „Profit net", or — where the years hold both — „Rezultat sau profit net",
 * each year then named by its own (`netPointLabel`). Never „Rezultat net"
 * over a profit, nor „Profit net" over a result.
 */
export function netLineName(points: readonly NetPoint[]): string {
  const kinds = netKinds(points)
  return kinds === 'result' ? t`Rezultat net` : kinds === 'profit' ? t`Profit net` : t`Rezultat sau profit net`
}

/** A chart of turnover, the bottom line and staff, named as `netLineName` names its bottom line. */
export function netChartLabel(points: readonly NetPoint[]): string {
  const kinds = netKinds(points)
  if (kinds === 'result') return t`Cifra de afaceri, rezultatul net și salariații`
  return kinds === 'profit' ? t`Cifra de afaceri, profitul net și salariații` : t`Cifra de afaceri, rezultatul sau profitul net și salariații`
}

/** One year's bottom line by its own metric, as a reading of that year names it: a profit is never the result. */
// ── The IFRS form in the company chart (owner, 25–26 November 2026; wording checked by the scrapper's IFRS session) ──

/** The label of a year the publisher put on the IFRS form: the form, never the company's accounting. */
export const ifrsFormLabel = () => t`Raportat pe formularul IFRS`

/** The name of the note behind the legend's ⓘ. */
export const ifrsNotesLabel = () => t`Despre anii pe formularul IFRS`

/** Turnover on that form: the form's own row, not the sales line of the company's IFRS statements. */
export const ifrsTurnoverNote = () =>
  t`Pe formularul IFRS, cifra de afaceri este rândul „Cifra de afaceri netă" din formularul depus, nu linia de venituri din vânzări din situația IFRS a companiei.`

/** The publishers' seam, with the company's own years in the Ministry's file (as they are, never first–last). */
export const ifrsSeamNote = (years: readonly number[]) => {
  const said = yearsSaid(years)
  return t`Pentru ${said}, cifrele formularului IFRS vin din fișierul Ministerului Finanțelor; din 2019, de la ANAF.`
}

/** Where a 2018 blank meets a 2019 zero: the difference as measured on 2019, the year both publishers cover. */
export const ifrsBlankZeroNote = () => t`În 2019, unde fișierul Ministerului avea celula goală, ANAF a publicat 0: trecerea de la gol la 0 nu e o scădere.`

/**
 * Why a figure of a Ministry IFRS-file year is not drawn: no figure was read — a blank cell in the file, or a layout
 * without exactly one verified rule (server-companies, contract item 11). Never a zero, and never said as a blank alone.
 */
export const ifrsFileBlankReason = () => t`Nicio valoare citită din fișierul Ministerului Finanțelor`

/** A statement's publisher, by name. */
export function publisherName(publisher: 'anaf' | 'mfp'): string {
  return publisher === 'mfp' ? t`Ministerul Finanțelor` : 'ANAF'
}

/** Years as ranges, the last joined by „și" („2014 și 2016–2018"): only the years there are; commas run into a sentence's own. */
export function yearsSaid(years: readonly number[]): string {
  const ranges = yearRanges(years).split(', ').filter(Boolean)
  if (ranges.length < 2) return ranges[0] ?? ''
  const head = ranges.slice(0, -1).join(', ')
  const last = ranges[ranges.length - 1]!
  return t`${head} și ${last}`
}

export function netPointLabel(point: Pick<NetPoint, 'kind'> | undefined): string {
  return point?.kind === 'profit' ? t`Profit net` : t`Rezultat net`
}

/** A reported-headcount band with the statement that reported it: never an SME, micro or tax class. */
export function sizeClassLabel(size: SizeClass, year: number): string {
  switch (size) {
    case 'none':
      return t`0 salariați raportați în bilanțul pe ${year}`
    case 'micro':
      return t`1–9 salariați raportați în bilanțul pe ${year}`
    case 'small':
      return t`10–49 de salariați raportați în bilanțul pe ${year}`
    case 'medium':
      return t`50–249 de salariați raportați în bilanțul pe ${year}`
    case 'large':
      return t`250 de salariați sau mai mulți, raportați în bilanțul pe ${year}`
  }
}

/**
 * Statements under the CUI that the source holds only in long format, said
 * with what they are not: no value of theirs is read here, and they are not
 * years without a filing. Null when none is known (unknown says nothing).
 */
export function longFormNotice(model: CompanyProfileModel): string | null {
  const statements = model.longForm
  if (!statements || statements.length === 0) return null
  const years = yearRanges(statements.map((statement) => statement.fiscalYear))
  return plural(statements.length, {
    one: `Bilanțul pe ${years} e înregistrat sub acest CUI doar în format lung: pagina nu îi citește valorile, așa că nu intră în tabel, grafice sau comparații. Nu e un an fără bilanț.`,
    other: `Bilanțurile pe ${years} sunt înregistrate sub acest CUI doar în format lung: pagina nu le citește valorile, așa că nu intră în tabel, grafice sau comparații. Nu sunt ani fără bilanț.`,
  })
}

/**
 * The newest year against the one before, then the long run when it says
 * more: every figure in it is a reported one, compared only within one policy.
 */
export function financialLede(model: CompanyProfileModel): string | null {
  const { latest, previous, stale, lossYears } = model
  if (!latest) return null
  const sentences: string[] = []
  // The newest statement the data holds: not proof the company filed none since.
  const newest = latest.fiscalYear
  if (stale) sentences.push(t`Ultimul bilanț disponibil aici este pe ${newest}.`)
  const before = previous && model.comparable ? reportedNumber(previous, 'turnover') : null
  const after = reportedNumber(latest, 'turnover')
  if (previous && before !== null && before > 0 && after !== null) {
    const year = latest.fiscalYear
    const turnover = t`În ${year}, cifra de afaceri ${movement(before, after)}`
    // One metric against itself: two net results (only they can turn into a loss or reach zero), or two admitted
    // profits of held results. A profit against a result says nothing.
    const wasNet = admittedNet(previous)
    const isNet = admittedNet(latest)
    const was = wasNet && isNet && wasNet.kind === isNet.kind ? wasNet.value : null
    const now = wasNet && isNet && wasNet.kind === isNet.kind ? isNet.value : null
    let net = ''
    if (isNet?.kind === 'profit' && was !== null && now !== null) net = t`, iar profitul net ${movement(was, now)}`
    else if (was !== null && now !== null) {
      if (was > 0 && now < 0) net = t`, iar firma a trecut pe pierdere`
      else if (was < 0 && now > 0) net = t`, iar firma a trecut pe profit`
      else if (was !== 0 && now === 0) net = t`, iar rezultatul net a ajuns la zero`
      else if (was === 0 && now !== 0) net = now > 0 ? t`, iar firma a trecut pe profit` : t`, iar firma a trecut pe pierdere`
      else if (was > 0) net = t`, iar profitul net ${movement(was, now)}`
      else if (was < 0) net = now < was ? t`, iar pierderea a crescut` : now > was ? t`, iar pierderea a scăzut` : t`, iar pierderea a rămas aceeași`
    }
    sentences.push(`${turnover}${net}.`)
  }
  // Out of the statements whose net result is admitted on the page's basis, and
  // said so: a missing, held, unassessed or other-basis result is neither a loss
  // nor a profit here, and the sentence names how many it leaves out.
  const counted = model.series.netResult.filter((point) => point.value !== null).length
  const uncounted = model.profile.financials.length - counted
  if (lossYears >= 3 && counted > 0) {
    sentences.push(
      plural(lossYears, {
        one: `A încheiat cu pierdere un an din cei ${counted} cu rezultat net admis.`,
        few: `A încheiat cu pierdere # ani din cei ${counted} cu rezultat net admis.`,
        other: `A încheiat cu pierdere # de ani din cei ${counted} cu rezultat net admis.`,
      }),
    )
    if (uncounted > 0) {
      sentences.push(
        plural(uncounted, {
          one: 'Rezultatul net al încă unui bilanț nu e numărat: lipsește, e reținut, nu a fost calificat sau ține de altă politică.',
          few: 'Rezultatul net al altor # bilanțuri nu e numărat: lipsește, e reținut, nu a fost calificat sau ține de altă politică.',
          other: 'Rezultatul net al altor # de bilanțuri nu e numărat: lipsește, e reținut, nu a fost calificat sau ține de altă politică.',
        }),
      )
    }
  }
  return sentences.length > 0 ? sentences.join(' ') : null
}

/**
 * Debts against equity, or against nothing when equity is gone: the one
 * balance ratio a reader asks for, from reported values only.
 */
export function debtSentence(model: CompanyProfileModel): string | null {
  const { latest } = model
  if (!latest) return null
  const debtsValue = reportedSummary(latest, 'debts')
  if (debtsValue === null || debtsValue <= 0) return null
  const debts = moneyText(debtsValue)
  const equity = reportedSummary(latest, 'totalEquity')
  if (equity === null) return t`Datorii de ${debts} la sfârșitul lui ${latest.fiscalYear}.`
  if (equity === 0) return t`Datorii de ${debts}, cu capitaluri proprii zero.`
  if (equity < 0) return t`Datorii de ${debts}, cu capitalurile proprii negative (${moneyText(equity)}).`
  const ratio = debtsValue / equity
  return ratio < 1
    ? t`Datoriile, de ${debts}, sunt ${percent(ratio)} din capitalurile proprii.`
    : t`Datoriile, de ${debts}, sunt de ${formatHubNumber(ratio, { digits: 1 })} ori capitalurile proprii.`
}

// ───────────────────────────────────────── public money ──

/** An institution as SEAP names it; some records carry only the CUI, a few not even that. */
export function institutionName(name: string | null, cui: string | null): string {
  if (name?.trim()) return name
  return cui ? t`Instituție fără nume publicat (CUI ${cui})` : t`Instituție fără nume publicat`
}

/** A flow by what carried the money, in the page's words. */
export function flowLabel(flowType: string): string {
  switch (flowType) {
    case 'procurement_contract':
      return t`Contracte de achiziție publică`
    case 'direct_acquisition':
      return t`Achiziții directe`
    case 'pnrr_payment':
      return t`Plăți PNRR (sume publicate de minister)`
    case 'budget_execution':
      return t`Plăți din execuția bugetară`
    case 'pnrr_commitment':
      return t`Angajamente PNRR`
    default:
      return t`Alte plăți publice`
  }
}

/** A flow's records, counted by what one of them is: a contract is an award, and a PNRR record may be a payment's cancellation. */
export function flowCount(flowType: string, value: number): string {
  switch (flowType) {
    case 'procurement_contract':
      return plural(value, { one: '# contract', few: '# contracte', other: '# de contracte' })
    case 'direct_acquisition':
      return plural(value, { one: '# achiziție directă', few: '# achiziții directe', other: '# de achiziții directe' })
    case 'pnrr_commitment':
      return plural(value, { one: '# angajament PNRR', few: '# angajamente PNRR', other: '# de angajamente PNRR' })
    case 'pnrr_payment':
      return plural(value, { one: '# înregistrare de plată', few: '# înregistrări de plată', other: '# de înregistrări de plată' })
    default:
      return plural(value, { one: '# plată', few: '# plăți', other: '# de plăți' })
  }
}

/** The ministry's list the PNRR commitments come from, by its day; null when the day is not known. */
export function commitmentsListText(model: CompanyProfileModel): string | null {
  const { listDay } = model.money.commitments
  if (listDay === null) return null
  const day = floorDayText(listDay)
  return t`din lista ministerului din ${day}`
}

/** A SEAP grain's records, counted as `flowCount` counts the flow they are. */
export function grainCount(grain: CompanyPaymentGrain, value: number): string {
  return flowCount(grain === 'contracte' ? 'procurement_contract' : 'direct_acquisition', value)
}

export function grainLabel(grain: CompanyPaymentGrain): string {
  return grain === 'contracte' ? t`Contracte atribuite` : t`Achiziții directe`
}

/** „a, b și c". */
function listing(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? ''
  return `${parts.slice(0, -1).join(', ')} ${t`și`} ${parts[parts.length - 1]}`
}

/** The newest PNRR payments can be missing in any year, a past one too (owner, 27 December 2026); null without payments. */
export function pnrrBatchesText(model: CompanyProfileModel): string | null {
  const paid = model.money.flows.some((flow) => flow.flowType === 'pnrr_payment' && flow.count > 0)
  return paid ? t`Ministerul publică plățile PNRR în tranșe: cele mai recente pot lipsi.` : null
}

/** Why the PNRR records can outnumber the payments; null without at least two. */
export function pnrrCorrectionText(model: CompanyProfileModel): string | null {
  const records = model.money.flows.find((flow) => flow.flowType === 'pnrr_payment')?.count ?? 0
  return records > 1 ? t`O plată corectată poate apărea în mai multe înregistrări: plata, anularea ei și plata corectată.` : null
}

/** Why a year of PNRR payments is below zero; null when none is. */
export function negativeYearText(model: CompanyProfileModel): string | null {
  return model.money.pnrrYearBelowZero ? t`Un an poate fi negativ: ministerul retrage uneori, printr-o corecție, plăți din anii anteriori.` : null
}

/** A period of records from its first and last year, with the undated ones said: „2009–2025 și fără an". */
function periodText(firstYear: number | null, lastYear: number | null, undated: boolean): string | null {
  if (firstYear === null || lastYear === null) return undated ? t`fără an în sursă` : null
  const range = firstYear === lastYear ? String(firstYear) : `${firstYear}–${lastYear}`
  return undated ? t`${range} și fără an` : range
}

/** The receipts' period. */
export function moneyPeriod(model: CompanyProfileModel): string | null {
  const { firstYear, lastYear, undated, directPurchases } = model.money
  const period = periodText(firstYear, lastYear, undated.count > 0)
  // Other money goes back further than the direct purchases in the same sum: their own first year is said.
  return period !== null && directPurchases?.shown && firstYear !== null && firstYear < directPurchases.fromYear
    ? t`${period}, achizițiile directe din ${directPurchases.fromYear}`
    : period
}

/** The period the direct purchases in the sums are counted for, where the company has some; else null. */
export function directPurchasesPeriod(model: CompanyProfileModel): string | null {
  const { directPurchases } = model.money
  if (!directPurchases?.shown) return null
  return t`Achizițiile directe sunt numărate din ${directPurchases.fromYear} până la ${floorDayText(directPurchases.through)}; anii de dinainte nu intră în sume.`
}

/** No direct purchase is shown for the company: said as that — never "none", never zero. Null when the API states no period. */
export function noDirectPurchasesText(model: CompanyProfileModel): string | null {
  const { directPurchases } = model.money
  return directPurchases && !directPurchases.shown ? t`Nu arătăm achiziții directe ale firmei din ${directPurchases.fromYear} încoace; anii de dinainte nu sunt incluși.` : null
}

/** Nothing of the company's public money is shown: one text for every such company. */
export function noPublicMoneyText(model: CompanyProfileModel): string {
  const { directPurchases } = model.money
  return [
    t`Nu arătăm contracte publice, plăți din PNRR sau achiziții directe ale firmei.`,
    directPurchases ? t`Achizițiile directe sunt din ${directPurchases.fromYear} încoace; anii de dinainte nu sunt incluși.` : null,
  ]
    .filter((sentence): sentence is string => sentence !== null)
    .join(' ')
}

/** The records of a direct-purchase list that are in no sum; null when all are, or when the source did not say. */
export function recordsOutsideSumText(stats: Pick<ProcurementGrainStats, 'count' | 'withValue'>): string | null {
  if (stats.count === null || stats.withValue === null || stats.withValue >= stats.count) return null
  const outside = stats.count - stats.withValue
  if (stats.withValue === 0) {
    return plural(outside, {
      one: 'O înregistrare nu intră în sumă: refuzată, expirată sau fără valoare confirmată.',
      few: '# înregistrări nu intră în sumă: refuzate, expirate sau fără valoare confirmată.',
      other: '# de înregistrări nu intră în sumă: refuzate, expirate sau fără valoare confirmată.',
    })
  }
  return plural(outside, {
    one: 'O altă înregistrare nu intră în sumă: refuzată, expirată sau fără valoare confirmată.',
    few: 'Alte # înregistrări nu intră în sumă: refuzate, expirate sau fără valoare confirmată.',
    other: 'Alte # de înregistrări nu intră în sumă: refuzate, expirate sau fără valoare confirmată.',
  })
}

/** Records of a list as records: a refused or expired offer among them is no purchase. */
export function recordsCount(value: number): string {
  return plural(value, { one: '# înregistrare', few: '# înregistrări', other: '# de înregistrări' })
}

/** One instrument's own period, from the public money's rows by year. */
export function flowPeriod(flowType: string, rows: PrivateCompanyPublicMoney['byYear']): string | null {
  const own = rows.filter((row) => row.flowType === flowType && row.count > 0)
  const years = own.flatMap((row) => (row.year === null ? [] : [row.year]))
  return periodText(years.length > 0 ? Math.min(...years) : null, years.length > 0 ? Math.max(...years) : null, years.length < own.length)
}

/**
 * The contract awards the company won, as the winner's list serves them: from which year, how many, how many carry a
 * value, and the day the data is from when the API says it. Counted apart from the contracts of `moneyLede`.
 */
export function awardsLede(contracts: Pick<CompanyContractsRead, 'count' | 'withValue' | 'awardsAsOf' | 'floor'>): string {
  const from = contracts.floor.slice(0, 4)
  const awards = plural(contracts.count, { one: '# contract atribuit', few: '# contracte atribuite', other: '# de contracte atribuite' })
  return [
    t`Din ${from}, SEAP numește firma câștigătoare în ${awards}.`,
    contracts.withValue < contracts.count ? t`Valoarea e publicată pentru ${count(contracts.withValue)} din ${awards}.` : t`Toate au valoarea publicată.`,
    contracts.awardsAsOf ? t`Date până la ${dateText(contracts.awardsAsOf)}.` : null,
  ]
    .filter(Boolean)
    .join(' ')
}

/** The months of the company's own records in a SEAP list — not the source's coverage. */
export function recordsWindow(stats: Pick<ProcurementGrainStats, 'firstMonth' | 'lastMonth'>): string | null {
  const window = stats.firstMonth && stats.lastMonth ? `${monthText(stats.firstMonth)} – ${monthText(stats.lastMonth)}` : null
  return window ? t`Înregistrările firmei în SEAP, ${window}.` : null
}

/** The receipt instruments, in the order the public-money figure names them. */
const SUMMED_FLOWS = ['procurement_contract', 'direct_acquisition', 'pnrr_payment', 'budget_execution'] as const

function summedFlowName(flowType: (typeof SUMMED_FLOWS)[number]): string {
  switch (flowType) {
    case 'procurement_contract':
      return t`contracte`
    case 'direct_acquisition':
      return t`achiziții directe`
    case 'pnrr_payment':
      return t`plăți PNRR`
    case 'budget_execution':
      return t`plăți din buget`
  }
}

/**
 * The public-money figure's label: the instruments whose published values the figure adds up, and only those. A
 * receipt with no published amount adds nothing and is not named; PNRR commitments, obligations rather than money,
 * are outside the sum and so outside its name, though the money band lists them.
 */
export function moneyFigureLabel(model: CompanyProfileModel): string {
  const summed = new Set(model.money.flows.filter((flow) => flow.receipt && flow.total !== null).map((flow) => flow.flowType))
  const list = listing(SUMMED_FLOWS.filter((flowType) => summed.has(flowType)).map(summedFlowName))
  return t`Valori din ${list}`
}

/** The SEAP flows, whose amounts are what a contract or a purchase was awarded for, not what was paid. */
const AWARDED_FLOWS = new Set(['procurement_contract', 'direct_acquisition'])

/**
 * What the public money adds up to, in a sentence: the records it is in, by
 * instrument, and the sum of their published values — never called a payment,
 * since a contract's value is what it was awarded for — with the period only
 * when every record is dated, what an awarded value is when there are some,
 * and a lower-bound warning when some records carry no amount.
 */
export function moneyLede(model: CompanyProfileModel): string | null {
  const { money } = model
  if (money.receivedCount === 0) return null
  const receipts = money.flows.filter((flow) => flow.receipt && flow.count > 0)
  const through = listing(receipts.map((flow) => flowCount(flow.flowType, flow.count)))
  if (receipts.every((flow) => flow.total === null)) return t`Firma apare în ${through} din bani publici, fără nicio valoare publicată.`
  const sum = moneyText(money.received)
  // A period only when every record has a year; with none by year, no period at all.
  const base =
    money.undated.count > 0
      ? t`Firma apare în ${through} din bani publici, cu valori publicate de ${sum}; o parte nu are an în sursă.`
      : money.firstYear === null
        ? t`Firma apare în ${through} din bani publici, cu valori publicate de ${sum}.`
        : money.firstYear === money.lastYear
          ? t`În ${money.firstYear}, firma apare în ${through} din bani publici, cu valori publicate de ${sum}.`
          : t`Din ${money.firstYear}, firma apare în ${through} din bani publici, cu valori publicate de ${sum}.`
  const awarded = receipts.some((flow) => AWARDED_FLOWS.has(flow.flowType))
    ? t`Pentru contracte și achiziții directe, valoarea e cea atribuită, nu ce s-a plătit efectiv.`
    : null
  // Awards and other receipts both carry a value: the sum is a record-value sum across instruments, the numbers unchanged.
  const valued = receipts.filter((flow) => flow.total !== null)
  const mixed =
    valued.some((flow) => AWARDED_FLOWS.has(flow.flowType)) && valued.some((flow) => !AWARDED_FLOWS.has(flow.flowType))
      ? t`Suma adună valori din instrumente diferite, fără verificare de dubluri între ele: nu e un total de bani încasați.`
      : null
  const lowerBound =
    money.unvaluedCount > 0
      ? plural(money.unvaluedCount, {
          one: 'O înregistrare nu are valoare publicată, deci suma e o limită de jos.',
          few: '# înregistrări nu au valoare publicată, deci suma e o limită de jos.',
          other: '# de înregistrări nu au valoare publicată, deci suma e o limită de jos.',
        })
      : null
  return [base, directPurchasesPeriod(model), awarded, mixed, lowerBound].filter((sentence): sentence is string => sentence !== null).join(' ')
}

/** A year's records with no published amount, as a clause. */
export function unvaluedNote(records: number): string {
  return plural(records, {
    one: 'o înregistrare fără valoare publicată',
    few: '# înregistrări fără valoare publicată',
    other: '# de înregistrări fără valoare publicată',
  })
}

/** The company's part in a contract; null for a role the page does not know. */
export function contractRoleText({ role, winnerCount, helperCount }: Pick<CompanyPnrrContract, 'role' | 'winnerCount' | 'helperCount'>): string | null {
  switch (role) {
    case 'winning_bidder':
      if (winnerCount > 1) return t`una din ${winnerCount} firme câștigătoare`
      return helperCount > 0 ? t`singur câștigător, cu subcontractori sau terți susținători` : t`singur câștigător`
    case 'association_leader':
      return winnerCount > 1 ? t`lider de asociere, una din ${winnerCount} firme` : t`lider de asociere`
    case 'subcontractor':
      return t`subcontractor`
    case 'third_party_support':
      return t`terț susținător`
    default:
      return null
  }
}

// ──────────────────────────────────────── qualification ──

/** A statement metric by its name on the page. */
export function metricLabel(metric: FinancialSourceMetric): string {
  switch (metric) {
    case 'turnover':
      return t`Cifra de afaceri`
    case 'net_profit':
      return t`Profit net`
    case 'net_loss':
      return t`Pierdere netă`
    case 'employees':
      return t`Salariați`
    case 'total_revenue':
      return t`Venituri totale`
    case 'total_expenses':
      return t`Cheltuieli totale`
    case 'gross_profit':
      return t`Profit brut`
    case 'gross_loss':
      return t`Pierdere brută`
    case 'receivables':
      return t`Creanțe`
    case 'current_assets':
      return t`Active circulante`
    case 'fixed_assets':
      return t`Active imobilizate`
    case 'cash_and_bank':
      return t`Numerar și conturi la bănci`
    case 'prepaid_expenses':
      return t`Cheltuieli în avans`
    case 'deferred_income':
      return t`Venituri în avans`
    case 'subscribed_capital':
      return t`Capital social`
    case 'inventories':
      return t`Stocuri`
    case 'debts':
      return t`Datorii`
    case 'provisions':
      return t`Provizioane`
    case 'total_equity':
      return t`Capitaluri proprii`
    case 'patrimony_regie':
      return t`Patrimoniul regiei`
  }
}

/** Why a source value is not in the figures, in a phrase; null for a statement that was not assessed. */
export function metricStatusLabel(status: PrivateCompanyMetricStatus | null): string {
  switch (status) {
    case 'reported':
      return t`admisă`
    case 'missing':
      // Nothing available here: not proof the filing has no such line.
      return t`nicio valoare disponibilă aici`
    case 'not_admitted':
      return t`neadmisă pentru acest an`
    case 'held_profile':
      return t`reținută: forma bilanțului nu e admisă pentru acest indicator`
    case 'held_observation':
      return t`reținută după verificare`
    case 'held_quality':
      return t`reținută pentru un semnal de calitate`
    case 'held_component':
      return t`reținută: o componentă a rezultatului e reținută`
    case null:
      return t`necalificată`
  }
}

/**
 * What the evaluator made of the net result it derives from profit and loss.
 * It is never a source value: a held one has no value at all, and its
 * published components stay listed apart, each with its own state.
 */
export function netResultStatusLabel(status: PrivateCompanyMetricStatus): string {
  switch (status) {
    case 'reported':
      return t`admis: profitul minus pierderea, cum le-a calculat evaluatorul`
    case 'missing':
      return t`nu se poate calcula: nici profitul, nici pierderea nu sunt disponibile aici`
    case 'not_admitted':
      return t`neadmis pentru acest an`
    case 'held_profile':
      return t`reținut: pentru această formă de bilanț nu se calculează din profit și pierdere`
    case 'held_component':
      return t`reținut: profitul sau pierderea publicată e reținută`
    case 'held_observation':
      return t`reținut după verificare`
    case 'held_quality':
      return t`reținut pentru un semnal de calitate`
  }
}

/** Who published a statement. */
export function statementPublisherLabel(publisher: PrivateCompanyStatementPublisher | null): string {
  if (publisher === 'anaf') return t`ANAF`
  if (publisher === 'mfp') return t`Ministerul Finanțelor`
  return t`sursă nenumită`
}

/** A statement's state in its list heading: unassessed and why, on another basis, or how much stays out of the figures. */
export function statementStateLabel(statement: StatementValues): string {
  if (statement.notAssessed !== null) return t`necalificat (${notAssessedLabel(statement.notAssessed)})`
  if (statement.otherBasis) return t`calificat după altă politică sau altă ediție a datelor`
  const kept = statement.keptOut
  if (kept === 0) return statement.netHeld ? t`valorile publicate admise; rezultatul net reținut` : t`toate valorile admise`
  // The derived net is no published value: said beside the count, never counted in it — and only when held, not when never admitted.
  if (statement.netHeld && statement.netResult?.status !== 'not_admitted') {
    return plural(kept, {
      one: '# valoare ținută în afara cifrelor; rezultatul net reținut',
      few: '# valori ținute în afara cifrelor; rezultatul net reținut',
      other: '# de valori ținute în afara cifrelor; rezultatul net reținut',
    })
  }
  return plural(kept, {
    one: '# valoare ținută în afara cifrelor',
    few: '# valori ținute în afara cifrelor',
    other: '# de valori ținute în afara cifrelor',
  })
}

/** Statements qualified on another basis than the page's: named, never mixed into a series. */
export function otherBasisNotice(model: CompanyProfileModel): string | null {
  const years = model.qualification.otherBasisYears
  if (years.length === 0) return null
  return t`Bilanțurile pe ${yearRanges(years)} au fost calificate după altă politică sau altă ediție a datelor: nu intră în grafice, comparații și numărătoarea pierderilor alături de ceilalți ani; valorile lor sunt în tabel, estompate.`
}

/** Why a statement was not assessed, in a phrase. */
export function notAssessedLabel(reason: string): string {
  switch (reason) {
    case 'qualification_unavailable':
    case 'qualification_missing':
    case 'qualification_malformed':
      return t`calificarea nu este disponibilă acum`
    case 'no_active_policy':
    case 'policy_missing':
      return t`nu există o politică de calificare publicată`
    case 'policy_unqualified':
      return t`politica de calificare nu este aprobată`
    case 'unrepresentable_reported_value':
    case 'net_result_out_of_range':
      return t`o valoare nu poate fi reprezentată exact`
    default:
      return t`politica de calificare nu poate fi aplicată`
  }
}

/** Under which policy the figures, series and comparisons on the page were admitted; null when no statement was assessed. */
export function qualificationLede(model: CompanyProfileModel): string | null {
  const policy = model.qualification.policy
  if (!policy?.version) return null
  return policy.approvedOn
    ? t`Cifrele, graficele și comparațiile folosesc doar valorile admise de politica de calificare ${policy.version}, aprobată pe ${policy.approvedOn}. Admisă înseamnă extrasă și încadrată după regulile politicii, nu verificată economic.`
    : t`Cifrele, graficele și comparațiile folosesc doar valorile admise de politica de calificare ${policy.version}. Admisă înseamnă extrasă și încadrată după regulile politicii, nu verificată economic.`
}

/** The newest statement could not be assessed: its values are the source's and stay out of every figure. */
export function notAssessedNotice(model: CompanyProfileModel): string | null {
  const { latest } = model
  const reason = model.qualification.latestNotAssessed
  if (!latest || reason === null) return null
  return t`Bilanțul pe ${latest.fiscalYear} nu a putut fi calificat (${notAssessedLabel(reason)}): valorile lui sunt cele publicate de sursă și nu intră în cifre, grafice sau comparații.`
}
