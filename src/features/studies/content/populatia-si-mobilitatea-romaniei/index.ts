import type { StudyClaim, StudyMeta, StudySource } from '../../registry/study-types'

/**
 * „România dincolo de granițele administrative" — the flagship study.
 *
 * Every number here is copied from the research's verified fact register
 * (scrapper `experimental/romania-commuting-study/metro100/facts.md` and
 * `metro100/shares.csv`, edition of 7 December 2026) and keeps the register's
 * claim ID. `claims.test.ts` checks each share against its numerator and
 * denominator. Do not add a number the register does not carry.
 */
export const STUDY: StudyMeta = {
  slug: 'populatia-si-mobilitatea-romaniei',
  status: 'draft',
  title: { ro: 'România dincolo de granițele administrative' },
  subtitle: {
    ro: 'Unde locuim, unde muncim și cum ne deplasăm într-o țară în care orașele depășesc limitele administrative.',
  },
  description: {
    ro: 'Unde locuim, unde muncim și cum ne deplasăm: orașele și împrejurimile lor în date oficiale verificate, pentru fiecare unitate administrativă a țării.',
  },
  revisedAt: '2026-12-08',
  edition: 'v0',
  revisions: [
    {
      date: '2026-12-08',
      edition: 'v0',
      kind: 'draft',
      summary: {
        ro: 'Ciornă de lucru, nepublicată: capitolul 2 și figura despre cele 100 de municipii și împrejurimile lor. Celelalte capitole sunt în lucru.',
      },
    },
  ],
  authors: [{ name: 'Transparenta.eu' }],
  readingMinutes: 25,
  chapters: [
    {
      id: '01-unde-locuieste-romania',
      anchor: 'unde-locuieste-romania',
      number: 1,
      title: { ro: 'Unde locuiește România' },
      summary: { ro: 'Cum se împart rezidenții României între unitățile administrative ale țării.' },
    },
    {
      id: '02-romania-metropolitana',
      anchor: 'romania-metropolitana',
      number: 2,
      title: { ro: 'România metropolitană invizibilă' },
      summary: { ro: 'Cele 100 de municipii și localitățile din jurul lor, așa cum le descrie legea.' },
    },
    {
      id: '03-orasele-se-schimba',
      anchor: 'orasele-se-schimba',
      number: 3,
      title: { ro: 'Orașele se schimbă' },
      summary: { ro: 'Cum s-a mutat populația între orașe și împrejurimile lor.' },
    },
    {
      id: '04-cine-unde-locuieste',
      anchor: 'cine-unde-locuieste',
      number: 4,
      title: { ro: 'Cine unde locuiește?' },
      summary: { ro: 'Vârsta, sexul și diferența dintre domiciliu și reședința obișnuită.' },
    },
    {
      id: '05-unde-muncim',
      anchor: 'unde-muncim',
      number: 5,
      title: { ro: 'Unde muncim' },
      summary: { ro: 'Unde sunt locurile de muncă și ce putem spune, sau nu, despre navetă.' },
    },
    {
      id: '06-drumurile-de-zi-cu-zi',
      anchor: 'drumurile-de-zi-cu-zi',
      number: 6,
      title: { ro: 'Drumurile de zi cu zi' },
      summary: { ro: 'Școală, spital, transport public și trafic: drumurile observate și cele deduse.' },
    },
    {
      id: '07-migratie-si-domiciliu',
      anchor: 'migratie-si-domiciliu',
      number: 7,
      title: { ro: 'Migrație și diferențe de înregistrare' },
      summary: { ro: 'Plecări, întoarceri și diferența dintre populația cu domiciliu și cea rezidentă.' },
    },
    {
      id: '08-reorganizare-administrativa',
      anchor: 'reorganizare-administrativa',
      number: 8,
      title: { ro: 'Ce înseamnă pentru organizarea teritorială' },
      summary: { ro: 'Servicii comune, fragmentare administrativă și limite alternative, separate de observații.' },
    },
  ],
  relatedSlugs: [],
  pages: { methodology: true, explorer: true },
}

