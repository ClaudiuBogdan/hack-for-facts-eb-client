import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { t } from '@lingui/core/macro'
import { useBlocker, useNavigate, useRouter, type RouterHistory } from '@tanstack/react-router'
import { Pencil } from 'lucide-react'

import { SHEET_CLOSE } from '@/components/filters/filter-sheet/filter-sheet-parts'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import type { GroupIdentity } from '../api/group-queries'
import { useDraftMembers } from '../hooks/use-draft-members'
import { cleanGroupName } from '../lib/group-address'
import { createDraft, memberCuis, sameGroup, withoutCodes, type GroupDraft } from '../lib/group-draft'
import { placeOfIdentity } from '../lib/institution-place'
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

/** The search closes when the focus leaves it, but not the first time after a press in it (the field's guard for iOS): so it leaves twice. */
function leaveSearch(field: HTMLElement, sheet: HTMLElement) {
  sheet.focus()
  field.focus()
  sheet.focus()
}

/** What the question is about: the sheet alone, or also a step in the history or a link, held until the reader answers. */
type Question = {
  /** The group the reader is going to, if it is one. */
  readonly nextCodes: string | null
  readonly leave?: () => void
  readonly stay?: () => void
}

const nameIn = (search: object) => cleanGroupName((search as { readonly name?: unknown }).name)

/**
 * By the time Back or Forward is asked about, the browser has already moved. A blocked step is undone by the router with one step
 * forward, right only after a single Back; Forward, or Back pressed twice, would leave another page's address on this one. False when
 * the browser's place is not known.
 */
function returnToOwnStep(history: RouterHistory): boolean {
  const { __TSR_index: own } = history.location.state
  const browser: unknown = (window.history.state as { readonly __TSR_index?: unknown } | null)?.__TSR_index
  if (typeof browser !== 'number') return false
  if (browser !== own) history.go(own - browser)
  return true
}

type DiscardQuestionProps = {
  readonly open: boolean
  readonly onStay: () => void
  readonly onDiscard: () => void
  /** Once the question is gone: it has no button of its own to give the focus back to. */
  readonly onClosed: () => void
}

/** Asked before a changed group is given up. Escape keeps the changes. */
function DiscardQuestion({ open, onStay, onDiscard, onClosed }: DiscardQuestionProps) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => (next ? undefined : onStay())}>
      <AlertDialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          onClosed()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{t`Renunți la modificări?`}</AlertDialogTitle>
          <AlertDialogDescription>{t`Grupul rămâne cum era.`}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className={FOOT_BUTTON}>{t`Continuă modificarea`}</AlertDialogCancel>
          <Button type="button" variant="ghost" className={cn(FOOT_BUTTON, 'text-destructive hover:text-destructive')} onClick={onDiscard}>
            {t`Renunță la ele`}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

type EditGroupSheetProps = {
  readonly open: boolean
  /** The group the sheet was opened on: its confirmed members and the address's name. */
  readonly members: readonly GroupIdentity[]
  readonly name: string
  /** The changed group, without the codes that are no public institution. */
  readonly onApply: (draft: GroupDraft) => void
  /** The draft is given up; `nextCodes`: the group the reader goes on to, if it is one. */
  readonly onClose: (nextCodes: string | null) => void
  /** Once the sheet is gone: the button is in the page, so the focus is placed from there. */
  readonly onClosed: () => void
}

/**
 * The group editor over the group's page: from the right, or from the bottom on a phone. One opening, one draft: closing the sheet drops
 * it, so the group stays as it was. Every way out of a changed draft asks first.
 */
