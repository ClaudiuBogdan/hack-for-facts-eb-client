import { useId, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowDown, ArrowRight, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { domains, institutions, type Base, type BudgetLine } from './api/proposal'
import { left, right, COLOR, OTHER, ribbons, HEIGHT, viewBox, share, type Row } from './flow-layout'
import { label } from './names'
import { amount, billion, inBillions, percent, comparisonLabel } from './numbers'
import { lineLink, listLink, route, useBase } from './navigation'
import { AxisChooser, Delta, frame } from './shared'

type Band = (typeof ribbons)[number]
type Focus = Row | Band | undefined

function rowName(row: Row) {
  const count = row.lines.length
  if (count === 1) return label(row.lines[0])
  return row.lines[0].kind === 'domain' ? t`Alte ${count} domenii` : t`Alte ${count} de instituții`
}

function isOn(band: Band, focus: Focus) {
  return !focus || band === focus || band.source === focus || band.target === focus
}

// A highlighted link is the intersection, not the institution's whole budget.
// A direct band selection has one intersection for each of its two endpoints.
function allocation(row: Row, focus: Focus) {
  if (!focus || focus === row) return undefined
  return ribbons.find((band) => isOn(band, focus) && (row === band.source || row === band.target))
}

function color(row: Row) {
  return row.lines.length === 1 ? COLOR[row.lines[0].code] : OTHER
}

function Labels({
  rows,
  base,
  focus,
  onFocus,
}: {
  readonly rows: readonly Row[]
  readonly base: Base
  readonly focus: Focus
  readonly onFocus: (value: Focus) => void
}) {
  const isLeft = rows === left
  return (
    <div className="relative">
      {rows.map((row) => {
        const grouped = row.lines.length > 1
        const emphasis = focus === row || (focus && 'source' in focus && (focus.source === row || focus.target === row))
        const marker = (
          <span
            className="absolute inset-y-0 w-1 rounded-full"
            aria-hidden="true"
            style={{
              height: row.height,
              top: (44 - row.height) / 2,
              ...(isLeft ? { right: 0, background: color(row) } : { left: 0, background: 'currentColor' }),
            }}
          />
        )
        const band = allocation(row, focus)
        const dimmed = focus && !emphasis && !band
        const number = (
          <span className="flex min-w-[4rem] shrink-0 flex-col items-end text-[1rem] font-semibold leading-5 tabular-nums tracking-[-0.015em]">
            {band ? (
              <>
                <span>{inBillions(band.amount)}</span>
                <span className="whitespace-nowrap text-xs font-medium leading-4 text-foreground/75">
                  <Trans context="part of an allocation">din {billion(row.amount)}</Trans>
                </span>
              </>
            ) : (
              <>
                {billion(row.amount)}
                {!grouped && !dimmed && (
                  <span className="text-xs leading-4">
                    <Delta line={row.lines[0]} base={base} />
                  </span>
                )}
              </>
            )}
          </span>
        )
        return (
          <Link
            key={row.key}
            {...(grouped ? listLink(!isLeft) : lineLink(row.key))}
            onMouseEnter={() => onFocus(row)}
            onFocus={() => onFocus(row)}
            onBlur={() => onFocus(undefined)}
            className={cn(
              'absolute flex h-11 w-full -translate-y-1/2 items-center justify-between gap-2 rounded-md text-[13px] leading-[1.13] font-medium tracking-[-0.005em] focus-visible:outline-2 focus-visible:outline-primary motion-safe:transition-colors xl:text-[14px]',
              isLeft ? 'pl-2 pr-4' : 'pl-4 pr-2',
              grouped && 'text-primary',
              emphasis ? 'bg-primary/[0.075]' : dimmed && 'text-foreground/55',
            )}
            style={{ top: row.y + row.height / 2 }}
          >
            {marker}
            <span className={cn('text-pretty', emphasis && 'underline decoration-current/40 underline-offset-2')}>
              {rowName(row)}
              {grouped && <ArrowDown className="ml-1 inline size-3" aria-hidden="true" />}
            </span>
            {number}
          </Link>
        )
      })}
    </div>
  )
}

function Loom({ base }: { readonly base: Base }) {
  const id = useId().replace(/:/g, '')
  const [focus, setFocus] = useState<Focus>()
  const navigate = route.useNavigate()
  const guide =
    focus &&
    ('source' in focus ? (
      <>
        {rowName(focus.source)} <ArrowRight className="size-4 shrink-0" aria-hidden="true" /> {rowName(focus.target)}{' '}
        <strong>· {amount(focus.amount)}</strong>
      </>
    ) : (
      <>
        {rowName(focus)} <strong>{amount(focus.amount)}</strong> · {percent(share(focus.amount), false)} {t`din bugetul de stat`}
      </>
    ))
  return (
    <div className="hidden @min-[1000px]:block">
      <div className="grid grid-cols-[26%_1fr_26%] items-center gap-y-1 pb-3 pt-1">
        <h2 className="pl-2 text-[18px] font-semibold tracking-tight">{t`Pentru ce sunt banii`}</h2>
        <div className="flex min-h-11 items-center justify-center gap-2 text-balance px-2 text-center text-sm text-foreground/80">
          {guide ?? (
            <>
              <span>{t`Aceeași sumă, împărțită în două feluri`}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </>
          )}
        </div>
        <h2 className="pl-4 text-[18px] font-semibold tracking-tight">{t`Cine îi administrează`}</h2>
      </div>
      <div className="grid grid-cols-[26%_1fr_26%]" onMouseLeave={() => setFocus(undefined)}>
        <Labels rows={left} focus={focus} onFocus={setFocus} base={base} />
        <svg className="w-full overflow-visible" style={{ height: HEIGHT }} viewBox={viewBox} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            {left.map((row) => (
              <linearGradient key={row.key} id={id + row.key}>
                <stop stopColor={color(row)} stopOpacity=".93" />
                <stop offset=".54" stopColor={color(row)} stopOpacity=".66" />
                <stop offset="1" stopColor={color(row)} stopOpacity=".86" />
              </linearGradient>
            ))}
          </defs>
          {ribbons.map((band) => (
            <path
              key={band.source.key + band.target.key}
              d={band.path}
              fill={`url(#${id}${band.source.key})`}
              fillOpacity={focus ? (isOn(band, focus) ? 1 : 0.065) : 0.94}
              onMouseEnter={() => setFocus(band)}
              onMouseLeave={() => setFocus(undefined)}
              onClick={() => void navigate(band.source.lines.length > 1 ? listLink(false) : lineLink(band.source.key))}
              className="cursor-pointer motion-safe:transition-[fill-opacity] motion-safe:duration-150"
            >
              <title>{`${rowName(band.source)} → ${rowName(band.target)} · ${amount(band.amount)}`}</title>
            </path>
          ))}
          {focus &&
            ribbons.map((band) =>
              band.trace && isOn(band, focus) ? (
                <path
                  key={band.source.key + band.target.key}
                  d={band.trace}
                  pointerEvents="none"
                  stroke={color(band.source)}
                  strokeWidth={1.5}
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              ) : null,
            )}
        </svg>
        <Labels rows={right} focus={focus} onFocus={setFocus} base={base} />
      </div>
      <div className="mt-4 flex justify-between gap-4 px-2 text-sm font-medium text-primary">
        <Link {...listLink(false)} className="inline-flex items-center gap-1.5 hover:underline">
          <Trans>Toate cele {domains.length} de domenii</Trans>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
        <Link {...listLink(true)} className="inline-flex items-center gap-1.5 hover:underline">
          <Trans>Toate cele {institutions.length} de instituții</Trans>
          <ArrowRight aria-hidden="true" className="size-4" />
        </Link>
      </div>
    </div>
  )
}

function MobileRow({ line, base, max }: { readonly line: BudgetLine; readonly base: Base; readonly max: number }) {
  return (
    <Link {...lineLink(line.id)} className="block border-b py-3 leading-5 last:border-0 hover:bg-muted/40">
      <div className="flex items-center justify-between gap-2 font-semibold tracking-tight">
        <span className="text-pretty">{label(line)}</span>
        <span className="flex shrink-0 items-center gap-0.5 tabular-nums">
          {billion(line.valuesRon.draft27)}
          <ChevronRight className="size-4 text-foreground/55" aria-hidden="true" />
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3 text-[13px]">
        <span className="h-1.5 flex-1 overflow-hidden rounded-sm bg-muted" aria-hidden="true">
          <span
            className="block h-full rounded-sm bg-slate-500 dark:bg-slate-400"
            style={{ width: `${(line.valuesRon.draft27 / max) * 100}%` }}
          />
        </span>
        <span className="min-w-[4.5rem] text-right">
          <Delta line={line} base={base} />
        </span>
      </div>
    </Link>
  )
}

function Ranking({ base }: { readonly base: Base }) {
  const byInstitution = route.useSearch().lista === 'institutii'
  const lines = byInstitution ? institutions : domains
  return (
    <div className="@min-[1000px]:hidden">
      <h2 className="sr-only">{byInstitution ? t`Cine administrează banii?` : t`Pentru ce sunt banii?`}</h2>
      <div className="flex items-center justify-between gap-2 border-b">
        <AxisChooser kind={byInstitution ? 'institution' : 'domain'} hash="flux" />
      </div>
      <p className="pt-3 text-[13px] leading-5 text-foreground/75">
        <Trans>Același buget în ambele liste. Primele 10 sume în mld. lei și schimbarea față de {comparisonLabel(base)}.</Trans>
      </p>
      {lines.slice(0, 10).map((line) => (
        <MobileRow key={line.id} line={line} base={base} max={lines[0].valuesRon.draft27} />
      ))}
      <Link {...listLink(byInstitution)} className="mt-2 inline-flex items-center gap-1.5 py-3 text-sm font-semibold text-primary">
        {byInstitution ? (
          <Trans>Toate cele {institutions.length} de instituții</Trans>
        ) : (
          <Trans>Toate cele {domains.length} de domenii</Trans>
        )}
        <ArrowRight aria-hidden="true" className="size-4" />
      </Link>
    </div>
  )
}

export function Flow() {
  const base = useBase()
  return (
    <section id="flux" className={cn(frame, '@container scroll-mt-14 pb-10 pt-1')}>
      <p className="hidden text-pretty pl-2 pt-3 text-[13px] leading-5 text-foreground/75 @min-[1000px]:block">
        <Trans>Sume în miliarde de lei. Procentele arată schimbarea față de {comparisonLabel(base)}. Alege un nume pentru detalii.</Trans>
      </p>
      <Loom base={base} />
      <Ranking base={base} />
      <p className="mt-5 max-w-[55rem] text-pretty text-sm leading-6 text-foreground/75 @min-[1000px]:ml-2">
        <Link
          {...lineLink('d51')}
          className="font-semibold text-primary underline decoration-primary/30 underline-offset-4 hover:decoration-primary"
        >
          {t`Ce intră la „Autorități și acțiuni externe”?`}
        </Link>{' '}
        {t`Acest capitol include contribuția la bugetul UE și cofinanțarea fondurilor europene.`}
      </p>
    </section>
  )
}
