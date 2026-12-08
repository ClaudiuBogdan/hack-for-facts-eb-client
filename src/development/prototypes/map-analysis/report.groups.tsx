import { useMemo, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { cn } from '@/lib/utils'
import { formatTick, formatValue } from './report.format'
import { sortGroupRows, type GroupSort, type GroupSortKey, type ReportGroupRow } from './report.model'
import { ChartTip, MapLink, TipLines, axisCaption, useElementSize } from './report.parts'
import { axisPosition, type Axis } from './report.scale'
import type { PlaceName } from './report.strip'

/**
 * „Grupuri”: one row per group of the map's active set, with the group's value, how many members have data, and its
 * members as dots on one shared axis. Custom SVG: a few dots per row, each a real element with its own pointer target.
 *
 * One markup, two layouts (container queries): from 42 rem a table with sortable column heads; below, each group is a
 * small block (name and value, the count, the strip under them) and the order is chosen in a picker.
 */

const ROW = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 @2xl:grid-cols-[minmax(9rem,1.1fr)_8.5rem_11rem_minmax(11rem,1.6fr)_2.25rem] @2xl:gap-x-4'
const STRIP_HEIGHT = 30
const STRIP_PAD = 8

export interface GroupStripContext {
  /** The members' axis: the per-UAT series the groups are made from. */
  readonly axis: Axis
  readonly unit: string | undefined
  /** The middle half and the median of every UAT of that series, drawn behind each strip. */
  readonly q1: number
  readonly median: number
  readonly q3: number
}

function GroupStrip({ row, context, nameOf }: Readonly<{ row: ReportGroupRow; context: GroupStripContext; nameOf: (key: string) => PlaceName }>) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const [hovered, setHovered] = useState<string | null>(null)
  const width = size.width
  const plotWidth = Math.max(0, width - STRIP_PAD * 2)
  const xOf = (value: number) => STRIP_PAD + axisPosition(context.axis, value) * plotWidth
  const middle = STRIP_HEIGHT / 2
  const dots = row.members.flatMap((member) => (member.value === undefined || !Number.isFinite(xOf(member.value)) ? [] : [{ key: member.key, value: member.value, x: xOf(member.value) }]))
  const tip = dots.find((dot) => dot.key === hovered)
  const tipName = tip ? nameOf(tip.key) : undefined
  return (
    <div ref={ref} className="relative" style={{ height: STRIP_HEIGHT }}>
      {width > 0 ? (
        <svg width={width} height={STRIP_HEIGHT} className="block overflow-visible" aria-hidden="true">
          <rect x={xOf(context.q1)} y={middle - 8} width={Math.max(0, xOf(context.q3) - xOf(context.q1))} height={16} className="fill-foreground/[0.07]" />
          <line x1={STRIP_PAD} x2={width - STRIP_PAD} y1={middle} y2={middle} className="stroke-foreground/20" />
          <line x1={xOf(context.median)} x2={xOf(context.median)} y1={middle - 8} y2={middle + 8} className="stroke-foreground/45" />
          {/* The largest member is drawn last, on top; each dot wears a ring of the surface so neighbours stay apart. */}
          {[...dots].reverse().map((dot) => (
            <circle key={dot.key} cx={dot.x} cy={middle} r={hovered === dot.key ? 5.5 : 4.5} className={cn('fill-primary', hovered === dot.key ? 'stroke-foreground' : 'stroke-background')} strokeWidth={1.5} />
          ))}
          {dots.map((dot) => (
            <circle
              key={`hit-${dot.key}`}
              cx={dot.x}
              cy={middle}
              r={12}
              fill="transparent"
              onPointerEnter={() => setHovered(dot.key)}
              onPointerLeave={() => setHovered((previous) => (previous === dot.key ? null : previous))}
              onPointerDown={() => setHovered(dot.key)}
            />
          ))}
        </svg>
      ) : null}
      {tip && tipName ? (
        <ChartTip x={tip.x} y={middle - 6} boxWidth={width}>
          <TipLines value={formatValue(tip.value, context.unit)} name={tipName.context ? `${tipName.name}, ${tipName.context}` : tipName.name} />
        </ChartTip>
      ) : null}
    </div>
  )
}

