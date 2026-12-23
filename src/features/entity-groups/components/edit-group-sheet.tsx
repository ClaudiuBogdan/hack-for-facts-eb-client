import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { t } from '@lingui/core/macro'
import { useNavigate } from '@tanstack/react-router'
import { Pencil } from 'lucide-react'

import { SHEET_CLOSE } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import type { GroupIdentity } from '../api/group-queries'
import { useDraftMembers } from '../hooks/use-draft-members'
import { cleanGroupName } from '../lib/group-address'
import { createDraft, memberCuis, sameGroup, withoutCodes, type GroupDraft } from '../lib/group-draft'
import { GroupEditor } from './group-editor'

const FOOT_BUTTON = 'h-11 rounded-full px-4 font-semibold sm:h-10'

type GroupEditingContext = {
  readonly open: (members: readonly GroupIdentity[]) => void
  readonly buttonRef: RefObject<HTMLButtonElement | null>
  /** Set when the sheet closed before this group's button was there: the button takes the focus once, as it appears. */
  readonly wantsFocus: RefObject<boolean>
}

const EditingContext = createContext<GroupEditingContext | null>(null)

/** „Modifică grupul", in the heading of the members: opens the sheet of the `GroupEditing` around it on the members given. */
export function EditGroupButton({ members }: { readonly members: readonly GroupIdentity[] }) {
  const editing = useContext(EditingContext)
  if (editing === null) throw new Error('EditGroupButton needs a GroupEditing around it.')
  const { open, buttonRef, wantsFocus } = editing
  useEffect(() => {
    if (!wantsFocus.current) return
    wantsFocus.current = false
    // Only a focus nobody holds: the reader may have gone on to something else while the group loaded.
    if (document.activeElement === document.body) buttonRef.current?.focus()
  }, [buttonRef, wantsFocus])
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="outline"
      size="sm"
      aria-haspopup="dialog"
      onClick={() => open(members)}
      className="h-11 rounded-full px-4 text-sm font-semibold sm:ml-auto sm:h-9"
    >
      <Pencil className="mr-0.5 size-3.5" aria-hidden="true" />
      {t`Modifică grupul`}
    </Button>
  )
}

type EditGroupFormProps = {
  readonly members: readonly GroupIdentity[]
  readonly name: string
  readonly onApply: (draft: GroupDraft) => void
}

/** The draft of one opening: closing the sheet drops it, so the group stays as it was. */
function EditGroupForm({ members, name, onApply }: EditGroupFormProps) {
  const current = createDraft({ members: members.map((member) => ({ cui: member.cui, name: member.name, county: member.countyName })), name })
  const [draft, setDraft] = useState(current)
  const draftMembers = useDraftMembers(draft)
  const next = withoutCodes(draft, draftMembers.unknownCuis)
  return (
    <GroupEditor draft={draft} members={draftMembers} onChange={setDraft} layout="sheet">
      <SheetClose asChild>
        <Button type="button" variant="ghost" className={FOOT_BUTTON}>
          {t`Renunță`}
        </Button>
      </SheetClose>
      <Button type="button" className={FOOT_BUTTON} disabled={next.members.length < 2 || sameGroup(current, next)} onClick={() => onApply(next)}>
        {t`Arată grupul`}
      </Button>
    </GroupEditor>
  )
}

/** The search closes when the focus leaves it, but not the first time after a press in it (the field's guard for iOS): so it leaves twice. */
function leaveSearch(field: HTMLElement, sheet: HTMLElement) {
  sheet.focus()
  field.focus()
  sheet.focus()
}

type EditGroupSheetProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** The group the sheet was opened on: its confirmed members and the address's name. */
  readonly members: readonly GroupIdentity[]
  readonly name: string
  /** The changed group, without the codes that are no public institution. */
  readonly onApply: (draft: GroupDraft) => void
  /** Once the sheet is gone: the button is in the page, so the focus is placed from there. */
  readonly onClosed: () => void
}

