import { cards, studyTitle, studySubtitle } from './share-art'
import { approvedChapters } from './edition/structure'
import { notice } from './edition/credits'
import { NATIONAL_CLAIMS, NATIONAL_SOURCES, tempoSource } from './national-findings'
import { studyAuthors } from '../../registry/study-authors'
import type { StudyClaim, StudyMeta, StudySource } from '../../registry/study-types'

const images = import.meta.glob<string>('./share/*.png', { eager: true, import: 'default', query: '?url' })

/**
 * „România dincolo de granițele administrative" — the flagship study.
 *
 * The original metropolitan series comes from the research register
 * (scrapper `experimental/romania-commuting-study/metro100/facts.md` and
 * `metro100/shares.csv`, edition of 7 December 2026) and keeps its claim IDs.
 * See national-findings.ts for the December 12 selection and its sources.
 * content.test.ts checks shares against their numerators and denominators. Do not add a number the register does not carry.
 */
export const STUDY: StudyMeta = {
  slug: 'populatia-si-mobilitatea-romaniei',
  status: 'published',
  publishedAt: '2026-12-21',
  title: { ro: studyTitle },
  subtitle: {
    ro: studySubtitle,
  },
  description: {
    ro: 'Cum s-a schimbat populația României din 1966? Locuințe, muncă și acces la servicii în toate comunele și orașele țării. Studiu realizat cu IA.',
  },
  revisedAt: '2026-12-21',
  edition: 'v1',
  revisions: [
    {
      date: '2026-12-21',
      edition: 'v1',
      kind: 'edition',
      summary: { ro: 'Ediția web integrală, cu sinteză vizuală, joc, surse și corecturi.' },
    },
    {
      date: '2026-12-08',
      edition: 'v0',
      kind: 'draft',
      summary: {
        ro: 'Ciornă de lucru, nepublicată: capitolul 4 (numerotarea din decembrie) și figura despre cele 100 de municipii și împrejurimile lor. Celelalte capitole sunt în lucru.',
      },
    },
  ],
  authors: studyAuthors(['claudiu-bogdan', 'claude', 'codex', 'gemini']),
  // Roles as the owner stated them (8 December 2026); the research's own records:
  // STRATEGY.md (the two proposed designs), synthesis/audit.md (Gemini's review, the replays and second calculations).
  aiUse: {
    notice: {
      ro: notice,
      en: "This study's text and analysis were generated with artificial intelligence and checked by Claudiu Constantin Bogdan, who holds editorial responsibility for it.",
    },
    steps: [
      {
        title: { ro: 'Analiza datelor', en: 'The analysis' },
        body: {
          ro: 'Analiza a fost făcută de Codex, agentul de programare al OpenAI. Codex a scris și a rulat scripturile care citesc sursele publice arhivate, listate mai jos, și calculează cifrele studiului, și a întocmit registrul cifrelor, cu sursele fiecăreia.',
          en: "The analysis was done by Codex, OpenAI's coding agent. Codex wrote and ran the scripts that read the archived public sources listed below and compute the study's figures, and compiled the register of figures with the sources of each.",
        },
      },
      {
        title: { ro: 'Verificări automate', en: 'Automated checks' },
        body: {
          ro: 'Calculele au fost refăcute separat: scripturi de verificare independente recalculează totalurile și pragurile din datele arhivate, iar delimitarea localităților a fost reconstruită de la zero și comparată fișier cu fișier cu rezultatul inițial. Lista localităților a fost verificată rând cu rând cu numărul original din Monitorul Oficial. Amprentele digitale ale fișierelor confirmă că datele arhivate nu s-au schimbat; ele nu pot confirma corectitudinea cifrelor publicate de instituții.',
          en: "The calculations were redone separately: independent verification scripts recompute the totals and thresholds from the archived data, and the delimitation of localities was rebuilt from scratch and compared file by file with the first result. The list of localities was checked row by row against the original issue of the Official Gazette. File hashes confirm that the archived data has not changed; they cannot confirm that the figures institutions publish are right.",
        },
      },
      {
        title: { ro: 'Recenzii făcute de IA', en: 'Reviews by AI' },
        body: {
          ro: 'La început, Claude (Anthropic) și Gemini (Google) au primit, separat, aceeași întrebare și același inventar de surse și au propus câte un plan de cercetare; verificarea surselor a decis ce a intrat în metodă. Gemini a revizuit apoi registrul cifrelor și tabelele, pe baza unor extrase agregate. Sugestiile lui au fost verificate în fișierele de date; Gemini nu a consultat documentele originale.',
          en: 'At the start, Claude (Anthropic) and Gemini (Google) were each given, separately, the same question and the same inventory of sources, and each proposed a research plan; checking the sources decided what entered the method. Gemini then reviewed the register of figures and the tables, from aggregate excerpts. Its suggestions were checked in the data files; Gemini did not consult the original documents.',
        },
      },
      {
        title: { ro: 'Textul și pagina', en: 'The text and the page' },
        body: {
          ro: 'Textul studiului și codul acestei pagini au fost scrise de Claude (Anthropic), pornind de la registrul cifrelor. Nicio cifră nu este scrisă de mână în text: fiecare este preluată din registru și duce la rândul ei din tabelul de mai jos, cu sursa și calculul.',
          en: 'The text of the study and the code of this page were written by Claude (Anthropic), from the register of figures. No figure is typed into the text by hand: each is taken from the register and leads to its row in the table below, with its source and calculation.',
        },
      },
      {
        title: { ro: 'Ilustrațiile', en: 'The illustrations' },
        body: {
          ro: 'Orașul de pe copertă și portretele-robot ale autorilor IA sunt desene făcute cu inteligență artificială. Nu reprezintă date, persoane sau locuri reale.',
          en: 'The city on the cover and the robot portraits of the AI authors are drawings made with artificial intelligence. They show no data and no real people or places.',
        },
      },
      {
        title: { ro: 'Verificarea umană și responsabilitatea', en: 'Human review and responsibility' },
        body: {
          ro: 'Claudiu Constantin Bogdan a citit și a editat textul, a verificat cifrele în raport cu sursele și a revizuit analiza: alegerile de metodă și concluziile recenziilor. El are responsabilitatea editorială pentru studiu. Erorile găsite după publicare sunt corectate și consemnate în pagina Ediții și corecturi.',
          en: 'Claudiu Constantin Bogdan read and edited the text, checked the figures against the sources and reviewed the analysis: the choices of method and the conclusions of the reviews. He holds editorial responsibility for the study. Errors found after publication are corrected and recorded on the Editions and corrections page.',
        },
      },
    ],
  },
  // The caveats the key-figures band used to carry (owner, 8 December 2026: an asterisk there, the words here).
  // The third is the claims' own limitation (NOT_MEMBERSHIP), said once for all of them.
  howToRead: [
    {
      ro: 'Procentele din studiu sunt părți din totalul României aflate în zonele metropolitane din lege: cele 100 de municipii din Anexa 1 a Legii 246/2022 și localitățile listate în jurul lor.',
      en: "The study's percentages are the parts of Romania's total that fall within the metropolitan areas in the law: the 100 municipalities in Annex 1 of Law 246/2022 and the localities listed around them.",
    },
    {
      ro: 'Fiecare procent are măsura și perioada lui de referință. Procentele nu sunt o serie în timp și nu se compară între ele ca o evoluție.',
      en: 'Each percentage has its own measure and reference period. The percentages are not a time series and are not compared with one another as a trend.',
    },
    {
      ro: 'Listele din lege descriu un teritoriu, nu apartenența la o asociație metropolitană și nici drumuri zilnice.',
      en: 'The lists in the law describe a territory, not membership of a metropolitan association, nor daily journeys.',
    },
    {
      ro: 'Fiecare cifră are, în tabelul de mai jos, sursa, perioada, calculul și limitele ei.',
      en: 'Each figure has its source, period, calculation and limits in the table below.',
    },
  ],
  readingMinutes: 76,
  chapters: approvedChapters,
  shareCards: Object.fromEntries(cards.map(({ key, title, detail, label }) => {
    const src = images['./share/' + key + '.png']
    if (!src) throw new Error('Missing study share image for ' + key)
    return [key, { src, title, detail, label }]
  })),
  relatedSlugs: [],
  pages: { demography: true, methodology: true, explorer: false, visuals: true, play: true },
}