export const SOURCES: readonly StudySource[] = [
  {
    id: 'LAW',
    publisher: 'Parlamentul României',
    title: { ro: 'Legea nr. 246/2022 privind zonele metropolitane, Anexa 1' },
    url: 'https://legislatie.juridice.ro/act/8fae3af857e3',
    edition: 'Monitorul Oficial, Partea I, nr. 745/25.07.2022; forma consolidată la 24.12.2025',
    reuse: 'unverified',
  },
  {
    id: 'R21',
    publisher: 'Institutul Național de Statistică',
    title: { ro: 'Recensământul Populației și Locuințelor 2021, Tabelul 1.22' },
    url: 'https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.22.xlsx',
    edition: 'RPL 2021, populația rezidentă la 1 decembrie 2021',
    reuse: 'unverified',
  },
  {
    id: 'POP107D',
    publisher: 'Institutul Național de Statistică',
    title: { ro: 'Populația după domiciliu la 1 ianuarie (POP107D)' },
    url: 'https://api-ins.gov2.ro/api/datasets/POP107D',
    edition: 'TEMPO POP107D, 1 ianuarie 2026',
    reuse: 'unverified',
  },
  {
    id: 'FOM104D',
    publisher: 'Institutul Național de Statistică',
    title: { ro: 'Numărul mediu al salariaților (FOM104D)' },
    url: 'https://api-ins.gov2.ro/api/datasets/FOM104D',
    edition: 'TEMPO FOM104D, 2024',
    reuse: 'unverified',
  },
  {
    id: 'LOC101B',
    publisher: 'Institutul Național de Statistică',
    title: { ro: 'Locuințe existente la sfârșitul anului (LOC101B)' },
    url: 'https://api-ins.gov2.ro/api/datasets/LOC101B',
    edition: 'TEMPO LOC101B, 31 decembrie 2025',
    reuse: 'unverified',
  },
]

const ALL_100: StudyClaim['geography'] = {
  ro: 'cele 100 de municipii din Anexa 1 a Legii 246/2022 și localitățile listate în jurul lor (1.255 de unități administrative)',
}
const CORES_100: StudyClaim['geography'] = { ro: 'cele 100 de municipii din Anexa 1 a Legii 246/2022, fără împrejurimi' }
const SURROUNDINGS_100: StudyClaim['geography'] = {
  ro: 'doar localitățile listate în jurul celor 100 de municipii din Anexa 1 a Legii 246/2022 (1.155 de unități administrative)',
}
const NOT_MEMBERSHIP: StudyClaim['limitations'] = {
  ro: 'Listele descriu un teritoriu, nu apartenența la o asociație metropolitană și nici drumuri zilnice.',
}

/**
 * Register claims M01 and M03, each split into its measures (`M01.residents`,
 * `M01.domicile`…); the `.cores` rows are the same table's municipalities alone
 * (`shares.csv`, group `cores100`) and the `.surroundings` rows its listed
 * surroundings alone (group `surrounding_only`). A share is never derived here by
 * subtracting rounded shares: it is copied with its own counts.
 */
