import type { I18n } from '@lingui/core'
import { plural, t } from '@lingui/core/macro'
import { countyName, inCounty } from './buyer-text'
import { OTHER_CATEGORY, UNKNOWN_CATEGORY, type CategoryFigure } from './home-categories'
import { contractsCount, countText, directPurchasesCount, firmsCount, institutionsCount, lowerFirst, moneyText, percentText } from './home-format'
import { DIRECT_COMPARABLE_FROM } from './home-model'
import { floorDayText } from './floor-day-text'
import { periodLongText, periodText } from './profile-period-text'
import type { PartyYears } from './profile-model'
import { contractClients, contractHistoryFrom, contractHistoryWhole, hasAnyRecord, knownClientName, scanIsWhole, steadyClients, type SupplierView } from './supplier-model'

/**
 * A firm's page's sentences. Each states a fact computed from the read and
 * returns null when the data would contradict it or has nothing worth a line
 * — never a judgement: „o instituție a cumpărat 83% din valoarea vânzărilor
 * ei directe", not „depinde de". An amount is what SEAP awarded, never said
 * as paid or received. An institution is named in a sentence only when its name is
 * known, never by a bare CUI.
 */

export function countiesCount(value: number): string {
  return plural(value, { one: '# județ', few: '# județe', other: '# de județe' })
}

/** A firm's awards as its winner summary and its list count them: contracts and framework agreements together, and said so. */
export function awardsCount(value: number): string {
  return plural(value, { one: '# contract sau acord-cadru', few: '# contracte și acorduri-cadru', other: '# de contracte și acorduri-cadru' })
}

/** How often two firms won together, whatever each award is: „de 6 ori". */
export function timesCount(value: number): string {
  return plural(value, { one: 'o dată', few: 'de # ori', other: 'de # de ori' })
}

/** „alt județ", „alte 3 județe", „alte 25 de județe": the counties past the firm's own. */
function otherCounties(value: number): string {
  return plural(value, { one: 'alt județ', few: 'alte # județe', other: 'alte # de județe' })
}

/**
 * Why the page shows no contract awards, when it does not (PROC-KB0Z step 1):
 * still being read, none listed for the code (the API never says whether a
 * code it does not list won anything), not served now, a failed read, or a
 * period before the first published award day. Never „none".
 */
export function contractsStateText(profile: Pick<SupplierView, 'awardsState' | 'awardsFloor'>): string | null {
  switch (profile.awardsState) {
    case 'ready':
      return null
    case 'pending':
      return t`Contractele câștigate printr-o procedură se încarcă.`
    case 'missing':
      return t`Pentru acest cod fiscal nu sunt listate contracte atribuite printr-o procedură.`
    case 'before-floor': {
      const year = profile.awardsFloor?.slice(0, 4) ?? ''
      return t`Contractele atribuite înainte de ${year} nu sunt încă publicate.`
    }
    case 'off':
    case 'failed':
      return t`Contractele câștigate printr-o procedură nu pot fi citite acum.`
  }
}


/**
 * Why the chart's years without an award count have none, once the awards are read: not published (before the first day
 * the API publishes), or published and not counted by this page, which asks the newest years only. Never the first of a
 * year that is the second.
 */
export function uncountedYearsText(profile: Pick<SupplierView, 'awardsFloor' | 'contractYearsCovered'>, years: readonly number[]): string {
  const floor = Number(profile.awardsFloor?.slice(0, 4) ?? 0)
  const without = years.filter((year) => !profile.contractYearsCovered.has(year))
  const unpublished = without.some((year) => year < floor)
  const uncounted = without.some((year) => year >= floor)
  if (unpublished && uncounted) return t`contracte nepublicate sau al căror număr nu e afișat aici`
  return unpublished ? t`contracte nepublicate` : t`numărul contractelor nu e afișat aici`
}

/**
 * A period the awards' floor cuts: the awards count only from the floor, and nothing before it is published. Null when the
 * period is whole. Said wherever the page would otherwise say „none" or „only" of the contract awards.
 */
export function contractsClippedText(profile: Pick<SupplierView, 'awards'>): string | null {
  if (!profile.awards?.clipped) return null
  const day = floorDayText(profile.awards.window.floor)
  return t`Contractele se numără de la ${day}; cele de dinainte nu sunt încă publicate.`
}

/**
 * What the firm sold to the state in the page's period (the last twelve months
 * said with their months), in one sentence: the head's, after the registry's.
 * Contract awards not read (yet, or at all) are said so, never counted as none.
 */