export const SOURCES: readonly StudySource[] = [
  ...NATIONAL_SOURCES,
  {
    id: 'LAW',
    publisher: 'Parlamentul României',
    title: { ro: 'Legea nr. 246/2022 privind zonele metropolitane, Anexa 1' },
    url: 'https://legislatie.just.ro/Public/DetaliiDocument/305509',
    edition: 'Monitorul Oficial, Partea I, nr. 745/25.07.2022; forma consolidată la 24.12.2025',
    reuse: 'open',
  },
  {
    id: 'R21',
    publisher: 'Institutul Național de Statistică',
    title: { ro: 'Recensământul Populației și Locuințelor 2021, Tabelul 1.22' },
    url: 'https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.22.xlsx',
    edition: 'RPL 2021, populația rezidentă la 1 decembrie 2021',
    reuse: 'restricted',
  },
  tempoSource(
    'POP105A',
    'Populația rezidentă la 1 ianuarie, pe vârste (POP105A)',
    'TEMPO POP105A, 2022–2026. Estimarea pentru 2026 este provizorie.',
    2022,
    2026,
  ),
  tempoSource('POP107D', 'Populația după domiciliu la 1 ianuarie (POP107D)', 'TEMPO POP107D, 1 ianuarie, 2021–2026', 2021, 2026),
  tempoSource('FOM104D', 'Numărul mediu al salariaților (FOM104D)', 'TEMPO FOM104D, 2024', 2024),
  tempoSource('LOC101B', 'Locuințe existente la sfârșitul anului (LOC101B)', 'TEMPO LOC101B, 31 decembrie 2025', 2025),
]

