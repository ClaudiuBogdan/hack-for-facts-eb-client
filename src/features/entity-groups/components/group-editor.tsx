import { useId, useRef, useState, type ClipboardEvent, type MouseEvent, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Check, Plus, X } from 'lucide-react'

import { EntitySearchInput } from '@/components/entities/EntitySearch'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { formatEntityDisplayName } from '@/features/entities/lib/entity-display-name'
import { useMediaQuery } from '@/hooks/use-media-query'
import { maskValidCnps } from '@/lib/privacy/cnp'
import { cn } from '@/lib/utils'
import type { EntitySearchNode } from '@/schemas/entities'
import { searchGroupInstitutions } from '../api/group-institution-search'
import type { DraftMembers, DraftRow } from '../hooks/use-draft-members'
import { MAX_GROUP_MEMBERS, MAX_GROUP_NAME_LENGTH } from '../lib/group-address'
import { addCodes, addPick, clearMembers, parsePastedCuis, putBackMembers, removeMember, renameDraft, withoutCodes, type DraftMember, type GroupDraft } from '../lib/group-draft'
import { automaticTitle } from '../lib/group-title'
import { GroupLeftOutNotice } from './group-messages'

const QUIET_BUTTON =
  'inline-flex min-h-11 items-center text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:min-h-0'

/** A phone, as `useKeyboardRoom` knows it: a narrow screen with a keyboard that rises over it. */
const PHONE = '(max-width: 767px) and (pointer: coarse)'

/** Keeps a control that takes the focus clear of the bar at the bottom of a phone's page (139 px). */
const ABOVE_BAR = 'max-md:scroll-mb-40'

/** The main search, limited to the institutions a group can have; the field keeps its answers apart from the shared search's. */
const INSTITUTION_SEARCH = { key: 'group-institutions', search: searchGroupInstitutions } as const

/** A pasted personal code is never printed back, nor read out. */
const withoutPersonalCodes = (text: string) => maskValidCnps(text, '•••')

const countLabel = (count: number) => plural(count, { one: '# instituție', few: '# instituții', other: '# de instituții' })

/** What a row, its ✕ and the live region call the institution: its name, or its code until the name is read. */
const rowName = (row: DraftRow) => (row.name === null ? `CUI ${row.cui}` : formatEntityDisplayName(row.name, 'ro'))

/** Why the group cannot be shown yet, or null when it can. */
const missingReason = (count: number) => (count === 0 ? t`Alege cel puțin două instituții.` : count === 1 ? t`Mai alege o instituție.` : null)

/** The most a group may have and, after a longer list, how many codes at its end stayed out. */
const limitText = (overflow: number) => {
  const max = MAX_GROUP_MEMBERS
  const limit = t`Un grup poate avea cel mult ${max} de instituții.`
  if (overflow === 0) return limit
  return `${limit} ${plural(overflow, { one: 'Ultimul cod nu a mai încăput.', few: 'Ultimele # coduri nu au mai încăput.', other: 'Ultimele # de coduri nu au mai încăput.' })}`
}

type GroupEditorProps = {
  readonly draft: GroupDraft
  /** The draft's names, as `useDraftMembers` reads them: the owner of the draft needs them for its buttons too. */
  readonly members: DraftMembers
  readonly onChange: (next: GroupDraft) => void
  /** `page`: in the page's flow, its foot a bar at the bottom of a phone's screen. `sheet`: fills the sheet, only the middle scrolls. */
  readonly layout: 'page' | 'sheet'
  /** The foot's buttons; the editor says beside them why they are off. */
  readonly children: ReactNode
}