export function headSentence(profile: SupplierView): string {
  const unreadable = contractsStateText(profile)
  if (unreadable === null) return soldSentence(profile)
  if ((profile.direct.count ?? 0) > 0) return `${soldSentence(profile)} ${unreadable}`
  const none = profile.directYears.some((point) => (point.count ?? 0) > 0)
    ? t`Nicio achiziție directă în ${periodLongText(profile.period)}.`
    : t`Nu apare în achizițiile directe (SEAP) din ${DIRECT_COMPARABLE_FROM} încoace.`
  return `${none} ${unreadable}`
}

function soldSentence(profile: SupplierView): string {
  const year = periodLongText(profile.period)
  if (!hasAnyRecord(profile)) {
    // Never a firm with no award where the awards of some year were not counted (before the floor, past the years counted).
    if (contractHistoryWhole(profile)) return t`Nu apare ca furnizor în achizițiile publice (SEAP) din ${DIRECT_COMPARABLE_FROM} încoace.`
    const from = contractHistoryFrom(profile)
    return from === null
      ? t`Nu apare în achizițiile directe (SEAP) din ${DIRECT_COMPARABLE_FROM} încoace.`
      : t`Nu apare în achizițiile directe (SEAP) din ${DIRECT_COMPARABLE_FROM} încoace, nici în contractele atribuite numărate din ${from}.`
  }
  const directCount = profile.direct.count ?? 0
  const contracts = profile.contracts.count
  if (directCount === 0 && contracts === 0) {
    // A period partly before the floor: none of its published awards, and nothing said of the rest.
    if (profile.awards?.clipped) {
      const floor = floorDayText(profile.awards.window.floor)
      return t`Nicio achiziție directă în ${year} și niciun contract atribuit publicat; contractele se numără de la ${floor}.`
    }
    return t`Nu a vândut nimic instituțiilor publice prin SEAP în ${year}.`
  }
  const together = profile.contracts.together
  // How many were won with others is said only when every award was read: else it is a floor.
  const won =
    contracts === 0
      ? null
      : together === 0 || !scanIsWhole(profile)
        ? t`a câștigat ${awardsCount(contracts)}`
        : together === contracts
          ? contracts === 1
            ? t`a câștigat ${awardsCount(contracts)}, în asociere`
            : t`a câștigat ${awardsCount(contracts)}, toate în asociere`
          : together === 1
            ? t`a câștigat ${awardsCount(contracts)}, unul în asociere`
            : t`a câștigat ${awardsCount(contracts)}, ${together} în asociere`
  if (directCount === 0) return t`În ${year} ${won ?? ''}.`
  const money = profile.direct.value !== null ? moneyText(profile.direct.value) : null
  const clients = profile.direct.clients
  const sold = money
    ? clients
      ? profile.direct.clientsAtLeast
        ? t`a vândut direct de ${money}, fără TVA, la peste ${institutionsCount(clients)}`
        : t`a vândut direct de ${money}, fără TVA, la ${institutionsCount(clients)}`
      : t`a vândut direct de ${money}, fără TVA`
    : t`a avut ${directPurchasesCount(directCount)}`
  return won ? t`În ${year} ${sold} și ${won}.` : t`În ${year} ${sold}.`
}

/**
 * A list with no row: no sale at all, or — with the contract awards not read — no direct purchase, the awards said as
 * they stand; or, for a period with direct purchases, that the list's rows are not named (PROC-001: never absence).
 */
export function noRowsText(profile: SupplierView, list: 'clients' | 'counties'): string {
  const period = periodText(profile.period)
  if ((profile.direct.count ?? 0) > 0) {
    return list === 'clients' ? t`Instituțiile care au cumpărat direct în ${period} nu sunt listate.` : t`Județul instituțiilor nu este publicat pentru achizițiile directe din ${period}.`
  }
  // The direct purchases unread: never „none".
  if (profile.direct.count === null) return t`Achizițiile directe din ${period} nu pot fi citite acum.`
  // Awards read whose buyer (or its county) the API does not give: never „no sale".
  if (profile.contracts.count > 0) {
    return list === 'clients' ? t`Instituțiile contractelor citite nu sunt publicate.` : t`Județul instituțiilor nu este publicat pentru contractele citite.`
  }
  // Awards unread, or counted only from the floor: never „no sale".
  const awards = contractsStateText(profile) ?? contractsClippedText(profile)
  return awards !== null ? `${t`Nicio achiziție directă în ${period}.`} ${awards}` : t`Nicio vânzare în ${period}.`
}

