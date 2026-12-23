import { Trans } from '@lingui/react/macro'
import { Info } from 'lucide-react'
import { cn } from '@/lib/utils'

/** What the move means for one court's cases, or for one case: a moved court's new ones are missing, and its old ones stand still. */
export function PortalMoveCases() {
  return (
    <Trans>
      Din noiembrie 2026, instanțele trec pe rând la un portal nou, pe care nu îl citim încă: dosarele înregistrate după trecere lipsesc de aici, iar la cele
      vechi lipsesc ședințele și schimbările de etapă de după ea.
    </Trans>
  )
}

/** What a reader of any figure of the portal's must know first, said on the page and not behind the caveats' marker (`portal-move.ts`). */
export function PortalMoveNote({ className }: { readonly className?: string }) {
  return (
    <p className={cn('flex gap-2 text-sm leading-relaxed text-foreground', className)}>
      <Info className="mt-1 size-4 shrink-0 text-status-partial-fg" aria-hidden="true" />
      <span>
        <Trans>Din noiembrie 2026, instanțele trec pe rând la un portal nou, pe care nu îl citim încă. Cifrele din 2026 sunt incomplete.</Trans>
      </span>
    </p>
  )
}
