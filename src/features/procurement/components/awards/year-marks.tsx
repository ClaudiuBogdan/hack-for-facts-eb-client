import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { TooltipProvider } from '@/components/ui/tooltip'
import { MarkTip, TipLines } from '../profile/mark-tip'
import { fullDayText } from '../../lib/contract-award-text'
import { moneyFigure, shortMonthText } from '../../lib/home-format'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { drawableMarks, markTitle, placeInSpan, powersOf, spanMonths, type AwardMark, type DrawnMark } from '../../lib/award-marks'
import { markMoneyText } from '../../lib/award-marks-text'

/**
 * Twelve months of an institution's awards: each a mark, by its day and its
 * value (each line ten times the one below). A click on a mark opens its
 * contract; a tap says which one it is, and the list beside it opens it. The
 * drawing is one picture to a screen reader: that list holds the same
 * contracts as links.
 */
export function YearMarks({
  marks,
  from,
  currentId = null,
  currentLabel,
  label,
  className,
}: {
  readonly marks: readonly AwardMark[]
  /** The first of the twelve months, `YYYY-MM`. */
  readonly from: string
  /** The contract the page is about, drawn solid. */
  readonly currentId?: string | null
  /** How the page calls it: „acest contract". */
  readonly currentLabel?: string
  readonly label: string
  readonly className?: string
}) {
  const drawn = drawableMarks(marks)
  const span = powersOf(drawn.map((mark) => mark.amount))
  const powers = Array.from({ length: span.to - span.from + 1 }, (_, index) => span.to - index)
  // An amount under the scale's first step stands on the lowest line, which then says so.
  const top = (amount: number) => Math.min(100, ((span.to - Math.log10(amount)) / (span.to - span.from)) * 100)
  const lowest = moneyFigure(10 ** span.from)
  const lowestLabel = drawn.some((mark) => mark.amount < 10 ** span.from) ? t`sub ${lowest}` : lowest
  // The page's own contract last, over the others.
  const ordered = [...drawn].sort((a, b) => Number(a.id === currentId) - Number(b.id === currentId))
  return (
    <figure className={className} role="img" aria-label={label}>
      <div className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-x-2" aria-hidden="true">
        <div className="relative h-64">
          {powers.map((power) => (
            <span key={power} className="absolute right-0 -translate-y-1/2 whitespace-nowrap text-xs tabular-nums text-muted-foreground" style={{ top: `${top(10 ** power)}%` }}>
              {power === span.from ? lowestLabel : moneyFigure(10 ** power)}
            </span>
          ))}
        </div>
        <div className="relative h-64">
          {powers.map((power) => (
            <span key={power} className="absolute inset-x-0 h-px bg-border/80" style={{ top: `${top(10 ** power)}%` }} />
          ))}
          {ordered.map((mark) => (
            <Mark
              key={mark.id}
              mark={mark}
              isThis={mark.id === currentId}
              note={mark.id === currentId ? currentLabel : fullDayText(mark.day)}
              left={placeInSpan(mark.day, from) * 100}
              top={top(mark.amount)}
            />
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

function Mark({ mark, isThis, note, left, top }: { readonly mark: DrawnMark; readonly isThis: boolean; readonly note?: string; readonly left: number; readonly top: number }) {
  const language = useLinkLanguage()
  const place = { left: `${left}%`, top: `${top}%` }
  const className = 'group absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center'
  const dot = (
    <span
      className={cn(
        'block rounded-full transition-colors',
        isThis ? 'size-4 bg-primary ring-4 ring-primary/20' : 'size-2.5 bg-primary/65 group-hover:bg-primary group-data-[state$=open]:bg-primary',
      )}
    />
  )
  const linked = !isThis && !mark.unlinked
  const tip = (
    <TipLines value={markMoneyText(mark.amount)} label={<span className="line-clamp-2">{markTitle(mark) ?? t`Fără titlu în SEAP`}</span>}>
      <p className="text-muted-foreground">{note}</p>
    </TipLines>
  )
  return (
    <TooltipProvider delayDuration={0} disableHoverableContent>
      <MarkTip tip={tip} link={linked}>
        {linked ? (
          <Link to="/procurement/contract-awards/$id" params={{ id: mark.id }} search={language} tabIndex={-1} className={className} style={place}>
            {dot}
          </Link>
        ) : (
          <span className={className} style={place}>
            {dot}
          </span>
        )}
      </MarkTip>
    </TooltipProvider>
  )
}
