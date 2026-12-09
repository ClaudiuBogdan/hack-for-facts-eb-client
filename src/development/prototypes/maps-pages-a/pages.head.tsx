import type { ReactNode } from 'react'
import { ChevronLeft, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { formatCount, type MapVisibility, type SeriesVisibility } from './pages.data'
import { ProtoLink, type ProtoSearch } from './pages.store'

/** Lists and the series editor share one column, so the head does not jump between them. */
export const PAGE_COLUMN = 'mx-auto w-full max-w-6xl px-4 sm:px-6'

// ————— Visibility: a shape and a plain name (DESIGN: status mark, never a tinted pill; R13-I19) —————

export const VISIBILITY_NAME: Readonly<Record<SeriesVisibility, string>> = { private: 'Privată', unlisted: 'Nelistată', public: 'Publică' }
export const VISIBILITY_HINT: Readonly<Record<SeriesVisibility, string>> = {
  private: 'Doar tu o vezi.',
  unlisted: 'O vede oricine are linkul; nu apare în liste.',
  public: 'Apare în lista publică; o poate folosi oricine.',
}

/** Empty ring: only me. Half disc: whoever has the link. Full disc: everyone. */
export function VisibilityShape({ visibility, className }: Readonly<{ visibility: SeriesVisibility | MapVisibility; className?: string }>) {
  return (
    <svg viewBox="0 0 10 10" aria-hidden="true" className={cn('size-2.5 shrink-0', visibility === 'public' ? 'text-status-live-fg' : 'text-muted-foreground', className)}>
      {visibility === 'private' ? <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" /> : null}
      {visibility === 'unlisted' ? (
        <>
          <circle cx="5" cy="5" r="4" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M5 1a4 4 0 0 1 0 8z" fill="currentColor" />
        </>
      ) : null}
      {visibility === 'public' ? <circle cx="5" cy="5" r="4.5" fill="currentColor" /> : null}
    </svg>
  )
}

export function VisibilityMark({ visibility, className }: Readonly<{ visibility: SeriesVisibility | MapVisibility; className?: string }>) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm text-foreground/80', className)}>
      <VisibilityShape visibility={visibility} />
      {VISIBILITY_NAME[visibility]}
    </span>
  )
}

// ————— Icon actions: an icon, a tooltip and an accessible name —————

export function IconAction({
  label,
  onClick,
  disabled,
  children,
  className,
}: Readonly<{ label: string; onClick?: () => void; disabled?: boolean; children: ReactNode; className?: string }>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick} disabled={disabled} className={cn('size-9 text-muted-foreground hover:text-foreground', className)}>
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}

// ————— The lists' head: the section switch is the title —————

export type Section = 'harti' | 'serii'

const SECTIONS: readonly { readonly key: Section; readonly label: string; readonly to: ProtoSearch }[] = [
  { key: 'harti', label: 'Hărți', to: { screen: 'harti' } },
  { key: 'serii', label: 'Serii de date', to: { screen: 'serii' } },
]

/**
 * „Hărți · Serii de date": two words at title size, the current one is the page's H1 and the other is a link. The
 * switch replaces the H1 rather than sitting beside it, so the section is named once (R13-C1, R13-M1).
 */
export function SectionHead({
  current,
  counts,
  primary,
}: Readonly<{
  current: Section
  /** Counts of the reader's own items; absent while loading. */
  counts: Readonly<Partial<Record<Section, number>>>
  primary: { readonly label: string; readonly onClick: () => void }
}>) {
  return (
    <header className="flex items-end justify-between gap-3 border-b">
      <nav aria-label="Hărțile și seriile tale" className="-mb-px flex min-w-0 items-end gap-5 sm:gap-7">
        {SECTIONS.map((section) => {
          const count = counts[section.key]
          const body = (
            <>
              {section.label}
              {count === undefined ? null : <span className="ml-1.5 text-sm font-normal tabular-nums text-muted-foreground">{formatCount(count)}</span>}
            </>
          )
          const common = 'whitespace-nowrap border-b-2 pt-1 pb-2.5 text-xl font-semibold tracking-tight sm:text-2xl'
          return section.key === current ? (
            <h1 key={section.key} className={cn(common, 'border-foreground text-foreground')}>
              {body}
            </h1>
          ) : (
            <ProtoLink
              key={section.key}
              to={section.to}
              className={cn(
                common,
                'rounded-t-sm border-transparent text-muted-foreground transition-colors hover:border-border hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              )}
            >
              {body}
            </ProtoLink>
          )
        })}
      </nav>
      <div className="mb-2 shrink-0">
        <Button type="button" onClick={primary.onClick} className="hidden sm:inline-flex">
          <Plus aria-hidden="true" />
          {primary.label}
        </Button>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button type="button" size="icon" onClick={primary.onClick} aria-label={primary.label} className="size-10 sm:hidden">
              <Plus aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{primary.label}</TooltipContent>
        </Tooltip>
      </div>
    </header>
  )
}

// ————— Item pages: one bar, the way back first —————

/**
 * The back link and the breadcrumb are one target: „‹ Serii de date" on a wide screen, „‹" (named „Serii de date")
 * on a phone. A chevron and a crumb pointing at the same list would be two ways to say one thing.
 */
export function BackCrumb({ to, label, icon, alwaysLabel = false }: Readonly<{ to: ProtoSearch; label: string; icon?: ReactNode; alwaysLabel?: boolean }>) {
  return (
    <ProtoLink
      to={to}
      className={cn(
        '-ml-2 inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:justify-start md:pr-2.5 md:pl-1',
        alwaysLabel && 'justify-start pr-2.5 pl-1',
      )}
    >
      <ChevronLeft className={cn('size-5 md:size-4', alwaysLabel && 'size-4')} aria-hidden="true" />
      {icon}
      <span className={alwaysLabel ? 'max-w-48 truncate' : 'sr-only md:not-sr-only md:max-w-48 md:truncate'}>{label}</span>
    </ProtoLink>
  )
}

/** `below`: a message about the bar's own fields (a missing title), kept in the sticky bar so it is never covered. */
export function ItemBar({ left, right, below, className }: Readonly<{ left: ReactNode; right?: ReactNode; below?: ReactNode; className?: string }>) {
  return (
    <div className={cn('sticky top-0 z-30 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/85', className)}>
      <div className={cn(PAGE_COLUMN, 'flex h-14 items-center gap-2')}>
        <div className="flex min-w-0 flex-1 items-center gap-1.5">{left}</div>
        {right ? <div className="flex shrink-0 items-center gap-1">{right}</div> : null}
      </div>
      {below ? <div className={cn(PAGE_COLUMN, '-mt-1 pb-2')}>{below}</div> : null}
    </div>
  )
}

export function CrumbSeparator() {
  return (
    <span aria-hidden="true" className="hidden text-muted-foreground/70 md:inline">
      /
    </span>
  )
}

// ————— Loading: the feature's dot loader, never a spinner (R13-M8) —————

export function DotLoader({ label }: Readonly<{ label: string }>) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted-foreground">
      <span>{label}</span>
      <span className="flex gap-2" aria-hidden="true">
        <span className="size-2 animate-pulse rounded-full bg-foreground/40" />
        <span className="size-2 animate-pulse rounded-full bg-foreground/40 [animation-delay:150ms]" />
        <span className="size-2 animate-pulse rounded-full bg-foreground/40 [animation-delay:300ms]" />
      </span>
    </div>
  )
}