const ALL_100: StudyClaim['geography'] = {
  ro: 'cele 100 de municipii din Anexa 1 a Legii 246/2022 și localitățile listate în jurul lor (1.255 de unități administrative)',
}
const CORES_100: StudyClaim['geography'] = { ro: 'cele 100 de municipii din Anexa 1 a Legii 246/2022, fără împrejurimi' }
const SURROUNDINGS_100: StudyClaim['geography'] = {
  ro: 'doar localitățile listate în jurul celor 100 de municipii din Anexa 1 a Legii 246/2022 (1.155 de unități administrative)',
}
const ALL_UNITS: StudyClaim['geography'] = {
  ro: 'toate cele 3.181 de comune, orașe și municipii ale României, cu Bucureștiul numărat o singură dată',
}
const NOT_MEMBERSHIP: StudyClaim['limitations'] = {
  ro: 'Listele descriu un teritoriu, nu apartenența la o asociație metropolitană și nici drumuri zilnice.',
}

/**
 * One commune's census residents and its two age groups by domicile, under the
 * same ids for both communes of finding 3 (`PAIR.<commune>.*`). The ages are a
 * different count from the census and a different date, never a part of it.
 */
function pairClaims(key: string, place: string, figures: { readonly residents: number; readonly children: number; readonly older: number }): readonly StudyClaim[] {
  const geography = { ro: place }
  const domicile = { ro: '1 ianuarie 2026' }
  const byAddress = {
    ro: 'După adresa din acte a cetățenilor români cu domiciliul în comună, nu după locul în care trăiesc; nu face parte din numărătoarea de la recensământ.',
  }
  return [
    { id: `PAIR.${key}.residents`, value: figures.residents, unit: 'count', reference: { ro: 'recensământul din 2021' }, measure: { ro: 'populația rezidentă' }, geography, sourceIds: ['R21'] },
    { id: `PAIR.${key}.children`, value: figures.children, unit: 'count', reference: domicile, measure: { ro: 'copiii sub 15 ani, după domiciliu' }, geography, sourceIds: ['POP107D'], limitations: byAddress },
    { id: `PAIR.${key}.older`, value: figures.older, unit: 'count', reference: domicile, measure: { ro: 'persoanele de 65 de ani și peste, după domiciliu' }, geography, sourceIds: ['POP107D'], limitations: byAddress },
  ]
}

// D07, editorial/lectura-2026/SELECTIE.md. demography/residents.csv, code RO,
// area all, both sexes. Keep the independent national total to check the sum.
function residentAges(year: number, total: number, children: number, workingAge: number, older: number): StudyClaim[] {
  const snapshot = {
    reference: { ro: `1 ianuarie ${year}` },
    geography: { ro: 'România, urban și rural, ambele sexe' },
    sourceIds: ['POP105A'],
    unit: 'count' as const,
    limitations: year === 2026 ? { ro: 'Estimare provizorie.' } : undefined,
  }
  return [
    { ...snapshot, id: `D07.${year}.total`, value: total, measure: { ro: 'populația rezidentă estimată' } },
    { ...snapshot, id: `D07.${year}.children`, value: children, measure: { ro: 'rezidenți sub 15 ani' } },
    { ...snapshot, id: `D07.${year}.middle`, value: workingAge, measure: { ro: 'rezidenți între 15 și 64 de ani' } },
    { ...snapshot, id: `D07.${year}.older`, value: older, measure: { ro: 'rezidenți de 65 de ani și peste' } },
  ]
}

