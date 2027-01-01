import { useId, useState, type ReactNode } from 'react'
import { Trans } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import { SHOW_MORE_CLASS } from '../home/home-chrome'
import { HomeBand } from '../home/home-section-nav'

/** What the bands of a contract award's page are made of. */

/** A band with its title at the left, as the procurement home sets its own, and what it shows at the right. */
export function SplitBand({ id, title, aside, children }: { readonly id: string; readonly title: ReactNode; readonly aside?: ReactNode; readonly children: ReactNode }) {
  return (
    <HomeBand id={id} labelledBy={`${id}-title`}>
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-4">
          <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
            {title}
          </h2>
          {aside ? <div className="mt-6">{aside}</div> : null}
        </div>
        <div className="min-w-0 space-y-10 lg:col-span-8">{children}</div>
      </div>
    </HomeBand>
  )
}

export function Fact({ term, children, note }: { readonly term: ReactNode; readonly children: ReactNode; readonly note?: ReactNode }) {
  return (
    <div className="border-t pt-3">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="mt-1 min-w-0 text-base font-medium text-foreground [overflow-wrap:anywhere]">
        {children}
        {note ? <span className="mt-1 block text-sm font-normal leading-relaxed text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  )
}

/** How a text is set, and past what length it is cut on screen: the notice's own, or a lot's under its title. */
const TEXT_SIZES = {
  notice: { chars: 420, lines: 5, clamp: 'line-clamp-5', className: 'text-base text-foreground' },
  lot: { chars: 180, lines: 2, clamp: 'line-clamp-2', className: 'text-sm text-muted-foreground' },
} as const

/**
 * A text of the notice, whole in the page from the start and cut on screen to
 * its first lines until the reader opens it — or to its `label` alone, for a
 * second text that mostly repeats the first.
 */
export function LongText({ text, label, size = 'notice' }: { readonly text: string; readonly label?: string; readonly size?: keyof typeof TEXT_SIZES }) {
  const set = TEXT_SIZES[size]
  const [open, setOpen] = useState(false)
  const id = useId()
  // The notice's empty lines say nothing, and a cut text would end on one.
  const lines = text.split('\n').filter((line) => line.trim() !== '')
  const long = label !== undefined || text.length > set.chars || lines.length > set.lines
  return (
    <div>
      <p
        id={id}
        className={cn('max-w-[75ch] whitespace-pre-line leading-relaxed [overflow-wrap:anywhere]', set.className, long && !open && (label === undefined ? set.clamp : 'hidden'))}
      >
        {lines.join('\n')}
      </p>
      {long ? (
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={SHOW_MORE_CLASS}>
          {open ? <Trans>Arată mai puțin</Trans> : (label ?? <Trans>Arată tot textul</Trans>)}
        </button>
      ) : null}
    </div>
  )
}
