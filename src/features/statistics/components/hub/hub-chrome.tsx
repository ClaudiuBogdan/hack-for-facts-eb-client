import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Info } from 'lucide-react'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

/**
 * The numbered caption, the title and the sentence that qualifies a band's
 * numbers. A page whose titles already name their bands leaves the caption
 * out (no `index`): the title then starts the head.
 */
export function HubSectionHead({
  index,
  title,
  lede,
  aside,
  titleId,
}: {
  readonly index?: string
  readonly title: ReactNode
  readonly lede?: ReactNode
  readonly aside?: ReactNode
  readonly titleId?: string
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="min-w-0">
        {index ? (
          <MonoLabel className="block text-primary" data-reveal>
            {index}
          </MonoLabel>
        ) : null}
        <h2 id={titleId} data-reveal className={cn(index && 'mt-3', 'text-2xl font-semibold tracking-tight text-foreground sm:text-3xl')}>
          {title}
        </h2>
        {lede ? (
          <p data-reveal className="mt-3 max-w-[56ch] text-base leading-relaxed text-muted-foreground">
            {lede}
          </p>
        ) : null}
      </div>
      {aside ? <div className="w-full min-w-0 sm:w-auto sm:max-w-full">{aside}</div> : null}
    </div>
  )
}

/** The landing's address keeps only the site's own key (the language): a hub's choices mean nothing there. */
const siteKeys = (previous: Record<string, unknown>): Record<string, unknown> => (typeof previous.lang === 'string' ? { lang: previous.lang } : {})

/**
 * A hub's way home, as the national budget page opens (owner's polish, 28 November 2026): „Acasă / <the hub>",
 * plain text, „Acasă" a 44px link. It stands where the mono caption „<Hub> / România" stood.
 */
export function HubWayHome({ here }: { readonly here: ReactNode }) {
  return (
    <nav aria-label={t`Ești aici`} className="text-sm text-muted-foreground">
      <Link to="/" search={siteKeys as never} className="-my-3 inline-block py-3 transition-colors hover:text-foreground">
        {t`Acasă`}
      </Link>
      <span aria-hidden="true" className="mx-2 text-muted-foreground/50">
        /
      </span>
      <span className="text-foreground">{here}</span>
    </nav>
  )
}

/**
 * A band's note behind an info button, as the analysis head keeps its notes:
 * what a figure is and where it comes from, in the page's body type, a tap
 * away. The button is a tap target on a phone and a quiet glyph beside the
 * text from `sm`; the note it opens carries the button's name.
 */
export function HubInfoNote({ children, label }: { readonly children: ReactNode; readonly label?: string }) {
  const name = label ?? t`Despre aceste cifre`
  return (
    <Popover>
      <PopoverTrigger
        className="-my-2 inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center align-middle text-muted-foreground hover:text-foreground sm:my-0 sm:size-6 sm:min-h-0 sm:min-w-0"
        aria-label={name}
      >
        <Info className="size-4" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" aria-label={name} className="w-[min(92vw,24rem)] space-y-2 text-sm leading-relaxed text-muted-foreground">
        {children}
      </PopoverContent>
    </Popover>
  )
}

export function HubPending({ rows = 6, className }: { readonly rows?: number; readonly className?: string }) {
  return (
    <div className={cn('space-y-2', className)} aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-7 w-full animate-pulse rounded-sm bg-muted/60" />
      ))}
    </div>
  )
}

/** A section whose read failed: says so, offers the retry, never renders a blank. */
export function HubLoadError({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3 text-sm text-muted-foreground">
      <p>
        <Trans>Cifrele nu s-au încărcat.</Trans>
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-9 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
      >
        <Trans>Încearcă din nou</Trans>
      </button>
    </div>
  )
}

/**
 * The height of a section head's index line and the gap under it (a 0.625rem
 * mono line, then the title's `mt-3`): a column set beside the head starts
 * level with the title instead of the index.
 */
export const HUB_BESIDE_TITLE_CLASS = 'lg:pt-[1.375rem]'

/** The title over a chart, a table or a list in a band: a sentence, set as the national budget page titles its charts, never a mono capital line. */
export const HUB_CAPTION_CLASS = 'block text-sm font-semibold text-foreground'

export const HUB_SHORTCUT_LINK_CLASS =
  'inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 transition-colors hover:text-primary hover:underline sm:min-h-0'
