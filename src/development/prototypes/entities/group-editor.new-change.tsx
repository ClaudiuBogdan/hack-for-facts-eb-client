import { useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Pencil } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import type { GroupIdentity } from '@/features/entity-groups/api/group-queries'
import { createDraft, sameGroup, type GroupDraft } from '@/features/entity-groups/lib/group-draft'
import { draftSearch } from '@/features/entity-groups/lib/new-group-address'
import { useIsMobile } from '@/hooks/use-mobile'
import { cn } from '@/lib/utils'
import { EntityGroupPage } from './entity-group.page'
import { readGroupState } from './entity-group.state'
import { PROTOTYPE_MARKER } from './group-editor.data'
import { useGroupBuilder } from './group-editor.new-builder'
import { BuilderSearch } from './group-editor.new-create'
import { GroupPanel } from './group-editor.new-panel'

const FOOT_BUTTON = 'h-11 rounded-md px-4 text-sm font-semibold sm:h-10'

type FormProps = {
  readonly members: readonly GroupIdentity[]
  readonly name: string
  readonly container: HTMLElement | null
  readonly autoFocus: boolean
  readonly onApply: (draft: GroupDraft) => void
}

function ChangeForm({ members, name, container, autoFocus, onApply }: FormProps) {
  const [initial] = useState(() => createDraft({ members: members.map((member) => ({ cui: member.cui, name: member.name, place: { isUat: member.isUat === true, locality: member.localityName, county: member.countyName } })), name }))
  const [draft, setDraft] = useState(initial)
  const builder = useGroupBuilder(draft, setDraft)
  const buttons = (
    <div className="flex items-center justify-end gap-2">
      <DialogClose asChild>
        <Button type="button" variant="ghost" className={FOOT_BUTTON}>
          {t`Renunță`}
        </Button>
      </DialogClose>
      <Button type="button" className={FOOT_BUTTON} disabled={builder.base.members.length < 2 || sameGroup(initial, builder.base)} onClick={() => onApply(builder.base)}>
        {t`Arată grupul`}
      </Button>
    </div>
  )
  return (
    <>
      <div className="flex h-[3.25rem] shrink-0 items-center border-b pl-5 pr-14 md:pl-7">
        <DialogTitle className="text-lg font-bold tracking-tight">{t`Modifică grupul`}</DialogTitle>
        <DialogDescription className="sr-only">{t`Adaugă sau scoate instituții și schimbă numele grupului.`}</DialogDescription>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-1 content-start gap-5 overflow-y-auto px-5 pb-5 pt-5 md:grid-cols-2 md:content-stretch md:gap-7 md:overflow-visible md:p-7">
        <div className="min-w-0">
          <BuilderSearch builder={builder} portalContainer={container} autoFocus={autoFocus} />
        </div>
        <GroupPanel {...builder.panel} className="md:max-h-[min(34rem,70dvh)] md:min-h-[20rem]" listClassName="md:overflow-y-auto">
          {buttons}
        </GroupPanel>
      </div>
      <div className="border-t px-5 pb-[calc(env(safe-area-inset-bottom)_+_0.75rem)] pt-3 md:hidden">{buttons}</div>
    </>
  )
}

/** The group page with „Modifică grupul": the same two halves in a window as tall as what it holds; the whole screen on a phone. */
export function GroupEditorNewChange() {
  const search = useSearch({ strict: false }) as Record<string, unknown>
  const navigate = useNavigate()
  const phone = useIsMobile()
  const [open, setOpen] = useState(false)
  const [content, setContent] = useState<HTMLDivElement | null>(null)
  const [members, setMembers] = useState<readonly GroupIdentity[]>([])
  const buttonRef = useRef<HTMLButtonElement>(null)

  return (
    <div data-dev-marker={PROTOTYPE_MARKER}>
      <EntityGroupPage
        transfers="note"
        membersAction={(current) => (
          <Button
            ref={buttonRef}
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setMembers(current)
              setOpen(true)
            }}
            className="h-11 rounded-full px-4 text-sm font-semibold sm:ml-auto sm:h-9"
          >
            <Pencil className="mr-0.5 size-3.5" aria-hidden="true" />
            {t`Modifică grupul`}
          </Button>
        )}
      />
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          ref={setContent}
          className={cn(
            'flex flex-col gap-0 p-0',
            phone ? 'inset-0 h-dvh max-w-none translate-x-0 translate-y-0 border-0 pt-[env(safe-area-inset-top)]' : 'top-[10vh] w-[calc(100%-3rem)] max-w-4xl translate-y-0 rounded-lg',
          )}
          onOpenAutoFocus={(event) => {
            // The search takes the focus itself; on a phone it would open the keyboard over the group.
            event.preventDefault()
            if (phone) (event.currentTarget as HTMLElement).focus()
          }}
          onEscapeKeyDown={(event) => {
            // The list first, then the text, then the window.
            const field = content?.querySelector<HTMLInputElement>('[role="combobox"]')
            if (field && document.activeElement === field && (field.getAttribute('aria-expanded') === 'true' || field.value !== '')) event.preventDefault()
          }}
        >
          <ChangeForm
            members={members}
            name={readGroupState(search).name ?? ''}
            container={content}
            autoFocus={!phone}
            onApply={(draft) => {
              void navigate({ to: '.', search: (previous: Record<string, unknown>) => ({ ...draftSearch(previous, draft), grup: undefined }), resetScroll: false })
              setOpen(false)
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}