function EditGroupSheet({ open, members, name, onApply, onClose, onClosed }: EditGroupSheetProps) {
  const { history } = useRouter()
  const phone = useIsMobile()
  const contentRef = useRef<HTMLDivElement>(null)
  /** What had the focus in the sheet last: a press outside takes it off before the question opens. */
  const lastFocus = useRef<HTMLElement | null>(null)
  const current = createDraft({ members: members.map((member) => ({ cui: member.cui, name: member.name, place: placeOfIdentity(member) })), name })
  const [draft, setDraft] = useState(current)
  const draftMembers = useDraftMembers(draft)
  const next = withoutCodes(draft, draftMembers.unknownCuis)
  const changed = !sameGroup(current, next)
  const [question, setQuestion] = useState<Question | null>(null)

  useBlocker({
    disabled: !open || !changed,
    // Closing the tab asks nothing.
    enableBeforeUnload: false,
    shouldBlockFn: ({ action, current: from, next: to }) => {
      // The same group under the same name stays on the screen, and the sheet with it.
      if (from.pathname === to.pathname && nameIn(from.search) === nameIn(to.search)) return false
      return new Promise<boolean>((block) =>
        setQuestion({
          nextCodes: 'cuis' in to.params ? to.params.cuis : null,
          leave: () => block(false),
          stay: () => {
            if (action === 'PUSH' || action === 'REPLACE' || !returnToOwnStep(history)) block(true)
          },
        }),
      )
    },
  })

  const close = () => (changed ? setQuestion({ nextCodes: null }) : onClose(null))
  const stay = () => {
    setQuestion(null)
    question?.stay?.()
  }
  const discard = () => {
    setQuestion(null)
    onClose(question?.nextCodes ?? null)
    question?.leave?.()
  }

  return (
    <>
      <Sheet open={open} onOpenChange={(opened) => (opened ? undefined : close())}>
        <SheetContent
          ref={contentRef}
          side={phone ? 'bottom' : 'right'}
          // On a phone the whole height: the search's results need the room above the keyboard. Its head and ✕ stay under the notch.
          className={cn('flex flex-col gap-0 p-0', phone ? 'h-dvh pt-[env(safe-area-inset-top)]' : 'w-full max-w-md sm:max-w-md')}
          closeClassName={cn(SHEET_CLOSE, phone && 'mt-[env(safe-area-inset-top)]')}
          onFocus={(event) => {
            lastFocus.current = event.target
          }}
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
            // („Se caută…", nothing found), the field does nothing.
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
          <GroupEditor draft={draft} members={draftMembers} onChange={setDraft} layout="sheet">
            <SheetClose asChild>
              <Button type="button" variant="ghost" className={FOOT_BUTTON}>
                {t`Renunță`}
              </Button>
            </SheetClose>
            <Button type="button" className={FOOT_BUTTON} disabled={next.members.length < 2 || !changed} onClick={() => onApply(next)}>
              {t`Arată grupul`}
            </Button>
          </GroupEditor>
        </SheetContent>
      </Sheet>
      <DiscardQuestion
        open={open && question !== null}
        onStay={stay}
        onDiscard={discard}
        onClosed={() => {
          // Given up, the sheet is closing too, and the page places the focus. No scroll: the list stays where the reader left it.
          if (open) (lastFocus.current?.isConnected ? lastFocus.current : contentRef.current)?.focus({ preventScroll: true })
        }}
      />
    </>
  )
}

/** One opening of the sheet. */
type Opening = {
  /** Another one for each opening: the sheet starts again from the group on the page. */
  readonly id: number
  readonly open: boolean
  /** The address's codes and name when it was opened, and the members confirmed for them. */
  readonly codes: string
  readonly name: string
  readonly members: readonly GroupIdentity[]
  /** The codes the page is on its way to, by „Arată grupul" or by a step in the history the reader chose; null for none. */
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
    () => ({
      open: (members: readonly GroupIdentity[]) => setOpening((previous) => ({ id: (previous?.id ?? 0) + 1, open: true, codes, name, members, nextCodes: null })),
      buttonRef,
      wantsFocus,
    }),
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
      // The one way out that keeps the changes: nothing to ask.
      ignoreBlocker: true,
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
      {opening === null ? null : (
        <EditGroupSheet
          key={opening.id}
          open={opening.open}
          members={opening.members}
          name={opening.name}
          onApply={apply}
          onClose={(nextCodes) => setOpening({ ...opening, open: false, nextCodes })}
          onClosed={placeFocus}
        />
      )}
    </EditingContext.Provider>
  )
}
