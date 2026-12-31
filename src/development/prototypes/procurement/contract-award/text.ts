import { plural, t } from '@lingui/core/macro'
import { hubNumberLocale } from '@/features/private-companies/lib/hub-format'
import { fullDayText, signedLei } from '@/features/procurement/lib/contract-award-text'
import type { ContractAward } from '@/features/procurement/lib/contract-award-model'
import { leiExact, ordinalText } from '@/features/procurement/lib/direct-purchase-text'
import { frameworksCount } from '@/features/procurement/lib/buyer-text'
import { contractsCount, countText, dayText, directPurchasesCount, lowerFirst, moneyText } from '@/features/procurement/lib/home-format'
import { drawable, isCeiling } from '../shared/award-rows'
import type { InstitutionYear, NoticeRecords, OffersYear, Pair } from './model'
import type { CategoryPlace } from './reads'

/** Every sentence of the page: what a word of the law means, and what a figure stands beside. */

export function offersCount(value: number): string {
  return plural(value, { one: '# ofertă', few: '# oferte', other: '# de oferte' })
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase('ro-RO') + text.slice(1)

/** What kind of contract this is, said once where the word first stands; an ordinary contract needs no gloss. */
export function kindMeaning(kind: string | null): string | null {
  if (kind === 'framework_agreement') return t`Un acord-cadru fixează condițiile în care instituția poate cumpăra de la firmă. Cumpărăturile se fac apoi prin contracte subsecvente, cel mult până la valoarea de aici.`
  if (kind === 'call_off') return t`Un contract subsecvent este o comandă făcută în baza unui acord-cadru semnat mai devreme.`
  return null
}

/** What a procedure asks of an institution, in one sentence; null for one the page has no words for. */
export function procedureMeaning(type: string | null): string | null {
  switch (type?.trim().toLowerCase()) {
    case 'licitatie deschisa':
    case 'licitatie deschisa accelerata':
      return t`La o licitație deschisă, orice firmă interesată poate depune o ofertă.`
    case 'procedura simplificata':
    case 'procedura simplificata proprie':
      return t`O licitație cu mai puțini pași, pentru valori sub pragurile europene.`
    case 'licitatie restransa':
    case 'licitatie restransa accelerata':
      return t`Orice firmă poate cere să participe; doar cele selectate pot depune oferte.`
    case 'procedura competitiva cu negociere':
      return t`Firmele selectate depun oferte, pe care instituția le poate negocia.`
    case 'negociere fara publicare prealabila':
      return t`Instituția a negociat direct, fără anunț de participare. Legea permite asta doar în anumite cazuri.`
    default:
      return null
  }
}

/** The day the year is read to: the year in progress ends where the award data does. */
export function yearSpan(year: number, awardsAsOf: string | null): string {
  if (awardsAsOf === null || Number(awardsAsOf.slice(0, 4)) !== year) return String(year)
  const day = dayText(awardsAsOf)
  return t`${year}, până pe ${day}`
}

/** The award's place in the institution's year: „Al cincilea ca valoare din 46 de contracte atribuite în 2025."; null when it may not be ranked. */
export function placeText(year: InstitutionYear, { kind, rankable, span }: { readonly kind: string | null; readonly rankable: boolean; readonly span: string }): string | null {
  if (!rankable) return null
  if (year.rank === null) {
    return isCeiling(kind) ? t`Nu e între cele mai mari acorduri-cadru semnate de instituție în ${span}.` : t`Nu e între cele mai mari contracte atribuite de instituție în ${span}.`
  }
  const place = capital(ordinalText(year.rank))
  if (year.total === 1) return isCeiling(kind) ? t`Singurul acord-cadru semnat de instituție în ${span}.` : t`Singurul contract atribuit de instituție în ${span}.`
  const count = isCeiling(kind) ? frameworksCount(year.total) : contractsCount(year.total)
  return isCeiling(kind) ? t`${place} ca valoare din ${count} semnate de instituție în ${span}.` : t`${place} ca valoare din ${count} atribuite de instituție în ${span}.`
}

/** What the chart holds when the year is longer than one page: never read as the whole year. */
export function partText(year: InstitutionYear, kind: string | null): string | null {
  if (year.marks.length >= year.total) return null
  const total = isCeiling(kind) ? frameworksCount(year.total) : contractsCount(year.total)
  const shown = countText(drawable(year.marks).length)
  return t`Desenul arată cele mai mari ${shown}; instituția are ${total} în an.`
}

export function categoryName(place: CategoryPlace): string | null {
  const name = hubNumberLocale().startsWith('en') ? place.name?.en ?? place.name?.ro : place.name?.ro ?? place.name?.en
  return name ? lowerFirst(name) : null
}

/** The award among its kind, in the country: its place when it is one of the 50 largest, else how many there are. */
export function categoryPlaceText(place: CategoryPlace, kind: string | null, span: string): string | null {
  const name = categoryName(place)
  if (name === null || place.total < 10) return null
  const count = isCeiling(kind) ? frameworksCount(place.total) : contractsCount(place.total)
  if (place.rank === null) return t`În toată țara: ${count} pentru „${name}” în ${span}. Acesta nu e între primele 50 ca valoare.`
  const rank = ordinalText(place.rank)
  return t`În toată țara: ${rank} ca valoare din ${count} pentru „${name}” în ${span}.`
}

/** How often the institution's contracts drew one offer: a count beside this contract's own, never a verdict. */
export function singleOfferText(offers: OffersYear): string {
  const known = contractsCount(offers.known)
  if (offers.single === 0) return t`Din ${known} cu numărul de oferte publicat, niciunul nu a avut o singură ofertă. Comenzile din acorduri-cadru nu sunt numărate aici.`
  const single = plural(offers.single, { one: '# a avut', few: '# au avut', other: '# au avut' })
  return t`Din ${known} cu numărul de oferte publicat, ${single} o singură ofertă. Comenzile din acorduri-cadru nu sunt numărate aici.`
}

/** The last reported price change, never added to the value; a change of zero is said as no change. */
export function changeText(award: Pick<ContractAward, 'changeLei' | 'changeDay'>): string | null {
  if (award.changeLei === null) return null
  const when = award.changeDay ? fullDayText(award.changeDay) : null
  if (award.changeLei === 0) return when ? t`Contractul a fost modificat (anunț din ${when}), fără schimbare de preț.` : t`Contractul a fost modificat, fără schimbare de preț.`
  const change = signedLei(award.changeLei)
  return when ? t`Ultima modificare raportată: ${change}, pe ${when}. Nu e adunată la valoarea de aici.` : t`Ultima modificare raportată: ${change}. Nu e adunată la valoarea de aici.`
}

/** What the institution and one firm did since 2018, by count; the direct purchases with their lei. */
export function pairText(pair: Pair, first: number): string {
  const parts = [
    pair.contracts > 0 ? contractsCount(pair.contracts) : null,
    pair.frameworks > 0 ? frameworksCount(pair.frameworks) : null,
    pair.direct > 0 ? (pair.directLei === null ? directPurchasesCount(pair.direct) : `${directPurchasesCount(pair.direct)} (${moneyText(pair.directLei)})`) : null,
  ].filter((part): part is string => part !== null)
  if (parts.length === 0) return t`Din ${first} încoace: nimic publicat între ei.`
  const list = parts.join(', ')
  return t`Din ${first} încoace: ${list}.`
}

export function ordersCount(value: number): string {
  return plural(value, { one: '# comandă', few: '# comenzi', other: '# de comenzi' })
}

/** What a notice counts, each by its own word: „3 contracte și 9 comenzi". */
export function countedText(notice: NoticeRecords): string {
  const orders = notice.counted.filter((row) => row.kind === 'call_off').length
  const contracts = notice.counted.length - orders
  if (orders === 0) return contractsCount(contracts)
  if (contracts === 0) return ordersCount(orders)
  return t`${contractsCount(contracts)} și ${ordersCount(orders)}`
}

/** What the notice holds and what of it is a sum: „10 înregistrări: 9 comenzi, în total 577,7 mil. lei, și 1 acord-cadru…". */
export function noticeText(notice: NoticeRecords): string {
  const records = plural(notice.total, { one: '# înregistrare', few: '# înregistrări', other: '# de înregistrări' })
  const frameworks = frameworksCount(notice.frameworks.length)
  if (notice.counted.length === 0) return notice.frameworks.length > 1 ? t`${records} în același anunț. Fiecare acord-cadru are plafonul lui; plafoanele nu se adună.` : t`${records} în același anunț.`
  const counted = countedText(notice)
  const sum = moneyText(notice.countedLei)
  if (notice.frameworks.length === 0) return t`${records} în același anunț: ${counted}, în total ${sum}.`
  return t`${records} în același anunț: ${counted}, în total ${sum}, și ${frameworks}. Plafonul unui acord-cadru e o limită, așa că nu intră în total.`
}

/** Shown in the list, left out of the sum; the reason differs by record and is not guessed. */
export function uncountedText(notice: NoticeRecords): string | null {
  return notice.uncounted.length === 0 ? null : plural(notice.uncounted.length, { one: 'O înregistrare e arătată, dar nu intră în total.', few: '# înregistrări sunt arătate, dar nu intră în total.', other: '# de înregistrări sunt arătate, dar nu intră în total.' })
}

/** The firms with nothing else between them and the institution, in one sentence. */
export function onlyContractText(names: readonly string[], first: number): string {
  if (names.length === 1) return t`Cu ${names[0]!}, e singurul contract din ${first} încoace.`
  const list = `${names.slice(0, -1).join(', ')}${t` și `}${names[names.length - 1]}`
  return t`Cu ${list}, e singurul contract din ${first} încoace.`
}

export function lotsCount(value: number): string {
  return plural(value, { one: '# lot', few: '# loturi', other: '# de loturi' })
}

export { fullDayText, leiExact }
