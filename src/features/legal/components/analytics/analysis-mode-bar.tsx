import { t } from '@lingui/core/macro'
import { ChartColumn, Grid3x3, Table2, type LucideIcon } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'
import { isDataLens, type Form, type Question } from '../../lib/analytics-question'
import { sentenceOf } from '../../lib/analytics-sentence'
import type { Move } from '../../lib/analytics-view'

/** How the answer is shown, built on render so the names follow the reader's language. */
function modes(): readonly { readonly form: Form; readonly label: string; readonly icon: LucideIcon }[] {
  return [
    { form: 'clasament', label: t`Tabel`, icon: Table2 },
    { form: 'timp', label: t`În timp`, icon: ChartColumn },
    { form: 'grila', label: t`Încrucișat`, icon: Grid3x3 },
  ]
}

/** The pinned bar: the selection at the left, how the answer is shown at the right. */
export function AnalysisModeBar({ q, move }: { readonly q: Question; readonly move: Move }) {
  // a tab that names acts (the links, the acts) is a table; a chart of it is the first data tab's
  const shown: Form = isDataLens(q.vedere) ? q.forma : 'clasament'
  return (
    <nav aria-label={t`Cum se arată răspunsul`} className="sticky top-0 z-20 border-b bg-background/90 backdrop-blur">
      <RuledFrame className="flex items-center gap-6 overflow-x-auto py-0">
        <span className="hidden min-w-0 truncate py-3 text-sm font-semibold text-foreground md:block md:max-w-xl">{sentenceOf(q)}</span>
        <ol className="flex shrink-0 gap-6 md:ml-auto">
          {modes().map((mode) => {
            const Icon = mode.icon
            const active = shown === mode.form
            return (
              <li key={mode.form}>
                <button
                  type="button"
                  aria-pressed={active}
                  onClick={() => move({ ...q, forma: mode.form, vedere: isDataLens(q.vedere) || mode.form === 'clasament' ? q.vedere : 'felul' })}
                  className={cn('flex min-h-11 items-center gap-1.5 whitespace-nowrap border-b-2 text-sm leading-tight transition-colors', active ? 'border-primary font-medium text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')}
                >
                  <Icon className={cn('size-4 shrink-0', active && 'text-primary')} aria-hidden="true" />
                  {mode.label}
                </button>
              </li>
            )
          })}
        </ol>
      </RuledFrame>
    </nav>
  )
}
