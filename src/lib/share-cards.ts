/**
 * The site's ready-made share cards: the general one and one for each main section. The words are the card's own and the
 * picture's alternative text, `[name, line]`; `scripts/generate-share-cards.ts` draws them into `public/`.
 *
 * The root route loads this module on every page: words and addresses only, never the drawing (`src/server/share-images/`).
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
    ro: ['Achiziții publice', 'Ce cumpără statul și de la cine'],
    en: ['Public procurement', 'What the state buys and from whom'],
  },
  justice: {
    ro: ['Justiție', 'Ce judecă instanțele din România'],
    en: ['Justice', 'What Romania’s courts judge'],
  },
  legislation: {
    ro: ['Legislația României', 'Textul legilor și cum se schimbă'],
    en: ['Romania’s legislation', 'The text of the laws and how they change'],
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