function StripAxis({ context }: Readonly<{ context: GroupStripContext }>) {
  const [ref, size] = useElementSize<HTMLDivElement>()
  const width = size.width
  const plotWidth = Math.max(0, width - STRIP_PAD * 2)
  // Fewer ticks than the big charts: the strip column is narrow.
  const ticks = context.axis.ticks.length > 4 ? context.axis.ticks.filter((_, index) => index % 2 === 0) : context.axis.ticks
  return (
    <div ref={ref} style={{ height: 20 }}>
      {width > 0 ? (
        <svg width={width} height={20} className="block overflow-visible" aria-hidden="true">
          {ticks.map((tick) => {
            const x = STRIP_PAD + axisPosition(context.axis, tick) * plotWidth
            return (
              <g key={tick}>
                <line x1={x} x2={x} y1={0} y2={4} className="stroke-foreground/30" />
                <text x={x} y={15} textAnchor="middle" className="fill-muted-foreground text-[11px] tabular-nums">
                  {formatTick(tick)}
                </text>
              </g>
            )
          })}
        </svg>
      ) : null}
    </div>
  )
}

function valueCell(row: ReportGroupRow, unit: string | undefined) {
  if (row.status === 'not_additive') {
    return (
      <span className="text-sm text-muted-foreground" title={t`Procentele, ratele și valorile pe locuitor nu se adună între membri.`}>
        {t`nu se poate aduna`}
      </span>
    )
  }
  if (row.value === undefined) return <span className="text-sm text-muted-foreground">{t`fără date`}</span>
  return <span className="font-medium tabular-nums whitespace-nowrap">{formatValue(row.value, unit)}</span>
}

function membersText(row: ReportGroupRow): string | undefined {
  if (row.membersWithValue === undefined || row.memberCount === undefined) return undefined
  const withValue = row.membersWithValue
  return plural(row.memberCount, {
    one: `${withValue} din # membru are date`,
    few: `${withValue} din # membri au date`,
    other: `${withValue} din # de membri au date`,
  })
}

export interface GroupRowsProps {
  readonly rows: readonly ReportGroupRow[]
  /** The unit of the groups' own values. */
  readonly unit: string | undefined
  /** The value column's name: „Total”, or „Pe locuitor” for a per-inhabitant series. */
  readonly valueLabel: string
  /** Absent when the groups' members have no per-UAT values to draw (a calculation over groups). */
  readonly strip: GroupStripContext | undefined
  /** What the strip's dots are: „Cheltuieli pe UAT”. */
  readonly stripLabel: string
  readonly nameOf: (key: string) => PlaceName
  readonly onShowGroup: (groupId: string) => void
  readonly onShowPlace: (key: string) => void
}

