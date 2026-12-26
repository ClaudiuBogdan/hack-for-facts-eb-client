import { Trans } from '@lingui/react/macro'
import { Tag } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import type { DpLabel } from '../lib/direct-purchase-model'
import { labelText } from '../lib/direct-purchase-text'

type Props = {
  readonly code: string | null
  /** The official name, as the API gives it. */
  readonly name: DpLabel | null
  readonly className?: string
  readonly variant?: 'compact' | 'full'
}

/** A CPV code with its official name, and a tooltip that says what CPV stands for. */
export function CpvLabel({ code, name, className, variant = 'full' }: Props) {
  if (!code) {
    return (
      <span className={cn('text-muted-foreground', className)}>
        <Trans>CPV indisponibil</Trans>
      </span>
    )
  }

  const division = code.slice(0, 2)
  const said = labelText(name)

  const content = (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <Tag className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
      <span className={said ? 'font-medium' : undefined}>{said ?? <Trans>Denumirea categoriei nu este disponibilă</Trans>}</span>
      <span className="whitespace-nowrap text-xs text-muted-foreground">{variant === 'full' ? `(${code})` : code}</span>
    </span>
  )

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge
          variant="outline"
          className="border-slate-300 bg-slate-100 text-slate-900 font-normal"
        >
          {content}
        </Badge>
      </TooltipTrigger>
      <TooltipContent>
        <Trans>
          CPV — Vocabularul comun privind achizițiile. Cod: {code}, diviziune: {division}.
        </Trans>
      </TooltipContent>
    </Tooltip>
  )
}
