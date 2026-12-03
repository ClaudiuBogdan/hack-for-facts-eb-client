import { divisionLabel } from '@/features/private-companies/lib/caen-divisions'

/**
 * ANAF's fiscal CAEN code comes with no revision, and the same two digits can
 * name different divisions in different revisions (CQA-08). The owner chose,
 * 3 Dec 2026: name a group only where CAEN Rev.2 and Rev.3 give its division
 * the same official title, say so where they give different ones, and keep
 * the bare code where either revision has no such division.
 *
 * The sets compare ANAF's CAEN Rev.2 page with ONRC's Rev.3 titles
 * (`caen-rev3-divisions.ts`), cedillas, case and spacing set aside; the test
 * recomputes them from both (`test/caen-rev2-anaf-titles.ts`). Rev.1 is not
 * compared: a code older than 2008 can still be named as its Rev.2 division.
 */
export const CAEN_SAME_TITLE: ReadonlySet<string> = new Set(
  '01 02 03 05 06 07 08 09 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30 31 33 35 36 37 38 39 41 42 43 49 50 51 52 53 55 56 58 59 61 64 65 66 68 69 70 71 72 75 78 79 80 81 82 84 85 86 87 88 90 91 92 94 96 97 98 99'.split(
    ' ',
  ),
)

/** Divisions both revisions have, under different titles. */
export const CAEN_OTHER_TITLE: ReadonlySet<string> = new Set('32 46 47 60 62 63 73 74 93 95'.split(' '))

export type CaenGroup =
  { readonly kind: 'named'; readonly code: string; readonly label: string } | { readonly kind: 'differs'; readonly code: string } | { readonly kind: 'code'; readonly code: string }

/** A fiscal-CAEN group by its first two digits: named (the Rev.2 table's short name, in the page's language), differing, or a bare code. */
export function caenGroupOf(prefix: string): CaenGroup {
  if (CAEN_SAME_TITLE.has(prefix)) return { kind: 'named', code: prefix, label: divisionLabel(prefix) }
  if (CAEN_OTHER_TITLE.has(prefix)) return { kind: 'differs', code: prefix }
  return { kind: 'code', code: prefix }
}
