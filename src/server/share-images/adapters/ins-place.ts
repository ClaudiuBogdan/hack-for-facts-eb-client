// The INS card of a place: its population as the one large figure, and under it the employees who work there and its homes, each with its
// own time. The three are the counts of the page's own band; the registered unemployed, a share that wants an explanation, stay on the
// page. Null (the section's card) where one of the three is missing, marked by INS or old.
import { z } from 'zod'
import { comparisonPlaceName } from '@/features/statistics/lib/comparison-format'
import { isPeriodStale } from '@/features/statistics/lib/period'
import { graphqlQuery, isGraphQLInvalidInput } from '@/lib/graphql/graphql-client'
import { placesReadable } from '../places-file'
import type { InsPlaceCard, InsPlaceShareData } from '../templates/ins-place'
import type { ShareImageLocale } from '../types'

const CODES = ['POP107D', 'FOM104D', 'LOC101B'] as const

/** Three of the page's seventy sets, by the rule of the page's own read: on the server both roots choose the same series. */
const QUERY = `
  query InsPlaceShare($siruta: String!, $codes: [String!]!) {
    identity: insTerritories(filter: { sirutaCodes: [$siruta] }, limit: 1) { nodes { siruta_code level name_ro parent_code parent_name_ro } }
    latest: insLatestDatasetValues(entity: { sirutaCode: $siruta, territoryLevel: LAU }, datasetCodes: $codes, preferredClassificationCodes: ["TOTAL"]) {
      dataset { code }
      matchStrategy
      observation { value value_status time_period { iso_period } }
    }
  }
`
const READ = z.object({
  identity: z.object({ nodes: z.array(z.object({ siruta_code: z.string().nullable(), level: z.string(), name_ro: z.string().nullable(), parent_code: z.string().nullable(), parent_name_ro: z.string().nullable() })) }),
  latest: z.array(z.object({
    dataset: z.object({ code: z.string() }),
    matchStrategy: z.string(),
    observation: z.object({ value: z.string().nullable(), value_status: z.string().nullable(), time_period: z.object({ iso_period: z.string() }) }).nullable(),
  })),
})
export type InsPlaceRead = z.infer<typeof READ>

const TEXT = {
  ro: {
    municipality: 'Municipiu', town: 'Oraș', commune: 'Comună', county: (name: string) => `județul ${name}`,
    people: 'locuitori', on: (year: string) => `după domiciliu, la 1 ianuarie ${year}`, note: 'inclusiv cei plecați din țară',
    employees: 'salariați lucrează aici', average: (year: string) => `în medie, în ${year}`, homes: 'locuințe', end: (year: string) => `la sfârșitul lui ${year}`,
  },
  en: {
    municipality: 'Municipality', town: 'Town', commune: 'Commune', county: (name: string) => `${name} County`,
    people: 'people', on: (year: string) => `by permanent residence, 1 January ${year}`, note: 'including those who left the country',
    employees: 'employees work here', average: (year: string) => `on average in ${year}`, homes: 'homes', end: (year: string) => `at the end of ${year}`,
  },
} as const

/** INS names a place in capitals, and a town or municipality by its rank. */
const kindOf = (name: string) => (/^MUNICIPIUL\s/u.test(name) ? 'municipality' : /^ORA[SŞȘ]\s/u.test(name) ? 'town' : 'commune')
/** „C.a.rosetti", „Ștefan Cel Mare": initials and small words, as they are written once a name in capitals is not. */
const spelled = (name: string) => name.replace(/\.(\p{L})/gu, (_, letter: string) => `.${letter.toUpperCase()}`).replace(/\.(\p{Lu}\p{Ll})/gu, '. $1').replace(/ Cel /gu, ' cel ')

export function insPlaceCard({ read, locale, now }: { readonly read: InsPlaceRead; readonly locale: ShareImageLocale; readonly now: Date }): InsPlaceCard | null {
  const place = read.identity.nodes[0]
  if (!place?.siruta_code || place.level !== 'LAU' || !place.name_ro || !place.parent_name_ro) return null

  // A yearly count as the page shows it plainly: one series, no mark of INS's on it, not „posibil neactualizat".
  const [people, employees, homes] = CODES.flatMap((code) => {
    const { matchStrategy, observation } = read.latest.find(({ dataset }) => dataset.code === code) ?? {}
    const year = observation?.time_period.iso_period ?? ''
    if (!observation?.value || observation.value_status || matchStrategy === 'AMBIGUOUS_GEOGRAPHY') return []
    if (!/^[1-9]\d*$/u.test(observation.value) || !/^\d{4}$/u.test(year) || isPeriodStale({ latestPeriod: year, referenceDate: now })) return []
    return [{ value: Number(observation.value), year }]
  })
  if (!people || !employees || !homes) return null

  const text = TEXT[locale]
  /** „4.630" „de salariați", „5.119" „locuințe": what follows a number that ends in 20 to 99 or 00 takes „de". */
  const said = ({ value }: { readonly value: number }, words: string) => ({
    figure: new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { useGrouping: true }).format(value),
    unit: locale === 'ro' && (value % 100 === 0 || value % 100 > 19) ? `de ${words}` : words,
  })
  const capital = place.parent_code === 'B'
  const kind = text[kindOf(place.name_ro)]
  return {
    who: capital ? kind : `${kind} · ${text.county(place.parent_name_ro)}`,
    name: capital && locale === 'en' ? 'Bucharest' : spelled(comparisonPlaceName(place.name_ro).name),
    siruta: place.siruta_code,
    people: { ...said(people, text.people), when: text.on(people.year), note: text.note },
    others: [
      { ...said(employees, text.employees), when: text.average(employees.year) },
      { ...said(homes, text.homes), when: text.end(homes.year) },
    ],
  }
}

export async function loadInsPlaceShare({ params, locale, signal }: { readonly params: { readonly siruta: string }; readonly locale: ShareImageLocale; readonly signal: AbortSignal }): Promise<InsPlaceShareData | null> {
  const [answer, complete] = await Promise.all([
    graphqlQuery<unknown>(QUERY, { siruta: params.siruta, codes: CODES }, { auth: 'none', signal }).catch((error: unknown) => {
      // A code that names no place of INS's, or a sector of the capital, is refused, as the page's own read is.
      if (isGraphQLInvalidInput(error)) return null
      throw error
    }),
    placesReadable(),
  ])
  const card = answer === null ? null : insPlaceCard({ read: READ.parse(answer), locale, now: new Date() })
  return card && { card, complete }
}