/** The group editor over the group's page: from the right, or from the bottom on a phone. */
function EditGroupSheet({ open, onOpenChange, members, name, onApply, onClosed }: EditGroupSheetProps) {
  const phone = useIsMobile()
  const contentRef = useRef<HTMLDivElement>(null)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={contentRef}
        side={phone ? 'bottom' : 'right'}
        // On a phone the whole height: the search's results need the room above the keyboard. Its head and ✕ stay under the notch.
        className={cn('flex flex-col gap-0 p-0', phone ? 'h-dvh pt-[env(safe-area-inset-top)]' : 'w-full max-w-md sm:max-w-md')}
        closeClassName={cn(SHEET_CLOSE, phone && 'mt-[env(safe-area-inset-top)]')}
        onOpenAutoFocus={(event) => {
          // On a phone the field would open the keyboard over the list: the sheet's own first stop stays.
          if (phone) return
          event.preventDefault()
          contentRef.current?.querySelector('input')?.focus()
        }}
        onEscapeKeyDown={(event) => {
          // With the search open under the field, Escape leaves the search; the next one closes the sheet.
          const content = contentRef.current
          const field = content?.querySelector<HTMLElement>('[role="combobox"][aria-expanded="true"]')
          if (!content || !field) return
          event.preventDefault()
          // With results, the field empties itself on its own Escape. From a result or the field's ✕, or with no results
          // („Searching…", nothing found), the field does nothing.
          if (document.activeElement !== field || !content.querySelector('[role="listbox"]')) leaveSearch(field, content)
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onClosed()
        }}
      >
        <SheetHeader className="border-b px-4 py-3 text-left">
          <SheetTitle className="text-base">{t`Modifică grupul`}</SheetTitle>
          <SheetDescription className="sr-only">{t`Adaugă sau scoate instituții și schimbă numele grupului.`}</SheetDescription>
        </SheetHeader>
        <EditGroupForm members={members} name={name} onApply={onApply} />
      </SheetContent>
    </Sheet>
  )
}

/** One opening of the sheet. */
type Opening = {
  readonly open: boolean
  /** The address's codes and name when it was opened, and the members confirmed for them. */
  readonly codes: string
  readonly name: string
  readonly members: readonly GroupIdentity[]
  /** The codes „Arată grupul" is on its way to; null until it is pressed. */
  readonly nextCodes: string | null
}

type GroupEditingProps = {
  /** The address's codes, dashed, and its name („" for none). */
  readonly codes: string
  readonly name: string
  readonly children: ReactNode
}

/**
 * The group's page (`children`) with the sheet that changes the group. What the sheet is doing is known only here and never passed
 * down, so the page behind does not render again while it opens and closes. Outside the part of the page keyed by the codes, so a
 * change of members does not take the sheet away while it closes.
 */
export function GroupEditing({ codes, name, children }: GroupEditingProps) {
  const navigate = useNavigate({ from: '/entities/group/$cuis' })
  const [opening, setOpening] = useState<Opening | null>(null)
  // Back or Forward with the sheet open: its draft is another group's, or another name's. It closes, and stays closed if that one returns.
  if (opening?.open && (opening.codes !== codes || opening.name !== name)) setOpening({ ...opening, open: false })
  const buttonRef = useRef<HTMLButtonElement>(null)
  const wantsFocus = useRef(false)
  const context = useMemo(
    () => ({ open: (members: readonly GroupIdentity[]) => setOpening({ open: true, codes, name, members, nextCodes: null }), buttonRef, wantsFocus }),
    [codes, name],
  )

  const apply = (draft: GroupDraft) => {
    // While it slides away the sheet can still be pressed: a draft given up, or another group's, is never applied.
    if (!opening?.open) return
    const nextCodes = memberCuis(draft).join('-')
    setOpening({ ...opening, open: false, nextCodes })
    // A step in the history: Back returns to the group before the change. No name is written as `undefined`, or the root's search
    // brings the old one back.
    void navigate({
      to: '/entities/group/$cuis',
      params: { cuis: nextCodes },
      search: (previous) => ({ ...previous, name: cleanGroupName(draft.name) ?? undefined }),
      resetScroll: false,
    })
  }
  const placeFocus = () => {
    buttonRef.current?.focus()
    // Another group's button is a new one: when the group is not on the screen yet, the focus goes on to it from here.
    wantsFocus.current = buttonRef.current === null || (opening?.nextCodes ?? codes) !== codes
  }

  return (
    <EditingContext.Provider value={context}>
      {children}
      <EditGroupSheet
        open={opening?.open ?? false}
        onOpenChange={(open) => setOpening((previous) => previous && { ...previous, open })}
        members={opening?.members ?? []}
        name={opening?.name ?? ''}
        onApply={apply}
        onClosed={placeFocus}
      />
    </EditingContext.Provider>
  )
}
