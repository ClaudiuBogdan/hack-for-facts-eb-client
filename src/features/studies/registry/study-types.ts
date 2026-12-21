import type { StudySlug, StudyStatus } from './study-index'

export type StudyLocale = 'ro' | 'en'

/**
 * A study's own words in each language it is written in. Romanian is required;
 * English is added when the study is translated. Long-form study text lives
 * beside its MDX chapters, not in the Lingui catalogs (DESIGN.md decision log,
 * 2026-12-07); interface text stays in Lingui.
 */
export interface LocalizedText {
  readonly ro: string
  readonly en?: string
}

/**
 * Who wrote a study. `person` is a human author; `ai` is an AI tool credited as
 * a co-author, named in the byline so the reader knows it took part, and left
 * out of the structured data's `author` (schema.org has no type for it).
 */
export type StudyAuthorKind = 'person' | 'ai'

export interface StudyAuthor {
  /** Stable id (`study-authors.ts`); also keys the author's picture. */
  readonly id: string
  readonly name: string
  readonly kind: StudyAuthorKind
  readonly role?: LocalizedText
  readonly url?: string
}

/**
 * How a study used AI, said twice (AI Act, Regulation (EU) 2024/1689, art.
 * 50(4)–(5): text on a matter of public interest that was generated with AI is
 * disclosed clearly, at the latest when the reader first sees it).
 *
 * - `notice` stands under the byline, before the text begins, and links to the
 *   account. It names the person who checked the work and holds editorial
 *   responsibility; it says „generat", the regulation's word, not „asistat".
 * - `steps` is that account, on the methodology page: one paragraph per part of
 *   the work, saying only what was done. No figures typed in: numbers come from
 *   the claim ledger.
 *
 * A study that credits an AI author must carry it (`content.test.ts`).
 */
export interface StudyAiUse {
  readonly notice: LocalizedText
  readonly steps: readonly { readonly title: LocalizedText; readonly body: LocalizedText }[]
}

/** The methodology section the notice links to: a fragment readers share, so never renamed. */
export const STUDY_AI_USE_ANCHOR = 'inteligenta-artificiala'

/**
 * The methodology section that says how to read the study's figures (what they
 * are shares of, why they are not a series, what the territory is and is not).
 * The key-figures band points here with an asterisk instead of carrying these
 * caveats itself (owner, 8 December 2026). A shared fragment: never renamed.
 */
export const STUDY_HOW_TO_READ_ANCHOR = 'cum-citim-cifrele'

/**
 * One chapter of a study's article. `anchor` is the section's `id` and the
 * fragment readers share (`/studii/<slug>#<anchor>`): never change one after
 * publication.
 */
export interface StudyChapter {
  /** Matches the chapter's MDX file name: `chapters/<id>.<locale>.mdx`. */
  readonly id: string
  readonly anchor: string
  readonly number: number
  readonly title: LocalizedText
  /** One sentence for the chapter list and the share card. */
  readonly summary: LocalizedText
}

/**
 * Where a number comes from. Every figure, claim and download names its
 * sources, and each source names its publisher and the terms that govern reuse.
 */
export interface StudySource {
  readonly id: string
  readonly publisher: string
  readonly title: LocalizedText
  readonly url: string
  /** Direct publisher citation when the reader-facing URL opens a local dataset. */
  readonly original?: { readonly label: string; readonly url: string }
  /** The edition, table or release used (`FOM104D, 2024`, `Anexa 1, consolidare 24.12.2025`). */
  readonly edition: string
  /** Reuse terms as the publisher states them; `unverified` blocks a download (docs/studies/README.md). */
  readonly reuse: 'open' | 'attribution' | 'restricted' | 'unverified'
}

/**
 * One verified number, with everything needed to quote it correctly. IDs are
 * the research's claim IDs (`M01`…) so the study, its downloads and the
 * research ledger refer to the same fact.
 */
export interface StudyClaim {
  readonly id: string
  readonly value: number
  readonly unit: 'percent' | 'count' | 'ratio'
  readonly numerator?: number
  readonly denominator?: number
  /** The period the number describes, as readers should see it (`recensământ 2021`, `ianuarie 2026`). */
  readonly reference: LocalizedText
  /** What is counted (`rezidenți`, `populație după domiciliu`). */
  readonly measure: LocalizedText
  /** The geographic definition (`cele 100 de municipii și zonele din Anexa 1`). */
  readonly geography: LocalizedText
  readonly sourceIds: readonly string[]
  /** What the number does not say; shown with the claim's source note. */
  readonly limitations?: LocalizedText
}

/**
 * One entry in a study's public history (`/studii/<slug>/editii`): a draft
 * state, a new edition, or a correction to a published one. Entries are never
 * edited or removed once published; a correction is a new entry.
 */
export interface StudyRevision {
  /** ISO date. */
  readonly date: string
  /** The edition this entry belongs to (`StudyMeta.edition`). */
  readonly edition: string
  readonly kind: 'draft' | 'edition' | 'correction'
  readonly summary: LocalizedText
  /** For a correction: the claims it changed, linked to their rows on the methodology page. */
  readonly claimIds?: readonly string[]
}

/**
 * A study's metadata: everything the catalogue, the head, the chapter list and
 * the methodology page need, and nothing the article's prose holds.
 */
export interface StudyMeta {
  readonly slug: StudySlug
  readonly status: StudyStatus
  readonly title: LocalizedText
  readonly subtitle: LocalizedText
  /** The separately issued print edition can predate corrections to the web text. */
  readonly printEdition?: { readonly url: string; readonly label: LocalizedText }
  /** The search and share description: 160 characters at most. */
  readonly description: LocalizedText
  /** ISO date. Absent while the study is a draft. */
  readonly publishedAt?: string
  /** ISO date of the current edition. */
  readonly revisedAt: string
  /** The edition readers cite and the data extracts' folder name (`v0`, `2027-01`). */
  readonly edition: string
  /** The study's history, newest first; the first entry is the current edition at `revisedAt`. */
  readonly revisions: readonly StudyRevision[]
  readonly authors: readonly StudyAuthor[]
  /** Required when an author is an AI. */
  readonly aiUse?: StudyAiUse
  /** How to read the figures, one paragraph each, on the methodology page (`STUDY_HOW_TO_READ_ANCHOR`). */
  readonly howToRead?: readonly LocalizedText[]
  readonly readingMinutes: number
  readonly chapters: readonly StudyChapter[]
  /** Build-hashed PNGs. Only these editorial keys may select a social preview. */
  readonly shareCards?: Readonly<Record<string, { src: string; title: string; detail: string; label: string }>>
  readonly cover?: { readonly src: string; readonly alt: LocalizedText; readonly width: number; readonly height: number }
  readonly relatedSlugs: readonly StudySlug[]
  /** Which sub-pages the study has. */
  readonly pages: { readonly methodology: boolean; readonly explorer: boolean; readonly visuals?: boolean;
    readonly demography?: boolean; readonly play?: boolean }
}

/** What a study's content module exports (`content/<slug>/index.ts`). */
export interface StudyContentModule {
  readonly STUDY: StudyMeta
  readonly CLAIMS: readonly StudyClaim[]
  readonly SOURCES: readonly StudySource[]
}

/** A study's text in the reader's language, falling back to Romanian. */
export function localized(text: LocalizedText, locale: StudyLocale): string {
  return (locale === 'en' ? text.en : undefined) ?? text.ro
}
