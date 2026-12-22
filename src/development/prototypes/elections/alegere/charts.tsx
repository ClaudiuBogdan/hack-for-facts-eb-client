import { useMemo, useState, type ReactNode } from 'react'
import { plural, t } from '@lingui/core/macro'
import { cn } from '@/lib/utils'
import { CountyChoropleth } from '@/components/maps/county/county-choropleth'
import { useCountyReading } from '@/components/maps/county/use-county-reading'
import { countyName, countyCodes, shareSteps } from '@/features/elections/analytics/components/harta-shared'
import { SHADES } from '@/features/elections/analytics/lib/map-shades'
import { shadeOf } from '@/features/elections/analytics/lib/party-map'
import { useAnalyticsFormat } from '@/features/elections/analytics/lib/analytics-format'
import { useCountyMapGeometry } from '@/components/maps/county/use-county-map-geometry'
import type { Contender, Counties, View } from './data'

/** The marks both directions draw with. Every colour stands beside a name; every figure is also words. */

/** A second and third contender of one colour (two independents, two unnamed lists) step back in strength. */
export function strengths(rows: readonly Contender[]): ReadonlyMap<string, string> {
  const seen = new Map<string, number>()
  return new Map(
    rows.map((row) => {
      const times = seen.get(row.paint.swatch) ?? 0
      seen.set(row.paint.swatch, times + 1)
      return [row.key, times === 0 ? '' : times === 1 ? 'opacity-60' : 'opacity-35'] as const
    }),
  )
}

export function Swatch({ row, className }: { readonly row: Contender; readonly className?: string }) {
  return <span className={cn('inline-block size-2.5 shrink-0 rounded-[2px]', row.paint.swatch, className)} aria-hidden="true" />
}

// ───────────────────────────────────────────────────────────── bars ──

