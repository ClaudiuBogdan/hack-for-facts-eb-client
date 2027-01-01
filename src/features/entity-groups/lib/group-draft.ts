/**
 * The group editor's draft: pure steps, no React. A draft is only a list and a name; the figures are read once, when the
 * reader asks for the group. Codes follow the group page's own rules (`canonicalEntityCui`, `cleanGroupName`, the cap).
 * Spec: docs/superpowers/specs/2026-12-22-group-editor-design.md.
 */
import { canonicalEntityCui } from '@/features/entities/lib/entity-page-views'
import { cleanGroupName, MAX_GROUP_MEMBERS } from './group-address'
import type { InstitutionPlace } from './institution-place'

export type DraftMember = {
  readonly cui: string
  /** What the search pick returned; null for a code pasted or read from the address (its name is read apart). */
  readonly name: string | null
  readonly place: InstitutionPlace | null
}

export type GroupDraft = {
  /** Newest first. */
  readonly members: readonly DraftMember[]
  /** As typed: a cleaned value would eat the space before the next word. */
  readonly name: string
  /** Of the last paste: the numbers that are no code, as written, and after a removal its codes that are no public institution. */
  readonly refused: readonly string[]
  /** Of the last paste or the address: how many codes stayed out because the group was full. */
  readonly overflow: number
}

export type PastedCuis = { readonly cuis: readonly string[]; readonly refused: readonly string[] }

/** A shorter number may be a school's, a district's or a year: beside words it is no code, and alone it makes no list. */
const MIN_CERTAIN_DIGITS = 5

const isCertainCode = (cui: string) => cui.length >= MIN_CERTAIN_DIGITS

/** An address, its path apart: a group's or an institution's page has its codes in the last segment. It ends where a table's next cell begins. */
const WEB_ADDRESS = /https?:\/\/[^\s/?#,;|"”“]*([^\s?#,;|"”“]*)(?:[?#][^\s;|"”“]*)?/giu

const lastSegment = (_address: string, path: string): string => path.split('/').filter(Boolean).pop() ?? ''

/** „1. ", „1) " or „(1) " at the start of a line: a numbered list's row, not a code. */
const ROW_NUMBER = /^[^\S\r\n]*\(?\d{1,3}[.)][^\S\r\n]+/gmu

/** What a pasted list has between its codes. No „/": it would turn 22/12/2026 into three codes. */
const SEPARATORS = /[\s,;:|"'„”“()[\]–—-]+/u

/** Full stops that end a part, with what stands before them: so a long run of them is not read again from each one. */
const FINAL_STOPS = /(^|[^.])\.+$/u

/** The header of a copied column names the codes; it is no word that makes a short number doubtful. */
const CODE_LABEL = /^(?:cui|cif)$/iu

/**
 * The codes of a pasted list, each once and in the list's own order (of a list too long, the first lines go in and the last stay out;
 * only the address sorts), or null when the text is no list of codes: then it is an ordinary paste into the field.
 */
export function parsePastedCuis(text: string): PastedCuis | null {
  const parts = text
    .replace(WEB_ADDRESS, lastSegment)
    .replace(ROW_NUMBER, '')
    .replace(/\bro\s+(?=\d)/giu, '')
    .split(SEPARATORS)
    .map((part) => part.replace(FINAL_STOPS, '$1'))
    .filter((part) => part !== '')
  const cuis = [...new Set(parts.map(canonicalEntityCui).filter((cui) => cui !== null))]
  const rejected = [...new Set(parts.filter((part) => canonicalEntityCui(part) === null))]
  const refused = rejected.filter((part) => /\d/u.test(part))
  const hasWords = rejected.some((part) => !/\d/u.test(part) && !CODE_LABEL.test(part))
  const codes = hasWords ? cuis.filter(isCertainCode) : cuis
  return codes.length < 2 || !codes.some(isCertainCode) ? null : { cuis: codes, refused }
}

const EMPTY: GroupDraft = { members: [], name: '', refused: [], overflow: 0 }

/** An addition, an emptied list or one put back: what the last paste left out is no longer news. */
const withMembers = (draft: GroupDraft, members: readonly DraftMember[]): GroupDraft => ({ ...draft, members, refused: [], overflow: 0 })

/** At most `MAX_GROUP_MEMBERS` of the members and codes given, the members first; the rest are counted in `overflow`. */
export function createDraft({
  members = [],
  cuis = [],
  name = '',
}: { readonly members?: readonly DraftMember[]; readonly cuis?: readonly string[]; readonly name?: string } = {}): GroupDraft {
  const distinct = [...new Map(members.map((member) => [member.cui, member])).values()]
  const draft = addCodes({ ...EMPTY, members: distinct.slice(0, MAX_GROUP_MEMBERS), name }, { cuis, refused: [] })
  const asked = new Set([...distinct.map((member) => member.cui), ...cuis])
  return { ...draft, overflow: asked.size - draft.members.length }
}

/** One institution from the search. The same draft when it is already in the group or the group is full. */
export function addPick(draft: GroupDraft, pick: DraftMember): GroupDraft {
  if (draft.members.length >= MAX_GROUP_MEMBERS || draft.members.some((member) => member.cui === pick.cui)) return draft
  return withMembers(draft, [pick, ...draft.members])
}

export function addCodes(draft: GroupDraft, { cuis, refused }: PastedCuis): GroupDraft {
  const present = new Set(draft.members.map((member) => member.cui))
  const fresh = [...new Set(cuis)].filter((cui) => !present.has(cui))
  const taken = fresh.slice(0, Math.max(0, MAX_GROUP_MEMBERS - draft.members.length))
  return {
    ...draft,
    members: [...taken.map((cui) => ({ cui, name: null, place: null })), ...draft.members],
    refused,
    overflow: fresh.length - taken.length,
  }
}

/** What the last paste left out stays: its lines stand above the list, and without them the next row would not be where this one was. */
export const removeMember = (draft: GroupDraft, cui: string): GroupDraft => ({ ...draft, members: draft.members.filter((member) => member.cui !== cui) })

export const clearMembers = (draft: GroupDraft): GroupDraft => withMembers(draft, [])

/** What „Șterge tot" took out, back as it was. The name stays the draft's own: it may have changed since. */
export const putBackMembers = (draft: GroupDraft, members: readonly DraftMember[]): GroupDraft => withMembers(draft, members)

export const renameDraft = (draft: GroupDraft, name: string): GroupDraft => ({ ...draft, name })

/** The draft without the codes that turned out to be no public institution. */
export function withoutCodes(draft: GroupDraft, unknownCuis: readonly string[]): GroupDraft {
  if (unknownCuis.length === 0) return draft
  return { ...draft, members: draft.members.filter((member) => !unknownCuis.includes(member.cui)) }
}

/** The members as the address spells them: ascending. */
export const memberCuis = (draft: GroupDraft): readonly string[] => draft.members.map((member) => member.cui).sort((a, b) => Number(a) - Number(b))

/** Two drafts that lead to the same group page: the order and the spaces typed do not count. */
export const sameGroup = (a: GroupDraft, b: GroupDraft): boolean => memberCuis(a).join('-') === memberCuis(b).join('-') && cleanGroupName(a.name) === cleanGroupName(b.name)
