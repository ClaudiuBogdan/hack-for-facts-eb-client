import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'

import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Button } from '@/components/ui/button'
import { cleanGroupName } from '@/features/entity-groups/lib/group-address'
import { createDraft, memberCuis, type GroupDraft } from '@/features/entity-groups/lib/group-draft'
import { draftSearch, keepLanguage, readDraftAddress } from '@/features/entity-groups/lib/new-group-address'
import { cn } from '@/lib/utils'
import { PROTOTYPE_MARKER } from './group-editor.data'
import { useGroupBuilder, type GroupBuilder } from './group-editor.new-builder'
import { GroupPanel } from './group-editor.new-panel'
import { InstitutionPicker } from './group-editor.new-picker'

const NAME_WRITE_DELAY_MS = 400

/** The search and what it has to say: how a list goes in, what a list left out, the limit. */
export function BuilderSearch({ builder, portalContainer, autoFocus }: { readonly builder: GroupBuilder; readonly portalContainer?: HTMLElement | null; readonly autoFocus?: boolean }) {
  const { leftOut, limit } = builder
  const codes = leftOut.join(', ')
  return (
    <div>
      <InstitutionPicker
        chosen={builder.chosen}
        inputRef={builder.inputRef}
        onAdd={builder.add}
        onRemove={builder.removeCui}
        onPasteList={builder.paste}
        portalContainer={portalContainer}
        autoFocus={autoFocus}
      />
      <p className="mt-3 text-sm text-muted-foreground">{t`Poți lipi și o listă de CUI-uri.`}</p>
      {leftOut.length > 0 ? (
        <p role="status" className="mt-3 break-words border-l-2 border-foreground/30 pl-3 text-sm text-foreground">
          {plural(leftOut.length, {
            one: `# cod nu este o instituție publică cunoscută și a fost lăsat deoparte: ${codes}`,
            few: `# coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: ${codes}`,
            other: `# de coduri nu sunt instituții publice cunoscute și au fost lăsate deoparte: ${codes}`,
          })}
        </p>
      ) : null}
      {limit ? <p className="mt-3 text-sm text-muted-foreground">{limit}</p> : null}
      <p aria-live="polite" className="sr-only">
        {builder.said}
      </p>
    </div>
  )
}

/** `/entities/group`, set as the landing's hero: the title and the search on the left, the group on the right, filling as it is chosen. */
export function GroupEditorNewCreate() {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const [draft, setDraft] = useState(() => createDraft(readDraftAddress(search)))
  const waiting = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(waiting.current), [])

  const write = (next: GroupDraft) => {
    window.clearTimeout(waiting.current)
    waiting.current = undefined
    void navigate({ to: '.', search: (previous: Record<string, unknown>) => draftSearch(previous, next), replace: true, resetScroll: false })
  }
  const builder = useGroupBuilder(draft, (next) => {
    setDraft(next)
    if (next.members !== draft.members) return write(next)
    window.clearTimeout(waiting.current)
    waiting.current = window.setTimeout(() => write(next), NAME_WRITE_DELAY_MS)
  })

  const cuis = memberCuis(builder.base)
  const count = builder.members.rows.length
  const name = cleanGroupName(draft.name)
  const action = (label: string, className: string) =>
    cuis.length < 2 ? (
      <Button type="button" disabled className={className}>
        {label}
      </Button>
    ) : (
      <Button asChild className={className}>
        <Link
          to="/entities/group/$cuis"
          params={{ cuis: cuis.join('-') }}
          search={((previous: Record<string, unknown>) => ({ ...keepLanguage(previous), ...(name === null ? {} : { name }) })) as never}
        >
          {label}
        </Link>
      </Button>
    )

  return (
    <div data-dev-marker={PROTOTYPE_MARKER} className="flex flex-1 flex-col" onBlur={() => (waiting.current === undefined ? undefined : write(draft))}>
      <RuledFrame className="flex-1 py-8 sm:py-14 lg:py-20">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="min-w-0 lg:sticky lg:top-20 lg:col-span-7">
            <h1 className="text-balance text-[2.5rem] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-6xl">{t`Grup nou de instituții`}</h1>
            <p className="mb-6 mt-4 max-w-xl text-balance text-base leading-relaxed text-muted-foreground sm:mb-8 sm:mt-5">{t`Alege cel puțin două instituții publice și vezi-le veniturile și cheltuielile la un loc.`}</p>
            <BuilderSearch builder={builder} />
          </div>
          <div className="min-w-0 lg:col-span-5">
            <GroupPanel {...builder.panel} className="lg:max-h-[calc(100dvh-10rem)]" listClassName="lg:overflow-y-auto">
              {action(t`Vezi bugetul grupului`, 'h-11 w-full rounded-md text-sm font-semibold')}
            </GroupPanel>
          </div>
        </div>
        {/* A phone's action, always in reach; its empty foot is where the site's own bar comes and goes. */}
        <div className="sticky bottom-0 z-10 -mx-5 mt-6 flex items-center justify-between gap-3 border-t bg-background px-5 pb-[calc(env(safe-area-inset-bottom)_+_5.25rem)] pt-2.5 sm:-mx-8 sm:px-8 md:hidden">
          <span className={cn('text-sm tabular-nums', count < 2 ? 'text-muted-foreground' : 'font-semibold text-foreground')}>
            {count === 0 ? t`Alege cel puțin două instituții.` : count === 1 ? t`Mai alege o instituție.` : plural(count, { one: '# instituție', few: '# instituții', other: '# de instituții' })}
          </span>
          {action(t`Vezi bugetul`, 'h-11 shrink-0 rounded-md px-5 text-sm font-semibold')}
        </div>
      </RuledFrame>
    </div>
  )
}
