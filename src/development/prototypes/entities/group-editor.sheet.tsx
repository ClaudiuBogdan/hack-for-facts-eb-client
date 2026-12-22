import { useEffect, useRef, useState, type RefObject } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Pencil } from 'lucide-react'

import { SHEET_CLOSE } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import type { GroupIdentity } from '@/features/entity-groups/api/group-queries'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { EntityGroupPage } from './entity-group.page'
import { readGroupState } from './entity-group.state'
import { PROTOTYPE_MARKER, useEditorMembers } from './group-editor.data'
import { GroupEditor } from './group-editor.editor'
import { createDraft, draftSearch, sameGroup, withoutCodes, type GroupDraft } from './group-editor.state'

const BUTTON_CLASS_NAME = 'h-11 rounded-full px-4 font-semibold sm:h-10'

/** In the members' heading. The page's body is keyed by its members: after a change a new button takes the focus the sheet left. */
function EditButton({
  onClick,
  buttonRef,
  wantsFocus,
}: {
  readonly onClick: () => void
  readonly buttonRef: RefObject<HTMLButtonElement | null>
  readonly wantsFocus: RefObject<boolean>
}) {
  useEffect(() => {
    if (!wantsFocus.current) return
    wantsFocus.current = false
    buttonRef.current?.focus()
  }, [buttonRef, wantsFocus])
  return (
    <Button ref={buttonRef} type="button" variant="outline" size="sm" onClick={onClick} className="h-11 rounded-full px-4 text-sm font-semibold sm:ml-auto sm:h-9">
      <Pencil className="mr-0.5 size-3.5" aria-hidden="true" />
      {t`Modifică grupul`}
    </Button>
  )
}

/** The draft of one opening: closing the sheet drops it, so the group stays as it was. */
function EditForm({ members, name, onApply }: { readonly members: readonly GroupIdentity[]; readonly name: string; readonly onApply: (draft: GroupDraft) => void }) {
  const [initial] = useState(() => createDraft({ members: members.map((member) => ({ cui: member.cui, name: member.name, county: null })), name }))
  const [draft, setDraft] = useState(initial)
  const editorMembers = useEditorMembers(draft)
  const next = withoutCodes(draft, editorMembers.unknownCuis)
  return (
    <GroupEditor draft={draft} members={editorMembers} onChange={setDraft} layout="sheet">
      <SheetClose asChild>
        <Button type="button" variant="ghost" className={BUTTON_CLASS_NAME}>
          {t`Renunță`}
        </Button>
      </SheetClose>
      <Button type="button" className={BUTTON_CLASS_NAME} disabled={next.members.length < 2 || sameGroup(initial, next)} onClick={() => onApply(next)}>
        {t`Arată grupul`}
      </Button>
    </GroupEditor>
  )
}

/** The group page with „Modifică grupul": the same editor in a sheet, over the group on the screen. */
export function GroupEditorChange() {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const phone = useIsMobile()
  const [open, setOpen] = useState(false)
  // The group when the sheet was opened, and which opening: each one starts a new draft.
  const [opening, setOpening] = useState<{ readonly id: number; readonly members: readonly GroupIdentity[] }>({ id: 0, members: [] })
  const contentRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const wantsFocus = useRef(false)

  const apply = (draft: GroupDraft) => {
    // A step in the history: Back returns to the group before the change. `grup` (this prototype's preset) gives way to `cuis`.
    void navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...draftSearch(previous, draft), grup: undefined }), resetScroll: false })
    setOpen(false)
  }

  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <EntityGroupPage
        transfers="note"
        membersAction={(members) => (
          <EditButton
            buttonRef={buttonRef}
            wantsFocus={wantsFocus}
            onClick={() => {
              setOpening({ id: opening.id + 1, members })
              setOpen(true)
            }}
          />
        )}
      />
      {/* Outside the page's body, which starts again when the members change. */}
      <Sheet open={open} onOpenChange={setOpen}>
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
            // With results open under the field, Escape closes them (the field's own rule); the next one closes the sheet.
            const inField = event.target instanceof Element && event.target.getAttribute('role') === 'combobox'
            if (inField && contentRef.current?.querySelector('[role="listbox"]')) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (buttonRef.current) buttonRef.current.focus()
            else wantsFocus.current = true
          }}
        >
          <SheetHeader className="border-b px-4 py-3 text-left">
            <SheetTitle className="text-base">{t`Modifică grupul`}</SheetTitle>
            <SheetDescription className="sr-only">{t`Adaugă sau scoate instituții și schimbă numele grupului.`}</SheetDescription>
          </SheetHeader>
          <EditForm key={opening.id} members={opening.members} name={readGroupState(search).name ?? ''} onApply={apply} />
        </SheetContent>
      </Sheet>
    </div>
  )
}
