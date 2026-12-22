import type { StudyChapter } from '../../../registry/study-types'

// Historical anchors belong to the edition that circulated in December.
// A bare old link goes to the main topic. A chart or correction can be more specific.
export const decemberAnchors = [
  'inceput',
  '1-unde-locuim',
  '2-cum-poate-scădea-populația-când-vin-mai-mulți-oameni-decât-pleacă',
  '3-românia-generațiilor',
  '4-românia-metropolitană',
  '5-românia-rurală',
  '6-ce-rol-au-liceele-din-orașe-pentru-comunele-din-jur',
  '7-unde-construim-și-unde-muncim',
  '8-drumurile-vieții-de-zi-cu-zi',
  '9-unde-se-termină-orașul',
  '10-ce-ne-spun-datele-despre-comasarea-comunelor',
  'ce-am-aflat-despre-românia',
] as const

const nextNumber = [0, 1, 2, 2, 3, 4, 4, 5, 6, 3, 8, 9] as const
const parts = ['I. Populația României', 'II. Orașele și satele României', 'III. Viața de zi cu zi', 'IV. Administrația și comunitățile']

// One directory for navigation, methods and visual links. The print edition is independent.
const plan = [
  ['unde-locuim', 'unde-locuim', 'Unde locuim?', 'Cum se împart populația și locurile de muncă între localitățile țării?', 'istorie-și-distribuție', 'd01'],
  ['cum-se-schimba-populatia', 'cum-se-schimbă-populația-româniei', 'Cum se schimbă populația României?', 'Cum se schimbă generațiile când populația totală variază puțin?', 'migrație-și-populație-rezidentă', 'd07'],
  ['romania-metropolitana', 'românia-metropolitană', 'România metropolitană', 'Unde crește populația din jurul orașelor și cum contează limitele alese?', 'teritorii-și-mutări', 'd09'],
  ['romania-rurala', 'românia-rurală-și-rolul-orașelor-mici', 'România rurală și rolul orașelor mici', 'Ce legături există între sate și orașele din apropiere?', 'aceleași-comune-la-două-recensăminte', 'rural'],
  ['unde-construim-si-unde-muncim', 'unde-construim-și-unde-muncim', 'Unde construim și unde muncim?', 'Unde apar locuințe și câți oameni lucrează în altă localitate?', 'locuințe-și-muncă', 'd12'],
  ['acces-la-servicii', 'cât-de-aproape-sunt-serviciile-de-care-avem-nevoie', 'Cât de aproape sunt serviciile de care avem nevoie?', 'Ce găsim în localitate și cum ajungem la serviciile din jur?', 'școală-sănătate-și-transport', 'servicii'],
  ['resursele-comunitatilor', 'ce-resurse-au-comunitățile-româniei', 'Ce resurse au comunitățile României?', 'De ce au comune de aceeași mărime bugete atât de diferite?', 'bugete', 'budget'],
  ['organizarea-administrativa', 'ce-ne-spun-datele-despre-organizarea-administrativă', 'Ce ne spun datele despre organizarea administrativă?', 'Cum schimbă pragurile de populație accesul la servicii în scenariile analizate?', 'cum-am-comparat-propunerile-de-reorganizare', 'vecini'],
] as const

export const approvedChapters: readonly StudyChapter[] = plan.map(([slug, anchor, title, summary], index) => {
  const number = index + 1
  return { number, id: '0' + number + '-' + slug, anchor: number + '-' + anchor, title: { ro: title }, summary: { ro: summary } }
})

export function navigationFor(directory: readonly StudyChapter[]) {
  const revised = directory.length === approvedChapters.length
  const anchors = [decemberAnchors[0], ...directory.map((chapter) => chapter.anchor), decemberAnchors[11]]
  const expected = revised ? approvedChapters.map((chapter) => chapter.anchor) : decemberAnchors.slice(1, -1)
  if (directory.length !== expected.length || directory.some((c, i) => c.number !== i + 1 || c.anchor !== expected[i])) {
    throw new Error('Incomplete study directory or changed chapter anchors')
  }

  function fromDecember(n: number, method?: string) {
    if (!decemberAnchors[n]) throw new Error('Unknown December chapter ' + n)
    if (!revised) return n
    if (n === 3 && method === 'copii-și-școli') return 5
    if (n === 8 && method === 'locul-de-muncă') return 5
    if (n === 10 && method === 'bugete') return 7
    return nextNumber[n]
  }

  function reference([label, href]: string[], method?: string) {
    const prefix = '?v=studiu#'
    if (!revised || !href.startsWith(prefix)) return [label, href]
    const old = decemberAnchors.findIndex((a) => a === href.slice(prefix.length))
    if (old < 0) return [label, href]
    const n = fromDecember(old, method)
    return [label.replace(/^(capitolul )\d+$/i, (_, word) => word + n), prefix + anchors[n]]
  }

  return {
    anchors,
    fromDecember,
    reference,
    aliases: anchors.map((id, i) => decemberAnchors.filter((a, n) => a !== id && fromDecember(n) === i)),
    partHeading: (n: number) => revised && n % 2 === 1 ? parts[(n - 1) / 2] : undefined,
    methods: revised ? ['cum-se-citesc-rezultatele', ...plan.map((p) => p[4]), 'cum-se-citesc-rezultatele'] : undefined,
    stories: revised ? ['history', ...plan.map((p) => p[5])] : undefined,
  }
}
