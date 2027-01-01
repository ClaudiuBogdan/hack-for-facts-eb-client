import { useMemo, useSyncExternalStore } from 'react'
import { z } from 'zod'
import { RELATIONS, type RelationWord } from '../finder-contract'
import { LIST_LIMITS } from './read-list'

/**
 * The user's own list as the finder uses it: the codes the register knows,
 * by label. It lives in this browser alone, under the account that chose it,
 * until its owner deletes it. The API gets the codes with each question, by
 * place and without their labels, and keeps none of them.
 */

const codeSchema = z.string().regex(/^[1-9]\d{1,9}$/u)
const groupSchema = z.object({ id: z.string().min(1), label: z.string().max(LIST_LIMITS.label).nullable(), codes: z.array(codeSchema).readonly() }).readonly()
const listSchema = z.object({ id: z.string().min(1), edition: z.string().nullable(), groups: z.array(groupSchema).min(1).max(LIST_LIMITS.labels).readonly() }).readonly()

export type OwnListGroup = z.infer<typeof groupSchema>
/** `edition`: the register's export the codes were looked up in. */
export type OwnList = z.infer<typeof listSchema>

const keyOf = (userId: string) => `ngo-finder-list:${userId}`

function storedText(userId: string | null): string | null {
  try {
    return userId === null ? null : localStorage.getItem(keyOf(userId))
  } catch {
    return null
  }
}

function listIn(text: string | null): OwnList | null {
  try {
    return listSchema.parse(JSON.parse(text ?? 'null'))
  } catch {
    return null
  }
}

export const readOwnList = (userId: string | null): OwnList | null => listIn(storedText(userId))

const listeners = new Set<() => void>()
const changed = () => listeners.forEach((listener) => listener())

/** Told of a change here, and by the browser of one in another tab. */
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/** The account's list as the browser holds it now: chosen, replaced or deleted, in this tab or in another. */
export function useOwnList(userId: string | null): OwnList | null {
  const text = useSyncExternalStore(subscribe, () => storedText(userId))
  return useMemo(() => listIn(text), [text])
}

/** False where the browser has no room for it, or keeps nothing. */
export function saveOwnList(userId: string, list: OwnList): boolean {
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify(list))
  } catch {
    return false
  }
  changed()
  return true
}

export function deleteOwnList(userId: string): void {
  try {
    localStorage.removeItem(keyOf(userId))
  } catch {
    // A browser that keeps nothing has nothing to delete.
  }
  changed()
}

/**
 * An id for an address: random, so a link never carries a label, and one
 * from another person's list means nothing here. A letter first, or the
 * router would read some of them as numbers.
 */
export const randomId = (): string => `l${Math.random().toString(36).slice(2, 10)}`

/** One value of the relation filter: a label of the list, or `none`, not on it. */
export interface Relation {
  readonly id: string
  /** The API's word: a label by its place. */
  readonly word: RelationWord
  readonly label: string | null
}

export function relationsOf(list: OwnList | null): readonly Relation[] {
  if (list === null) return []
  // „Not on it" is of this list alone: with another one, somebody else's or the next of one's own, the same link would ask for other organisations.
  return [...list.groups.map(({ id, label }, at) => ({ id, label, word: RELATIONS[at] ?? 'none' })), { id: `${list.id}-none`, word: 'none' as const, label: null }]
}
