import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/**
 * Parliament's sections (owner, 9 Dec 2026): the main page and the six lists, each at its own address, in the bar's
 * order. A list's title is its page's `h1` and its sentence the line under it; both are today's words. "Grupuri" is
 * named "Parlamentari" (bar and title); its address stays `/parlament/grupuri`.
 *
 * Plain data and message descriptors only: the route files' pending components read it, so it is in the eager chunk.
 */

export type ParliamentListSectionId = 'voturi' | 'stenograme' | 'proiecte' | 'grupuri' | 'comisii' | 'agenda'
/** `principal` is the main page, "Prezentare" in the bar. */
export type ParliamentSectionId = 'principal' | ParliamentListSectionId

export type ParliamentListPath =
  | '/parlament/voturi'
  | '/parlament/stenograme'
  | '/parlament/proiecte'
  | '/parlament/grupuri'
  | '/parlament/comisii'
  | '/parlament/agenda'

export interface ParliamentListSection {
  readonly id: ParliamentListSectionId
  readonly path: ParliamentListPath
  /** The name in the bar. */
  readonly label: MessageDescriptor
  /** The list's title, its page's `h1`. */
  readonly title: MessageDescriptor
  /** The sentence under the title. */
  readonly lede: MessageDescriptor
}

export const PARLIAMENT_MAIN_LABEL: MessageDescriptor = msg`Prezentare`

export const PARLIAMENT_LIST_SECTIONS: readonly ParliamentListSection[] = [
  {
    id: 'voturi',
    path: '/parlament/voturi',
    label: msg`Voturi`,
    title: msg`Voturile din Parlament`,
    lede: msg`Divizările din Camera Deputaților, Senat și ședințele comune, într-o singură listă — de la cea mai recentă.`,
  },
  {
    id: 'stenograme',
    path: '/parlament/stenograme',
    label: msg`Stenograme`,
    title: msg`Stenogramele Parlamentului`,
    lede: msg`Transcrierile oficiale ale dezbaterilor din plen — ședință cu ședință, sau intervenție cu intervenție.`,
  },
  {
    id: 'proiecte',
    path: '/parlament/proiecte',
    // "Proiecte" alone is the PNRR's "Projects" in the catalogue: here it is the bills.
    label: msg({ message: 'Proiecte', context: 'parliament section: the bills' }),
    title: msg`Proiecte de lege`,
    lede: msg`Proiectele și propunerile legislative din Parlament, cu etapa la care au ajuns — caută după titlu sau după număr.`,
  },
  {
    id: 'grupuri',
    path: '/parlament/grupuri',
    label: msg`Parlamentari`,
    title: msg`Parlamentari`,
    lede: msg`Deputații și senatorii, cu grupul din care fac parte și județul pe care îl reprezintă.`,
  },
  {
    id: 'comisii',
    path: '/parlament/comisii',
    label: msg`Comisii`,
    title: msg`Comisii parlamentare`,
    lede: msg`Comisiile permanente, speciale și comune ale celor două Camere — componență, conducere și proiectele repartizate.`,
  },
  {
    id: 'agenda',
    path: '/parlament/agenda',
    label: msg`Ordinea de zi`,
    title: msg`Ordinea de zi`,
    lede: msg`Ce și-a propus plenul Camerei Deputaților să ia în discuție, ședință cu ședință, din 2001 până azi.`,
  },
]

export function parliamentListSection(id: ParliamentListSectionId): ParliamentListSection {
  const section = PARLIAMENT_LIST_SECTIONS.find((entry) => entry.id === id)
  if (!section) throw new Error(`Unknown Parliament section: ${id}`)
  return section
}

/**
 * The section an address belongs to, for the bar's current entry: the main page, a list, or nothing (a record page,
 * which has no bar). A trailing slash is the same address.
 */
export function parliamentSectionOfPath(pathname: string): ParliamentSectionId | undefined {
  const path = pathname.replace(/\/+$/u, '')
  if (path === '/parlament') return 'principal'
  return PARLIAMENT_LIST_SECTIONS.find((section) => section.path === path)?.id
}
