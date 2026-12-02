/**
 * The pure half of the G1 sampler (`scripts/sample-sitemap-pages.ts`).
 *
 * personal-data's condition G1: before a child sitemap's type is released, a sample of its pages is read as a crawler
 * that runs JavaScript sees them, from the DOM after hydration. Their title, description, JSON-LD and visible text go
 * to personal-data for that type's GO.
 *
 * These flags only point a reviewer at what to read. No flag proves that a page names no person.
 */

import { isValidCnp } from '@/lib/privacy/cnp'

export type PageFlags = {
  /** Runs of exactly 13 digits. */
  readonly cnpLike: number
  /** Those of them that pass the CNP check (the API's rule): must be 0. */
  readonly validCnp: number
  /** Runs of 11 or more digits: none belongs in a listed page's text. */
  readonly longDigitRuns: number
  /** Person-form marks found (PFA, Î.I., Î.F., persoană fizică (autorizată), întreprindere individuală/familială), lower-cased, once each. */
  readonly personForms: readonly string[]
  /** How often "candidat…" appears: candidate naming beyond the owner's scope is held (election pages). */
  readonly candidateWords: number
}

const PERSON_FORM =
  /(?<![\p{L}\p{N}])(p\.?f\.?a\.?|[iî]\.[iî]\.|[iî]\.f\.|persoan[aă] fizic[aă](?: autorizat[aă])?|[iî]ntreprindere (?:individual[aă]|familial[aă]))(?![\p{L}\p{N}])/giu
const CANDIDATE_WORD = /(?<![\p{L}])candida[tț][\p{L}]*/giu

/** `count` indices spread evenly over a list of `length` (the middle of each equal slice), in order; all of them when the list is shorter. */
export function sampleIndices(length: number, count: number): readonly number[] {
  if (length <= count) return Array.from({ length }, (_, index) => index)
  return Array.from({ length: count }, (_, index) => Math.floor(((index + 0.5) * length) / count))
}

/** What a reviewer should look at in a page's text. */
export function flagsOf(text: string): PageFlags {
  const runs = text.match(/\d+/gu) ?? []
  const thirteen = runs.filter((run) => run.length === 13)
  const personForms = [...new Set([...text.matchAll(PERSON_FORM)].map(([mark]) => mark.toLocaleLowerCase('ro')))]
  return {
    cnpLike: thirteen.length,
    validCnp: thirteen.filter((run) => isValidCnp(run)).length,
    longDigitRuns: runs.filter((run) => run.length >= 11).length,
    personForms,
    candidateWords: [...text.matchAll(CANDIDATE_WORD)].length,
  }
}
