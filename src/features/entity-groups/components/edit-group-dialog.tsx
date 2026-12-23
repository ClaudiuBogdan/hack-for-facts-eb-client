import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { t } from '@lingui/core/macro'
import { useBlocker, useNavigate, useRouter, type RouterHistory } from '@tanstack/react-router'
import { Pencil } from 'lucide-react'

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import type { GroupIdentity } from '../api/group-queries'
import { useDraftMembers } from '../hooks/use-draft-members'
import { cleanGroupName } from '../lib/group-address'
import { createDraft, memberCuis, sameGroup, withoutCodes, type GroupDraft } from '../lib/group-draft'
import { placeOfIdentity } from '../lib/institution-place'
import { GroupEditor } from './group-editor'

const FOOT_BUTTON = 'h-11 rounded-md px-4 text-sm font-semibold sm:h-10'

type GroupEditingContext = {
  readonly open: (members: readonly GroupIdentity[]) => void
  readonly buttonRef: RefObject<HTMLButtonElement | null>
  /** Set when the window closed before this group's button was there: the button takes the focus once, as it appears. */
  readonly wantsFocus: RefObject<boolean>
}

const EditingContext = createContext<GroupEditingContext | null>(null)

/** „Modifică grupul", in the heading of the members: opens the window of the `GroupEditing` around it on the members given. */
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

/**
 * Whether an Escape is the search's: it closes the open list, then empties the text. Read from the field: the search does not always keep
 * the key to itself. Text left there is nothing to an Escape from the rest of the window.
 */
function isSearchEscape(content: HTMLElement | null): boolean {
  const field = content?.querySelector<HTMLInputElement>('[role="combobox"]')
  if (!field) return false
  if (field.getAttribute('aria-expanded') === 'true') return true
  return field.value !== '' && field.closest('[data-institution-search]')?.contains(document.activeElement) === true
}

/** What the question is about: the window alone, or also a step in the history or a link, held until the reader answers. */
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
        aria-modal="true"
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

type EditGroupDialogProps = {
  readonly open: boolean
  /** The group the window was opened on: its confirmed members and the address's name. */
  readonly members: readonly GroupIdentity[]
  readonly name: string
  /** The changed group, without the codes that are no public institution. */
  readonly onApply: (draft: GroupDraft) => void
  /** The draft is given up; `nextCodes`: the group the reader goes on to, if it is one. */
  readonly onClose: (nextCodes: string | null) => void
  /** Once the window is gone: the button is in the page, so the focus is placed from there. */
  readonly onClosed: () => void
}

/**
 * The group editor over the group's page: a window as tall as what it holds, the whole screen on a phone. One opening, one draft: closing
 * the window drops it, so the group stays as it was. Every way out of a changed draft asks first.
 */
function EditGroupDialog({ open, members, name, onApply, onClose, onClosed }: EditGroupDialogProps) {
  const { history } = useRouter()
  const phone = useIsMobile()
  /** Kept in the state, not in a ref: the search draws its results in it. */
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  // Not the null of a moment when React disconnects the refs, as a part of the page behind still loads: the results would be drawn again.
  const keepContent = useCallback((element: HTMLDivElement | null) => {
    if (element !== null) setContent(element)
  }, [])
  /** What had the focus in the window last: a press outside takes it off before the question opens. */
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
      // The same group under the same name stays on the screen, and the window with it.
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
      <Dialog open={open} onOpenChange={(opened) => (opened ? undefined : close())}>
        <DialogContent
          ref={keepContent}
          // Radix hides from a screen reader what is on the page as the window opens; this also hides the parts that load after it. Not over
          // the question, which is outside the window and would be hidden too.
          aria-modal={question === null}
          className={cn(
            'flex flex-col gap-0 p-0 focus:outline-hidden',
            // On a phone its head and ✕ stay under the notch.
            phone
              ? 'inset-0 h-dvh max-w-none translate-x-0 translate-y-0 border-0 pt-[env(safe-area-inset-top)] sm:rounded-none [&>button]:mt-[env(safe-area-inset-top)]'
              : 'top-[10vh] w-[calc(100%-3rem)] max-w-4xl translate-y-0 rounded-lg',
          )}
          onFocus={(event) => {
            lastFocus.current = event.target
          }}
          onOpenAutoFocus={(event) => {
            // The search takes the focus by itself. On a phone it would open the keyboard over the group: the window takes it.
            event.preventDefault()
            if (phone) content?.focus()
          }}
          onEscapeKeyDown={(event) => {
            if (isSearchEscape(content)) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            // Radix says it also when React disconnects the window's refs for a moment, as a part of the page behind still loads.
            if (!open) onClosed()
          }}
        >
          <div className="flex h-[3.25rem] shrink-0 items-center border-b pl-5 pr-14 md:pl-7">
            <DialogTitle className="font-bold">{t`Modifică grupul`}</DialogTitle>
            <DialogDescription className="sr-only">{t`Adaugă sau scoate instituții și schimbă numele grupului.`}</DialogDescription>
          </div>
          <GroupEditor draft={draft} members={draftMembers} onChange={setDraft} layout="dialog" portalContainer={content} autoFocus={!phone}>
            <DialogClose asChild>
              <Button type="button" variant="ghost" className={FOOT_BUTTON}>
                {t`Renunță`}
              </Button>
            </DialogClose>
            <Button type="button" className={FOOT_BUTTON} disabled={next.members.length < 2 || !changed} onClick={() => onApply(next)}>
              {t`Arată grupul`}
            </Button>
          </GroupEditor>
        </DialogContent>
      </Dialog>
      <DiscardQuestion
        open={open && question !== null}
        onStay={stay}
        onDiscard={discard}
        onClosed={() => {
          // Given up, the window is closing too, and the page places the focus. No scroll: the list stays where the reader left it.
          if (open) (lastFocus.current?.isConnected ? lastFocus.current : content)?.focus({ preventScroll: true })
        }}
      />
    </>
  )
}

/** One opening of the window. */
type Opening = {
  /** Another one for each opening: the window starts again from the group on the page. */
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
 * The group's page (`children`) with the window that changes the group. What the window is doing is known only here and never passed
 * down, so the page behind does not render again while it opens and closes. Outside the part of the page keyed by the codes, so a
 * change of members does not take the window away while it closes.
 */
export function GroupEditing({ codes, name, children }: GroupEditingProps) {
  const navigate = useNavigate({ from: '/entities/group/$cuis' })
  const [opening, setOpening] = useState<Opening | null>(null)
  // Back or Forward with the window open: its draft is another group's, or another name's. It closes, and stays closed if that one returns.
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
    // While it slides away the window can still be pressed: a draft given up, or another group's, is never applied.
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
        <EditGroupDialog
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
