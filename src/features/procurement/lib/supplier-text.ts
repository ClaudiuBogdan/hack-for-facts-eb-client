import type { I18n } from '@lingui/core'
import { plural, t } from '@lingui/core/macro'
import { countyName, inCounty } from './buyer-text'
import { OTHER_CATEGORY, UNKNOWN_CATEGORY, type CategoryFigure } from './home-categories'
import { contractsCount, directPurchasesCount, firmsCount, institutionsCount, lowerFirst, moneyText, percentText } from './home-format'
import { DIRECT_COMPARABLE_FROM } from './home-model'
import { hubNumberLocale } from '@/features/private-companies/lib/hub-format'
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

/** „alt județ", „alte 3 județe", „alte 25 de județe": the counties past the firm's own. */
function otherCounties(value: number): string {
  return plural(value, { one: 'alt județ', few: 'alte # județe', other: 'alte # de județe' })
}

/** „1 contract câștigat", „3 contracte câștigate", „21 de contracte câștigate". */
function contractsWon(value: number): string {
  return plural(value, { one: '# contract câștigat', few: '# contracte câștigate', other: '# de contracte câștigate' })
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

/** A day with its year, as the page says the awards' floor: „1 ianuarie 2021". */
function floorDayText(day: string): string {
  return new Intl.DateTimeFormat(hubNumberLocale(), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day.slice(0, 10)}T00:00:00Z`))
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
        ? t`a câștigat ${contractsCount(contracts)}`
        : together === contracts
          ? contracts === 1
            ? t`a câștigat ${contractsCount(contracts)}, în asociere`
            : t`a câștigat ${contractsCount(contracts)}, toate în asociere`
          : together === 1
            ? t`a câștigat ${contractsCount(contracts)}, unul în asociere`
            : t`a câștigat ${contractsCount(contracts)}, ${together} în asociere`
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
    if (top.share >= 0.995) parts.push(t`Toate achizițiile directe din ${year} au venit de la ${topName}.`)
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
      parts.push(t`Dintre cele mai mari ${contractsCount(profile.contracts.scanned)} din ${year}, ${firstName} i-a atribuit ${contractsCount(first.count)}.`)
    } else if (first && firstName) {
      // „All" only when its awards are every award of the period: one with no buyer given leaves it out.
      if (!second && first.count === profile.contracts.count) parts.push(t`Toate contractele din ${year} au venit de la ${firstName}.`)
      else if (!second) parts.push(t`${firstName} i-a atribuit ${contractsCount(first.count)} în ${year}.`)
      // „The most" only when no other institution matched it.
      else if (second.count < first.count) parts.push(t`${firstName} i-a atribuit ${contractsCount(first.count)} în ${year}, cele mai multe.`)
      else parts.push(t`${firstName} i-a atribuit ${contractsCount(first.count)} în ${year}.`)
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

/** What the firm sells most: by the direct purchases' money, or by the contracts' whole value. */
export function whatLede(rows: readonly CategoryFigure[], grain: 'direct' | 'contract', year: string, i18n: I18n): string | null {
  const named = (row: CategoryFigure) => row.category.key !== OTHER_CATEGORY.key && row.category.key !== UNKNOWN_CATEGORY.key
  const top = rows.find(named)
  if (!top || top.share === null) return null
  // „Altele" or the records with no CPV code may hold more: the named leader is then no headline.
  if (rows.some((row) => !named(row) && (row.share ?? 0) > (top.share ?? 0))) return null
  const label = lowerFirst(i18n._(top.category.label))
  if (grain === 'contract') {
    return top.share >= 0.5 ? t`Mai mult de jumătate din valoarea contractelor din ${year} e la ${label}.` : t`Cea mai mare valoare a contractelor din ${year} e la ${label}.`
  }
  if (top.share >= 0.995) return t`Tot ce a vândut direct în ${year} ține de ${label}.`
  if (top.share >= 0.5) return t`Vinde mai ales ${label}: ${percentText(top.share, 0)} din banii achizițiilor directe din ${year}.`
  // Below a half it is the category with the most money, not „the largest part" (DESIGN, §13).
  return t`Categoria cu cei mai mulți bani din ${year} e ${label} (${percentText(top.share, 0)}); firma vinde și altceva.`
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
  if (whole && rows.length === 1 && (top.share ?? 0) >= 0.995) {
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

/** The two routes, in plain words. */
export function howLede(profile: SupplierView): string | null {
  const year = periodText(profile.period)
  const direct = profile.direct.count ?? 0
  const contracts = profile.contracts.count
  const unreadable = contractsStateText(profile)
  if (unreadable !== null) {
    // Unknown, never none: the direct purchases said, the contract awards said as they stand.
    return direct > 0 ? `${t`În ${year}, ${directPurchasesCount(direct)}, adică vânzări fără licitație.`} ${unreadable}` : unreadable
  }
  if (direct > 0 && contracts > 0) {
    return t`În ${year}, ${directPurchasesCount(direct)}, adică vânzări fără licitație, și ${contractsWon(contracts)} printr-o procedură: licitație, negociere sau alta.`
  }
  // A period the floor cuts: no award counted from the floor, never „only direct".
  const clipped = contracts === 0 ? contractsClippedText(profile) : null
  if (direct > 0 && clipped !== null) return `${t`În ${year}, ${directPurchasesCount(direct)}, adică vânzări fără licitație.`} ${clipped}`
  if (direct > 0) return t`În ${year} a vândut doar prin achiziții directe: instituția alege firma fără licitație, pentru sume sub pragurile legii.`
  if (contracts > 0) return t`În ${year} n-a vândut nimic prin achiziții directe; a câștigat ${contractsCount(contracts)} printr-o procedură.`
  return null
}

/** The awards won together with other winners, and the partner seen most often. */
export function partnersLede(profile: SupplierView): string | null {
  const { contracts } = profile
  const year = periodText(profile.period)
  const { count, scanned, together } = contracts
  if (together === 0) return null
  const first = contracts.partners[0]
  const opening = !contracts.complete
    ? together === 1
      ? t`Dintre cele mai mari ${contractsCount(scanned)} din ${year}, unul a fost câștigat împreună cu alți câștigători, în asociere.`
      : t`Dintre cele mai mari ${contractsCount(scanned)} din ${year}, ${together} au fost câștigate împreună cu alți câștigători, în asociere.`
    : together === count
      ? count === 1
        ? t`Singurul contract din ${year} a fost câștigat împreună cu alți câștigători, în asociere.`
        : t`Toate contractele din ${year} au fost câștigate împreună cu alți câștigători, în asociere.`
      : together === 1
        ? t`Unul din cele ${contractsCount(count)} din ${year} a fost câștigat împreună cu alți câștigători, în asociere.`
        : t`${together} din cele ${contractsCount(count)} din ${year} au fost câștigate împreună cu alți câștigători, în asociere.`
  const partner =
    first && first.contracts > 1
      ? t`Cel mai des, cu ${first.label}: ${contractsCount(first.contracts)}.`
      : contracts.partners.length > 1
        ? t`Partenerii cu cod fiscal sunt ${firmsCount(contracts.partners.length)}, fiecare într-un singur contract.`
        : null
  return [opening, partner].filter(Boolean).join(' ')
}
