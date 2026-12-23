import { useRef, useState } from 'react'
import { plural, t } from '@lingui/core/macro'

import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { MAX_GROUP_MEMBERS } from '@/features/entity-groups/lib/group-address'
import { addCodes, addPick, clearMembers, putBackMembers, removeMember, renameDraft, withoutCodes, type DraftMember, type GroupDraft, type PastedCuis } from '@/features/entity-groups/lib/group-draft'
import type { EntitySearchNode } from '@/schemas/entities'
import { usePanelMembers, type PanelRow } from './group-editor.new-members'

/** The two halves of the editor on one draft: what the search adds and what the panel shows and takes out. */
export function useGroupBuilder(draft: GroupDraft, onChange: (next: GroupDraft) => void) {
  const [picked, setPicked] = useState<ReadonlyMap<string, EntitySearchNode>>(new Map())
  const [cleared, setCleared] = useState<readonly DraftMember[] | null>(null)
  const [said, say] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const members = usePanelMembers(draft, picked)
  const base = withoutCodes(draft, members.unknownCuis)
  const leftOut = [...members.unknownCuis, ...draft.refused]
  const max = MAX_GROUP_MEMBERS
  if (cleared !== null && members.rows.some((row) => !row.reading)) setCleared(null)

  return {
    base,
    members,
    leftOut,
    said,
    inputRef,
    chosen: new Set(members.rows.map((row) => row.cui)),
    limit: members.rows.length >= max || draft.overflow > 0 ? t`Un grup poate avea cel mult ${max} de instituții.` : null,
    add: (entity: EntitySearchNode) => {
      const name = formatEntityDisplayName(entity.name, 'ro')
      const next = addPick(base, { cui: entity.cui, name: entity.name, place: { isUat: entity.is_uat === true, locality: entity.uat?.name ?? null, county: entity.uat?.county_name ?? null } })
      if (next === base) return say(t`Un grup poate avea cel mult ${max} de instituții.`)
      setPicked(new Map([...picked, [entity.cui, entity]]))
      onChange(next)
      say(t`Am adăugat ${name}.`)
    },
    removeCui: (cui: string) => {
      const name = members.rows.find((row) => row.cui === cui)?.name ?? cui
      onChange(removeMember({ ...base, refused: leftOut }, cui))
      say(t`Am scos ${name}.`)
    },
    paste: (list: PastedCuis) => {
      const next = addCodes(base, list)
      const added = next.members.length - base.members.length
      onChange(next)
      say(added === 0 ? t`Lista nu a adus nimic nou în grup.` : plural(added, { one: 'Am adăugat # cod din listă.', few: 'Am adăugat # coduri din listă.', other: 'Am adăugat # de coduri din listă.' }))
    },
    panel: {
      members,
      name: draft.name,
      onRename: (name: string) => onChange(renameDraft(draft, name)),
      onRemove: (row: PanelRow) => {
        onChange(removeMember({ ...base, refused: leftOut }, row.cui))
        say(t`Am scos ${row.name ?? row.cui}.`)
      },
      onClear: () => {
        setCleared(base.members)
        onChange(clearMembers(base))
        say(t`Am șters tot.`)
      },
      onPutBack:
        cleared === null
          ? null
          : () => {
              setCleared(null)
              onChange(putBackMembers(base, cleared))
              say(t`Am pus instituțiile înapoi.`)
            },
      onFill: () => inputRef.current?.focus(),
    },
  }
}

export type GroupBuilder = ReturnType<typeof useGroupBuilder>
