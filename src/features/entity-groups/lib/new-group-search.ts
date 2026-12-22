/**
 * The address of the page that creates a group, `/entities/group`: its draft, as a list of codes and a name. A value it
 * cannot read is dropped, so a hand-typed address opens the page with what is left. Written as the group page spells them:
 * the codes sorted and dashed, the name cleaned.
 * Spec: docs/superpowers/specs/2026-12-22-group-editor-design.md.
 */
import { z } from 'zod'

import { lazySchema } from '@/lib/route-contract'
import { cleanGroupName, parseGroupCuis } from './group-address'
import { memberCuis, type GroupDraft } from './group-draft'

export const NEW_GROUP_PATH = '/entities/group'

export const newGroupSearchSchema = lazySchema(
  () =>
    z.object({
      lang: z.enum(['ro', 'en']).optional().catch(undefined),
      // The router reads one code as a number. It stays one: as text it would be written in quotes, and the server would redirect to that.
      cuis: z.union([z.string(), z.number()]).optional().catch(undefined),
      // Text as written: the app's search codec keeps `?name=2e3` from being read as a number.
      name: z.string().optional().catch(undefined),
    }),
  { dropUnreadableKeys: true },
)

/** The draft an address holds. Parts of the list that are no code are dropped: the page never shows them, nor writes them back. */
export function readDraftAddress(search: Readonly<Record<string, unknown>>): { readonly cuis: readonly string[]; readonly name: string } {
  const { cuis } = search
  const list = typeof cuis === 'string' ? cuis : typeof cuis === 'number' && Number.isFinite(cuis) ? String(cuis) : ''
  return { cuis: parseGroupCuis(list).cuis, name: cleanGroupName(search.name) ?? '' }
}

/** Every key the address had, with the draft's two. A key without a value is written as `undefined`, or the root's search brings it back. */
export function draftSearch(previous: Readonly<Record<string, unknown>>, draft: GroupDraft): Record<string, unknown> {
  return { ...previous, cuis: memberCuis(draft).join('-') || undefined, name: cleanGroupName(draft.name) ?? undefined }
}

/** The site's language only: a link into the editor or out of it carries no other key. */
export const keepLanguage = (previous: Readonly<Record<string, unknown>>): { readonly lang?: 'ro' | 'en' } =>
  previous.lang === 'en' || previous.lang === 'ro' ? { lang: previous.lang } : {}
