import { plural, t } from '@lingui/core/macro'
import { hubNumberLocale } from '@/features/private-companies/lib/hub-format'
import { drawableMarks } from './award-marks'
import { frameworksCount } from './buyer-text'
import { isFrameworkKind, type InstitutionYear, type OffersYear, type Pair } from './contract-award-context'
import type { ContractAward } from './contract-award-model'
import { fullDayText, signedLei } from './contract-award-text'
import type { DpLabel } from './direct-purchase-model'
import { labelText, ordinalText } from './direct-purchase-text'
import { contractsCount, countText, dayText, directPurchasesCount, lowerFirst, moneyText } from './home-format'
import { tidyTitle } from './home-model'

/** The sentences around one contract award: what a word of the law means, and what a figure stands beside. */

/** The contract by its title in reading case, else by its category's name. */
export function titleOfAward(award: Pick<ContractAward, 'title' | 'cpvName'>): string {
  return tidyTitle(award.title) ?? labelText(award.cpvName) ?? t`Contract atribuit`
}

/** The most records a list's first page holds. */
const FIRST_PAGE = 50

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('ro-RO') + text.slice(1)

export function offersCount(value: number): string {
  return plural(value, { one: '# ofertă', few: '# oferte', other: '# de oferte' })
}

export function lotsCount(value: number): string {
  return plural(value, { one: '# lot', few: '# loturi', other: '# de loturi' })
}

/** What kind of contract this is and what the word means, said once under the page's first sentence; an ordinary contract needs no gloss. */
export function kindMeaning(kind: string | null): string | null {
  if (kind === 'framework_agreement')
    return t`Un acord-cadru fixează condițiile în care instituția poate cumpăra de la firmă. Cumpărăturile se fac apoi prin contracte subsecvente, cel mult până la valoarea maximă a acordului.`
  if (kind === 'call_off') return t`Este un contract subsecvent: o comandă făcută în baza unui acord-cadru semnat mai devreme.`
  return null
}

/** The year as the page says it: the one in progress ends where the award data does. */
export function yearSpan(year: number, awardsAsOf: string | null): string {
  if (awardsAsOf === null || Number(awardsAsOf.slice(0, 4)) !== year) return String(year)
  const day = dayText(awardsAsOf, 'long')
  return t`${year}, până pe ${day}`
}

/** The award's place in the institution's year: „Al cincilea ca valoare din 46 de contracte atribuite de instituție în 2025."; null when it may not be ranked. */
export function placeText(year: InstitutionYear, { kind, rankable, span }: { readonly kind: string | null; readonly rankable: boolean; readonly span: string }): string | null {
  if (!rankable) return null
  const framework = isFrameworkKind(kind)
  if (year.rank === null)
    return framework ? t`Nu e între cele mai mari acorduri-cadru semnate de instituție în ${span}.` : t`Nu e între cele mai mari contracte atribuite de instituție în ${span}.`
  if (year.total === 1) return framework ? t`Singurul acord-cadru semnat de instituție în ${span}.` : t`Singurul contract atribuit de instituție în ${span}.`
  const place = capital(ordinalText(year.rank))
  if (framework) {
    const frameworks = frameworksCount(year.total)
    return t`${place} ca valoare din ${frameworks} semnate de instituție în ${span}.`
  }
  const contracts = contractsCount(year.total)
  return t`${place} ca valoare din ${contracts} atribuite de instituție în ${span}.`
}

/** What the chart holds when it is not the whole year: a year longer than one page, or records with no amount to place. */
export function partText(year: InstitutionYear, kind: string | null): string | null {
  const drawn = drawableMarks(year.marks).length
  if (drawn >= year.total) return null
  const total = isFrameworkKind(kind) ? frameworksCount(year.total) : contractsCount(year.total)
  const shown = countText(drawn)
  if (year.total <= FIRST_PAGE) return t`Desenul arată ${shown} din ${total}: restul nu au o valoare care să se poată compara.`
  return t`Desenul arată cele mai mari ${shown}; instituția are ${total} în an.`
}