export const CLAIMS: readonly StudyClaim[] = [
  {
    // metro100/facts.md, the register's geography preamble ("We count 1,255 distinct local authorities"); counted in
    // metro100/README.md and methods.md: 100 headings and 1,193 entries, 38 places listed twice, 1,255 codes once each.
    id: 'GEO.units',
    value: 1255,
    unit: 'count',
    reference: { ro: 'Legea nr. 246/2022, forma consolidată la 24.12.2025' },
    measure: { ro: 'unitățile administrative din listele Anexei 1, fiecare numărată o singură dată (București o dată)' },
    geography: { ro: 'cele 100 de municipii din Anexa 1 a Legii 246/2022 și localitățile listate în jurul lor' },
    sourceIds: ['LAW'],
  },
  {
    id: 'M01.residents',
    value: 68.4,
    unit: 'percent',
    numerator: 13_032_593,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'populația rezidentă' },
    geography: ALL_100,
    sourceIds: ['R21', 'LAW'],
    limitations: NOT_MEMBERSHIP,
  },
  {
    id: 'M01.residents.cores',
    value: 40.83,
    unit: 'percent',
    numerator: 7_779_780,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'populația rezidentă' },
    geography: CORES_100,
    sourceIds: ['R21', 'LAW'],
  },
  {
    id: 'M01.domicile',
    value: 70.23,
    unit: 'percent',
    numerator: 15_202_288,
    denominator: 21_646_220,
    reference: { ro: '1 ianuarie 2026' },
    measure: { ro: 'populația după domiciliu' },
    geography: ALL_100,
    sourceIds: ['POP107D', 'LAW'],
    limitations: {
      ro: 'Domiciliul din acte nu este locul în care oamenii trăiesc efectiv. Nu comparați cu procentul din recensământ ca pe o creștere.',
    },
  },
  {
    id: 'M01.domicile.cores',
    value: 43.82,
    unit: 'percent',
    numerator: 9_485_021,
    denominator: 21_646_220,
    reference: { ro: '1 ianuarie 2026' },
    measure: { ro: 'populația după domiciliu' },
    geography: CORES_100,
    sourceIds: ['POP107D', 'LAW'],
  },
  {
    id: 'M03.employees',
    value: 88.22,
    unit: 'percent',
    numerator: 4_811_034,
    denominator: 5_453_155,
    reference: { ro: 'media anului 2024' },
    measure: { ro: 'numărul mediu de salariați' },
    geography: ALL_100,
    sourceIds: ['FOM104D', 'LAW'],
    limitations: {
      ro: 'Salariații sunt numărați unde îi raportează angajatorul, nu unde locuiesc. Cifra nu măsoară naveta.',
    },
  },
  {
    id: 'M03.employees.cores',
    value: 71.23,
    unit: 'percent',
    numerator: 3_884_225,
    denominator: 5_453_155,
    reference: { ro: 'media anului 2024' },
    measure: { ro: 'numărul mediu de salariați' },
    geography: CORES_100,
    sourceIds: ['FOM104D', 'LAW'],
  },
  {
    id: 'M03.dwellings',
    value: 69.53,
    unit: 'percent',
    numerator: 7_076_088,
    denominator: 10_177_161,
    reference: { ro: 'sfârșitul anului 2025' },
    measure: { ro: 'locuințele existente' },
    geography: ALL_100,
    sourceIds: ['LOC101B', 'LAW'],
    limitations: { ro: 'Toate locuințele existente, nu doar cele ocupate.' },
  },
  {
    id: 'M03.dwellings.cores',
    value: 42.91,
    unit: 'percent',
    numerator: 4_367_445,
    denominator: 10_177_161,
    reference: { ro: 'sfârșitul anului 2025' },
    measure: { ro: 'locuințele existente' },
    geography: CORES_100,
    sourceIds: ['LOC101B', 'LAW'],
  },
  {
    id: 'M01.residents.surroundings',
    value: 27.57,
    unit: 'percent',
    numerator: 5_252_813,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'populația rezidentă' },
    geography: SURROUNDINGS_100,
    sourceIds: ['R21', 'LAW'],
  },
  {
    id: 'M01.domicile.surroundings',
    value: 26.41,
    unit: 'percent',
    numerator: 5_717_267,
    denominator: 21_646_220,
    reference: { ro: '1 ianuarie 2026' },
    measure: { ro: 'populația după domiciliu' },
    geography: SURROUNDINGS_100,
    sourceIds: ['POP107D', 'LAW'],
  },
  {
    id: 'M03.employees.surroundings',
    value: 17,
    unit: 'percent',
    numerator: 926_809,
    denominator: 5_453_155,
    reference: { ro: 'media anului 2024' },
    measure: { ro: 'numărul mediu de salariați' },
    geography: SURROUNDINGS_100,
    sourceIds: ['FOM104D', 'LAW'],
  },
  {
    id: 'M03.dwellings.surroundings',
    value: 26.61,
    unit: 'percent',
    numerator: 2_708_643,
    denominator: 10_177_161,
    reference: { ro: 'sfârșitul anului 2025' },
    measure: { ro: 'locuințele existente' },
    geography: SURROUNDINGS_100,
    sourceIds: ['LOC101B', 'LAW'],
  },
]
