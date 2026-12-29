import { SHARE_IMAGE_VERSIONS } from './share-image-version'

/**
 * The site's ready-made share cards: the general one and one for each main section. The words are the card's own and the
 * picture's alternative text, `[name, line]`; `scripts/generate-share-cards.ts` draws them into `public/`.
 *
 * The root route loads this module on every page: words and addresses only, never the drawing (`src/server/share-images/`).
 * Hence not Lingui: the drawing needs both languages at once, and a head on any page the words of any section. A no-break
 * space keeps two words of a line together.
 */
export const SHARE_CARDS = {
  general: {
    ro: ['Date publice, pe înțeles', 'Bani, legi, voturi și firme din România'],
    en: ['Public data, made clear', 'Money, laws, votes and companies in Romania'],
  },
  parliament: {
    ro: ['Parlamentul României', 'Proiecte de lege, voturi, parlamentari'],
    en: ['Romanian Parliament', 'Bills, votes, members'],
  },
  elections: {
    ro: ['Alegeri', 'Cum a votat România, din 1990 încoace'],
    en: ['Elections', 'How Romania has voted since 1990'],
  },
  procurement: {
    ro: ['Achiziții publice', 'Ce cumpără\u00a0statul și de la cine'],
    en: ['Public procurement', 'What the state buys and from whom'],
  },
  justice: {
    ro: ['Justiție', 'Ce judecă instanțele din România'],
    en: ['Justice', 'What Romania’s courts judge'],
  },
  legislation: {
    ro: ['Legislația României', 'Textul legilor și ce\u00a0s-a\u00a0schimbat în ele'],
    en: ['Romania’s legislation', 'The text of the laws and what changed in them'],
  },
  companies: {
    ro: ['Firmele din România', 'Cifră de afaceri, profit, salariați'],
    en: ['Companies in Romania', 'Turnover, profit, employees'],
  },
  institutions: {
    ro: ['Instituții publice', 'Cât încasează și cheltuie fiecare'],
    en: ['Public institutions', 'What each one collects and spends'],
  },
  ngos: {
    ro: ['ONG-urile din România', 'Asociații, fundații și banii lor'],
    en: ['Romania’s NGOs', 'Associations, foundations and their money'],
  },
  'public-enterprises': {
    ro: ['Întreprinderi publice', 'Firmele statului și ale primăriilor'],
    en: ['Public enterprises', 'Companies of the state and of town halls'],
  },
  ins: {
    ro: ['Statistici INS', 'Salarii, inflație, șomaj, populație'],
    en: ['INS statistics', 'Pay, inflation, unemployment, population'],
  },
  map: {
    ro: ['Harta bugetelor locale', 'Banii fiecărei primării și ai fiecărui județ'],
    en: ['Local budgets map', 'The money of every town hall and county'],
  },
} as const satisfies Record<string, Readonly<Record<'ro' | 'en', readonly [name: string, line: string]>>>

export type ShareCardId = keyof typeof SHARE_CARDS

/** What a shared link says of a page without words of its own, in the language of its address: beside the cards, for the same reason. */
export const SITE_SHARE_WORDS = {
  ro: {
    title: 'Transparenta.eu - Date despre finanțele publice din România',
    description: 'Explorează datele despre finanțele publice din România: grafice, hărți și analize.',
  },
  en: {
    title: 'Transparenta.eu - Romania Public Finance Data',
    description: 'Explore Romania public finance data with charts, maps, and analytics.',
  },
} as const

/** The sections that have a card, by the first part of their addresses. Any other page shows the general one. */
const SECTION_CARDS = new Map<string | undefined, ShareCardId>([
  ['parlament', 'parliament'],
  ['alegeri', 'elections'],
  ['procurement', 'procurement'],
  ['achizitii', 'procurement'],
  ['justice', 'justice'],
  ['legislation', 'legislation'],
  ['companies', 'companies'],
  ['entities', 'institutions'],
  ['public-institutions', 'institutions'],
  ['entity-analytics', 'institutions'],
  ['primarie', 'institutions'],
  ['ngos', 'ngos'],
  ['public-enterprises', 'public-enterprises'],
  ['ins', 'ins'],
  ['map', 'map'],
])

/** The card of a page, by its route's id (`/companies/$cui`); the general one where no page answers. */
export function shareCardFor(routeId: string | undefined): ShareCardId {
  return SECTION_CARDS.get(routeId?.split('/')[1]) ?? 'general'
}

/**
 * Every head tag of a card's picture, for the Open Graph readers and for X alike. The address carries the version, so a
 * new design reaches the apps that keep a picture by its address. The alternative text is what the card says.
 */
export function shareCardMeta({ card, locale, siteUrl }: { readonly card: ShareCardId; readonly locale: 'ro' | 'en'; readonly siteUrl: string }) {
  const image = `${siteUrl.replace(/\/+$/u, '')}/assets/images/share/${card}-${locale}.png?iv=${SHARE_IMAGE_VERSIONS.card}`
  // The no-break spaces hold a line of the drawing together; a reader's text has plain ones.
  const alt = `${SHARE_CARDS[card][locale].join('. ')}. Transparenta.eu`.replace(/\u00a0/gu, ' ')
  return [
    { property: 'og:image', content: image },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: alt },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:image', content: image },
    { name: 'twitter:image:alt', content: alt },
  ]
}
