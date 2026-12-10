import type { ReactNode } from 'react'
import { useLingui } from '@lingui/react/macro'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { cn } from '@/lib/utils'
import { parliamentListSection, type ParliamentListSectionId } from '../lib/parliament-sections'

/** A list's title: the hubs' headline spacing at a list's size. */
export const PARLIAMENT_LIST_TITLE_CLASS =
  'text-[clamp(1.9rem,6vw+0.5rem,2.5rem)] font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em] sm:text-5xl'
export const PARLIAMENT_LIST_LEDE_CLASS = 'mt-4 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-lg'

/**
 * The page under the section bar on the six lists (owner, 9 Dec 2026): the list's title as the page's `h1`, its one
 * sentence, then the list. `source` is the list's source line: beside the title from `lg`, at the foot of the page on
 * a phone. The bar is drawn by the lists' layout route, so it stays in place while the reader moves between lists.
 *
 * The title is outside any lazy boundary: it is in the server's HTML.
 */
export function ParliamentListFrame({
  section,
  title,
  lede,
  source,
  children,
}: {
  readonly section: ParliamentListSectionId
  /** Today's title of the list, unless given. */
  readonly title?: ReactNode
  /** Today's sentence of the list, unless given. */
  readonly lede?: ReactNode
  readonly source?: ReactNode
  readonly children: ReactNode
}) {
  const { i18n } = useLingui()
  const info = parliamentListSection(section)
  return (
    <RuledFrame className="py-8 sm:py-12">
      <div data-parliament-list={section} className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-x-8">
        <div className="min-w-0">
          <h1 tabIndex={-1} className={cn(PARLIAMENT_LIST_TITLE_CLASS, 'focus:outline-none')}>{title ?? i18n._(info.title)}</h1>
          <p className={PARLIAMENT_LIST_LEDE_CLASS}>{lede ?? i18n._(info.lede)}</p>
        </div>
        {source ? <div className="order-last mt-8 min-w-0 lg:order-none lg:col-start-2 lg:row-start-1 lg:mt-0 lg:self-end">{source}</div> : null}
        <div className="mt-8 min-w-0 lg:col-span-2">{children}</div>
      </div>
    </RuledFrame>
  )
}

/** A list's source line, set as the hubs set theirs: small, muted, the source names in the text colour. */
export function ParliamentListSourceLine({ children, className }: { readonly children: ReactNode; readonly className?: string }) {
  return <p className={cn('max-w-[60ch] text-sm text-muted-foreground lg:max-w-xs lg:text-right', className)}>{children}</p>
}

/** The rows of a list still loading: the hubs' pulse, as many rows as a first screen holds. */
export function ParliamentListPendingRows({ rows = 8 }: { readonly rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="h-11 w-full max-w-xl animate-pulse rounded-sm bg-muted/60" />
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="h-16 w-full animate-pulse rounded-sm bg-muted/60" />
      ))}
    </div>
  )
}

/** A list page while its code or data loads: the same title and sentence, the rows as a pulse (a route's pending). */
export function ParliamentListFramePending({ section }: { readonly section: ParliamentListSectionId }) {
  return (
    <ParliamentListFrame section={section}>
      <div aria-busy="true">
        <ParliamentListPendingRows />
      </div>
    </ParliamentListFrame>
  )
}
