/**
 * The names and counties of a draft's institutions: one identity read for the whole list, under the same key the group
 * page asks for, so the page finds it already read. Every change is a new list; a name once known stays on the screen.
 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'

import { groupIdentityQueryOptions, splitMembers, type GroupIdentity } from '../api/group-queries'
import { memberCuis, type GroupDraft } from '../lib/group-draft'

export type DraftRow = {
  readonly cui: string
  /** Null while it is read, or when the read failed. */
  readonly name: string | null
  readonly county: string | null
  readonly reading: boolean
}

export type DraftMembers = {
  /** The draft's institutions, newest first, without the codes known to be no public institution. */
  readonly rows: readonly DraftRow[]
  readonly unknownCuis: readonly string[]
  /** Set when a read failed and left a code without a name: the codes stay in the group, and the reader may ask again. */
  readonly retry: (() => void) | null
}

/** An empty draft reads nothing, but the options need a code: no institution has this one, so the key is its own. */
const NO_CODES = ['0'] as const

type Known = { readonly answer: readonly GroupIdentity[] | undefined; readonly byCui: ReadonlyMap<string, GroupIdentity> }

/** Every institution named so far, whatever became of the later reads (the query keeps no earlier answer once one fails). */
function useKnownIdentities(answer: readonly GroupIdentity[] | undefined): ReadonlyMap<string, GroupIdentity> {
  const [known, setKnown] = useState<Known>({ answer: undefined, byCui: new Map() })
  if (answer === undefined || answer === known.answer) return known.byCui
  const byCui = new Map([...known.byCui, ...answer.map((identity) => [identity.cui, identity] as const)])
  setKnown({ answer, byCui })
  return byCui
}

export function useDraftMembers(draft: GroupDraft): DraftMembers {
  const cuis = memberCuis(draft)
  const read = useQuery({ ...groupIdentityQueryOptions(cuis.length === 0 ? NO_CODES : cuis), enabled: cuis.length > 0 })
  const known = useKnownIdentities(read.data)

  // `read.data` is the current list's answer or nothing, never an earlier list's: only it can say a code is unknown.
  const unknownCuis = read.data ? splitMembers(read.data, cuis).unknownCuis : []
  const rows = draft.members
    .filter((member) => !unknownCuis.includes(member.cui))
    .map((member): DraftRow => {
      const identity = known.get(member.cui)
      const name = member.name ?? identity?.name ?? null
      return { cui: member.cui, name, county: member.county ?? identity?.countyName ?? null, reading: name === null && read.isPending }
    })
  const failed = read.isError && rows.some((row) => row.name === null)
  return { rows, unknownCuis, retry: failed ? () => void read.refetch() : null }
}
