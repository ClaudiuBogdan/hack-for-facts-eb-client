import { useMemo, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react'
import { ChoiceSelect } from '@/components/ui/choice-select'
import { cn } from '@/lib/utils'
import type { ReportGroupRow } from '../model/input'
import { sortGroupRows, type GroupSort, type GroupSortKey } from '../model/report-model'
import { formatCount, formatValue } from '../stats/format'
import { GroupStrip, GroupStripAxis, type GroupStripContext } from './group-strip'
import { axisCaption, type PlaceName } from './report-layout'
import { MapLink, ReportSection } from './report-parts'

/**
 * „Grupuri”: one row per group of the map's active set, with the group's value, how many members have data, and its
 * members as dots on one shared axis. The values and counts are the host's own (`aggregateGroupMembers`, the server's
 * per-inhabitant group values), never recomputed here.
 *
 * One markup, two layouts (container queries): from 46 rem a table with sortable column heads; below, each group is a
 * small block (name and value, the count, the strip under them) and the order is chosen in a picker.
 */

// The wide row's columns need 46 rem (their least widths and gaps); narrower, a row stacks.
const ROW = 'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 @min-[46rem]:grid-cols-[minmax(9rem,1.1fr)_8.5rem_11rem_minmax(11rem,1.6fr)_2.25rem] @min-[46rem]:gap-x-4'

function ValueCell({ row, unit }: Readonly<{ row: ReportGroupRow; unit: string | undefined }>) {
  if (row.status === 'not_additive') {
    return (
      <span className="text-sm text-muted-foreground" title={t`Percentages, rates and per-inhabitant values do not add up across members.`}>
        {t`cannot be summed`}
      </span>
    )
  }
  if (row.value === undefined) return <span className="text-sm text-muted-foreground">{t`no data`}</span>
  return <span className="font-medium tabular-nums whitespace-nowrap">{formatValue(row.value, unit)}</span>
}

function membersText(row: ReportGroupRow): string | undefined {
  if (row.membersWithValue === undefined || row.memberCount === undefined) return undefined
  const withValue = row.membersWithValue
  const memberCount = row.memberCount
  const total = formatCount(memberCount)
  const withData = formatCount(withValue)
  // The noun follows all the members, the verb those with data: „1 din 3 membri are date”.
  const members = plural(memberCount, { one: `${total} member`, other: `${total} members` })
  return plural(withValue, { one: `${withData} of ${members} has data`, other: `${withData} of ${members} have data` })
}

export interface GroupsSectionProps {
  /** The active group set's name. */
  readonly workspaceLabel: string
  readonly rows: readonly ReportGroupRow[]
  /** The unit of the groups' own values. */
  readonly unit: string | undefined
  /** The unit of the members' values: their own series' (a grouped series' source). */
  readonly memberUnit: string | undefined
  /** The value column's name: „Total”, „Pe locuitor”, „Primul membru” or „Valoare”, by what the value is. */
  readonly valueLabel: string
  /** Whether a group with members missing gets the partial mark: not when its value is one member's own. */
  readonly showPartial?: boolean
  /** Absent when the groups' members have no per-UAT values to draw (a calculation over groups). */
  readonly strip: GroupStripContext | undefined
  /** What the strip's dots are: „Cheltuieli, pe UAT”. */
  readonly stripLabel: string
  readonly nameOf: (key: string) => PlaceName
  /** Absent: the host cannot show the groups on its map, so no group gets a link to it. */
  readonly onShowGroup?: (groupId: string) => void
  /** Absent: the host cannot show the members on its map. */
  readonly onShowPlace?: (key: string) => void
}

export function GroupsSection({ workspaceLabel, rows, unit, memberUnit, valueLabel, showPartial = true, strip, stripLabel, nameOf, onShowGroup, onShowPlace }: Readonly<GroupsSectionProps>) {
  const [sort, setSort] = useState<GroupSort>({ key: 'value', descending: true })
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set())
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
  const toggle = (id: string) =>
    setOpen((previous) => {
      const next = new Set(previous)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <ReportSection id="groups" title={t`Groups`} lead={t`${workspaceLabel}: each group and its members, on the same scale.`}>
      {/* Below 46 rem the columns are gone, so the order is chosen here. */}
      <div className="mb-2 flex items-center gap-2 @min-[46rem]:hidden">
        <span className="text-xs text-muted-foreground">{t`Order`}</span>
        <ChoiceSelect
          value={sortChoice}
          label={t`Order of the groups`}
          onChange={(value) => {
            const [key, direction] = value.split(':')
            setSort({ key: key as GroupSortKey, descending: direction === 'desc' })
          }}
          groups={[
            {
              options: [
                { value: 'value:desc', label: t`${valueLabel}, largest first` },
                { value: 'value:asc', label: t`${valueLabel}, smallest first` },
                { value: 'label:asc', label: t`Name, A–Z` },
                { value: 'members:desc', label: t`Members with data, most first` },
              ],
            },
          ]}
          triggerClassName="h-9 w-auto min-w-0 flex-1 gap-2 rounded-none border-foreground/25 shadow-none"
        />
      </div>

      <div role="table" aria-label={t`The map's groups`} className="border-b">
        {/* Below 46 rem the heads are not drawn (the order is the picker above), but a screen reader still has them. */}
        <div role="row" className={cn(ROW, 'sr-only border-b @min-[46rem]:not-sr-only')}>
          {head('label', t`Group`)}
          {head('value', valueLabel, 'justify-self-end')}
          {head('members', t`Members with data`)}
          <div role="columnheader" className="text-xs text-muted-foreground">
            {strip ? stripLabel : null}
          </div>
          <div role="columnheader" />
        </div>

        {sorted.map((row) => {
          const isOpen = open.has(row.id)
          const members = membersText(row)
          // A „first member” value is one member's: missing others do not change it, a missing first member does.
          const standIn = !showPartial && row.firstMemberMissing === true && row.value !== undefined
          const partial = showPartial ? row.status === 'partial' : standIn
          const standInText = t`The first member has no value: another member’s value stands in.`
          return (
            <div key={row.id} role="rowgroup" className="border-t first:border-t-0 @min-[46rem]:first:border-t">
              <div role="row" className={cn(ROW, 'py-2.5 @min-[46rem]:py-1.5')}>
                <div role="cell" className="min-w-0">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => toggle(row.id)}
                    className="group -ml-1 inline-flex min-h-9 max-w-full items-center gap-1 rounded-sm pr-1 text-left text-sm font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <ChevronRight className={cn('size-4 shrink-0 text-muted-foreground transition-transform', isOpen && 'rotate-90')} aria-hidden="true" />
                    <span className="min-w-0 break-words group-hover:underline">{row.label}</span>
                  </button>
                </div>
                <div role="cell" className="justify-self-end text-sm">
                  <ValueCell row={row} unit={unit} />
                </div>
                <div role="cell" className="col-span-2 flex items-center gap-1.5 pl-4 text-xs text-muted-foreground tabular-nums @min-[46rem]:col-span-1 @min-[46rem]:pl-0 @min-[46rem]:text-sm">
                  {partial ? <span className="size-1.5 shrink-0 rounded-full bg-status-partial-fg" aria-hidden="true" title={standIn ? standInText : undefined} /> : null}
                  {standIn ? <span className="sr-only">{standInText}</span> : null}
                  {members ?? <span aria-hidden="true">–</span>}
                </div>
                <div role="cell" className="col-span-2 mt-1 min-w-0 @min-[46rem]:col-span-1 @min-[46rem]:mt-0">
                  {strip ? <GroupStrip row={row} context={strip} nameOf={nameOf} /> : null}
                </div>
                <div role="cell" className="col-start-2 row-start-1 hidden justify-self-end @min-[46rem]:col-start-auto @min-[46rem]:row-start-auto @min-[46rem]:block">
                  {onShowGroup ? <MapLink name={row.label} onClick={() => onShowGroup(row.id)} /> : null}
                </div>
              </div>
              {isOpen ? (
                <div role="row">
                  <div role="cell">
                    <ul className="mb-3 ml-4 border-l pl-3 @min-[46rem]:ml-5">
                      {row.members.map((member) => {
                        const place = nameOf(member.key)
                        return (
                          <li key={member.key} className="flex items-center gap-3 text-sm">
                            <span className="min-w-0 flex-1 truncate">
                              {place.name}
                              {place.context ? <span className="text-muted-foreground">{`, ${place.context}`}</span> : null}
                            </span>
                            <span className={cn('tabular-nums whitespace-nowrap', member.value === undefined && 'text-muted-foreground')}>
                              {member.value === undefined ? t`no data` : formatValue(member.value, memberUnit)}
                            </span>
                            {onShowPlace ? <MapLink name={place.name} onClick={() => onShowPlace(member.key)} /> : null}
                          </li>
                        )
                      })}
                      {/* Below 46 rem the row has no room for its own link to the map. */}
                      {onShowGroup ? (
                        <li className="@min-[46rem]:hidden">
                          <button
                            type="button"
                            onClick={() => onShowGroup(row.id)}
                            className="inline-flex h-9 items-center text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {t`Show the group on the map`}
                          </button>
                        </li>
                      ) : null}
                    </ul>
                  </div>
                </div>
              ) : null}
            </div>
          )
        })}

        {strip ? (
          <div className={cn(ROW, 'border-t pt-1 pb-2')} aria-hidden="true">
            <div className="col-span-2 text-xs text-muted-foreground @min-[46rem]:col-span-3 @min-[46rem]:justify-self-end @min-[46rem]:text-right">
              {/* Named here below 46 rem, where the column head is hidden. */}
              <span className="@min-[46rem]:hidden">{stripCaption ? `${stripLabel} · ` : stripLabel}</span>
              <span>{stripCaption}</span>
            </div>
            <div className="col-span-2 min-w-0 @min-[46rem]:col-span-1">
              <GroupStripAxis context={strip} />
            </div>
          </div>
        ) : null}
      </div>
      {strip ? <p className="mt-2 text-xs text-muted-foreground">{t`A dot is one member of the group. The grey band: the middle half of all UATs, with their median.`}</p> : null}
    </ReportSection>
  )
}
