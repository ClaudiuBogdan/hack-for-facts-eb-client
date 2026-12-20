import type { LocalizedText } from '../../../registry/study-types'
import type { MetroCoverageRow } from '../figures/metro-coverage-data'

/**
 * The study's own words around its text: they are not in any chapter, so they
 * are kept here, where `content.test.ts` holds them to the same rule as the
 * prose (no measured figure typed in).
 */

/** The cover's key: the three place roles and the limit. */
export const COVER_KEY_WORDS = {
  core: { ro: 'orașul' },
  surroundings: { ro: 'localitățile din jur' },
  limit: { ro: 'limita administrativă' },
  rest: { ro: 'restul țării' },
} as const satisfies Record<string, LocalizedText>

export const HIGHLIGHT_WORDS = {
  /** The law's own term, with „din lege" so it is not read as the associations that function today. */
  territory: { ro: 'zonele metropolitane din lege' },
  /** Chapter 4's own opening, without its parenthesis. */
  lists: { ro: 'Legea zonelor metropolitane numește în Anexa 1 o sută de municipii și, pentru fiecare, localitățile din jurul lui. Împreună, listele cuprind' },
  units: { ro: 'unități administrative' },
  bucharest: { ro: 'cu București numărat o singură dată' },
  of: { ro: 'din' },
} as const satisfies Record<string, LocalizedText>

/**
 * After the ledger's measure in each highlight: whose total it is, and what
 * that share does in the territory. Written after chapter 4 and each claim's
 * limits: residents „locuia", domicile „avea domiciliul din acte", employees
 * „a fost raportat de angajatori", dwellings „ocupate sau nu, se aflau".
 */
export const HIGHLIGHT_PREDICATES: Readonly<Record<MetroCoverageRow['key'], LocalizedText>> = {
  residents: { ro: 'a României locuia în aceste zone' },
  domicile: { ro: 'a României avea domiciliul din acte în aceste zone' },
  employees: { ro: 'al României a fost raportat de angajatori din aceste zone' },
  dwellings: { ro: 'ale României, ocupate sau nu, se aflau în aceste zone' },
}

/** The coverage figure's own sentences. */
export const COVERAGE_WORDS = {
  ofRomania: { ro: 'din totalul României, în municipii și împrejurimi' },
  scale: {
    ro: 'Un pătrat este 1% din totalul României. Pătratul în care se termină o parte este umplut doar cât arată zecimalele ei, deci desenul nu rotunjește; valorile exacte sunt cele scrise alături. Fiecare parte este desenată din propria valoare, nu ca diferență.',
  },
} as const satisfies Record<string, LocalizedText>
