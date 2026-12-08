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

export interface StudyAuthor {
  readonly name: string
  readonly role?: LocalizedText
  readonly url?: string
}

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
  readonly unit: 'percent' | 'count'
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
  readonly readingMinutes: number
  readonly chapters: readonly StudyChapter[]
  readonly cover?: { readonly src: string; readonly alt: LocalizedText; readonly width: number; readonly height: number }
  readonly relatedSlugs: readonly StudySlug[]
  /** Which sub-pages the study has. */
  readonly pages: { readonly methodology: boolean; readonly explorer: boolean }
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