export function GroupRows({ rows, unit, valueLabel, strip, stripLabel, nameOf, onShowGroup, onShowPlace }: Readonly<GroupRowsProps>) {
  const [sort, setSort] = useState<GroupSort>({ key: 'value', descending: true })
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set())
  const sorted = useMemo(() => sortGroupRows(rows, sort), [rows, sort])

  const sortBy = (key: GroupSortKey) => setSort((previous) => (previous.key === key ? { key, descending: !previous.descending } : { key, descending: key !== 'label' }))
  const head = (key: GroupSortKey, label: string, className?: string) => {
    const active = sort.key === key
    const Icon = sort.descending ? ArrowDown : ArrowUp
    return (
      <div role="columnheader" aria-sort={active ? (sort.descending ? 'descending' : 'ascending') : 'none'} className={className}>
        <button
          type="button"
          onClick={() => sortBy(key)}
          className={cn(
            'inline-flex h-8 items-center gap-1 text-xs hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring',
            active ? 'font-medium text-foreground' : 'text-muted-foreground',
          )}
        >
          {label}
          {active ? <Icon className="size-3.5" aria-hidden="true" /> : null}
        </button>
      </div>
    )
  }

  const sortChoice = `${sort.key}:${sort.descending ? 'desc' : 'asc'}`
  const stripCaption = strip ? axisCaption(strip.unit, strip.axis) : ''

  return (
    <div>
      {/* Below 42 rem the columns are gone, so the order is chosen here. */}
      <div className="mb-2 flex items-center gap-2 @2xl:hidden">
        <span className="text-xs text-muted-foreground">{t`Ordine`}</span>
        <ChoiceSelect
          value={sortChoice}
          label={t`Ordinea grupurilor`}
          onChange={(value) => {
            const [key, direction] = value.split(':')
            setSort({ key: key as GroupSortKey, descending: direction === 'desc' })
          }}
          groups={[
            {
              options: [
                { value: 'value:desc', label: t`${valueLabel}, de la cel mai mare` },
                { value: 'value:asc', label: t`${valueLabel}, de la cel mai mic` },
                { value: 'label:asc', label: t`Nume, A–Z` },
                { value: 'members:desc', label: t`Membri cu date, cei mai mulți întâi` },
              ],
            },
          ]}
          triggerClassName="h-9 w-auto min-w-0 flex-1 gap-2 rounded-none border-foreground/25 shadow-none"
        />
      </div>

      <div role="table" aria-label={t`Grupurile hărții`} className="border-b">
        <div role="row" className={cn(ROW, 'hidden border-b @2xl:grid')}>
          {head('label', t`Grup`)}
          {head('value', valueLabel, 'justify-self-end')}
          {head('members', t`Membri cu date`)}
          <div role="columnheader" className="text-xs text-muted-foreground">
            {strip ? stripLabel : null}
          </div>
          <div role="columnheader" />
        </div>

        {sorted.map((row) => {
          const isOpen = open.has(row.id)
          const members = membersText(row)
          const partial = row.status === 'partial'
          return (
            <div key={row.id} role="rowgroup" className="border-t first:border-t-0 @2xl:first:border-t">
              <div role="row" className={cn(ROW, 'py-2.5 @2xl:py-1.5')}>
                <div role="cell" className="min-w-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpen((previous) => {
                      const next = new Set(previous)
                      if (next.has(row.id)) next.delete(row.id)
                      else next.add(row.id)
                      return next
                    })}
                    className="group -ml-1 inline-flex min-h-9 max-w-full items-center gap-1 rounded-sm pr-1 text-left text-sm font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-90')} aria-hidden="true" />
                    <span className="min-w-0 break-words group-hover:underline">{row.label}</span>
                  </button>
                </div>
                <div role="cell" className="justify-self-end text-sm">
                  {valueCell(row, unit)}
                </div>
                <div role="cell" className="col-span-2 flex items-center gap-1.5 pl-4 text-xs text-muted-foreground tabular-nums @2xl:col-span-1 @2xl:pl-0 @2xl:text-sm">
                  {partial ? <span className="size-1.5 shrink-0 rounded-full bg-status-partial-fg" aria-hidden="true" /> : null}
                  {members ?? <span aria-hidden="true">–</span>}
                </div>
                <div role="cell" className="col-span-2 mt-1 min-w-0 @2xl:col-span-1 @2xl:mt-0">
                  {strip ? <GroupStrip row={row} context={strip} nameOf={nameOf} /> : null}
                </div>
                <div role="cell" className="col-start-2 row-start-1 hidden justify-self-end @2xl:col-start-auto @2xl:row-start-auto @2xl:block">
                  <MapLink name={row.label} onClick={() => onShowGroup(row.id)} />
                </div>
              </div>
              {isOpen ? (
                <ul className="mb-3 ml-4 border-l pl-3 @2xl:ml-5">
                  {row.members.map((member) => {
                    const place = nameOf(member.key)
                    return (
                      <li key={member.key} className="flex items-center gap-3 text-sm">
                        <span className="min-w-0 flex-1 truncate">
                          {place.name}
                          {place.context ? <span className="text-muted-foreground">{`, ${place.context}`}</span> : null}
                        </span>
                        <span className={cn('tabular-nums whitespace-nowrap', member.value === undefined && 'text-muted-foreground')}>
                          {member.value === undefined ? t`fără date` : formatValue(member.value, strip?.unit)}
                        </span>
                        <MapLink name={place.name} onClick={() => onShowPlace(member.key)} />
                      </li>
                    )
                  })}
                  {/* Below 42 rem the row has no room for its own link to the map. */}
                  <li className="@2xl:hidden">
                    <button
                      type="button"
                      onClick={() => onShowGroup(row.id)}
                      className="inline-flex h-9 items-center text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {t`Arată grupul pe hartă`}
                    </button>
                  </li>
                </ul>
              ) : null}
            </div>
          )
        })}

        {strip ? (
          <div className={cn(ROW, 'border-t pt-1 pb-2')} aria-hidden="true">
            <div className="col-span-2 text-xs text-muted-foreground @2xl:col-span-3 @2xl:justify-self-end @2xl:text-right">
              {/* Named here below 42 rem, where the column head is hidden. */}
              <span className="@2xl:hidden">{stripCaption ? `${stripLabel} · ` : stripLabel}</span>
              <span>{stripCaption}</span>
            </div>
            <div className="col-span-2 min-w-0 @2xl:col-span-1">
              <StripAxis context={strip} />
            </div>
          </div>
        ) : null}
      </div>
      {strip ? <p className="mt-2 text-xs text-muted-foreground">{t`Un punct este un membru al grupului. Banda gri: jumătatea din mijloc a tuturor UAT-urilor, cu mediana lor.`}</p> : null}
    </div>
  )
}