/**
 * Register claims M01 and M03, each split into its measures (`M01.residents`,
 * `M01.domicile`…); the `.cores` rows are the same table's municipalities alone
 * (`shares.csv`, group `cores100`) and the `.surroundings` rows its listed
 * surroundings alone (group `surrounding_only`). A share is never derived here by
 * subtracting rounded shares: it is copied with its own counts.
 */
export const CLAIMS: readonly StudyClaim[] = [
  ...NATIONAL_CLAIMS,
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
  // Finding 1 (editorial/DESCOPERIRI.md; manuscris/01.md): the 3,181 units ranked by 2021 residents, from
  // population-shares/rank-size.csv (measure resident_2021). Three groups that add up to the whole: the 204 most
  // populous units, which first reach half the residents (Dofteana is the 204th); the other units with 5,000
  // residents or more; and the units under 5,000 (strictly: Frătești, with exactly 5,000, is not among them).
  // Confirmed by the research session on 11 December 2026.
  {
    id: 'PS.top.units',
    value: 6.41,
    unit: 'percent',
    numerator: 204,
    denominator: 3181,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'cele mai populate comune, orașe și municipii, care împreună au jumătate dintre rezidenți' },
    geography: ALL_UNITS,
    sourceIds: ['R21'],
  },
  {
    id: 'PS.top.residents',
    value: 50.01,
    unit: 'percent',
    numerator: 9_529_215,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'rezidenții celor mai populate 204 comune, orașe și municipii' },
    geography: ALL_UNITS,
    sourceIds: ['R21'],
  },
  {
    id: 'PS.middle.units',
    value: 14.96,
    unit: 'percent',
    numerator: 476,
    denominator: 3181,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'celelalte comune, orașe și municipii cu cel puțin 5.000 de rezidenți' },
    geography: ALL_UNITS,
    sourceIds: ['R21'],
  },
  {
    id: 'PS.middle.residents',
    value: 16.84,
    unit: 'percent',
    numerator: 3_209_301,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'rezidenții celorlalte comune, orașe și municipii cu cel puțin 5.000 de rezidenți' },
    geography: ALL_UNITS,
    sourceIds: ['R21'],
  },
  {
    id: 'PS.small.units',
    value: 78.62,
    unit: 'percent',
    numerator: 2501,
    denominator: 3181,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'comunele, orașele și municipiile cu mai puțin de 5.000 de rezidenți' },
    geography: ALL_UNITS,
    sourceIds: ['R21'],
  },
  {
    id: 'PS.small.residents',
    value: 33.14,
    unit: 'percent',
    numerator: 6_315_299,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'rezidenții comunelor, orașelor și municipiilor cu mai puțin de 5.000 de rezidenți' },
    geography: ALL_UNITS,
    sourceIds: ['R21'],
  },
  // Finding 2. Use the RU.* identifiers from the rural map prototype.
  // metro100/shares.csv: rebase communes_inside on all_communes, not all of Romania.
  {
    id: 'RU.communes.units',
    value: 2862,
    unit: 'count',
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'comunele, unitățile pe care statistica le numără ca mediu rural' },
    geography: ALL_UNITS,
    sourceIds: ['R21'],
  },
  {
    id: 'RU.communes.residents',
    value: 47.84,
    unit: 'percent',
    numerator: 9_114_713,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'rezidenții comunelor (mediul rural)' },
    geography: ALL_UNITS,
    sourceIds: ['R21'],
    limitations: { ro: '„Rural” urmează statutul administrativ al localității, nu felul în care arată locul.' },
  },
  {
    id: 'RU.inside.units',
    value: 1074,
    unit: 'count',
    reference: { ro: 'Legea nr. 246/2022, forma consolidată la 24.12.2025' },
    measure: { ro: 'comunele de pe listele Anexei 1' },
    geography: ALL_100,
    sourceIds: ['LAW'],
  },
  {
    id: 'RU.inside.residents',
    value: 46.49,
    unit: 'percent',
    numerator: 4_237_797,
    denominator: 9_114_713,
    reference: { ro: 'recensământul din 2021, pe listele Legii 246/2022 consolidate la 24.12.2025' },
    measure: { ro: 'rezidenții comunelor de pe liste, din rezidenții tuturor comunelor' },
    geography: { ro: 'cele 2.862 de comune ale României' },
    sourceIds: ['R21', 'LAW'],
    limitations: NOT_MEMBERSHIP,
  },
  {
    id: 'RU.outside.units',
    value: 1788,
    unit: 'count',
    reference: { ro: 'Legea nr. 246/2022, forma consolidată la 24.12.2025' },
    measure: { ro: 'comunele din afara listelor Anexei 1' },
    geography: { ro: 'cele 2.862 de comune ale României' },
    sourceIds: ['LAW'],
  },
  {
    id: 'RU.outside.share',
    value: 53.51,
    unit: 'percent',
    numerator: 4_876_916,
    denominator: 9_114_713,
    reference: { ro: 'recensământul din 2021, raportat la listele din 24 decembrie 2025' },
    measure: { ro: 'locuitorii comunelor din afara teritoriilor metropolitane din Anexa 1 a Legii 246/2022' },
    geography: { ro: 'toate comunele României, fiecare numărată o singură dată' },
    sourceIds: ['R21', 'LAW'],
    limitations: NOT_MEMBERSHIP,
  },
  // M01's rings (metro100/shares.csv, resident_2021: core_first_ring_ilfov, outside; README.md „The result
  // extends beyond the capital”). A locality on two lists counts once, in the nearer ring. Provisional ids,
  // pending the research session's confirmation.
  {
    id: 'M01.units.first-ring',
    value: 763,
    unit: 'count',
    reference: { ro: 'Legea nr. 246/2022, forma consolidată la 24.12.2025' },
    measure: { ro: 'unitățile administrative, fiecare numărată o singură dată' },
    geography: { ro: 'cele 100 de municipii din Anexa 1 a Legii 246/2022, localitățile din prima lor coroană și tot județul Ilfov' },
    sourceIds: ['LAW'],
  },
  {
    id: 'M01.residents.first-ring',
    value: 59.09,
    unit: 'percent',
    numerator: 11_258_258,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'populația rezidentă' },
    geography: { ro: 'cele 100 de municipii din Anexa 1 a Legii 246/2022, localitățile din prima lor coroană și tot județul Ilfov (763 de unități administrative)' },
    sourceIds: ['R21', 'LAW'],
    limitations: {
      ro: 'Lista Bucureștiului numește județul Ilfov, fără coroane; toate cele 40 de localități din Ilfov sunt numărate în prima coroană. Listele descriu un teritoriu, nu apartenența la o asociație metropolitană și nici drumuri zilnice.',
    },
  },
  {
    id: 'M01.units.outside',
    value: 1926,
    unit: 'count',
    reference: { ro: 'Legea nr. 246/2022, forma consolidată la 24.12.2025' },
    measure: { ro: 'unitățile administrative care nu sunt pe niciuna dintre cele 100 de liste' },
    geography: { ro: 'România, fără cele 1.255 de unități administrative din Anexa 1 a Legii 246/2022' },
    sourceIds: ['LAW'],
  },
  {
    id: 'M01.residents.outside',
    value: 31.6,
    unit: 'percent',
    numerator: 6_021_222,
    denominator: 19_053_815,
    reference: { ro: 'recensământul din 2021' },
    measure: { ro: 'populația rezidentă' },
    geography: { ro: 'România, fără cele 1.255 de unități administrative din Anexa 1 a Legii 246/2022 (1.926 de unități administrative)' },
    sourceIds: ['R21', 'LAW'],
  },
  ...residentAges(2022, 19_043_098, 3_089_748, 12_247_066, 3_706_284),
  ...residentAges(2023, 19_055_228, 3_088_343, 12_211_558, 3_755_327),
  ...residentAges(2024, 19_068_290, 3_035_354, 12_216_520, 3_816_416),
  ...residentAges(2025, 19_043_151, 2_940_986, 12_240_011, 3_862_154),
  ...residentAges(2026, 19_041_322, 2_871_139, 12_266_941, 3_903_242),
  // Finding 3 (editorial/DESCOPERIRI.md, act 1 no. 3; CAZURI.md): two communes of Alba with the same census
  // population. Residents: demography/census2021.csv (INS Table 1.22); ages: demography/local.csv, year 2026
  // (POP107D). Provisional ids, pending the research session's confirmation.
  ...pairClaims('avram-iancu', 'comuna Avram Iancu, județul Alba', { residents: 1271, children: 154, older: 292 }),
  ...pairClaims('salciua', 'comuna Sălciua, județul Alba', { residents: 1271, children: 90, older: 344 }),
]
