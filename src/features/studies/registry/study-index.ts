/**
 * Which studies exist and whether each is published: the only part of the
 * studies registry the route tree reads (`src/routes/studii/**`).
 *
 * Every route file's eager part is in the code every page loads, the landing
 * included (`docs/route-contracts.md`), so this module holds literals and two
 * small functions, nothing else. A study's metadata, chapters, claims and data
 * load with the study's own routes (`study-catalog.ts`).
 *
 * Publishing is a commit: flip `status` to `'published'` (and set the study's
 * `publishedAt`). A draft answers 404 in every production build, the deployed
 * `dev` environment included, and renders only under `yarn dev`
 * (`import.meta.env.DEV`, as `/development` does). It is never listed in the
 * catalogue, the sitemap or `llms.txt`.
 *
 * Each status is its own literal constant because `study-catalog.ts` gates the
 * study's code on it: a production build then leaves a draft's prose, claims
 * and figures out of the public assets entirely, not merely unrouted.
 */

export type StudyStatus = 'draft' | 'published'

export interface StudyIndexEntry {
  readonly slug: string
  readonly status: StudyStatus
}

/** România dincolo de granițele administrative. */
export const POPULATIA_SI_MOBILITATEA_STATUS: StudyStatus = 'draft'

export const STUDY_INDEX = [
  { slug: 'populatia-si-mobilitatea-romaniei', status: POPULATIA_SI_MOBILITATEA_STATUS as StudyStatus },
] as const satisfies readonly StudyIndexEntry[]

export type StudySlug = (typeof STUDY_INDEX)[number]['slug']

/** A draft is shown only by a local Vite dev server; a production build never shows one. */
export function isStudyStatusVisible(status: StudyStatus): boolean {
  return status === 'published' || import.meta.env.DEV
}

/** The study a URL names, when it exists and this build may show it. */
export function findVisibleStudy(slug: string): (typeof STUDY_INDEX)[number] | undefined {
  return STUDY_INDEX.find((entry) => entry.slug === slug && isStudyStatusVisible(entry.status))
}

/** The studies this build may show, in catalogue order. */
export function visibleStudySlugs(): readonly StudySlug[] {
  return STUDY_INDEX.filter((entry) => isStudyStatusVisible(entry.status)).map((entry) => entry.slug)
}
