import { t } from '@lingui/core/macro'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import type { LegalAnalyticsHead } from '@/schemas/legal-analytics'
import { formatLegalDate } from '../../lib/legal-format'

/** One source line; how the figures are read, with every disclosed limit, behind „Cum am citit cifrele". */
export function AnalysisSource({ head, locale, notes }: { readonly head: LegalAnalyticsHead | undefined; readonly locale: string; readonly notes: readonly string[] }) {
  return (
    <footer className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <span>{t`Surse: Portalul Legislativ și Monitorul Oficial`}</span>
      {head ? (
        <>
          <span aria-hidden="true">·</span>
          <span>{t`stratul de analiză ${head.layer.layerId}, calculat pe ${formatLegalDate(head.layer.builtAt, locale)}`}</span>
        </>
      ) : null}
      <span aria-hidden="true">·</span>
      <Popover>
        <PopoverTrigger className="min-h-11 underline-offset-4 hover:text-foreground hover:underline sm:min-h-0">{t`Cum am citit cifrele`}</PopoverTrigger>
        <PopoverContent align="start" className="max-h-[min(70vh,var(--radix-popover-content-available-height))] w-[min(92vw,34rem)] space-y-2 overflow-y-auto text-sm text-muted-foreground">
          {notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </PopoverContent>
      </Popover>
    </footer>
  )
}