/** A figure of the head's sentences as written there: the page links it to the analysis on its own question. */
export interface HeadFact {
  readonly kind: 'direct' | 'buyers' | 'contracts' | 'category' | 'buyer'
  /** The words of the sentence the link sits on. */
  readonly text: string
}

/**
 * The figures `headSentence` writes, in its own words and order: the direct purchases' money (or their number, with no
 * published money), the institutions, the contracts. None for the sentences that say the firm sold nothing.
 */
export function headFacts(profile: SupplierView): readonly HeadFact[] {
  const directCount = profile.direct.count ?? 0
  const contracts = profile.contracts.count
  const facts: HeadFact[] = []
  if (directCount > 0) {
    const money = profile.direct.value !== null ? moneyText(profile.direct.value) : null
    facts.push({ kind: 'direct', text: money ?? directPurchasesCount(directCount) })
    if (money && profile.direct.clients) facts.push({ kind: 'buyers', text: institutionsCount(profile.direct.clients) })
  }
  if (contracts > 0) facts.push({ kind: 'contracts', text: awardsCount(contracts) })
  return facts
}

/** A category leads the head's second sentence when it holds at least this much of the direct-purchase money. */
const LEAD_CATEGORY_SHARE = 0.2

/**
 * The head's second sentence, on the period's direct purchases: what the firm mostly sells (a named category with a
 * fifth of the money or more) and its largest client by value, when its name is known. Null with neither.
 */

export function headLead(profile: SupplierView, i18n: I18n): { readonly text: string; readonly facts: readonly HeadFact[]; readonly category: CategoryFigure | null; readonly buyer: string | null } | null {
  if ((profile.direct.count ?? 0) === 0) return null
  const first = profile.directCategories.find((row) => (row.value ?? 0) > 0)
  const lead = first && (first.share ?? 0) >= LEAD_CATEGORY_SHARE && first.category.key !== OTHER_CATEGORY.key && first.category.key !== UNKNOWN_CATEGORY.key ? first : null
  const category = lead ? lowerFirst(i18n._(lead.category.label)) : null
  const top = profile.directClients.rankedBy === 'value' ? profile.directClients.rows[0] : undefined
  const buyer = top && top.share !== null ? knownClientName(profile, top.cui) : null
  if (!category && !buyer) return null
  // Each with its share of the period's direct-purchase money: how specialised the firm is, and how much hangs on one client.
  const categoryShare = percentText(lead?.share ?? 0, 0)
  const buyerShare = percentText(top?.share ?? 0, (top?.share ?? 0) < 0.1 ? 1 : 0)
  const text =
    category && buyer
      ? t`Vinde direct mai ales ${category} (${categoryShare} din bani); cel mai mare client direct, ${buyer}, a cumpărat ${buyerShare}.`
      : category
        ? t`Vinde direct mai ales ${category} (${categoryShare} din bani).`
        : t`Cel mai mare client direct, ${buyer ?? ''}, a cumpărat ${buyerShare} din bani.`
  return {
    text,
    facts: [...(category ? [{ kind: 'category' as const, text: category }] : []), ...(buyer ? [{ kind: 'buyer' as const, text: buyer }] : [])],
    category: lead,
    buyer: buyer && top ? top.cui : null,
  }
}

/**
 * How much of the firm's direct sales came from its largest clients — awarded
 * values, never said as paid — and the other
 * side: the institution the firm weighed most for, its share of that
 * institution's own direct purchases, and whether it led them.
 */
