import type { ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Info } from 'lucide-react'

import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

/**
 * „Ce înseamnă suma": one marker that opens a note on what the group's figures add up. The transfers line above the
 * key figures says how much of the expenses are transfers; the note carries their detail (`TransfersDetail`) when the
 * group has any, where the institution page's info card has it.
 */
export function GroupSumNote({ memberCount, transfersDetail }: { readonly memberCount: number; readonly transfersDetail?: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <span>{t`Ce înseamnă suma`}</span>
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={t`Despre suma grupului și transferuri`}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
          >
            <Info className="h-4 w-4" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)] space-y-2 text-sm leading-6" data-testid="entity-group-note">
          <p>{t`Sumele adună rapoartele ${plural(memberCount, { one: 'celei # instituții', few: 'celor # instituții', other: 'celor # de instituții' })}, așa cum apar pe paginile lor.`}</p>
          {transfersDetail}
          <p>{t`Datele nu arată cine a primit un transfer, așa că banii trecuți de la un membru la altul nu pot fi separați.`}</p>
        </PopoverContent>
      </Popover>
    </div>
  )
}
