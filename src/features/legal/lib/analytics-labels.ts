import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/**
 * The labels of the legislation analytics values (the layer's own keys), Romanian source words asked of the catalogue
 * each time they are read, so they follow the page's language (never translated once at module level). A key
 * without a label has none here (`undefined`) and is shown as it is: the value lists come from the layer, so a new
 * kind appears before its label does.
 */

/** A value's label from its descriptors, in the page's language; none for a key without one. */
function labelIn(messages: Readonly<Record<string, MessageDescriptor>>, key: string): string | undefined {
  const message = Object.prototype.hasOwnProperty.call(messages, key) ? messages[key] : undefined
  return message ? i18n._(message) : undefined
}

const GROUP: Readonly<Record<string, MessageDescriptor>> = {
  'rule-making': msg`stabilesc reguli`,
  individual: msg`acte individuale`,
  'budget-property-organisation': msg`buget, bunuri și organizare`,
  procedure: msg`procedură`,
  court: msg`decizii ale instanțelor`,
  'reports-notices': msg`rapoarte și comunicări`,
  uncertain: msg`încadrare nesigură`,
  unplaced: msg`neîncadrate`,
}

export const groupLabel = (key: string): string | undefined => labelIn(GROUP, key)

/** The groups' firm placements, then the weak placements as their own class, then the unplaced. */
export const GROUP_ORDER = [
  'rule-making',
  'individual',
  'budget-property-organisation',
  'procedure',
  'court',
  'reports-notices',
  'uncertain',
  'unplaced',
] as const

const KIND: Readonly<Record<string, MessageDescriptor>> = {
  amendment: msg`modificări`,
  appointments: msg`numiri și eliberări din funcție`,
  unplaced: msg`neîncadrate`,
  uncertain: msg`încadrare nesigură`,
  plans_and_programmes: msg`strategii, planuri și programe`,
  administrative_territorial_and_electoral: msg`organizare administrativ-teritorială și electorală`,
  court: msg`decizii ale instanțelor`,
  application_rules: msg`norme de aplicare`,
  budget: msg`buget și alocări`,
  promulgation: msg`promulgări`,
  reports_notices: msg`rapoarte și comunicări`,
  new_rules: msg`reguli noi`,
  authorisation: msg`autorizări și licențe`,
  property: msg`bunuri`,
  organisation: msg`organizarea instituțiilor`,
  ordinance_approval: msg`aprobarea sau respingerea ordonanțelor`,
  ratification: msg`ratificări și aprobări de tratate`,
  decorations: msg`decorații`,
  correction: msg`rectificări`,
  chamber_procedure: msg`procedura camerelor`,
  periodic_parameters: msg`parametri periodici`,
  international_agreement: msg`acorduri internaționale`,
  repeal: msg`abrogări`,
  sanctions: msg`sancțiuni`,
  citizenship: msg`cetățenie`,
  pardons: msg`grațieri`,
}

export const kindLabel = (key: string): string | undefined => labelIn(KIND, key)

const TYPE: Readonly<Record<string, MessageDescriptor>> = {
  hotarare: msg`hotărâri`,
  ordin: msg`ordine`,
  decizie: msg`decizii`,
  decret: msg`decrete`,
  unknown: msg`tip nerecunoscut`,
  lege: msg`legi`,
  'ordonanta-urgenta': msg`ordonanțe de urgență`,
  rectificare: msg`rectificări`,
  ordonanta: msg`ordonanțe`,
  circulara: msg`circulare`,
  norma: msg`norme`,
  regulament: msg`regulamente`,
  instructiuni: msg`instrucțiuni`,
  'decret-lege': msg`decrete-lege`,
  protocol: msg`protocoale`,
  sentinta: msg`sentințe`,
  metodologie: msg`metodologii`,
  procedura: msg`proceduri`,
  cod: msg`coduri`,
}

export const typeLabel = (key: string): string | undefined => labelIn(TYPE, key)

/** Version bands: how many distinct dates the Portal listed a consolidated version on. */
const VERSIONS: readonly MessageDescriptor[] = [
  msg`fără versiuni listate`,
  msg`1–2 versiuni listate`,
  msg`3–9 versiuni listate`,
  msg`10 sau mai multe`,
]

/** The version bands' keys, in their order. */
export const VERSIONS_BANDS = [0, 1, 2, 3] as const

export function versionsLabel(band: number): string | undefined {
  const message = VERSIONS[band]
  return message ? i18n._(message) : undefined
}

const FAMILY: Readonly<Record<string, MessageDescriptor>> = {
  parlament: msg`Parlament`,
  guvern: msg`Guvern`,
  presedinte: msg`Președinte`,
  ministere: msg`ministere`,
  autoritati_autonome: msg`autorități autonome și de reglementare`,
  agentii_centrale: msg`agenții și instituții centrale`,
  instante: msg`instanțe`,
  administratie_locala: msg`administrație locală`,
  altele: msg`alți emitenți`,
  fara_emitent: msg`fără emitent`,
}

export const familyLabel = (key: string): string | undefined => labelIn(FAMILY, key)

/** The amendment matrix's type bands (the layer merges laws and ordinances in one band). */
const TYPE_BAND: Readonly<Record<string, MessageDescriptor>> = {
  legi_ordonante: msg`legi și ordonanțe`,
  hotarari: msg`hotărâri`,
  ordine: msg`ordine`,
  decizii: msg`decizii`,
  decrete: msg`decrete`,
  altele: msg`altele`,
}

export const typeBandLabel = (key: string): string | undefined => labelIn(TYPE_BAND, key)

const LINK_KIND: Readonly<Record<string, MessageDescriptor>> = {
  amends: msg`modifică`,
  approves_ordinance: msg`aprobă o ordonanță`,
  rejects_ordinance: msg`respinge o ordonanță`,
  promulgates: msg`promulgă o lege`,
  court_names: msg`decizie care numește un act`,
}

export const linkKindLabel = (key: string): string | undefined => labelIn(LINK_KIND, key)

const LINK_NOTE: Readonly<Record<string, MessageDescriptor>> = {
  resolved: msg`act găsit`,
  code: msg`un cod`,
  outside_corpus: msg`țintă în afara corpusului`,
  ambiguous: msg`țintă ambiguă`,
  no_target_in_title: msg`fără țintă în titlu`,
}

export const linkNoteLabel = (key: string): string | undefined => labelIn(LINK_NOTE, key)

/** A key's label, the key itself when it has none, `none` for no key. */
export const labelOf = (label: (key: string) => string | undefined, key: string | null, none: string): string =>
  key === null ? none : (label(key) ?? key)
