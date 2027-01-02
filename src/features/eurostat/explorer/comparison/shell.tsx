import type { ReactNode, Ref } from 'react'
import { t } from '@lingui/core/macro'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { BAR, HEADING } from './focus'

interface ShellProps {
  /** The way back, or the name of the page. */
  readonly back: ReactNode
  /** Where the values come from, and when. */
  readonly provenance?: ReactNode
  /** The same, for the narrowest phones. */
  readonly shortProvenance?: ReactNode
  readonly search: ReactNode
  readonly children: ReactNode
}

/** The frame of every Eurostat page with one result: the way back and the search over the same width and margins. */
export function Shell({ back, provenance, shortProvenance = provenance, search, children }: ShellProps) {
  return (
    <div className="@container/comparison">
      {/* The room at the end keeps the last line clear of the fixed Feedback button. */}
      <div className="mx-auto w-full max-w-6xl px-4 pb-28 @xl/comparison:px-6 @3xl/comparison:pt-1">
        <div
          {...{ [BAR]: '' }}
          className="flex scroll-mt-2 items-center justify-between gap-3 border-b py-1.5 @3xl/comparison:py-3"
        >
          <div className="flex min-w-0 flex-col gap-y-0.5 @3xl/comparison:flex-row @3xl/comparison:items-center @3xl/comparison:gap-x-3">
            {back}
            {provenance ? (
              <span className="text-xs tracking-normal text-muted-foreground tabular-nums @3xl/comparison:border-l @3xl/comparison:border-foreground/25 @3xl/comparison:pl-3 @5xl/comparison:text-[13px]">
                {/* The narrowest phones have no room for the month's name on one line. */}
                <span className="@max-[23rem]/comparison:hidden">{provenance}</span>
                <span className="@min-[23rem]/comparison:hidden">{shortProvenance}</span>
              </span>
            ) : null}
          </div>
          {search}
        </div>
        {children}
      </div>
    </div>
  )
}

interface HeadingProps {
  readonly label: string
  /** The `h1`, alone or inside the control that changes it. */
  readonly title: ReactNode
  /** The period and the view. Beside the title on a wide page, under it on a phone. */
  readonly controls?: ReactNode
}

export function Heading({ label, title, controls }: HeadingProps) {
  return (
    <header
      {...{ [HEADING]: '' }}
      tabIndex={-1}
      role="group"
      aria-label={label}
      className="pt-1 focus:outline-none @3xl/comparison:flex @3xl/comparison:items-center @3xl/comparison:justify-between @3xl/comparison:gap-8 @3xl/comparison:pt-3"
    >
      {title}
      {controls ? (
        // A whole date and the view can be wider than the narrowest phones.
        <div className="mt-1 flex shrink-0 flex-wrap items-center justify-between gap-2 @3xl/comparison:mt-0 @3xl/comparison:gap-3">
          {controls}
        </div>
      ) : null}
    </header>
  )
}

export interface Detail<Id extends string> {
  readonly id: Id
  readonly label: string
  /** Used where the row has room for it. */
  readonly wideLabel?: string
  /** Mounted only while its tab is open. */
  readonly content: ReactNode
  readonly panelRef?: Ref<HTMLDivElement>
  readonly className?: string
}

interface DetailsProps<Id extends string> {
  readonly ref?: Ref<HTMLDivElement>
  readonly value: Id
  readonly details: readonly Detail<Id>[]
  readonly onValue: (id: Id) => void
}

/** Everything that explains or extends the result above, one part at a time. */
export function Details<Id extends string>({ ref, value, details, onValue }: DetailsProps<Id>) {
  return (
    // The scroll margins keep the ranking clear of the phone's dock and of the Feedback button.
    <Tabs
      ref={ref}
      value={value}
      onValueChange={(next) => {
        const picked = details.find(({ id }) => id === next)
        if (picked) onValue(picked.id)
      }}
      className="mt-6 scroll-mt-2 scroll-mb-28"
    >
      {/* The line keeps to the page's margins; on a phone the tabs reach past them for wider targets. */}
      <div className="border-b">
        <TabsList
          aria-label={t`Detalii`}
          className={cn(
            '-mx-1.5 -mb-px flex h-auto flex-wrap rounded-none bg-transparent p-0 @xl/comparison:mx-0 @xl/comparison:justify-start @xl/comparison:gap-x-6',
            // Two or three would stand too far apart on a phone.
            details.length > 3 ? 'justify-between' : 'justify-start gap-x-4'
          )}
        >
          {details.map(({ id, label, wideLabel }) => (
            <TabsTrigger
              key={id}
              value={id}
              className="h-11 shrink-0 rounded-none border-b-2 border-transparent px-1.5 text-[13px] transition-colors hover:text-primary focus-visible:ring-offset-0 data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-primary data-[state=active]:shadow-none @max-[23rem]/comparison:px-1 @max-[23rem]/comparison:text-xs @xl/comparison:px-0 @xl/comparison:text-sm"
            >
              <span className={wideLabel && '@xl/comparison:hidden'}>{label}</span>
              {wideLabel ? <span className="hidden @xl/comparison:inline">{wideLabel}</span> : null}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {details.map(({ id, content, panelRef, className }) => (
        // The least height keeps the page from shrinking under the tabs when a short detail follows a long one.
        <TabsContent key={id} ref={panelRef} value={id} className={cn('mt-5 min-h-80', className)}>
          {content}
        </TabsContent>
      ))}
    </Tabs>
  )
}
