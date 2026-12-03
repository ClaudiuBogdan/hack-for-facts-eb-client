import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { BarChart3, Building2, ChevronRight, Factory, FileStack, FileText, HandCoins, LayoutDashboard, type LucideIcon } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { EntityViewId } from './entity-views.data'

/**
 * The prototype's shared parts: the status mark (a small dot and a plain word), the hairline tally bar, the plain
 * figures, the „not read" line, and copies of the live view menu and „Vezi mai mult" cards widened to the two new
 * views (the live ones are closed over five view ids; their markup is copied here, not edited).
 */

// ─────────────────────────────────────────────────────────── numbers ──

export const formatCount = (value: number) => new Intl.NumberFormat('ro-RO').format(value)

export const formatPercent = (ratio: number) => new Intl.NumberFormat('ro-RO', { style: 'percent', maximumFractionDigits: 0 }).format(ratio)

/** A source date („2026-10-15", or a timestamp) as „15 octombrie 2026". */
export function formatDay(value: string | null): string | null {
  if (!value) return null
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`)
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
}

// ────────────────────────────────────────────────────────────── tones ──

export type Tone = 'active' | 'warning' | 'struck-off' | 'unknown' | 'done' | 'running' | 'early'

export const TONE_CLASS: Readonly<Record<Tone, string>> = {
  active: 'bg-emerald-500',
  done: 'bg-emerald-500',
  running: 'bg-sky-500',
  early: 'bg-amber-500',
  warning: 'bg-amber-500',
  'struck-off': 'bg-destructive',
  unknown: 'bg-muted-foreground/40',
}

export function Dot({ tone, className }: { readonly tone: Tone; readonly className?: string }) {
  return <span className={cn('inline-block size-1.5 shrink-0 rounded-full', TONE_CLASS[tone], className)} aria-hidden="true" />
}

export function StatusMark({ tone, children, className }: { readonly tone: Tone; readonly children: ReactNode; readonly className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5', className)}>
      <Dot tone={tone} />
      {children}
    </span>
  )
}

export type TallyPart = { readonly key: string; readonly label: string; readonly count: number; readonly tone: Tone }

/**
 * Counts of one thing (enterprises, projects) by one source's word: a hairline bar of the parts, then the parts in
 * words. Counts only, never money.
 */
export function TallyBar({ parts, label, className }: { readonly parts: readonly TallyPart[]; readonly label: string; readonly className?: string }) {
  const total = parts.reduce((sum, part) => sum + part.count, 0)
  if (total === 0) return null
  return (
    <div className={className}>
      <span className="flex h-1.5 gap-px overflow-hidden rounded-full bg-muted" role="img" aria-label={label}>
        {parts.map((part) => (
          <span key={part.key} className={TONE_CLASS[part.tone]} style={{ width: `${((part.count / total) * 100).toFixed(2)}%` }} />
        ))}
      </span>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {parts.map((part) => (
          <li key={part.key} className="inline-flex max-w-full items-center gap-1.5">
            <Dot tone={part.tone} />
            <span className="[overflow-wrap:anywhere]">{part.label}</span>
            <span className="font-semibold tabular-nums text-foreground">{formatCount(part.count)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ──────────────────────────────────────────────────────────── figures ──

export type Fact = { readonly key: string; readonly value: ReactNode; readonly label: ReactNode; readonly note?: ReactNode }

/**
 * Plain figures, the company page's `HubFiguresBand plain` set small enough for the entity page's column: value on
 * top, a sentence-case label, a plain `text-xs` note. Hairlines between cells, none around them.
 */
export function Facts({ facts, columns = 'grid-cols-2', className }: { readonly facts: readonly Fact[]; readonly columns?: string; readonly className?: string }) {
  return (
    <dl className={cn('grid gap-px overflow-hidden rounded-2xl border border-border/50 bg-border/50', columns, className)}>
      {facts.map((fact) => (
        <div key={fact.key} className="flex min-w-0 flex-col bg-card px-4 py-4">
          <dt className="order-2 mt-1.5 text-sm font-medium leading-snug text-foreground">{fact.label}</dt>
          <dd className="order-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground [overflow-wrap:anywhere]">{fact.value}</dd>
          {fact.note ? <dd className="order-3 mt-auto pt-2 text-xs leading-relaxed text-muted-foreground">{fact.note}</dd> : null}
        </div>
      ))}
    </dl>
  )
}

/** A figure the release does not publish, or a read that did not answer: said in words, in the value's place, never a zero. */
export function QuietValue({ children }: { readonly children: ReactNode }) {
  return <span className="block text-base font-medium leading-snug tracking-normal text-muted-foreground">{children}</span>
}

// ────────────────────────────────────────────────────────── not read ──

export function NotRead({ retry, what, className }: { readonly retry?: () => void; readonly what: string; readonly className?: string }) {
  return (
    <p role="status" className={cn('text-sm text-muted-foreground', className)}>
      {t`${what}: nu s-a putut citi acum.`}{' '}
      {retry ? (
        <button type="button" onClick={retry} className="font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {t`Încearcă din nou`}
        </button>
      ) : null}
    </p>
  )
}

/** A loading line that holds its room: grey bars, no figures. */
export function Pending({ lines = 3, className }: { readonly lines?: number; readonly className?: string }) {
  return (
    <div className={cn('space-y-2', className)} aria-busy="true">
      {Array.from({ length: lines }, (_, index) => (
        <div key={index} className={cn('h-4 animate-pulse rounded bg-muted', index === 0 ? 'w-2/3' : index % 2 ? 'w-full' : 'w-5/6')} />
      ))}
    </div>
  )
}

// ──────────────────────────────────────────────────────────── cards ──

/** The entity page's card: the frame its sections share (`rounded-[28px]`, a soft border). */
export function PageCard({ children, className, labelledBy, testId }: { readonly children: ReactNode; readonly className?: string; readonly labelledBy?: string; readonly testId?: string }) {
  return (
    <section aria-labelledby={labelledBy} data-testid={testId} className={cn('rounded-[28px] border border-border/50 bg-card px-4 py-5 shadow-sm sm:px-6 sm:py-6', className)}>
      {children}
    </section>
  )
}

/**
 * A card of the „connected to this institution" family, built as „Instituții subordonate" is
 * (`ChallengeEntitySubordinatesSection`: the shadcn card at `rounded-[28px] border-border/50`, a `text-xl font-black`
 * title, the count in an outline chip, a `text-sm leading-6` description, its action an outline pill), so the three
 * read as one family stacked in the page's column. The footer carries the source's date on the left and the way to
 * the card's view on the right; on a phone they stack.
 */
export function FamilyCard({
  id,
  title,
  chip,
  description,
  note,
  action,
  onAction,
  children,
}: {
  readonly id: string
  readonly title: string
  readonly chip: string | null
  readonly description: string
  readonly note?: string | null
  readonly action: string | null
  readonly onAction: () => void
  readonly children: ReactNode
}) {
  return (
    <Card role="region" aria-labelledby={`${id}-title`} data-testid={id} className="min-w-0 rounded-[28px] border-border/50">
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle className="text-xl font-black tracking-tight">
            <h2 id={`${id}-title`}>{title}</h2>
          </CardTitle>
          {chip ? (
            <Badge variant="outline" className="px-3 py-1 font-medium">
              {chip}
            </Badge>
          ) : null}
        </div>
        <CardDescription className="max-w-3xl text-sm leading-6">{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {children}
        {note || action ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            {note ? <p className="text-xs leading-relaxed text-muted-foreground">{note}</p> : <span />}
            {action ? (
              <Button type="button" variant="outline" className="group self-start rounded-full sm:self-auto" onClick={onAction}>
                {action}
                <ChevronRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

/**
 * A card's two or three key figures in one row (from `sm`; a phone keeps two to a row): the number, a sentence-case
 * label under it, a plain `text-xs` note. A figure the read does not have says so in words, never a zero.
 */
export function CardFigures({ facts }: { readonly facts: readonly Fact[] }) {
  return (
    <dl className={cn('grid grid-cols-2 gap-x-6 gap-y-4', facts.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 sm:max-w-md')}>
      {facts.map((fact) => (
        <div key={fact.key} className="flex min-w-0 flex-col">
          <dt className="order-2 mt-1 text-sm leading-snug text-foreground">{fact.label}</dt>
          <dd className="order-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground [overflow-wrap:anywhere]">{fact.value}</dd>
          {fact.note ? <dd className="order-3 mt-0.5 text-xs leading-snug text-muted-foreground">{fact.note}</dd> : null}
        </div>
      ))}
    </dl>
  )
}

// ──────────────────────────────────────────────────────── view menu ──

export type ViewOption = { readonly id: EntityViewId; readonly label: string; readonly fresh?: boolean }

/**
 * The live menu's icons, and two more. „Întreprinderi publice" takes a factory, not the sidebar's `Building2`:
 * the menu's „Contact" already wears that one. PNRR keeps the sidebar's `FileStack`.
 */
export const VIEW_ICONS: Readonly<Record<EntityViewId, LucideIcon>> = {
  'main-info': LayoutDashboard,
  contracts: FileText,
  commitments: HandCoins,
  ins: BarChart3,
  'public-enterprises': Factory,
  pnrr: FileStack,
  profile: Building2,
}

/** `ChallengeEntityViewMenu`'s markup, with the new entries; a „nou" tag marks them for the owner, not for readers. */
export function ViewMenu({
  title,
  views,
  activeView,
  onViewChange,
}: {
  readonly title: string
  readonly views: readonly ViewOption[]
  readonly activeView: EntityViewId
  readonly onViewChange: (view: EntityViewId) => void
}) {
  return (
    <div className="w-full space-y-3 p-2">
      <h3 className="px-2 pt-2 text-lg font-semibold text-muted-foreground sm:px-1.5 sm:text-xs">{title}</h3>
      <div className="divide-y divide-border/40 sm:divide-y-0">
        {views.map((view) => {
          const isActive = view.id === activeView
          const Icon = VIEW_ICONS[view.id]
          return (
            <button
              key={view.id}
              type="button"
              aria-pressed={isActive}
              className={cn(
                'flex w-full items-center gap-2.5 px-2 py-3.5 text-left text-base font-medium touch-manipulation transition-colors sm:gap-2 sm:rounded-md sm:py-2 sm:text-sm',
                'hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                isActive ? 'bg-primary/10 text-primary' : 'text-foreground',
              )}
              onClick={() => onViewChange(view.id)}
            >
              <Icon className="h-4 w-4 shrink-0 sm:h-3.5 sm:w-3.5" aria-hidden="true" />
              <span className="flex-1">{view.label}</span>
              {view.fresh ? <FreshTag /> : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/** `ChallengeEntityViewNavigator`'s markup („Vezi mai mult"), with the new entries; it follows the menu's list. */
export function ViewNavigator({ views, activeView, onViewChange }: { readonly views: readonly ViewOption[]; readonly activeView: EntityViewId; readonly onViewChange: (view: EntityViewId) => void }) {
  return (
    <div className="rounded-2xl border border-border/50 bg-card p-4 sm:p-5">
      <h3 className="mb-3 text-sm font-semibold text-muted-foreground">{t`Vezi mai mult`}</h3>
      <div className="flex flex-col gap-2">
        {views
          .filter((view) => view.id !== activeView)
          .map((view) => {
            const Icon = VIEW_ICONS[view.id]
            return (
              <button
                key={view.id}
                type="button"
                className={cn(
                  'flex items-center gap-3 rounded-xl border border-border/40 px-4 py-3 text-left touch-manipulation transition-colors',
                  'hover:border-border hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
                )}
                onClick={() => onViewChange(view.id)}
              >
                <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span className="flex-1 text-sm font-medium text-foreground">{view.label}</span>
                {view.fresh ? <FreshTag /> : null}
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
              </button>
            )
          })}
      </div>
    </div>
  )
}

/** Prototype-only: which entries are new. It does not ship. */
function FreshTag() {
  return <span className="rounded-full border border-dashed border-primary/50 px-1.5 py-px text-[11px] font-medium leading-tight text-primary">{t`nou`}</span>
}
