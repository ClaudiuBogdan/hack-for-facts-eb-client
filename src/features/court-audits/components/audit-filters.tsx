import { useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Check, ChevronDown, X } from 'lucide-react'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { ResponsivePopover } from '@/components/ui/ResponsivePopover'
import { StatisticsDebouncedSearchInput } from '@/features/statistics/components/statistics-debounced-search-input'
import type { SupportedLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import type { AuditPage } from '../api/reports'
import { countOf, formatCount, kindName } from '../model'
import { auditCounties, canSearch, FIRST_YEAR, MAX_SEARCH_LENGTH, REPORT_KINDS, wordsOf, type AuditSearch, type ReportKind } from '../search'
import { KindIcon, RING } from './report-parts'

type Change = (patch: AuditSearch) => void

/** How a control in force looks: the search, a filter, a kind. */
const CHOSEN = 'border-primary bg-primary/5'

/** A filter that says its own value: without one it names what it covers, with one it shows it, and its ✕ takes it off. */
function FilterButton({ title, all, value, onClear, children }: {
  readonly title: string
  readonly all: string
  readonly value: string | undefined
  readonly onClear: () => void
  readonly children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className={cn('flex h-12 min-w-0 flex-1 border bg-background sm:flex-none', value && CHOSEN)}>
      <ResponsivePopover
        open={open}
        onOpenChange={setOpen}
        title={title}
        className="min-h-0 p-3"
        popoverClassName="w-72"
        trigger={
          <button type="button" aria-label={`${title}: ${value ?? all}`} className={cn(RING, 'flex min-w-0 flex-1 items-center justify-between gap-2 px-3.5 text-left text-sm transition-colors hover:bg-muted/60 sm:min-w-32', value && 'pr-1')}>
            <span className={cn('truncate', value && 'font-semibold')}>{value ?? all}</span>
            {value ? null : <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
          </button>
        }
        content={<>
          <p aria-hidden="true" className="mb-2 text-sm font-semibold">{title}</p>
          {children(() => setOpen(false))}
        </>}
      />
      {value ? (
        <button type="button" aria-label={t`Scoate filtrul „${value}”`} onClick={onClear} className={cn(RING, 'flex w-11 shrink-0 items-center justify-center text-muted-foreground transition-colors hover:text-foreground')}>
          <X aria-hidden="true" className="size-4" />
        </button>
      ) : null}
    </div>
  )
}

function YearFilter({ year, lastYear, onChange }: { readonly year?: number; readonly lastYear: number; readonly onChange: Change }) {
  const years = Array.from({ length: lastYear - FIRST_YEAR + 1 }, (_, index) => lastYear - index)
  return (
    <FilterButton title={t`Anul raportului`} all={t`Orice an`} value={year?.toString()} onClear={() => onChange({ year: undefined })}>
      {close => (
        <div className="grid grid-cols-4 gap-1.5">
          {years.map(option => (
            <button
              key={option}
              type="button"
              aria-pressed={option === year}
              onClick={() => { close(); onChange({ year: option }) }}
              className={cn(RING, 'min-h-11 border text-sm tabular-nums transition-colors hover:bg-muted sm:min-h-10', option === year && [CHOSEN, 'font-semibold'])}
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </FilterButton>
  )
}

const plain = (text: string) => wordsOf(text).join(' ')

function CountyFilter({ county, onChange }: { readonly county?: string; readonly onChange: Change }) {
  const counties = auditCounties()
  return (
    <FilterButton title={t`Județul`} all={t`Toată țara`} value={counties.find(({ value }) => value === county)?.label} onClear={() => onChange({ county: undefined })}>
      {close => (
        <Command label={t`Caută un județ`} filter={(name, term) => (plain(name).includes(plain(term)) ? 1 : 0)}>
          <CommandInput placeholder={t`Caută un județ`} className="h-11 sm:h-10" />
          <CommandList>
            <CommandEmpty>{t`Niciun județ cu acest nume.`}</CommandEmpty>
            {counties.map(({ label, value }) => (
              <CommandItem key={value} value={label} onSelect={() => { close(); onChange({ county: value }) }} className="min-h-11 data-[selected=true]:bg-muted data-[selected=true]:text-foreground sm:min-h-10">
                <span className="flex-1">{label}</span>
                {value === county ? <Check aria-hidden="true" className="size-4" /> : null}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      )}
    </FilterButton>
  )
}

/** The way in: whose reports, then where and when. */
export function AuditSearchBar({ search, lastYear, onChange }: { readonly search: AuditSearch; readonly lastYear: number; readonly onChange: Change }) {
  return (
    <div role="search" className="flex flex-col gap-2 sm:flex-row">
      <StatisticsDebouncedSearchInput
        size="lg"
        inputId="audit-reports-q"
        ariaLabel={t`Caută o instituție`}
        placeholder={t`Primărie, spital, companie…`}
        clearLabel={t`Șterge căutarea`}
        value={search.q}
        maxLength={MAX_SEARCH_LENGTH}
        onCommit={q => onChange({ q })}
        className={cn('flex-1 [&_input]:rounded-none', canSearch(search.q) && '[&_input]:border-primary [&_input]:bg-primary/5')}
      />
      <div className="flex gap-2">
        <CountyFilter county={search.county} onChange={onChange} />
        <YearFilter year={search.year} lastYear={lastYear} onChange={onChange} />
      </div>
    </div>
  )
}

/** A kind's short name for a phone's box, and what such a report answers. */
function kindWords(kind: ReportKind) {
  switch (kind) {
    case 'financial': return { short: t`Financiar`, asks: t`Sunt corecte conturile?` }
    case 'compliance': return { short: t`Conformitate`, asks: t`S-a respectat legea?` }
    case 'performance': return { short: t`Performanță`, asks: t`S-au folosit bine banii?` }
    case 'follow-up': return { short: t`Măsuri`, asks: t`S-a îndreptat ce s-a cerut?` }
  }
}

/** The kinds of report, each with what it answers and how many the other filters leave of it. */
export function KindTiles({ kind, counts, locale, onChange }: {
  readonly kind?: ReportKind
  readonly counts: AuditPage['counts'] | undefined
  readonly locale: SupportedLocale
  readonly onChange: Change
}) {
  // First audits of performance are few: their box stands here only while there are any, or while it is the filter.
  const kinds = REPORT_KINDS.filter(option => option !== 'performance' || option === kind || (counts && counts.performance > 0))
  const tiles = [
    { option: undefined, name: t`Toate rapoartele`, short: t`Toate`, asks: t`Orice fel de verificare` },
    ...kinds.map(option => ({ option, name: kindName(option), ...kindWords(option) })),
  ]
  return (
    <div role="group" aria-label={t`Felul raportului`} className="grid grid-cols-2 gap-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
      {tiles.map(({ option, name, short, asks }, index) => {
        const chosen = kind === option
        return (
          <button
            key={option ?? 'all'}
            type="button"
            aria-pressed={chosen}
            onClick={() => onChange({ kind: option })}
            className={cn(
              RING,
              'flex min-h-11 flex-wrap items-center justify-between gap-x-2 border bg-background px-3 text-left text-sm transition-colors hover:bg-muted/60 sm:flex-col sm:flex-nowrap sm:items-stretch sm:justify-start sm:gap-0 sm:p-4',
              // With an odd number of boxes the first takes a row of its own, so that none stands alone.
              index === 0 && tiles.length % 2 === 1 && 'max-lg:col-span-2',
              chosen && CHOSEN,
            )}
          >
            <span className={cn('leading-snug sm:order-2 sm:mt-1', chosen ? 'font-semibold' : 'font-medium')}>
              <span aria-hidden="true" className="sm:hidden">{short}</span>
              <span className="max-sm:sr-only">{name}</span>
            </span>
            <span className="flex items-center justify-between gap-2 sm:order-1">
              <span className="tabular-nums text-muted-foreground sm:text-2xl sm:font-semibold sm:tracking-tight sm:text-foreground">
                {counts ? formatCount(countOf(counts, option), locale) : '—'}
              </span>
              <KindIcon kind={option ?? 'all'} className={cn('max-sm:hidden', chosen && 'text-primary')} />
            </span>
            <span className="mt-0.5 text-xs text-muted-foreground max-sm:hidden sm:order-3">{asks}</span>
          </button>
        )
      })}
    </div>
  )
}
