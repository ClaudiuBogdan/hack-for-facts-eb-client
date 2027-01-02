import { useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { entityYearSearch } from '@/features/entities/lib/entity-year-link'
import { formatPercent } from '@/features/landing/lib/budget-map-format'
import type { MeasureId } from '@/features/landing/lib/budget-map-measures'
import type { NumberLocale } from '@/features/landing/lib/national-facts'
import { countyNameRo } from '@/lib/territory-counties'
import { cn } from '@/lib/utils'
import type { MapPageData } from '../hooks/use-map-page-data'
import { amountFormat, type Basis, type Level } from '../lib/map-page-measures'

/**
 * The map's figures as a table: every primărie — or, on the county level,
 * every county — with its income, expenses and balance for the picked year and
 * count. It opens sorted by the picked map's figure, searchable by name, 50
 * rows a page. On a phone two figures are shown beside the name: the sorted one
 * and the balance's percent (or, beside the percent, the balance in lei).
 * From `sm` a first column gives each row's place in the sort, among all rows.
 * Square and quiet like the bar above it, in the site footer's frame, its rows
 * running from rule to rule; the pager is one line under it.
 */

type SortKey = 'name' | 'income' | 'expenses' | 'balance' | 'share'
type FigureKey = Exclude<SortKey, 'name'>

interface Row {
  readonly siruta: string
  readonly name: string
  readonly folded: string
  readonly county: string
  readonly cui: string
  readonly income: number | null
  readonly expenses: number | null
  readonly balance: number | null
  /** The balance as a percent of income. */
  readonly share: number | null
}

const PAGE_SIZE = 50
const SORT_OF_MEASURE: Readonly<Record<MeasureId, SortKey>> = { balance: 'share', income: 'income', expenses: 'expenses' }

// The rows run from rule to rule of the frame (`RuledFrame`, padded `px-5 sm:px-8`), their text on the frame's padding
// like the search box and the pager: the table undoes the padding, its first and last cells put it back.
const BLEED = '-mx-5 sm:-mx-8'
const LAST = 'pr-5 sm:pr-8'
// The place column, from `sm`: its numbers start on the search box's edge, and it is fixed to a five-figure place
// („3.186"), so the table spreads no spare width into it. On a phone the name is the first column.
const PLACE = 'hidden w-[4.25rem] whitespace-nowrap pl-8 pr-0 font-mono text-xs tabular-nums text-muted-foreground sm:table-cell'
const NAME = 'pl-5 sm:pl-3'

// While the rows load, placeholders shaped like them (a name over its county, the figures; narrower on a phone).
const LOADING_ROWS = 10
const NAME_BARS = ['w-20 sm:w-28', 'w-24 sm:w-36', 'w-16 sm:w-24', 'w-24 sm:w-32', 'w-28 sm:w-40'] as const
const PAGER =
  'inline-flex size-11 items-center justify-center border border-foreground/25 bg-background transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40 sm:size-8'

/** The two figures a phone shows: the sorted one and the balance's percent, or the balance in lei beside the percent. */
function phoneColumnsFor(key: SortKey): readonly FigureKey[] {
  return key === 'income' || key === 'expenses' ? [key, 'share'] : ['balance', 'share']
}

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function MapPageTable({
  data,
  measureId,
  basis,
  level,
  locale,
  year,
}: {
  readonly data: MapPageData
  readonly measureId: MeasureId
  readonly basis: Basis
  readonly level: Level
  readonly locale: NumberLocale
  /** The figures' year: a primărie's page opens on it. */
  readonly year: string
}) {
  const { uats, counties, figures, tableFailed, retryTable } = data
  const county = level === 'county'
  // The picked map decides the opening sort; a header the reader clicks holds until the map changes.
  const [chosen, setChosen] = useState<{ readonly forMeasure: MeasureId; readonly key: SortKey; readonly descending: boolean } | null>(null)
  const sort = chosen && chosen.forMeasure === measureId ? chosen : { key: SORT_OF_MEASURE[measureId], descending: true }
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const topRef = useRef<HTMLDivElement>(null)
  const rowsRef = useRef<HTMLDivElement>(null)
  const amount = amountFormat(basis)
  // The rows need the figures and the level's shapes; until both are here, placeholder rows.
  const loading = !figures || !(county ? counties : uats)
  const count = new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ro-RO')

  const rows = useMemo<readonly Row[]>(() => {
    const shapes = county ? counties : uats
    if (!shapes || !figures) return []
    return shapes.features.map((feature) => {
      const props = feature.properties ?? {}
      const code = String(county ? props.mnemonic : props.natcode)
      const { income = null, expenses = null } = figures.get(code) ?? {}
      const balance = income !== null && expenses !== null ? income - expenses : null
      const countyCode = String(county ? code : (props.countyMn ?? ''))
      const countyName = countyCode === 'B' ? t`București` : (countyNameRo(countyCode) ?? String(props.county ?? countyCode))
      const name = county ? countyName : String(props.name ?? '')
      return {
        siruta: code,
        name,
        folded: fold(name),
        // Under a county's name: what its figure covers.
        county: !county ? countyName : countyCode === 'B' ? t`Sectoarele și bugetul propriu al capitalei` : t`Primăriile și consiliul județean`,
        cui: !county && typeof props.cui === 'string' ? props.cui : '',
        income,
        expenses,
        balance,
        share: balance !== null && income !== null && income > 0 ? (balance / income) * 100 : null,
      }
    })
  }, [uats, counties, county, figures])

  const sorted = useMemo(() => {
    const direction = sort.descending ? -1 : 1
    return [...rows].sort((a, b) => {
      if (sort.key === 'name') return direction * a.name.localeCompare(b.name, 'ro')
      const x = a[sort.key]
      const y = b[sort.key]
      // Rows without a figure stay last in either direction.
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
      return direction * (x - y)
    })
  }, [rows, sort.key, sort.descending])
  // A row's place among all of them, in the sort shown: a search keeps each row's place.
  const placeOf = useMemo(() => new Map(sorted.map((row, i) => [row.siruta, i + 1])), [sorted])
  const shown = useMemo(() => {
    const needle = fold(query.trim())
    return needle ? sorted.filter((row) => row.folded.includes(needle)) : sorted
  }, [sorted, query])
  // A row without the sorted figure has no place in that sort.
  const place = (row: Row) => {
    const sortedBy = sort.key === 'name' ? row.name : row[sort.key]
    return sortedBy === null ? '—' : count.format(placeOf.get(row.siruta) ?? 0)
  }

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const current = Math.min(page, pages)
  const visible = shown.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)

  const sortBy = (key: SortKey) => {
    setChosen({ forMeasure: measureId, key, descending: sort.key === key ? !sort.descending : key !== 'name' })
    setPage(1)
  }
  // The pager sits under the rows: a new page starts at the table's head, not at the foot of the window,
  // and the keyboard's focus goes there with the view (the next Tab reaches the new page's first row).
  const turnTo = (next: number) => {
    setPage(next)
    if (topRef.current && topRef.current.getBoundingClientRect().top < 0) {
      topRef.current.scrollIntoView({ block: 'start' })
      rowsRef.current?.focus({ preventScroll: true })
    }
  }
  const ariaSort = (key: SortKey) => (sort.key === key ? (sort.descending ? 'descending' : 'ascending') : 'none')
  const columns: readonly { readonly key: FigureKey; readonly label: string }[] = [
    { key: 'income', label: t`Venituri` },
    { key: 'expenses', label: t`Cheltuieli` },
    { key: 'balance', label: t`Sold` },
    { key: 'share', label: t`Sold, % din venituri` },
  ]
  // Sorted by name, a phone keeps the figure of the map that is picked.
  const phoneColumns = phoneColumnsFor(sort.key === 'name' ? SORT_OF_MEASURE[measureId] : sort.key)
  // A figure's column: shown on a phone only if it is one of the two; the percent, always shown, is the last.
  const figureColumn = (key: FigureKey) => cn(!phoneColumns.includes(key) && 'hidden sm:table-cell', key === 'share' && LAST)
  // A figure stays on one line; its header may wrap (a phone's „Sold, % din venituri").
  const cell = (key: FigureKey) => cn('whitespace-nowrap text-right tabular-nums', figureColumn(key))
  const first = (current - 1) * PAGE_SIZE + 1

  if (tableFailed) {
    return (
      <RuledFrame className="flex flex-wrap items-center gap-3 py-6 text-sm text-muted-foreground">
        {t`Tabelul nu s-a putut încărca.`}
        <Button size="sm" variant="outline" onClick={retryTable}>
          {t`Încearcă din nou`}
        </Button>
      </RuledFrame>
    )
  }

  return (
    // In the site footer's frame: its width, padding and rules.
    <RuledFrame className="py-4">
      <p className="mb-3 text-sm text-muted-foreground">{t`Harta include transferurile și finanțările raportate. Profilul instituției poate exclude transferuri pentru a evita dubla numărare.`}</p>
      <div ref={topRef} className="scroll-mt-2">
        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
            placeholder={county ? t`Caută un județ` : t`Caută o localitate`}
            aria-label={county ? t`Caută un județ` : t`Caută o localitate`}
            className="h-10 rounded-none border-foreground/25 pl-9 text-base shadow-none md:text-sm"
          />
        </div>
        <div ref={rowsRef} tabIndex={-1} className={cn(BLEED, 'mt-3 border-y outline-none')} aria-busy={loading}>
          {/* The placeholder rows are hidden from assistive tech; this says what they mean. */}
          {loading ? (
            <span role="status" className="sr-only">
              {t`Se încarcă tabelul…`}
            </span>
          ) : null}
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className={PLACE}>#</TableHead>
                <TableHead className={NAME} aria-sort={ariaSort('name')}>
                  <SortButton label={county ? t`Județ` : t`Localitate`} active={sort.key === 'name'} descending={sort.descending} onClick={() => sortBy('name')} />
                </TableHead>
                {columns.map((column) => (
                  <TableHead key={column.key} className={cn('text-right', figureColumn(column.key))} aria-sort={ariaSort(column.key)}>
                    <SortButton label={column.label} active={sort.key === column.key} descending={sort.descending} onClick={() => sortBy(column.key)} alignEnd />
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((row) => (
                <TableRow key={row.siruta}>
                  <TableCell className={PLACE}>{place(row)}</TableCell>
                  <TableCell className={NAME}>
                    {row.cui ? (
                      <Link to="/entities/$cui" params={{ cui: row.cui }} search={entityYearSearch(year) as never} className="font-medium text-primary underline-offset-4 hover:underline">
                        {row.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{row.name}</span>
                    )}
                    <span className="block text-xs text-muted-foreground">{row.county}</span>
                  </TableCell>
                  <TableCell className={cell('income')}>{amount(row.income, locale)}</TableCell>
                  <TableCell className={cell('expenses')}>{amount(row.expenses, locale)}</TableCell>
                  <TableCell className={cn(cell('balance'), row.balance !== null && row.balance < 0 && 'text-destructive')}>{amount(row.balance, locale)}</TableCell>
                  <TableCell className={cn(cell('share'), row.share !== null && row.share < 0 && 'text-destructive')}>{formatPercent(row.share, locale)}</TableCell>
                </TableRow>
              ))}
              {loading
                ? Array.from({ length: LOADING_ROWS }, (_, i) => (
                    <TableRow key={i} className="hover:bg-transparent" aria-hidden="true">
                      <TableCell className={PLACE}>
                        <Skeleton className="h-3 w-4 rounded-none" />
                      </TableCell>
                      <TableCell className={NAME}>
                        <Skeleton className={cn('h-4 rounded-none', NAME_BARS[i % NAME_BARS.length])} />
                        <Skeleton className="mt-2 h-3 w-12 rounded-none sm:w-16" />
                      </TableCell>
                      {columns.map((column) => (
                        <TableCell key={column.key} className={figureColumn(column.key)}>
                          <Skeleton className="ml-auto h-4 w-12 rounded-none sm:w-20" />
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                : null}
              {!loading && visible.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="py-8 text-center text-sm text-muted-foreground">
                    {t`Nimic nu se potrivește cu căutarea.`}
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
        {visible.length > 0 ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="tabular-nums">{t`${count.format(first)}–${count.format(first + visible.length - 1)} din ${count.format(shown.length)}`}</span>
            {pages > 1 ? (
              <span className="flex items-center gap-1">
                <span className="px-1 tabular-nums">{t`Pagina ${count.format(current)} din ${count.format(pages)}`}</span>
                <button type="button" disabled={current <= 1} onClick={() => turnTo(current - 1)} className={PAGER} aria-label={t`Pagina anterioară`}>
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <button type="button" disabled={current >= pages} onClick={() => turnTo(current + 1)} className={PAGER} aria-label={t`Pagina următoare`}>
                  <ChevronRight className="size-4" aria-hidden="true" />
                </button>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </RuledFrame>
  )
}

function SortButton({
  label,
  active,
  descending,
  onClick,
  alignEnd,
}: {
  readonly label: string
  readonly active: boolean
  readonly descending: boolean
  readonly onClick: () => void
  readonly alignEnd?: boolean
}) {
  const Arrow = descending ? ArrowDown : ArrowUp
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('inline-flex min-h-10 items-center gap-1 text-left hover:text-foreground', alignEnd && 'flex-row-reverse text-right', active && 'text-foreground')}
    >
      {label}
      {active ? <Arrow className="size-3.5 shrink-0" aria-hidden="true" /> : null}
    </button>
  )
}