export function clientsLede(profile: SupplierView): string | null {
  const year = periodText(profile.period)
  const rows = profile.directClients.rows
  const [top] = rows
  const parts: string[] = []
  const topName = top ? knownClientName(profile, top.cui) : null
  if (profile.directClients.rankedBy === 'value' && top?.share != null && topName) {
    // Decided by the count: its purchases are every direct purchase of the period.
    if (top.count > 0 && top.count === profile.direct.count) parts.push(t`Toate achizițiile directe din ${year} au venit de la ${topName}.`)
    else {
      const three = rows.slice(0, 3).reduce((sum, row) => sum + (row.share ?? 0), 0)
      parts.push(
        rows.length >= 4 && three - top.share >= 0.05
          ? t`${topName} a cumpărat ${percentText(top.share, 0)} din valoarea vânzărilor directe ale firmei din ${year}; primele trei instituții, ${percentText(three, 0)}.`
          : t`${topName} a cumpărat ${percentText(top.share, 0)} din valoarea vânzărilor directe ale firmei din ${year}.`,
      )
    }
  } else if ((profile.direct.count ?? 0) === 0) {
    const ranking = contractClients(profile)
    const [first, second] = ranking.rows
    const firstName = first ? knownClientName(profile, first.cui) : null
    if (first && firstName && !scanIsWhole(profile)) {
      // The largest awards only: who gave the most of those, not of the period's.
      const largest = awardsCount(profile.contracts.scanned)
      const awards = awardsCount(first.count)
      parts.push(t`Dintre cele mai mari ${largest} din ${year}, ${firstName} i-a atribuit ${awards}.`)
    } else if (first && firstName) {
      // „All" only when its awards are every award of the period: one with no buyer given leaves it out.
      if (!second && first.count === profile.contracts.count) parts.push(t`Toate contractele și acordurile-cadru din ${year} au venit de la ${firstName}.`)
      else if (!second) parts.push(t`${firstName} i-a atribuit ${awardsCount(first.count)} în ${year}.`)
      // „The most" only when no other institution matched it.
      else if (second.count < first.count) parts.push(t`${firstName} i-a atribuit ${awardsCount(first.count)} în ${year}, cele mai multe.`)
      else parts.push(t`${firstName} i-a atribuit ${awardsCount(first.count)} în ${year}.`)
    }
  }
  const weighed = [...profile.weights.entries()]
    .filter(([cui, weight]) => weight.share !== null && weight.share >= 0.1 && knownClientName(profile, cui) !== null)
    .sort((a, b) => (b[1].share ?? 0) - (a[1].share ?? 0))[0]
  if (weighed) {
    const [cui, weight] = weighed
    const name = knownClientName(profile, cui) ?? cui
    const share = percentText(weight.share ?? 0, 0)
    parts.push(
      weight.first
        ? t`Pentru ${name}, firma a fost cel mai mare furnizor direct: ${share} din achizițiile ei directe.`
        : t`Pentru ${name}, firma a însemnat ${share} din achizițiile ei directe.`,
    )
  }
  return parts.length > 0 ? parts.join(' ') : null
}

/** The institutions that bought from the firm every year, or all but one, since its first. */
export function steadyLede(profile: SupplierView, rows: readonly PartyYears[]): string | null {
  const from = Math.max(profile.firstYear ?? DIRECT_COMPARABLE_FROM, DIRECT_COMPARABLE_FROM)
  const steady = steadyClients(rows, from, profile.latest)
  const [first, second] = steady.map((row) => knownClientName(profile, row.cui))
  if (!first) return null
  const span = `${from}–${profile.latest}`
  if (steady.length === 1) return t`${first} a cumpărat direct de la firmă în aproape fiecare an din ${span}.`
  if (steady.length === 2 && second) return t`${first} și ${second} au cumpărat direct de la firmă în aproape fiecare an din ${span}.`
  return t`${institutionsCount(steady.length)} au cumpărat direct de la firmă în aproape fiecare an din ${span}, între ele ${first}.`
}

/**
 * Local or national: the firm's own county's part, or how many counties its
 * buyers are in — always saying which sales it counts (the direct purchases,
 * or, for a firm with none, the contracts), since a firm's buyers of the one
 * may sit elsewhere than those of the other.
 */
