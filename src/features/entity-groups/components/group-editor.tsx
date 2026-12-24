import { useRef, useState, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'

import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import type { EntitySearchNode } from '@/schemas/entities'
import { rowName, type DraftMembers, type DraftRow } from '../hooks/use-draft-members'
import { MAX_GROUP_MEMBERS } from '../lib/group-address'
import { addCodes, addPick, clearMembers, parsePastedCuis, putBackMembers, removeMember, renameDraft, withoutCodes, type DraftMember, type GroupDraft } from '../lib/group-draft'
import { placeOfNode } from '../lib/institution-place'
import { withoutPersonalCodes } from '../lib/personal-codes'
import { GroupPanel } from './group-panel'
import { InstitutionPicker } from './institution-picker'

/** A phone, as `useKeyboardRoom` knows it: a narrow screen with a keyboard that rises over it. */
const PHONE = '(max-width: 767px) and (pointer: coarse)'

/** Keeps the group's controls that take the focus clear of the bar at the bottom of a phone's screen (145 px on the page). */
const ABOVE_BAR = 'max-md:[&>section_:is(button,input)]:scroll-mb-40'

/** What differs between the page and the window. In both, below md the panel's foot is a bar over the bottom of the screen. */
const LAYOUT = {
  page: {
    groupBesideFrom: 'lg',
    root: 'flex flex-col gap-8 lg:grid lg:grid-cols-12 lg:items-start',
    search: 'lg:sticky lg:top-20 lg:col-span-7',
    notices: '',
    panel: 'min-w-0 lg:col-span-5 lg:max-h-[calc(100dvh-10rem)]',
    list: 'lg:overflow-y-auto',
    // In the flow and sticky, so it never covers the last row nor the site's footer. It reaches the bottom of the screen: the empty strip
    // at its foot is where the site's own bar comes and goes (`MobileBottomDock`), so no row shows there in either state. One pixel short of
    // the edges, where the frame's lines go on.
    foot: 'max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-[calc(1.25rem-1px)] max-md:-mt-2 max-md:bg-background max-md:px-[calc(1.25rem-1px)] max-md:pb-[calc(env(safe-area-inset-bottom)_+_5.25rem)] max-md:pt-2.5 sm:max-md:-mx-[calc(2rem-1px)] sm:max-md:px-[calc(2rem-1px)]',
  },
  dialog: {
    groupBesideFrom: 'md',
    // On a phone the one part of the window that scrolls. Wider, nothing here may cut the results, which reach over the window's edge.
    root: 'flex min-h-0 flex-1 flex-col gap-5 max-md:overflow-y-auto max-md:px-5 max-md:pt-5 md:grid md:grid-cols-2 md:gap-7 md:p-7',
    // The panel's height is the window's (its place, head and padding take 8 rem and a tenth of the screen); a long notice scrolls in it.
    search: 'max-md:shrink-0 md:flex md:max-h-[min(34rem,calc(90dvh-8rem))] md:flex-col',
    notices: 'md:min-h-0 md:overflow-y-auto',
    panel: 'min-w-0 md:max-h-[min(34rem,calc(90dvh-8rem))] md:min-h-[min(20rem,calc(90dvh-8rem))]',
    list: 'md:overflow-y-auto',
    foot: 'max-md:sticky max-md:bottom-0 max-md:z-10 max-md:-mx-5 max-md:mt-auto max-md:bg-background max-md:px-5 max-md:pb-[calc(env(safe-area-inset-bottom)_+_0.75rem)] max-md:pt-3',
  },
} as const

/** Why the group cannot be shown yet, or null when it can. */
const missingReason = (count: number) => (count === 0 ? t`Alege cel puțin două instituții.` : count === 1 ? t`Mai alege o instituție.` : null)

/** The most a group may have and, after a longer list, how many codes at its end stayed out. */
const limitText = (overflow: number) => {
  const max = MAX_GROUP_MEMBERS
  const limit = t`Un grup poate avea cel mult ${max} de instituții.`
  if (overflow === 0) return limit
  return `${limit} ${plural(overflow, { one: 'Ultimul cod nu a mai încăput.', few: 'Ultimele # coduri nu au mai încăput.', other: 'Ultimele # de coduri nu au mai încăput.' })}`
}

/** The codes that are no public institution, in the group page's own words. */
function LeftOut({ codes: leftOut }: { readonly codes: readonly string[] }) {
  if (leftOut.length === 0) return null
  const codes = leftOut.map(withoutPersonalCodes).join(', ')
  return (
    <p role="status" className="mt-3 break-words border-l-2 border-foreground/30 pl-3 text-sm text-foreground">
      {plural(leftOut.length, {
        one: `# cod nu este o instituție publică cunoscută și a fost lăsat deoparte: ${codes}`,
        few: `# coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: ${codes}`,
        other: `# de coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: ${codes}`,
      })}
    </p>
  )
}

type GroupEditorProps = {
  readonly draft: GroupDraft
  /** The draft's names, as `useDraftMembers` reads them: the owner of the draft needs them for its buttons too. */
  readonly members: DraftMembers
  readonly onChange: (next: GroupDraft) => void
  /** `page`: in the page's flow, the group beside the search from lg. `dialog`: fills the window, side by side from md. */
  readonly layout: keyof typeof LAYOUT
  /** Above the search: the page's title and its sentence. */
  readonly intro?: ReactNode
  /** The window the editor is in: its results are drawn there. */
  readonly portalContainer?: HTMLElement | null
  /** Read at mount: the search takes the focus. */
  readonly autoFocus?: boolean
  /** The buttons at the foot of the group; on a phone the editor says beside them why they are off. */
  readonly children: ReactNode
}

/** The one editor of a group: the search, where a list can be pasted too, and the group with its name. It changes a draft and reads no figure. */
export function GroupEditor({ draft, members, onChange, layout, intro, portalContainer, autoFocus, children }: GroupEditorProps) {
  const { rows, unknownCuis, retry } = members
  /** What the live region says. Each piece of news has a number of its own: the same words twice are two pieces of news. */
  const [news, setNews] = useState({ id: 0, text: '' })
  /** The draft as a pasted list with nothing new left it: the hint under the field says so until the next change makes another draft. */
  const [unchangedByPaste, setUnchangedByPaste] = useState<GroupDraft | null>(null)
  /** What „Șterge tot" took out: the empty group offers it back until an institution is in it again. */
  const [cleared, setCleared] = useState<readonly DraftMember[] | null>(null)
  // A code still being read may turn out to be no institution: only one that stays ends the offer.
  if (cleared !== null && rows.some((row) => !row.reading)) setCleared(null)
  /** Set by „Șterge tot": the button that takes it back is not there yet, and takes the focus as it appears. */
  const putBackWantsFocus = useRef(false)
  const fieldRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const groupRef = useRef<HTMLElement>(null)
  // Every change starts without the codes already named as no institution: they take no place in the group.
  const base = withoutCodes(draft, unknownCuis)
  const leftOut = [...unknownCuis, ...draft.refused]
  const count = rows.length
  const full = count >= MAX_GROUP_MEMBERS
  const onPage = layout === 'page'
  const classes = LAYOUT[layout]
  const phone = useMediaQuery(PHONE)
  const reason = missingReason(count)
  const nothingNew = t`Lista nu a adus nimic nou în grup.`

  const say = (text: string) => setNews(({ id }) => ({ id: id + 1, text: withoutPersonalCodes(text) }))

  /** Where an addition is: the list may be scrolled inside the panel. The page stays where it is. */
  const showNewest = () => {
    if (listRef.current) listRef.current.scrollTop = 0
  }

  const add = (entity: EntitySearchNode) => {
    const name = formatEntityDisplayName(entity.name, 'ro')
    const next = addPick(base, { cui: entity.cui, name: entity.name, place: placeOfNode(entity) })
    const added = next !== base
    if (added) {
      onChange(next)
      showNewest()
    }
    say(added ? t`Am adăugat ${name}.` : limitText(0))
    return added
  }

  /** False for a text that is no list: it goes on into the field. */
  const paste = (text: string) => {
    const list = parsePastedCuis(text)
    if (list === null) return false
    const next = addCodes(base, list)
    const added = next.members.length - base.members.length
    onChange(next)
    if (added > 0) showNewest()
    if (added === 0 && next.overflow === 0) setUnchangedByPaste(next)
    const outcome =
      added === 0 ? nothingNew : plural(added, { one: 'Am adăugat # cod din listă.', few: 'Am adăugat # coduri din listă.', other: 'Am adăugat # de coduri din listă.' })
    // Into a full group nothing went in for lack of room: the limit alone says why.
    say(next.overflow === 0 ? outcome : added === 0 ? limitText(next.overflow) : `${outcome} ${limitText(next.overflow)}`)
    return true
  }

  const takeOut = (cui: string, name: string) => {
    // The unknown codes leave the draft here; the box goes on naming them, in the same words.
    onChange(removeMember({ ...base, refused: leftOut }, cui))
    say(t`Am scos ${name}.`)
  }

  const remove = (row: DraftRow, index: number) => {
    // The focus moves first, while the next ✕ is there to take it; the rows keep their keys, so it stays.
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[data-remove]')
    const next = buttons?.[index + 1]
    // The next ✕ takes the place of this one: with a scroll, a second tap in the same place would skip a row. The one before the last
    // is a row higher and may be off the screen: there the page follows the focus.
    if (next) next.focus({ preventScroll: true })
    else (buttons?.[index - 1] ?? fieldRef.current)?.focus()
    takeOut(row.cui, rowName(row))
  }

  const clear = () => {
    // Not to the field: on a phone the keyboard would open.
    putBackWantsFocus.current = true
    setCleared(base.members)
    onChange(clearMembers(base))
    say(t`Am șters tot.`)
  }

  const focusPutBack = (button: HTMLButtonElement | null) => {
    if (button === null || !putBackWantsFocus.current) return
    putBackWantsFocus.current = false
    button.focus()
  }

  /** For a control of the group that goes away as it is pressed: the focus stays at the group, not on the page. It was on the screen, so no scroll. */
  const focusGroup = (options?: FocusOptions) => groupRef.current?.focus({ preventScroll: true, ...options })

  const putBack = (taken: readonly DraftMember[]) => {
    focusGroup()
    setCleared(null)
    onChange(putBackMembers(base, taken))
    say(t`Am pus instituțiile înapoi.`)
  }

  const readNamesAgain = () => {
    // The line and its button go as soon as the names are read again.
    focusGroup()
    retry?.()
  }

  return (
    <div className={classes.root}>
      <div className={cn('min-w-0', classes.search)}>
        {intro}
        <InstitutionPicker
          chosen={new Set(rows.map((row) => row.cui))}
          inputRef={fieldRef}
          onAdd={add}
          onRemove={(entity) => takeOut(entity.cui, formatEntityDisplayName(entity.name, 'ro'))}
          onPasteText={paste}
          // Not to the page: a screen reader would lose its place. Nor to a field: on a phone the keyboard would open again. No ring for
          // the tap: a browser draws one by itself when the focus comes from a text field.
          onDone={() => focusGroup({ focusVisible: false })}
          // The line that says it is under the open list.
          caption={full ? limitText(0) : undefined}
          portalContainer={portalContainer}
          autoFocus={autoFocus}
          // The results end at the keyboard, so the field makes room for them. The window has it at its top already.
          scrollToTopOnFocus={phone && onPage}
          groupBesideFrom={classes.groupBesideFrom}
        />
        <div className={classes.notices}>
          <p className="mt-3 text-sm text-muted-foreground">{draft === unchangedByPaste ? nothingNew : t`Poți lipi și o listă de CUI-uri.`}</p>
          <LeftOut codes={leftOut} />
          {full || draft.overflow > 0 ? <p className="mt-3 text-sm text-muted-foreground">{limitText(draft.overflow)}</p> : null}
        </div>
        <p data-testid="group-editor-news" aria-live="polite" className="sr-only">
          <span key={news.id}>{news.text}</span>
        </p>
      </div>

      <GroupPanel
        rows={rows}
        name={draft.name}
        onRename={(name) => onChange(renameDraft(draft, name))}
        onRemove={remove}
        onClear={clear}
        onPutBack={cleared === null ? null : () => putBack(cleared)}
        onReadNames={retry === null ? null : readNamesAgain}
        onFill={() => fieldRef.current?.focus()}
        regionRef={groupRef}
        listRef={listRef}
        putBackRef={focusPutBack}
        className={cn(ABOVE_BAR, classes.panel)}
        listClassName={classes.list}
        // Once at every width: from two institutions on, the bar at the bottom of a phone's page says it.
        countClassName={onPage && reason === null ? 'max-md:hidden' : undefined}
        footClassName={cn('flex items-center justify-between gap-3', classes.foot)}
      >
        {onPage ? (
          <p className={cn('min-w-0 text-sm tabular-nums md:hidden', reason === null ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
            {reason ?? plural(count, { one: '# instituție', few: '# instituții', other: '# de instituții' })}
          </p>
        ) : (
          // Two buttons leave no room for the count, which is in the group's caption. Room for three lines of the reason (English at 360 px),
          // so the bar stays as high when it goes.
          <p className="flex min-h-12 min-w-0 items-center text-xs leading-4 text-muted-foreground md:hidden">{reason}</p>
        )}
        <div className="flex shrink-0 items-center gap-2 md:w-full md:justify-end">{children}</div>
      </GroupPanel>
    </div>
  )
}
