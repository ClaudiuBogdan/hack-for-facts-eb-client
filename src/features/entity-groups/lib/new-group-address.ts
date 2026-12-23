/**
 * The draft in the address of `/entities/group`, read and written. Written as the group page spells it: the codes sorted and
 * dashed, the name cleaned. Spec: docs/superpowers/specs/2026-12-22-group-editor-design.md.
 */
import { cleanGroupName, parseGroupCuis } from './group-address'
import { memberCuis, type GroupDraft } from './group-draft'

/** The draft an address holds. Parts of the list that are no code are dropped: the page never shows them, nor writes them back. */
export function readDraftAddress(search: Readonly<Record<string, unknown>>): { readonly cuis: readonly string[]; readonly name: string } {
  const { cuis } = search
  const list = typeof cuis === 'string' ? cuis : typeof cuis === 'number' && Number.isFinite(cuis) ? String(cuis) : ''
  return { cuis: parseGroupCuis(list).cuis, name: cleanGroupName(search.name) ?? '' }
}

/**
 * Every key the address had, with the draft's two. A key without a value is written as `undefined`, or the root's search brings
 * it back. One code alone is a number: as text, the router would write it in quotes.
 */
export function draftSearch(previous: Readonly<Record<string, unknown>>, draft: GroupDraft): Record<string, unknown> {
  const codes = memberCuis(draft)
  return { ...previous, cuis: codes.length === 1 ? Number(codes[0]) : codes.join('-') || undefined, name: cleanGroupName(draft.name) ?? undefined }
}

/** The site's language only: a link into the editor or out of it carries no other key. */
export const keepLanguage = (previous: Readonly<Record<string, unknown>>): { readonly lang?: 'ro' | 'en' } =>
  previous.lang === 'en' || previous.lang === 'ro' ? { lang: previous.lang } : {}