export function whereLede(profile: SupplierView): string | null {
  const rows = profile.counties
  const [top] = rows
  if (!top) return null
  const year = periodText(profile.period)
  const direct = profile.countiesOf === 'direct'
  // Two counties tied for the most name no leader.
  const tied = rows[1] !== undefined && rows[1].count === top.count && (!direct || profile.countiesRankedBy === 'count')
  // The largest awards only: where most of those came from, no share of the period's.
  if (!direct && !profile.contracts.complete) {
    return tied
      ? t`Cele mai mari ${contractsCount(profile.contracts.scanned)} din ${year} sunt de la instituții din ${countiesCount(rows.length)}.`
      : t`Dintre cele mai mari ${contractsCount(profile.contracts.scanned)} din ${year}, cele mai multe sunt de la instituții din ${countyName(top.code)}.`
  }
  // „All" of the awards only when their counties account for every one.
  const whole = direct || rows.reduce((sum, row) => sum + row.count, 0) === profile.contracts.count
  // By the count: the one county's records are every record of the period.
  if (rows.length === 1 && top.count > 0 && top.count === (direct ? profile.direct.count : profile.contracts.count)) {
    const where = inCounty(top.code)
    if (top.code === profile.county) {
      return direct
        ? t`Toate instituțiile care au cumpărat direct de la firmă în ${year} sunt din ${where}, județul firmei.`
        : t`Toate instituțiile care i-au atribuit contracte în ${year} sunt din ${where}, județul firmei.`
    }
    return direct
      ? t`Toate instituțiile care au cumpărat direct de la firmă în ${year} sunt din ${where}.`
      : t`Toate instituțiile care i-au atribuit contracte în ${year} sunt din ${where}.`
  }
  const home = profile.county ? rows.find((row) => row.code === profile.county) : undefined
  if (home?.share != null && home.share >= 0.5) {
    const share = percentText(home.share, 0)
    const where = inCounty(home.code)
    const others = otherCounties(rows.length - 1)
    // „The rest" only when every award's county is known: else the share is said, and nothing of the others.
    if (!direct) return whole ? t`${share} din contracte au venit de la instituții din ${where}, județul firmei; restul, din ${others}.` : t`${share} din contracte au venit de la instituții din ${where}, județul firmei.`
    return profile.countiesRankedBy === 'value'
      ? t`Instituțiile din ${where}, județul firmei, au cumpărat ${share} din valoarea vânzărilor ei directe; restul, cele din ${others}.`
      : t`${share} din achizițiile directe au venit de la instituții din ${where}, județul firmei; restul, din ${others}.`
  }
  if (top.share === null) return null
  if (!direct) return tied ? t`A câștigat contracte de la instituții din ${countiesCount(rows.length)}.` : t`A câștigat contracte de la instituții din ${countiesCount(rows.length)}; cele mai multe, din ${countyName(top.code)}.`
  return profile.countiesRankedBy === 'value'
    ? t`A vândut direct instituțiilor din ${countiesCount(rows.length)}; cele din ${countyName(top.code)} au cumpărat cel mai mult (${percentText(top.share, 0)} din valoare).`
    : tied
      ? t`A vândut direct instituțiilor din ${countiesCount(rows.length)}.`
      : t`A vândut direct instituțiilor din ${countiesCount(rows.length)}; cele mai multe achiziții, din ${countyName(top.code)}.`
}

/** The awards won together with other winners, and the partner seen most often. */
export function partnersLede(profile: SupplierView): string | null {
  const { contracts } = profile
  const year = periodText(profile.period)
  const { count, scanned, together } = contracts
  if (together === 0) return null
  const first = contracts.partners[0]
  const largest = awardsCount(scanned)
  // The number the head and the figure name in full: here it stands alone.
  const all = countText(count)
  const opening = !contracts.complete
    ? together === 1
      ? t`Dintre cele mai mari ${largest} din ${year}, unul a fost câștigat împreună cu alți câștigători, în asociere.`
      : t`Dintre cele mai mari ${largest} din ${year}, ${together} au fost câștigate împreună cu alți câștigători, în asociere.`
    : together === count
      ? count === 1
        ? t`Singurul contract sau acord-cadru din ${year} a fost câștigat împreună cu alți câștigători, în asociere.`
        : t`Toate cele ${all} au fost câștigate împreună cu alți câștigători, în asociere.`
      : together === 1
        ? t`Unul din cele ${all} a fost câștigat împreună cu alți câștigători, în asociere.`
        : t`${together} din cele ${all} au fost câștigate împreună cu alți câștigători, în asociere.`
  // A foreign partner is told apart by its name (`partnersOf`): it has no Romanian code.
  const coded = contracts.partners.filter((partner) => !partner.key.startsWith('foreign:')).length
  const firms = firmsCount(coded)
  const partner =
    first && first.contracts > 1
      ? t`Cel mai des, cu ${first.label}: ${timesCount(first.contracts)}.`
      : coded > 1
        ? t`Partenerii cu cod fiscal sunt ${firms}, fiecare o singură dată.`
        : null
  return [opening, partner].filter(Boolean).join(' ')
}

/** The year of a firm's first sale: „sau mai devreme" for the first year of all, and while an earlier year's contracts were not counted. */
export function firstSaleText(year: number, contractYearsCovered: ReadonlySet<number>): string {
  const known = year > DIRECT_COMPARABLE_FROM && Array.from({ length: year - DIRECT_COMPARABLE_FROM }, (_, index) => DIRECT_COMPARABLE_FROM + index).every((earlier) => contractYearsCovered.has(earlier))
  return known ? String(year) : t`${year} sau mai devreme`
}