/** The one editor of a group: search or paste, the list, the name. It changes a draft and reads no figure. */
export function GroupEditor({ draft, members, onChange, layout, children }: GroupEditorProps) {
  const { rows, unknownCuis, retry } = members
  const [announcement, setAnnouncement] = useState('')
  /** The draft as a pasted list with nothing new left it: the hint under the field says so until the next change makes another draft. */
  const [unchangedByPaste, setUnchangedByPaste] = useState<GroupDraft | null>(null)
  /** What „Golește" took out: the empty list offers it back until an institution is in the group again. */
  const [cleared, setCleared] = useState<readonly DraftMember[] | null>(null)
  // A code still being read may turn out to be no institution: only one that stays ends the offer.
  if (cleared !== null && rows.some((row) => !row.reading)) setCleared(null)
  /** Set by „Golește": the button that takes it back is not there yet, and takes the focus as it appears. */
  const putBackWantsFocus = useRef(false)
  const fieldRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const listTitleRef = useRef<HTMLHeadingElement>(null)
  const nameId = useId()
  const listTitleId = useId()
  // Every change starts without the codes already named as no institution: they take no place in the group.
  const base = withoutCodes(draft, unknownCuis)
  const leftOut = [...unknownCuis, ...draft.refused]
  const inGroup = new Set(rows.map((row) => row.cui))
  const full = rows.length >= MAX_GROUP_MEMBERS
  const inSheet = layout === 'sheet'
  const phone = useMediaQuery(PHONE)
  const ListTitle = inSheet ? 'h3' : 'h2'
  const reason = missingReason(rows.length)
  const placeholder = t`Caută după nume sau CUI`
  const nothingNew = t`Lista nu a adus nimic nou în grup.`

  const say = (text: string) => setAnnouncement(withoutPersonalCodes(text))

  const pick = (entity: EntitySearchNode) => {
    const name = formatEntityDisplayName(entity.name, 'ro')
    const next = addPick(base, { cui: entity.cui, name: entity.name, county: entity.uat?.county_name ?? null })
    if (next !== base) onChange(next)
    say(next !== base ? t`Am adăugat ${name}.` : inGroup.has(entity.cui) ? t`${name} este deja în grup.` : limitText(0))
    fieldRef.current?.focus()
  }

  // Caught before the shared field sees it; a paste that is no list goes on into the field.
  const paste = (event: ClipboardEvent<HTMLDivElement>) => {
    const list = parsePastedCuis(event.clipboardData.getData('text'))
    if (list === null) return
    event.preventDefault()
    const next = addCodes(base, list)
    const added = next.members.length - base.members.length
    onChange(next)
    if (added === 0 && next.overflow === 0) setUnchangedByPaste(next)
    const news =
      added === 0
        ? nothingNew
        : plural(added, { one: 'Am adăugat # cod din listă.', few: 'Am adăugat # coduri din listă.', other: 'Am adăugat # de coduri din listă.' })
    // Into a full group nothing went in for lack of room: the limit alone says why.
    say(next.overflow === 0 ? news : added === 0 ? limitText(next.overflow) : `${news} ${limitText(next.overflow)}`)
  }

  // A press on a result would take the focus to its link, and giving it back opens the old results again for a moment. The same for the
  // field's own ✕: on a phone the focus coming back would scroll the page.
  const keepFieldFocus = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target instanceof Element && event.target.closest('[role="listbox"], button')) event.preventDefault()
  }

  const remove = (row: DraftRow, index: number) => {
    // The focus moves first, while the next ✕ is there to take it; the rows keep their keys, so it stays.
    const buttons = listRef.current?.querySelectorAll('button')
    const next = buttons?.[index + 1]
    // The next ✕ takes the place of this one: with a scroll, a second tap in the same place would skip a row. The one before the last
    // is a row higher and may be off the screen: there the page follows the focus.
    if (next) next.focus({ preventScroll: true })
    else (buttons?.[index - 1] ?? fieldRef.current)?.focus()
    // The unknown codes leave the draft here; the box goes on naming them, in the same words.
    onChange(removeMember({ ...base, refused: leftOut }, row.cui))
    say(t`Am scos ${rowName(row)}.`)
  }

  const clear = () => {
    // Not to the field: on a phone the keyboard would open.
    putBackWantsFocus.current = true
    setCleared(base.members)
    onChange(clearMembers(base))
    say(t`Am golit lista.`)
  }

  const focusPutBack = (button: HTMLButtonElement | null) => {
    if (button === null || !putBackWantsFocus.current) return
    putBackWantsFocus.current = false
    button.focus()
  }

  const putBack = (taken: readonly DraftMember[]) => {
    listTitleRef.current?.focus()
    setCleared(null)
    onChange(putBackMembers(base, taken))
    say(t`Am pus instituțiile înapoi.`)
  }

  const readNamesAgain = () => {
    // The line and its button go as soon as the names are read again: the focus goes to the list, not to the page.
    listTitleRef.current?.focus()
    retry?.()
  }

  return (
    <div className={cn(inSheet && 'flex min-h-0 flex-1 flex-col')}>
      <div className={cn('space-y-6', inSheet && 'min-h-0 flex-1 overflow-y-auto px-4 py-4')}>
        <div className="space-y-2">
          <div onPasteCapture={paste} onMouseDown={keepFieldFocus}>
            <EntitySearchInput
              className="max-w-none scroll-mt-3 pt-0"
              inputRef={fieldRef}
              // The results end at the keyboard, so the field makes room for them. The sheet has it at its top already.
              scrollToTopOnFocus={phone && !inSheet}
              source={INSTITUTION_SEARCH}
              placeholder={placeholder}
              selectionBehavior="callback-only"
              onSelect={pick}
              renderResultTrailing={(entity) => (inGroup.has(entity.cui) ? <span className="whitespace-nowrap text-xs text-muted-foreground">{t`În grup`}</span> : null)}
              // A press adds; it opens no page.
              renderResultIcon={(entity) => (inGroup.has(entity.cui) ? <Check /> : <Plus />)}
              wrapResultNames
            />
          </div>
          <p className="text-sm text-muted-foreground">{draft === unchangedByPaste ? nothingNew : t`Poți lipi și o listă de CUI-uri.`}</p>
        </div>

        <GroupLeftOutNotice unknownCuis={leftOut.map(withoutPersonalCodes)} />
        {full || draft.overflow > 0 ? <p className="text-sm text-muted-foreground">{limitText(draft.overflow)}</p> : null}

        <section aria-labelledby={listTitleId}>
          <div className="flex min-h-11 flex-wrap items-center gap-x-3 sm:min-h-8">
            <ListTitle
              ref={listTitleRef}
              id={listTitleId}
              tabIndex={-1}
              className="rounded-sm text-base font-bold tracking-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
            >
              {t`Instituțiile din grup`}
            </ListTitle>
            {/* On a phone's page the bar at the bottom says it; here it would push „Golește" to a second line. */}
            {rows.length > 0 ? <span className={cn('text-sm text-muted-foreground tabular-nums', !inSheet && 'max-md:hidden')}>{countLabel(rows.length)}</span> : null}
            {rows.length > 1 ? (
              // On a phone 44 px wide in English too. The extra goes to the right, to the edge of the ✕ column, so the text and the row stay as they are.
              <button
                type="button"
                onClick={clear}
                aria-label={t`Golește lista`}
                className={cn(QUIET_BUTTON, !inSheet && ABOVE_BAR, 'ml-auto max-sm:-mr-2 max-sm:min-w-11 max-sm:justify-end max-sm:pr-2')}
              >
                {t`Golește`}
              </button>
            ) : null}
          </div>
          {retry === null ? null : (
            <p role="status" className="py-1 text-sm text-muted-foreground">
              {t`Numele nu s-au putut citi.`}{' '}
              <button type="button" onClick={readNamesAgain} className={cn(QUIET_BUTTON, !inSheet && ABOVE_BAR, 'underline')}>
                {t`Încearcă din nou`}
              </button>
            </p>
          )}
          {rows.length === 0 && cleared !== null ? (
            <p className="flex flex-wrap items-center gap-x-2 border-t border-border/40 py-1 text-sm text-muted-foreground sm:py-4">
              {t`Am golit lista.`}
              <button ref={focusPutBack} type="button" onClick={() => putBack(cleared)} className={cn(QUIET_BUTTON, !inSheet && ABOVE_BAR, 'underline')}>
                {t`Pune-le înapoi`}
              </button>
            </p>
          ) : rows.length === 0 ? (
            <p className="border-t border-border/40 py-4 text-sm text-muted-foreground">{t`Nicio instituție aleasă încă.`}</p>
          ) : (
            <ul ref={listRef} className="divide-y divide-border/40 border-t border-border/40">
              {rows.map((row, index) => (
                <li key={row.cui} className="flex items-center gap-2 py-1.5">
                  <div className="min-w-0 flex-1" aria-busy={row.reading}>
                    {row.name !== null ? (
                      <p className="break-words text-sm font-semibold leading-snug">{rowName(row)}</p>
                    ) : row.reading ? (
                      <Skeleton className="my-0.5 h-3.5 w-1/2" />
                    ) : null}
                    <p className="text-xs leading-5 text-muted-foreground tabular-nums">
                      CUI {row.cui}
                      {row.county === null ? null : ` · ${formatEntityDisplayName(row.county, 'ro')}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(row, index)}
                    aria-label={t`Scoate ${rowName(row)}`}
                    className={cn(
                      '-mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 sm:size-9',
                      !inSheet && ABOVE_BAR,
                    )}
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-2">
          <Label htmlFor={nameId} className="block">{t`Numele grupului (opțional)`}</Label>
          <Input
            id={nameId}
            value={draft.name}
            maxLength={MAX_GROUP_NAME_LENGTH}
            autoComplete="off"
            placeholder={automaticTitle(rows.length < 2 ? 0 : rows.length)}
            onChange={(event) => onChange(renameDraft(draft, event.target.value))}
            className={cn('h-11 sm:h-10', !inSheet && ABOVE_BAR)}
          />
        </div>
      </div>

      <div
        className={cn(
          'flex items-center justify-between gap-3',
          inSheet
            ? 'border-t px-4 pb-[calc(env(safe-area-inset-bottom)_+_0.75rem)] pt-3'
            : // In the flow and sticky, so it never covers the last row. On a phone it reaches the bottom of the screen: the empty strip at its
              // foot is where the site's own bar comes and goes (`MobileBottomDock`), so no row shows there in either state.
              'sticky bottom-0 z-10 -mx-5 mt-6 rounded-b-[20px] border-t bg-background px-5 pb-[calc(env(safe-area-inset-bottom)_+_5.25rem)] pt-2.5 sm:-mx-6 sm:px-6 md:static md:mx-0 md:flex-row-reverse md:justify-end md:rounded-none md:border-0 md:bg-transparent md:p-0',
        )}
      >
        {/* A phone's sheet keeps room for the reason's three lines (English at 360 px), so the foot stays as high when it goes. */}
        <p className={cn('min-w-0 text-xs leading-4 text-muted-foreground md:text-sm', inSheet && 'max-sm:flex max-sm:min-h-12 max-sm:items-center')}>
          {/* On a phone's sheet the two buttons leave it no room; the list's heading has it. */}
          <span className={cn('block whitespace-nowrap text-sm font-semibold leading-5 text-foreground tabular-nums', inSheet ? 'max-sm:hidden' : 'md:hidden')}>{countLabel(rows.length)}</span>
          {reason}
        </p>
        <div className="flex shrink-0 items-center gap-2">{children}</div>
      </div>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  )
}
