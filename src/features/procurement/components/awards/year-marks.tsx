import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { TipLines } from '../profile/mark-tip'
import { fullDayText } from '../../lib/contract-award-text'
import { moneyFigure, moneyText, shortMonthText } from '../../lib/home-format'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { drawableMarks, markTitle, placeInSpan, powersOf, spanMonths, type AwardMark, type DrawnMark } from '../../lib/award-marks'

/**
 * Twelve months of an institution's awards: each a mark, by its day and its
 * value (each line ten times the one below). A mark opens its contract. The
 * drawing is one picture to a screen reader: the list beside it holds the same
 * contracts as links.
 */
export function YearMarks({
  marks,
  from,
  currentId = null,
  label,
  className,
}: {
  readonly marks: readonly AwardMark[]
  /** The first of the twelve months, `YYYY-MM`. */
  readonly from: string
  /** The contract the page is about, drawn solid. */
  readonly currentId?: string | null
  readonly label: string
  readonly className?: string
}) {
  const drawn = drawableMarks(marks)
  const span = powersOf(drawn.map((mark) => mark.amount))
  const powers = Array.from({ length: span.to - span.from + 1 }, (_, index) => span.to - index)
  const top = (amount: number) => ((span.to - Math.log10(amount)) / (span.to - span.from)) * 100
  // The page's own contract last, over the others.
  const ordered = [...drawn].sort((a, b) => Number(a.id === currentId) - Number(b.id === currentId))
  return (
    <figure className={className} role="img" aria-label={label}>
      <div className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-x-2" aria-hidden="true">
        <div className="relative h-64">
          {powers.map((power) => (
            <span key={power} className="absolute right-0 -translate-y-1/2 whitespace-nowrap text-xs tabular-nums text-muted-foreground" style={{ top: `${top(10 ** power)}%` }}>
              {moneyFigure(10 ** power)}
            </span>
          ))}
        </div>
        <div className="relative h-64">
          {powers.map((power) => (
            <span key={power} className="absolute inset-x-0 h-px bg-border/80" style={{ top: `${top(10 ** power)}%` }} />
          ))}
          {ordered.map((mark) => (
            <Mark key={mark.id} mark={mark} isThis={mark.id === currentId} left={placeInSpan(mark.day, from) * 100} top={top(mark.amount)} />
          ))}
        </div>
        <span />
        <div className="mt-2 grid grid-cols-12 text-xs text-muted-foreground">
          {spanMonths(from).map((month, index) => (
            <span key={month} className={cn(index % 2 === 1 && 'max-sm:invisible')}>
              {/* „ian. 2025" without its year: the caption says the year. */}
              {shortMonthText(month).split(' ')[0]?.replace('.', '')}
            </span>
          ))}
        </div>
      </div>
    </figure>
  )
}

/** One mark. Not `MarkTip`: that holds a tap for the tooltip, and a mark's click has to follow its link. */
function Mark({ mark, isThis, left, top }: { readonly mark: DrawnMark; readonly isThis: boolean; readonly left: number; readonly top: number }) {
  const language = useLinkLanguage()
  const place = { left: `${left}%`, top: `${top}%` }
  const className = 'group absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center'
  const dot = <span className={cn('block rounded-full transition-colors', isThis ? 'size-4 bg-primary ring-4 ring-primary/20' : 'size-2.5 bg-primary/40 group-hover:bg-primary')} />
  return (
    <TooltipProvider delayDuration={0} disableHoverableContent>
      <Tooltip>
        <TooltipTrigger asChild>
          {isThis || mark.unlinked ? (
            <span className={className} style={place}>
              {dot}
            </span>
          ) : (
            <Link to="/procurement/contract-awards/$id" params={{ id: mark.id }} search={language} tabIndex={-1} className={className} style={place}>
              {dot}
            </Link>
          )}
        </TooltipTrigger>
        <TooltipContent collisionPadding={8} className="pointer-events-none max-w-72 border bg-popover px-3 py-2 text-xs leading-snug text-popover-foreground shadow-md">
          <TipLines value={moneyText(mark.amount)} label={<span className="line-clamp-2">{markTitle(mark) ?? t`Fără titlu în SEAP`}</span>}>
            <p className="text-muted-foreground">{isThis ? t`acest contract` : fullDayText(mark.day)}</p>
          </TipLines>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
