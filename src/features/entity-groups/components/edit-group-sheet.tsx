import { useEffect, useRef, useState, type RefObject } from 'react'
import { t } from '@lingui/core/macro'
import { Pencil } from 'lucide-react'

import { SHEET_CLOSE } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import type { GroupIdentity } from '../api/group-queries'
import { useDraftMembers } from '../hooks/use-draft-members'
import { createDraft, sameGroup, withoutCodes, type GroupDraft } from '../lib/group-draft'
import { GroupEditor } from './group-editor'

const FOOT_BUTTON = 'h-11 rounded-full px-4 font-semibold sm:h-10'

type EditGroupButtonProps = {
  readonly onClick: () => void
  readonly buttonRef: RefObject<HTMLButtonElement | null>
  /** Set when the sheet closed before this group's button was there: the button takes the focus once, as it appears. */
  readonly wantsFocus: RefObject<boolean>
}

/** „Modifică grupul", in the heading of the members. */
export function EditGroupButton({ onClick, buttonRef, wantsFocus }: EditGroupButtonProps) {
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
      onClick={onClick}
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

type EditGroupSheetProps = {
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  /** The group on the page: its confirmed members and the address's name. Each opening starts from them. */
  readonly members: readonly GroupIdentity[]
  readonly name: string
  /** The changed group, without the codes that are no public institution. */
  readonly onApply: (draft: GroupDraft) => void
  /** Once the sheet is gone: whoever opened it places the focus. */
  readonly onClosed: () => void
}

/** The group editor over the group's page: from the right, or from the bottom on a phone. */
export function EditGroupSheet({ open, onOpenChange, members, name, onApply, onClosed }: EditGroupSheetProps) {
  const phone = useIsMobile()
  const contentRef = useRef<HTMLDivElement>(null)
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        ref={contentRef}
        side={phone ? 'bottom' : 'right'}
        className={cn('flex flex-col gap-0 p-0', phone ? 'h-[88dvh]' : 'w-full max-w-md sm:max-w-md')}
        closeClassName={SHEET_CLOSE}
        onOpenAutoFocus={(event) => {
          // On a phone the field would open the keyboard over the list: the sheet's own first stop stays.
          if (phone) return
          event.preventDefault()
          contentRef.current?.querySelector('input')?.focus()
        }}
        onEscapeKeyDown={(event) => {
          // With results open under the field, Escape closes them; the next one closes the sheet.
          if (!contentRef.current?.querySelector('[role="listbox"]')) return
          event.preventDefault()
          // The field empties itself on its own Escape. On a result or the field's ✕ the results close as the focus leaves them.
          if (document.activeElement?.getAttribute('role') !== 'combobox') contentRef.current.focus()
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
