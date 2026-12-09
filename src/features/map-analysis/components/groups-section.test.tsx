import { describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import type { ReportGroupRow } from '../model/input'
import { axisFor, axisOver } from '../stats/scale'
import type { GroupStripContext } from './group-strip'
import { GroupsSection } from './groups-section'

const ROWS: ReportGroupRow[] = [
  {
    id: 'metro',
    label: 'Zona metropolitană',
    value: 1200,
    status: 'partial',
    membersWithValue: 2,
    memberCount: 3,
    members: [
      { key: '1001', value: 1000 },
      { key: '1002', value: 200 },
      { key: '1003', value: undefined },
    ],
  },
  { id: 'rates', label: 'Zona ratelor', value: undefined, status: 'not_additive', membersWithValue: 1, memberCount: 1, members: [{ key: '1004', value: 50 }] },
]

function renderGroups(rows: readonly ReportGroupRow[] = ROWS, strip: GroupStripContext = { axis: axisFor('linear', 0, 1000, 4), unit: 'RON', q1: 100, median: 200, q3: 500, zeroLane: false }) {
  const onShowGroup = vi.fn()
  const onShowPlace = vi.fn()
  render(
    <GroupsSection
      workspaceLabel="Zone"
      rows={rows}
      unit="RON"
      memberUnit="RON"
      valueLabel="Total"
      strip={strip}
      stripLabel="Cheltuieli, per UAT"
      nameOf={(key) => ({ name: `Localitatea ${key}`, context: 'Cluj' })}
      onShowGroup={onShowGroup}
      onShowPlace={onShowPlace}
    />,
  )
  return { onShowGroup, onShowPlace, user: userEvent.setup() }
}

describe('GroupsSection', () => {
  it('gives each group its value, never a sum of what does not add up, and how many members have data', () => {
    renderGroups()
    const table = screen.getByRole('table', { name: "The map's groups" })
    const [metro, rates] = within(table).getAllByRole('rowgroup')
    expect(metro).toHaveTextContent('2 of 3 members have data')
    expect(rates).toHaveTextContent('cannot be summed')
    expect(rates).toHaveTextContent('1 of 1 member has data')
    expect(screen.getByText('Zone: each group and its members, on the same scale.')).toBeInTheDocument()
  })

  it('opens a group to its members, each with a link to the map', async () => {
    const { user, onShowGroup, onShowPlace } = renderGroups()
    await user.click(screen.getByRole('button', { name: 'Zona metropolitană' }))
    const members = screen.getByRole('list')
    expect(within(members).getAllByRole('listitem')).toHaveLength(3 + 1)
    expect(within(members).getByText('no data')).toBeInTheDocument()
    await user.click(within(members).getByRole('button', { name: 'Show on the map: Localitatea 1002' }))
    expect(onShowPlace).toHaveBeenCalledWith('1002')
    await user.click(within(members).getByRole('button', { name: 'Show the group on the map' }))
    expect(onShowGroup).toHaveBeenCalledWith('metro')
  })

  it('sorts by a column head, the rows without a value last', async () => {
    const { user } = renderGroups()
    const table = screen.getByRole('table', { name: "The map's groups" })
    await user.click(within(table).getByRole('button', { name: 'Group' }))
    expect(within(table).getAllByRole('rowgroup').map((row) => row.querySelector('button')?.textContent)).toEqual(['Zona metropolitană', 'Zona ratelor'])
    await user.click(within(table).getByRole('button', { name: 'Total' }))
    expect(within(table).getAllByRole('columnheader')[1]).toHaveAttribute('aria-sort', 'descending')
    expect(within(table).getAllByRole('rowgroup')[0]).toHaveTextContent('Zona metropolitană')
  })

  it('agrees the verb with the members that have data', () => {
    renderGroups([{ ...ROWS[0]!, membersWithValue: 1, memberCount: 3 }])
    expect(screen.getByRole('table', { name: "The map's groups" })).toHaveTextContent('1 of 3 members has data')
  })

  it('is a table of rows only, the opened members in a row of their own, with its heads kept for a phone', async () => {
    const { user } = renderGroups()
    await user.click(screen.getByRole('button', { name: 'Zona metropolitană' }))
    const table = screen.getByRole('table', { name: "The map's groups" })
    for (const group of within(table).getAllByRole('rowgroup')) {
      for (const child of group.children) expect(child).toHaveAttribute('role', 'row')
    }
    const head = within(table).getAllByRole('columnheader')[0]!.closest('[role="row"]')!
    expect(head).not.toHaveClass('hidden')
  })

  it('draws a member of 0 or less in its own lane left of a logarithmic axis, never drops it', () => {
    const rows: ReportGroupRow[] = [{ ...ROWS[0]!, members: [{ key: '1001', value: 1000 }, { key: '1002', value: 200 }, { key: '1003', value: 0 }] }]
    const { container } = (() => {
      renderGroups(rows, { axis: axisFor('log', 10, 1000, 4), unit: 'RON', q1: 100, median: 200, q3: 500, zeroLane: true })
      return { container: document.body }
    })()
    const strip = container.querySelector('[data-group-strip]')!
    // Three members, three dots (the hit targets are apart).
    expect(strip.querySelectorAll('circle:not([data-hit])')).toHaveLength(3)
    for (const dot of strip.querySelectorAll('circle:not([data-hit])')) expect(Number.isFinite(Number(dot.getAttribute('cx')))).toBe(true)
    expect(screen.getByText('≤ 0')).toBeInTheDocument()
  })

  it('starts the axis’ first label at the axis beside the „≤ 0” lane, clear of the lane’s label', () => {
    const rows: ReportGroupRow[] = [{ ...ROWS[0]!, members: [{ key: '1001', value: 1000 }, { key: '1002', value: 0 }] }]
    renderGroups(rows, { axis: axisOver('log', 10, 1000, 4), unit: 'RON', q1: 100, median: 200, q3: 500, zeroLane: true })
    const labels = [...screen.getByText('≤ 0').closest('svg')!.querySelectorAll('text')].filter((label) => label.textContent !== '≤ 0')
    const [first, ...rest] = labels.sort((a, b) => Number(a.getAttribute('x')) - Number(b.getAttribute('x')))
    expect(first).toHaveTextContent('10')
    expect(first).toHaveAttribute('text-anchor', 'start')
    for (const label of rest) expect(label).toHaveAttribute('text-anchor', 'middle')
  })

  it('draws a middle half and a median of 0 in the „≤ 0” lane, where those members are', () => {
    const rows: ReportGroupRow[] = [{ ...ROWS[0]!, members: [{ key: '1001', value: 1000 }, { key: '1002', value: 0 }, { key: '1003', value: 0 }] }]
    renderGroups(rows, { axis: axisFor('log', 10, 1000, 4), unit: 'RON', q1: 0, median: 0, q3: 500, zeroLane: true })
    const strip = document.querySelector('[data-group-strip] svg')!
    const zeroDot = [...strip.querySelectorAll('circle:not([data-hit])')].find((dot) => Number(dot.getAttribute('cx')) < 30)!
    // The band starts at the lane's left edge; the median tick stands at the lane's centre, on the zero members.
    expect(Number(strip.querySelector('rect')!.getAttribute('x'))).toBeLessThan(Number(zeroDot.getAttribute('cx')))
    const median = strip.querySelector('line.stroke-foreground\\/45')!
    expect(median.getAttribute('x1')).toBe(zeroDot.getAttribute('cx'))
  })
  it('leaves every member’s dot untouched while the pointer moves over them: only the ring and the tooltip follow it (Astra r1 12)', () => {
    const members = Array.from({ length: 40 }, (_, index) => ({ key: String(2001 + index), value: 10 + index * 20 }))
    renderGroups([{ ...ROWS[0]!, members, membersWithValue: 40, memberCount: 40 }])
    const svg = document.querySelector('[data-group-strip] svg')!
    const dots = () => [...svg.querySelectorAll('circle:not([data-hit]):not([data-hover-ring])')]
    const before = dots()
    expect(before).toHaveLength(40)
    const marks = new Set<Node>(before)
    const changes = new MutationObserver(() => {})
    changes.observe(svg, { attributes: true, subtree: true, childList: true })
    const hits = [...svg.querySelectorAll('circle[data-hit]')]
    fireEvent.pointerEnter(hits[3]!)
    fireEvent.pointerLeave(hits[3]!)
    fireEvent.pointerEnter(hits[17]!)
    const touched = changes.takeRecords().filter((record) => marks.has(record.target) || [...record.removedNodes].some((node) => marks.has(node)))
    changes.disconnect()
    expect(touched).toEqual([])
    expect(dots()).toEqual(before)
    // The hovered member gets its ring on top, and its tooltip.
    const ring = svg.querySelector('circle[data-hover-ring]')!
    expect(ring.getAttribute('cx')).toBe(hits[17]!.getAttribute('cx'))
    expect(screen.getByText('Localitatea 2018, Cluj')).toBeInTheDocument()
  })
})