/** The award among every contract of its kind in the country, in its year. */
export interface CategoryPlace {
  readonly name: DpLabel | null
  readonly total: number
  /** Among the 50 largest; null when it is not one of them. */
  readonly rank: number | null
  /** The category compared holds the award's own and others beside it. */
  readonly wider: boolean
}

/** Fewer contracts of a kind than this compare nothing. */
const CATEGORY_FROM = 10

export function categoryPlaceText(place: CategoryPlace, kind: string | null, span: string): string | null {
  const named = hubNumberLocale().startsWith('en') ? (place.name?.en ?? place.name?.ro) : (place.name?.ro ?? place.name?.en)
  if (!named || place.total < CATEGORY_FROM) return null
  const name = lowerFirst(named)
  const count = isFrameworkKind(kind) ? frameworksCount(place.total) : contractsCount(place.total)
  if (place.rank === null)
    return place.wider
      ? t`În toată țara: ${count} din categoria mai largă „${name}”, în ${span}. Acesta nu e între primele 50 ca valoare.`
      : t`În toată țara: ${count} pentru „${name}” în ${span}. Acesta nu e între primele 50 ca valoare.`
  const rank = ordinalText(place.rank)
  if (place.wider) return t`În toată țara: ${rank} ca valoare din ${count} din categoria mai largă „${name}”, în ${span}.`
  return t`În toată țara: ${rank} ca valoare din ${count} pentru „${name}” în ${span}.`
}

/** How often the institution's contracts drew one offer: a count beside this contract's own, never a verdict. */
export function singleOfferText(offers: OffersYear): string {
  const known = contractsCount(offers.known)
  if (offers.single === 0) return t`Din ${known} cu numărul de oferte publicat, niciunul nu a avut o singură ofertă. Comenzile din acorduri-cadru nu sunt numărate aici.`
  return plural(offers.single, {
    one: `Din ${known} cu numărul de oferte publicat, # a avut o singură ofertă. Comenzile din acorduri-cadru nu sunt numărate aici.`,
    few: `Din ${known} cu numărul de oferte publicat, # au avut o singură ofertă. Comenzile din acorduri-cadru nu sunt numărate aici.`,
    other: `Din ${known} cu numărul de oferte publicat, # au avut o singură ofertă. Comenzile din acorduri-cadru nu sunt numărate aici.`,
  })
}

/** The last reported price change, never added to the value; a change of zero is said as no change. */
export function changeText(award: Pick<ContractAward, 'changeLei' | 'changeDay'>): string | null {
  if (award.changeLei === null) return null
  const when = award.changeDay ? fullDayText(award.changeDay) : null
  if (award.changeLei === 0) return when ? t`Contractul a fost modificat (anunț din ${when}), fără schimbare de preț.` : t`Contractul a fost modificat, fără schimbare de preț.`
  const change = signedLei(award.changeLei)
  return when
    ? t`Ultima modificare raportată: ${change}, pe ${when}. Nu e adunată la valoarea de aici.`
    : t`Ultima modificare raportată: ${change}. Nu e adunată la valoarea de aici.`
}

/** What the institution and one firm did since `first`, by count; the direct purchases with their lei. */
export function pairText(pair: Pair, first: number): string {
  const direct = pair.direct > 0 ? directPurchasesCount(pair.direct) : null
  const parts = [
    pair.contracts > 0 ? contractsCount(pair.contracts) : null,
    pair.frameworks > 0 ? frameworksCount(pair.frameworks) : null,
    direct && pair.directLei !== null ? `${direct} (${moneyText(pair.directLei)})` : direct,
  ].filter((part): part is string => part !== null)
  if (parts.length === 0) return t`Din ${first} încoace: nimic publicat între ei.`
  const list = parts.join(', ')
  return t`Din ${first} încoace: ${list}.`
}

/** The firms with nothing else between them and the institution, in one sentence. */
export function onlyContractText(names: readonly string[], first: number, kind: string | null): string {
  const list = names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')}${t` și `}${names[names.length - 1]!}`
  if (isFrameworkKind(kind)) return t`Cu ${list}, e singurul acord-cadru din ${first} încoace, fără alte contracte.`
  return t`Cu ${list}, e singurul contract din ${first} încoace.`
}
