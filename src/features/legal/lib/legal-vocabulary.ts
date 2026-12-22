import { t } from '@lingui/core/macro'
import type { LegalActStatus } from '@/schemas/legal'

/**
 * Label maps for the raw slugs the server returns.
 *
 * These are **open vocabularies, not enums** — measured on production
 * 2026-08-01: 256 distinct `act_type` values and **6.005 distinct
 * `issuer_slug` values**, the latter with near-duplicates that were never
 * reconciled upstream (`guvernul` · `guvernul-romaniei` · `guvern` ·
 * `guvernul-prim-ministrul`).
 *
 * So each map covers the head and every miss falls through to
 * `prettifySlug`, which renders the source's own spelling rather than dropping
 * the value or showing a raw slug. Translating the head is worth it (top 22 act
 * types = 96,5% of acts; top 12 issuers = 63,6%); translating the tail is not
 * possible and pretending otherwise would just rot.
 *
 * The audience and domain vocabularies ARE closed and AI-derived — every
 * surface that renders them says so.
 */

/** Words that stay lowercase inside a Romanian institution name. */
const MINOR_WORDS = new Set([
  'a',
  'al',
  'ale',
  'de',
  'din',
  'in',
  'la',
  'pe',
  'pentru',
  'si',
  'privind',
  'pt',
])

/**
 * Turn an unmapped slug into something readable.
 *
 * The slugs carry no diacritics, so "ministerul-sanatatii" becomes "Ministerul
 * Sanatatii" and not "Ministerul Sănătății". That is the source's spelling, and
 * guessing diacritics back would be inventing data.
 */
