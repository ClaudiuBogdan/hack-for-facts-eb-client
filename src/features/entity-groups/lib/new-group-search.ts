/**
 * The search of the page that creates a group, `/entities/group`: its draft, as a list of codes and a name. A value it
 * cannot read is dropped, so a hand-typed address opens the page with what is left. In every page's start-up code: what reads
 * and writes the draft is in `new-group-address.ts`.
 * Spec: docs/superpowers/specs/2026-12-22-group-editor-design.md.
 */
import { z } from 'zod'

import { lazySchema } from '@/lib/route-contract'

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
