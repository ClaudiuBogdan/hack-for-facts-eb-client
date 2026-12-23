/**
 * The group editor's draft: pure steps, no React. A draft is only a list and a name; the figures are read once, when the
 * reader asks for the group. Codes follow the group page's own rules (`parseGroupCuis`, `cleanGroupName`, the cap).
 */
import { cleanGroupName, MAX_GROUP_MEMBERS, parseGroupCuis } from '@/features/entity-groups/lib/group-address'

export type DraftMember = {
  readonly cui: string
  /** What the search pick returned; null for a code pasted or read from the address (its name is read apart). */
  readonly name: string | null
  readonly county: string | null
}

export type GroupDraft = {
  /** Newest first. */
  readonly members: readonly DraftMember[]
  /** The lists of codes whose names are read, one per paste: a new list never blanks the names already read. */
  readonly asked: readonly (readonly string[])[]
  /** As typed: a cleaned value would eat the space before the next word. */
  readonly name: string
  /** Of the last paste: the numbers that are no code, as written. */
  readonly refused: readonly string[]
  /** Of the last paste or the address: how many codes stayed out because the group was full. */
  readonly overflow: number
}

export type PastedCuis = { readonly cuis: readonly string[]; readonly refused: readonly string[] }

const byNumber = (a: string, b: string) => Number(a) - Number(b)

/** Beside words, a shorter number is a school's, a district's or a year, not a code. */
const MIN_DIGITS_BESIDE_WORDS = 5

/** The codes of a pasted list, or null when the text holds fewer than two: then it is an ordinary paste into the field. */
export function parsePastedCuis(text: string): PastedCuis | null {
  const dashed = text
    .replace(/\bro\s+(?=\d)/giu, '')
    .split(/[\s,;"'–—-]+/u)
    .join('-')
  const { cuis, rejected } = parseGroupCuis(dashed)
  const refused = rejected.filter((part) => /\d/u.test(part))
  const hasWords = refused.length < rejected.length
  const codes = hasWords ? cuis.filter((cui) => cui.length >= MIN_DIGITS_BESIDE_WORDS) : cuis
  return codes.length < 2 ? null : { cuis: codes, refused }
}

const EMPTY: GroupDraft = { members: [], asked: [], name: '', refused: [], overflow: 0 }

/** A member change: what the last paste left out is no longer news. */
const withMembers = (draft: GroupDraft, members: readonly DraftMember[]): GroupDraft => ({ ...draft, members, refused: [], overflow: 0 })

/** The members given keep their names; those without a name or a county are read too. */
export function createDraft({
  members = [],
  cuis = [],
  name = '',
}: { readonly members?: readonly DraftMember[]; readonly cuis?: readonly string[]; readonly name?: string } = {}): GroupDraft {
  const unread = members.filter((member) => member.name === null || member.county === null).map((member) => member.cui)
  return addCodes({ ...EMPTY, members, name, asked: unread.length === 0 ? [] : [unread] }, { cuis, refused: [] })
}

/** One institution from the search. The same draft when it is already in the group or the group is full. */
export function addPick(draft: GroupDraft, pick: DraftMember): GroupDraft {
  if (draft.members.length >= MAX_GROUP_MEMBERS || draft.members.some((member) => member.cui === pick.cui)) return draft
  return withMembers(draft, [pick, ...draft.members])
}

export function addCodes(draft: GroupDraft, { cuis, refused }: PastedCuis): GroupDraft {
  const present = new Set(draft.members.map((member) => member.cui))
  const fresh = cuis.filter((cui) => !present.has(cui))
  const taken = fresh.slice(0, MAX_GROUP_MEMBERS - draft.members.length)
  const known = new Set(draft.asked.flat())
  const unread = taken.filter((cui) => !known.has(cui))
  return {
    ...draft,
    members: [...taken.map((cui) => ({ cui, name: null, county: null })), ...draft.members],
    asked: unread.length === 0 ? draft.asked : [...draft.asked, unread],
    refused,
    overflow: fresh.length - taken.length,
  }
}

export const removeMember = (draft: GroupDraft, cui: string): GroupDraft =>
  withMembers(
    draft,
    draft.members.filter((member) => member.cui !== cui),
  )

export const clearMembers = (draft: GroupDraft): GroupDraft => withMembers(draft, [])

export const renameDraft = (draft: GroupDraft, name: string): GroupDraft => ({ ...draft, name })

/** The draft without the codes that turned out to be no public institution. */
export function withoutCodes(draft: GroupDraft, unknownCuis: readonly string[]): GroupDraft {
  if (unknownCuis.length === 0) return draft
  return { ...draft, members: draft.members.filter((member) => !unknownCuis.includes(member.cui)) }
}

/** The members as the address spells them: ascending. */
export const memberCuis = (draft: GroupDraft): readonly string[] => draft.members.map((member) => member.cui).sort(byNumber)

// ───────────────────────────────────────────────────────── the address ──

/** Every key the address had, with the draft's two: a key without a value leaves the address. */
export function draftSearch(previous: Readonly<Record<string, unknown>>, draft: GroupDraft): Record<string, unknown> {
  return { ...previous, cuis: memberCuis(draft).join('-') || undefined, name: cleanGroupName(draft.name) ?? undefined }
}

/** Two drafts that lead to the same group page: the order and the spaces typed do not count. */
export const sameGroup = (a: GroupDraft, b: GroupDraft): boolean => memberCuis(a).join('-') === memberCuis(b).join('-') && cleanGroupName(a.name) === cleanGroupName(b.name)

/** The router reads its values as JSON: one code, or a name in digits, arrives as a number. */
const asText = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '')

export function readDraftAddress(search: Readonly<Record<string, unknown>>): { readonly cuis: readonly string[]; readonly name: string } {
  return { cuis: parseGroupCuis(asText(search.cuis)).cuis, name: cleanGroupName(asText(search.name)) ?? '' }
}