export function prettifySlug(slug: string): string {
  const words = slug.split(/[-_]/).filter((word) => word.length > 0)
  if (words.length === 0) return slug

  return words
    .map((word, index) =>
      index > 0 && MINOR_WORDS.has(word)
        ? word
        : word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ')
}

/** `document_summaries.affected_audiences` — a closed, AI-derived vocabulary. */
export function legalAudienceLabel(slug: string): string {
  switch (slug) {
    case 'cetateni':
      return t`cetățeni`
    case 'firme':
      return t`firme`
    case 'institutii-publice':
      return t`instituții publice`
    case 'ong':
      return t`ONG-uri`
    case 'autoritati-locale':
      return t`autorități locale`
    case 'profesii-reglementate':
      return t`profesii reglementate`
    case 'angajati':
      return t`angajați`
    case 'studenti':
      return t`studenți`
    case 'pensionari':
      return t`pensionari`
    default:
      return slug.replace(/-/g, ' ')
  }
}

/** `legal.acts.status` — the closed 7-value fold vocabulary, human-readable. */
export function legalStatusLabel(status: string): string {
  switch (status) {
    case 'in-vigoare':
      return t`În vigoare`
    case 'modificat':
      return t`Modificat`
    case 'abrogat':
      return t`Abrogat`
    case 'abrogat-partial':
      return t`Abrogat parțial`
    case 'suspendat':
      return t`Suspendat`
    case 'iesit-din-vigoare':
      return t`Ieșit din vigoare`
    case 'necunoscut':
      return unknownStatusLabel()
    default:
      return status
  }
}

/**
 * The status the server itself calls unknown. Not null: an act whose status is not loaded yet, a new one mostly, shows
 * no mark and no reason (owner, 22 December 2026).
 */
export const isUnknownStatus = (status: LegalActStatus | null): boolean => status === 'necunoscut'

/** Its name. With a context of its own: other pages share the Romanian words and say them differently in English. */
export const unknownStatusLabel = (): string => t({ context: 'legal act', message: 'Stare necunoscută' })

/** Why an act's status is unknown, in one line (owner, 22 December 2026). */
export const unknownStatusReason = (): string => t`Nu avem o dovadă sigură că actul este în vigoare sau abrogat.`

/**
 * `legal.acts.act_type` — the issuing instrument.
 *
 * Covers the 22 most common values (96,5% of the corpus). `unknown` is a real
 * stored value on 1.985 acts and must not render as the English word.
 */
export function legalActTypeLabel(slug: string): string {
  switch (slug) {
    case 'lege':
      return t`Lege`
    case 'hotarare':
      return t`Hotărâre`
    case 'ordin':
      return t`Ordin`
    case 'decizie':
      return t`Decizie`
    case 'decret':
      return t`Decret`
    case 'oug':
      return t`Ordonanță de urgență`
    case 'og':
      return t`Ordonanță`
    case 'raport':
      return t`Raport`
    case 'norma':
      return t`Normă`
    case 'regulament':
      return t`Regulament`
    case 'rectificare':
      return t`Rectificare`
    case 'metodologie':
      return t`Metodologie`
    case 'comunicat':
      return t`Comunicat`
    case 'procedura':
      return t`Procedură`
    case 'acord':
      return t`Acord`
    case 'circulara':
      return t`Circulară`
    case 'instructiuni':
      return t`Instrucțiuni`
    case 'anexa':
      return t`Anexă`
    case 'anexe':
      return t`Anexe`
    case 'protocol':
      return t`Protocol`
    case 'ghid':
      return t`Ghid`
    case 'unknown':
      return t`Act normativ`
    default:
      return prettifySlug(slug)
  }
}

/**
 * A slug that strings several issuers and their act numbers together („ministerul-sanatatiinr-233-din-14-martie-
 * 2006casa-nationala-de-asigurari-de-sanatatenr-125-…"): a joint act, stored upstream as one issuer (LEG-N36A).
 * Its mark is an issuer's name run straight into an act's number and date, with no hyphen before „nr"
 * („…sanatatiinr-233-din-14-martie-2006"), twice or more: one issuer per pair. A number alone is not it:
 * „biroul-electoral-judetean-nr-33-salaj" is one office (review astra-client-11), and a slug that is unsure stays
 * the prettified slug.
 */
const JOINT_ISSUER_PAIR =
  /\p{L}nr-\d+-din-\d{1,2}-(?:ianuarie|februarie|martie|aprilie|mai|iunie|iulie|august|septembrie|octombrie|noiembrie|decembrie)-\d{4}/gu

/** Two such pairs at least: one glued number is one issuer's slug with its act's number (review astra-client-12). */
export const isJointIssuers = (slug: string): boolean => (slug.match(JOINT_ISSUER_PAIR)?.length ?? 0) >= 2

/**
 * `legal.acts.issuer_slug` — who issued it.
 *
 * Only the head is mapped; the tail (5.993 further values) is prettified. The
 * near-duplicate government slugs are folded onto one label deliberately —
 * they are the same institution spelled four ways upstream, and showing the
 * variance would be reporting a data defect as if it were a fact about the act.
 *
 * The head grew on 26 November 2026 (owner: clean issuer names) by the issuers met most in search answers on
 * the dev API, each with its name as the institution writes it; the High Court's two panels are said shortly.
 * A joint act's run-together slug is said as what it is, several issuers, not spelled out as one name.
 */
export function legalIssuerLabel(slug: string): string {
  if (isJointIssuers(slug)) return t`Mai mulți emitenți`
  switch (slug) {
    case 'guvernul':
    case 'guvernul-romaniei':
    case 'guvern':
      return t`Guvernul României`
    case 'guvernul-primul-ministru':
    case 'guvernul-prim-ministrul':
    case 'prim-ministrul':
      return t`Prim-ministrul`
    case 'presedintele-romaniei':
    case 'presedintele':
      return t`Președintele României`
    case 'parlamentul':
    case 'parlamentul-romaniei':
      return t`Parlamentul României`
    case 'curtea-constitutionala':
      return t`Curtea Constituțională`
    case 'inalta-curte':
    case 'inalta-curte-de-casatie-si-justitie':
      return t`Înalta Curte de Casație și Justiție`
    case 'inalta-curte-de-casatie-si-justitie-completul-pentru-dezlegarea-unor-chestiuni-de-drept':
      return t`Înalta Curte, completul pentru chestiuni de drept`
    case 'inalta-curte-de-casatie-si-justitie-completul-competent-sa-judece-recursul-in-interesul-legii':
      return t`Înalta Curte, completul pentru recurs în interesul legii`
    case 'consiliul-superior-al-magistraturii':
      return t`Consiliul Superior al Magistraturii`
    case 'consiliul-superior-al-magistraturii-plenul':
      return t`Consiliul Superior al Magistraturii, plenul`
    case 'consiliul-superior-al-magistraturii-sectia-pentru-judecatori':
      return t`Consiliul Superior al Magistraturii, secția pentru judecători`
    case 'ministerul-justitiei':
      return t`Ministerul Justiției`
    case 'ministerul-transporturilor':
      return t`Ministerul Transporturilor`
    case 'senatul':
      return t`Senatul`
    case 'camera-deputatilor':
      return t`Camera Deputaților`
    case 'banca-nationala-a-romaniei':
      return t`Banca Națională a României`
    case 'autoritatea-electorala-permanenta':
      return t`Autoritatea Electorală Permanentă`
    case 'ministerul-sanatatii':
      return t`Ministerul Sănătății`
    case 'ministerul-educatiei':
      return t`Ministerul Educației`
    case 'ministerul-finantelor-publice':
      return t`Ministerul Finanțelor Publice`
    case 'ministerul-finantelor':
      return t`Ministerul Finanțelor`
    case 'ministerul-sanatatii-publice':
      return t`Ministerul Sănătății Publice`
    case 'ministerul-educatiei-si-cercetarii':
      return t`Ministerul Educației și Cercetării`
    case 'ministerul-educatiei-nationale':
      return t`Ministerul Educației Naționale`
    case 'ministerul-agriculturii-si-dezvoltarii-rurale':
      return t`Ministerul Agriculturii și Dezvoltării Rurale`
    case 'ministerul-agriculturii-alimentatiei-si-padurilor':
      return t`Ministerul Agriculturii, Alimentației și Pădurilor`
    case 'ministerul-agriculturii-padurilor-si-dezvoltarii-rurale':
      return t`Ministerul Agriculturii, Pădurilor și Dezvoltării Rurale`
    case 'ministerul-mediului-apelor-si-padurilor':
      return t`Ministerul Mediului, Apelor și Pădurilor`
    case 'ministerul-muncii-si-protectiei-sociale':
      return t`Ministerul Muncii și Protecției Sociale`
    case 'ministerul-culturii-si-cultelor':
      return t`Ministerul Culturii și Cultelor`
    case 'ministerul-transporturilor-si-infrastructurii':
      return t`Ministerul Transporturilor și Infrastructurii`
    case 'ministerul-transporturilor-constructiilor-si-turismului':
      return t`Ministerul Transporturilor, Construcțiilor și Turismului`
    case 'autoritatea-nationala-de-reglementare-in-domeniul-energiei':
      return t`Autoritatea Națională de Reglementare în Domeniul Energiei`
    case 'autoritatea-de-supraveghere-financiara':
      return t`Autoritatea de Supraveghere Financiară`
    case 'autoritatea-nationala-pentru-protectia-consumatorilor':
      return t`Autoritatea Națională pentru Protecția Consumatorilor`
    case 'autoritatea-nationala-sanitara-veterinara-si-pentru-siguranta-alimentelor':
      return t`Autoritatea Națională Sanitară Veterinară și pentru Siguranța Alimentelor`
    case 'autoritatea-nationala-de-supraveghere-a-prelucrarii-datelor-cu-caracter-personal':
      return t`Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal`
    case 'agentia-nationala-de-cadastru-si-publicitate-imobiliara':
      return t`Agenția Națională de Cadastru și Publicitate Imobiliară`
    case 'agentia-nationala-de-administrare-fiscala':
      return t`Agenția Națională de Administrare Fiscală`
    case 'administratia-nationala-a-penitenciarelor':
      return t`Administrația Națională a Penitenciarelor`
    case 'casa-nationala-de-asigurari-de-sanatate':
      return t`Casa Națională de Asigurări de Sănătate`
    case 'consiliul-concurentei':
      return t`Consiliul Concurenței`
    case 'consiliul-national-al-audiovizualului':
      return t`Consiliul Național al Audiovizualului`
    case 'regia-autonoma-monitorul-oficial':
      return t`Regia Autonomă „Monitorul Oficial”`
    case 'uniunea-nationala-a-notarilor-publici':
    case 'uniunea-nationala-a-notarilor-publici-din-romania':
      return t`Uniunea Națională a Notarilor Publici din România`
    case 'uniunea-nationala-a-barourilor-din-romania':
      return t`Uniunea Națională a Barourilor din România`
    case 'colegiul-medicilor-din-romania':
      return t`Colegiul Medicilor din România`
    case 'camera-auditorilor-financiari-din-romania':
      return t`Camera Auditorilor Financiari din România`
    case 'camera-consultantilor-fiscali':
      return t`Camera Consultanților Fiscali`
    case 'act-international':
      return t`Act internațional`
    default:
      return prettifySlug(slug)
  }
}

/**
 * `act_references.relation` — what one act does to another.
 *
 * Rendered from the acting act's point of view, so the same edge reads
 * correctly in both directions of the graph.
 */
export function legalRelationLabel(relation: string): string {
  switch (relation) {
    case 'MODIFICA':
      return t`modifică`
    case 'ABROGA':
      return t`abrogă`
    case 'COMPLETEAZA':
      return t`completează`
    case 'SUSPENDA':
      return t`suspendă`
    case 'APROBA':
      return t`aprobă`
    case 'RECTIFICA':
      return t`rectifică`
    case 'RESPINGE':
      return t`respinge`
    case 'FACE_REFERIRE':
      return t`face referire la`
    default:
      return relation.toLowerCase().replace(/_/g, ' ')
  }
}

/**
 * Monitorul Oficial part codes — the server's `MoPartCode` enum. `PIM` is the
 * Hungarian-language edition of Partea I (a real code: 113 issues in 2010),
 * not a typo of `PI`.
 */
export function legalGazettePartLabel(partCode: string): string {
  switch (partCode) {
    case 'PI':
      return t`Partea I`
    case 'PIM':
      return t`Partea I (maghiară)`
    case 'PII':
      return t`Partea a II-a`
    case 'PIII':
      return t`Partea a III-a`
    case 'PIV':
      return t`Partea a IV-a`
    case 'PV':
      return t`Partea a V-a`
    case 'PVI':
      return t`Partea a VI-a`
    case 'PVII':
      return t`Partea a VII-a`
    default:
      return partCode
  }
}

/**
 * `act_status_events.event_kind` — what happened to the affected act.
 *
 * The 12 mapped values ARE the DB CHECK vocabulary
 * (`act_status_events_kind_check`), so the map is complete today; the
 * fallthrough only exists for a future 13th kind, which must render readably
 * rather than as a raw slug. Noun forms, lowercase — the feed row reads
 * "completare prin Legea nr. 2/2026".
 */
export function legalEventKindLabel(kind: string): string {
  switch (kind) {
    case 'abrogare-totala':
      return t`abrogare totală`
    case 'abrogare-partiala':
      return t`abrogare parțială`
    case 'modificare':
      return t`modificare`
    case 'completare':
      return t`completare`
    case 'suspendare':
      return t`suspendare`
    case 'incetare-suspendare':
      return t`încetarea suspendării`
    case 'republicare':
      return t`republicare`
    case 'rectificare':
      return t`rectificare`
    case 'iesire-din-vigoare':
      return t`ieșire din vigoare`
    case 'promulgare':
      return t`promulgare`
    case 'aprobare-oug':
      return t`aprobarea unei OUG`
    case 'aprobare-og':
      return t`aprobarea unei OG`
    default:
      return kind.replace(/-/g, ' ')
  }
}

/**
 * `act_status_events.event_source` — which pipeline recorded the event:
 * 'portal' (Portal Legislativ) or 'monitorul-oficial'. The server never
 * merges the two and neither does the UI — every feed row names its source.
 */
export function legalEventSourceLabel(source: string): string {
  switch (source) {
    case 'portal':
      return t`Portal Legislativ`
    case 'monitorul-oficial':
      return t`Monitorul Oficial`
    default:
      return prettifySlug(source)
  }
}

/** `document_nodes.node_kind` — the structural role of a node. */
export function legalNodeKindLabel(kind: string): string {
  switch (kind) {
    case 'articol':
      return t`articol`
    case 'preambul':
      return t`preambul`
    case 'capitol':
      return t`capitol`
    case 'titlu':
      return t`titlu`
    case 'sectiune':
      return t`secțiune`
    case 'anexa':
      return t`anexă`
    case 'paragraf':
      return t`paragraf`
    default:
      return kind.replace(/-/g, ' ')
  }
}