/** A ranking: the name and the figure over a full-width bar, so a phone keeps the whole bar. */
export function Ranking({
  rows,
  top = 6,
  marked,
  mark,
  size = 'base',
  columns = false,
}: {
  readonly rows: readonly Contender[]
  readonly top?: number
  /** The rows that carry `mark` („în turul 2"). */
  readonly marked?: ReadonlySet<string>
  readonly mark?: string
  readonly size?: 'base' | 'compact'
  /** A long ranking with nothing beside it fills the width as two columns. */
  readonly columns?: boolean
}) {
  const format = useAnalyticsFormat()
  const [open, setOpen] = useState(false)
  const shown = open ? rows : rows.slice(0, top)
  const strength = strengths(rows)
  const seats = rows.every((row) => row.votes === null && row.share === null)
  const valueOf = (row: Contender) => (seats ? (row.seats ?? 0) : (row.share ?? 0))
  const max = Math.max(...rows.map(valueOf), 0.0001)
  const hidden = rows.length - top
  return (
    <div>
      <ol className={columns ? 'gap-x-14 lg:columns-2 [&>li]:mb-4 [&>li]:break-inside-avoid' : size === 'compact' ? 'space-y-3' : 'space-y-4'}>
        {shown.map((row) => (
          <li key={row.key} title={row.full}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 text-sm">
                <span className="font-medium text-foreground">{row.name}</span>
                {row.party ? <span className="text-muted-foreground"> · {row.party}</span> : null}
                {mark && marked?.has(row.name) ? <span className="ml-2 whitespace-nowrap text-xs font-medium text-primary">{mark}</span> : null}
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{seats ? format.n(row.seats ?? 0) : row.share === null ? '—' : format.pct(row.share, size === 'compact' ? 1 : 2)}</span>
            </div>
            <div className={cn('mt-1.5 w-full bg-muted/60', size === 'compact' ? 'h-2' : 'h-3')} aria-hidden="true">
              <div className={cn('h-full rounded-r-[3px]', row.paint.swatch, strength.get(row.key))} style={{ width: `${Math.max(0.4, (100 * valueOf(row)) / max)}%` }} />
            </div>
            {size === 'base' && (row.votes !== null || (!seats && row.seats)) ? (
              <p className="mt-1 text-xs tabular-nums text-muted-foreground">
                {[row.votes === null ? null : t`${format.n(row.votes)} voturi`, !seats && row.seats ? plural(row.seats, { one: '# mandat', few: '# mandate', other: '# de mandate' }) : null].filter(Boolean).join(' · ')}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
      {hidden > 0 ? (
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-4 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0">
          {open ? t`Arată mai puțini` : t`Arată toți cei ${rows.length}`}
        </button>
      ) : null}
    </div>
  )
}

/** Two answers against each other: a runoff, or „Da" and „Nu". The middle mark is half of the valid votes. */
export function Duel({ rows, large = false }: { readonly rows: readonly Contender[]; readonly large?: boolean }) {
  const format = useAnalyticsFormat()
  const [first, second] = rows
  if (!first || !second || first.share === null || second.share === null) return null
  const gap = first.votes !== null && second.votes !== null ? first.votes - second.votes : null
  const side = (row: Contender, right: boolean) => (
    <div className={cn('min-w-0', right && 'text-right')}>
      <p className={cn('font-semibold tabular-nums tracking-tight text-foreground', large ? 'text-4xl sm:text-5xl' : 'text-3xl')}>{format.pct(row.share ?? 0, large ? 1 : 2)}</p>
      <p className="mt-1 text-sm font-medium leading-snug text-foreground">{row.name}</p>
      {row.party ? <p className="text-xs text-muted-foreground">{row.party}</p> : null}
      {row.votes !== null ? <p className="mt-0.5 text-xs tabular-nums text-muted-foreground">{t`${format.n(row.votes)} voturi`}</p> : null}
    </div>
  )
  return (
    <div>
      <div className="grid grid-cols-2 gap-6">
        {side(first, false)}
        {side(second, true)}
      </div>
      <div className="relative mt-4" aria-hidden="true">
        <div className={cn('flex w-full gap-[2px]', large ? 'h-8' : 'h-5')}>
          <span className={cn('rounded-l-[3px]', first.paint.swatch)} style={{ width: `${100 * first.share}%` }} />
          <span className={cn('flex-1 rounded-r-[3px]', second.paint.swatch, strengths([first, second]).get(second.key))} />
        </div>
        <span className="absolute -inset-y-1.5 left-1/2 w-px bg-foreground" />
      </div>
      <div className="mt-2 flex justify-center text-xs text-muted-foreground">
        <span>{gap !== null ? t`50% · diferența: ${format.n(gap)} de voturi` : '50%'}</span>
      </div>
    </div>
  )
}

/** Largest remainder: 100 squares that add up, whatever the rounding. */
function hundredOf(rows: readonly Contender[], named: number): readonly { readonly row: Contender | null; readonly squares: number }[] {
  const parts = rows.slice(0, named).map((row) => ({ row: row as Contender | null, exact: 100 * (row.share ?? 0) }))
  const rest = 100 - parts.reduce((sum, part) => sum + part.exact, 0)
  const all = rest > 0.05 ? [...parts, { row: null, exact: rest }] : parts
  const floors = all.map((part) => Math.floor(part.exact))
  let left = 100 - floors.reduce((sum, value) => sum + value, 0)
  const order = all.map((part, index) => [part.exact - Math.floor(part.exact), index] as const).sort((a, b) => b[0] - a[0])
  for (const [, index] of order) {
    if (left <= 0) break
    floors[index] = (floors[index] ?? 0) + 1
    left -= 1
  }
  return all.map((part, index) => ({ row: part.row, squares: floors[index] ?? 0 }))
}

/** „Din 100 de voturi": the result as a hundred squares, the picture that works for every election, old ones included. */
export function HundredVotes({ rows, named = 5, legend = true, className }: { readonly rows: readonly Contender[]; readonly named?: number; readonly legend?: boolean; readonly className?: string }) {
  const parts = hundredOf(rows, named)
  const strength = strengths(rows)
  const label = parts.map((part) => `${part.row?.name ?? t`ceilalți`}: ${part.squares}`).join(', ')
  return (
    <figure className={cn('min-w-0', className)}>
      <div className="grid grid-flow-col grid-rows-5 gap-[3px] sm:gap-1" style={{ gridTemplateColumns: 'repeat(20, minmax(0, 1fr))' }} role="img" aria-label={t`Din 100 de voturi: ${label}`}>
        {parts.flatMap((part, index) => Array.from({ length: part.squares }, (_, at) => <span key={`${index}-${at}`} className={cn('aspect-square rounded-[2px]', part.row ? cn(part.row.paint.swatch, strength.get(part.row.key)) : 'bg-muted-foreground/25')} />))}
      </div>
      {legend ? (
        <figcaption className="mt-4">
          <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
            {parts.map((part, index) => (
              <li key={index} className="inline-flex items-center gap-1.5">
                {part.row ? <Swatch row={part.row} className={strength.get(part.row.key)} /> : <span className="size-2.5 rounded-[2px] bg-muted-foreground/25" aria-hidden="true" />}
                <span className="text-foreground">{part.row?.name ?? t`Ceilalți`}</span>
                <span className="tabular-nums text-muted-foreground">{part.squares}</span>
              </li>
            ))}
          </ul>
        </figcaption>
      ) : null}
    </figure>
  )
}

// ───────────────────────────────────────────────────────────── seats ──

/** The seats, one group a party: the named lines, the minorities' organisations together, then everyone else. */
function seatGroups(rows: readonly Contender[]): readonly Contender[] {
  const seated = rows.filter((row) => (row.seats ?? 0) > 0)
  const minorities = seated.filter((row) => row.minority && row.line === 'other')
  const own = seated.filter((row) => !minorities.includes(row)).sort((a, b) => (b.seats ?? 0) - (a.seats ?? 0))
  const big = own.filter((row, index) => row.line !== 'other' || index < 6)
  const small = own.filter((row) => !big.includes(row))
  const sum = (list: readonly Contender[]) => list.reduce((total, row) => total + (row.seats ?? 0), 0)
  const grey = own[0] ? { fill: 'fill-muted-foreground/40', swatch: 'bg-muted-foreground/40', light: true } : undefined
  return [
    ...big,
    ...(small.length && grey ? [{ key: 'small', name: t`Alte partide`, line: 'other' as const, paint: grey, votes: null, share: null, seats: sum(small) }] : []),
    ...(minorities.length ? [{ key: 'min', name: t`Minoritățile naționale`, line: 'other' as const, paint: { fill: 'fill-muted-foreground/60', swatch: 'bg-muted-foreground/60', light: true }, votes: null, share: null, seats: sum(minorities) }] : []),
  ]
}

/** A chamber as its seats, one dot each. The order is by size, not by politics. */
export function Hemicycle({ rows, label }: { readonly rows: readonly Contender[]; readonly label: string }) {
  const format = useAnalyticsFormat()
  const groups = seatGroups(rows)
  const strength = strengths(groups)
  const total = groups.reduce((sum, row) => sum + (row.seats ?? 0), 0)
  const dots = useMemo(() => {
    const rings = total > 250 ? 9 : total > 100 ? 7 : total > 50 ? 5 : 3
    const radii = Array.from({ length: rings }, (_, ring) => 42 + (56 * ring) / Math.max(1, rings - 1))
    const length = radii.reduce((sum, radius) => sum + radius, 0)
    let left = total
    const seats = radii.map((radius, ring) => {
      const seatsHere = ring === rings - 1 ? left : Math.round((total * radius) / length)
      left -= seatsHere
      return seatsHere
    })
    return radii
      .flatMap((radius, ring) => Array.from({ length: seats[ring] ?? 0 }, (_, at) => ({ radius, angle: (seats[ring] ?? 1) > 1 ? Math.PI * (1 - at / ((seats[ring] ?? 1) - 1)) : Math.PI / 2 })))
      .sort((a, b) => b.angle - a.angle || a.radius - b.radius)
      .map(({ radius, angle }) => ({ x: 104 + radius * Math.cos(angle), y: 104 - radius * Math.sin(angle) }))
  }, [total])
  const paints = groups.flatMap((row) => Array.from({ length: row.seats ?? 0 }, () => cn(row.paint.fill, strength.get(row.key))))
  const size = total > 250 ? 2.35 : total > 100 ? 3 : total > 50 ? 4 : 5.6
  if (total === 0) return null
  return (
    <figure className="min-w-0">
      <svg viewBox="0 0 208 110" className="w-full" role="img" aria-label={`${label}: ${groups.map((row) => `${row.name} ${row.seats}`).join(', ')}`}>
        {dots.map((dot, index) => (
          <circle key={index} cx={dot.x} cy={dot.y} r={size} className={paints[index]} />
        ))}
        <text x="104" y="96" textAnchor="middle" className="fill-foreground text-[20px] font-semibold tabular-nums">
          {format.n(total)}
        </text>
        <text x="104" y="106" textAnchor="middle" className="fill-muted-foreground text-[7px]">
          {t`mandate`}
        </text>
      </svg>
      <figcaption className="mt-3">
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
          {groups.map((row) => (
            <li key={row.key} className="inline-flex items-center gap-1.5">
              <Swatch row={row} className={strength.get(row.key)} />
              <span className="text-foreground">{row.name}</span>
              <span className="tabular-nums text-muted-foreground">{format.n(row.seats ?? 0)}</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}

/** One allocation of seats as a bar, its largest lists named under it. */
export function SeatBar({ title, rows, top = 6 }: { readonly title: string; readonly rows: readonly Contender[]; readonly top?: number }) {
  const format = useAnalyticsFormat()
  const total = rows.reduce((sum, row) => sum + (row.seats ?? 0), 0)
  const shown = rows.slice(0, top)
  const strength = strengths(shown)
  const rest = total - shown.reduce((sum, row) => sum + (row.seats ?? 0), 0)
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
        <h4 className="font-medium">{title}</h4>
        <span className="tabular-nums text-muted-foreground">{format.n(total)}</span>
      </div>
      <div className="flex h-4 gap-[2px] bg-muted-foreground/25" aria-hidden="true">
        {shown.map((row) => (
          <span key={row.key} className={cn(row.paint.swatch, strength.get(row.key))} style={{ width: `${(100 * (row.seats ?? 0)) / Math.max(1, total)}%` }} />
        ))}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {shown.map((row) => (
          <li key={row.key} className="inline-flex items-center gap-1.5">
            <Swatch row={row} className={strength.get(row.key)} />
            <span>{row.name}</span>
            <span className="tabular-nums text-muted-foreground">{format.n(row.seats ?? 0)}</span>
          </li>
        ))}
        {rest > 0 ? <li className="text-muted-foreground">{t`alte liste ${format.n(rest)}`}</li> : null}
      </ul>
    </div>
  )
}

/** The mayoralties as squares, ten to a square. */
export function MayorSquares({ rows, per = 10 }: { readonly rows: readonly Contender[]; readonly per?: number }) {
  const format = useAnalyticsFormat()
  const squares = rows.flatMap((row) => Array.from({ length: Math.round((row.seats ?? 0) / per) }, () => row.paint.swatch))
  return (
    <figure className="min-w-0">
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: 'repeat(25, minmax(0, 1fr))' }} role="img" aria-label={rows.map((row) => `${row.name}: ${row.seats}`).join(', ')}>
        {squares.map((swatch, index) => (
          <span key={index} className={cn('aspect-square rounded-[2px]', swatch)} />
        ))}
      </div>
      <figcaption className="mt-3">
        <p className="text-xs text-muted-foreground">{t`Un pătrat: ${per} primării`}</p>
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-sm">
          {rows.map((row) => (
            <li key={row.key} className="inline-flex items-center gap-1.5">
              <Swatch row={row} />
              <span className="text-foreground">{row.name}</span>
              <span className="tabular-nums text-muted-foreground">{format.n(row.seats ?? 0)}</span>
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}

/** The two finalists from one round to the other: the first round's votes, then what the second added. */
export function BetweenRounds({ first, second }: { readonly first: View; readonly second: View }) {
  const format = useAnalyticsFormat()
  const finalists = second.rows.slice(0, 2).map((row) => ({ row, before: first.rows.find((other) => other.name === row.name)?.votes ?? null }))
  const max = Math.max(...finalists.map(({ row }) => row.votes ?? 0), 1)
  if (finalists.some(({ row, before }) => before === null || row.votes === null || row.votes < before)) return null
  return (
    <ol className="space-y-5">
      {finalists.map(({ row, before }) => (
        <li key={row.key}>
          <div className="flex items-baseline justify-between gap-4 text-sm">
            <span className="font-medium text-foreground">{row.name}</span>
            <span className="tabular-nums text-muted-foreground">{t`${format.n(before ?? 0)} → ${format.n(row.votes ?? 0)}`}</span>
          </div>
          <div className="mt-1.5 flex h-5 w-full gap-[2px] bg-muted/60" aria-hidden="true">
            <span className={row.paint.swatch} style={{ width: `${(100 * (before ?? 0)) / max}%` }} />
            <span className={cn('rounded-r-[3px] opacity-50', row.paint.swatch)} style={{ width: `${(100 * ((row.votes ?? 0) - (before ?? 0))) / max}%` }} />
          </div>
          <p className="mt-1 text-xs tabular-nums text-muted-foreground">{t`+${format.n((row.votes ?? 0) - (before ?? 0))} de voturi în turul 2`}</p>
        </li>
      ))}
    </ol>
  )
}

// ───────────────────────────────────────────────────────────── the map ──

const TIE = 'fill-muted-foreground/40'

/** Each county in its leader's colour, with how many each one led under it. */
export function LeadersMap({ counties, chosen, onChoose, label, children }: { readonly counties: Counties; readonly chosen?: string; readonly onChoose: (code: string | undefined) => void; readonly label: string; readonly children?: ReactNode }) {
  const format = useAnalyticsFormat()
  const geometry = useCountyMapGeometry()
  const reading = useCountyReading()
  const cells = new Map<string, { className: string; labelClass?: string; label: string }>()
  const led = new Map<string, { row: Contender; counties: number }>()
  for (const [code, { leader }] of counties.byCode) {
    if (leader === null) continue
    if (leader === 'tie') {
      cells.set(code, { className: TIE, label: `${countyName(code)}: ${t`egalitate`}` })
      continue
    }
    led.set(leader.name, { row: leader, counties: (led.get(leader.name)?.counties ?? 0) + 1 })
    const figure = leader.share !== null ? format.pct(leader.share) : leader.seats !== null ? plural(leader.seats, { one: '# primărie', few: '# primării', other: '# de primării' }) : ''
    cells.set(code, { className: leader.paint.fill, labelClass: leader.paint.light ? 'fill-black' : 'fill-white', label: `${countyName(code)}: ${leader.name}, ${figure}` })
  }
  // One name first everywhere says nothing in one colour: the counties are shaded by how much it took.
  const alone = led.size === 1 ? [...led.values()][0] : undefined
  const shares = alone ? [...counties.byCode.values()].flatMap(({ leader }) => (leader && leader !== 'tie' && leader.share !== null ? [leader.share] : [])) : []
  const steps = shares.length > 1 ? shareSteps(shares, (share) => format.pct(share)) : null
  if (steps) {
    for (const [code, { leader }] of counties.byCode) {
      const cell = cells.get(code)
      if (!cell || !leader || leader === 'tie' || leader.share === null) continue
      const shade = shadeOf(leader.share, steps.edges)
      cells.set(code, { ...cell, className: SHADES[shade] ?? SHADES[0], labelClass: shade >= 3 ? 'fill-white' : 'fill-black' })
    }
  }
  if (counties.pending) return <div className="aspect-[640/454] w-full animate-pulse bg-muted/40" aria-hidden="true" />
  if (counties.failed)
    return (
      <p role="alert" className="text-sm text-muted-foreground">
        {t`Harta nu s-a încărcat.`}{' '}
        <button type="button" onClick={counties.retry} className="font-medium text-foreground underline underline-offset-4">
          {t`Încearcă din nou`}
        </button>
      </p>
    )
  return (
    <div className="min-w-0">
      {geometry.data ? (
        <div ref={reading.figureRef} className="relative min-w-0">
          <CountyChoropleth
            geometry={geometry.data}
            label={label}
            reading={reading}
            minimumTargetPixels={24}
            {...(chosen ? { chosen } : {})}
            onActivate={(code) => onChoose(code === chosen ? undefined : code)}
            missingClass="fill-background stroke-muted-foreground [stroke-dasharray:2_1]"
            countyAt={(code) => {
              const cell = cells.get(code)
              return { name: cell?.label ?? t`${countyName(code)}: nu e în date`, readingName: countyName(code), fillClass: cell?.className, labelClass: cell?.labelClass }
            }}
            renderReading={(code) => <p className="text-sm font-medium leading-snug text-foreground">{cells.get(code)?.label ?? t`${countyName(code)}: nu e în date`}</p>}
          />
          <select aria-label={t`Alege un județ`} value={chosen ?? ''} onChange={(event) => onChoose(event.target.value || undefined)} className="mt-3 h-11 max-w-full rounded-md border bg-background px-2 text-base sm:text-sm">
            <option value="">{t`Toată țara`}</option>
            {countyCodes(geometry.data).map((code) => (
              <option key={code} value={code}>
                {countyName(code)}
              </option>
            ))}
          </select>
        </div>
      ) : (
        geometry.fallback
      )}
      {steps && alone ? (
        <ul className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
          <li className="font-medium">{t`„${alone.row.name}”, pe județe`}</li>
          {steps.legend.map((step) => (
            <li key={step.text} className="inline-flex items-center gap-1.5">
              <span className={cn('size-2.5 rounded-[2px]', step.swatch)} aria-hidden="true" />
              <span className="tabular-nums text-muted-foreground">{step.text}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <ul className={cn('mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-sm', steps && 'hidden')}>
        {[...led.values()]
          .sort((a, b) => b.counties - a.counties)
          .map(({ row, counties: total }) => (
            <li key={row.name} className="inline-flex items-center gap-1.5">
              <Swatch row={row} />
              <span className="text-foreground">{row.name}</span>
              <span className="text-muted-foreground">{plural(total, { one: '# județ', few: '# județe', other: '# de județe' })}</span>
            </li>
          ))}
      </ul>
      {children}
    </div>
  )
}
