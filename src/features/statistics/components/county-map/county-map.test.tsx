import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@/test/test-utils'
import type { StatisticsHubCountyLayer } from '@/schemas/statistics'
import { CountyMap } from './county-map'

vi.mock('../../lib/format', async (original) => ({ ...(await original<typeof import('../../lib/format')>()), activeNumberLocale: () => 'ro-RO' }))
vi.mock('../../hooks/use-county-shapes', () => ({
  useCountyShapes: () => ({
    data: {
      height: 454,
      counties: ['Cluj', 'Alba', 'Ilfov'].map((name, i) => ({
        name,
        code: ['CJ', 'AB', 'IF'][i],
        d: `M${i * 40} 0h30v30z`,
        label: [i * 40 + 10, 10],
        room: 20,
      })),
    },
  }),
}))

const layer: StatisticsHubCountyLayer = {
  code: 'TEST',
  period: '2025',
  unit: 'years',
  unitLabel: 'Ani',
  national: 70,
  missingCounties: ['IF'],
  values: [
    { code: 'CJ', name: 'Cluj', value: 73 },
    { code: 'AB', name: 'Alba', value: 0 },
  ],
}

function Picker({ values = layer.values }: { readonly values?: StatisticsHubCountyLayer['values'] }) {
  const [activeCode, onActiveChange] = useState<string>()
  const [selected, select] = useState(['CJ'])
  return (
    <>
      <output>{activeCode}</output>
      <CountyMap
        layer={{ ...layer, values }}
        legend="Indicator"
        activeCode={activeCode}
        onActiveChange={onActiveChange}
        selection={{
          colors: new Map(selected.map((code) => [code, code === 'CJ' ? 'red' : 'blue'])),
          canAdd: true,
          onToggle: (code) => select((prior) => (prior.includes(code) ? prior.filter((entry) => entry !== code) : [...prior, code])),
        }}
      />
    </>
  )
}

const tooltip = () => document.querySelector<HTMLElement>('[data-county-tooltip]')
const checkbox = (name: RegExp) => screen.getByRole('checkbox', { name })

function press(county: Element, pointerType: 'mouse' | 'touch', drag = false) {
  const start = { pointerType, pointerId: 1, clientX: 20, clientY: 20 }
  fireEvent.pointerDown(county, start)
  const end = { ...start, clientX: drag ? 40 : 20 }
  fireEvent.pointerMove(county, end)
  fireEvent.pointerUp(county, end)
  fireEvent.click(county, { detail: 1 })
}

describe('comparison county reading', () => {
  it('keeps the national figure on hover and focus and shares the county with the caller', () => {
    render(<Picker />)
    const national = screen.getByText('România · 2025').parentElement!
    fireEvent.pointerEnter(checkbox(/Cluj/), { pointerType: 'mouse' })
    expect(tooltip()).toHaveTextContent(/Cluj · locul 1 din 2.*73.*ani.*\+3 ani față de România.*în comparație/)
    expect(national).toHaveTextContent(/România · 2025.*70/)
    expect(screen.getByRole('status')).toHaveTextContent('CJ')
    const alba = checkbox(/Alba/)
    fireEvent.focus(alba)
    expect(tooltip()).toHaveTextContent(/Alba · locul 2 din 2.*0.*ani.*apasă ca să-l adaugi/)
    expect(alba).toHaveAccessibleDescription(/locul 2 din 2/)
    expect(national).toHaveTextContent(/România · 2025.*70/)
    expect(screen.getByRole('status')).toHaveTextContent('AB')
  })

  it('gives counties with equal values the same place', () => {
    render(<Picker values={[{ code: 'CJ', name: 'Cluj', value: 2.5 }, { code: 'AB', name: 'Alba', value: 2.5 }]} />)
    fireEvent.focus(checkbox(/Alba/))
    expect(tooltip()).toHaveTextContent(/Alba · locul 1 din 2/)
    fireEvent.focus(checkbox(/Cluj/))
    expect(tooltip()).toHaveTextContent(/Cluj · locul 1 din 2/)
  })

  it('keeps the pin while its button adds and removes a county', () => {
    render(<Picker />)
    const alba = checkbox(/Alba/)
    press(alba, 'touch')
    expect(alba).not.toBeChecked()
    expect(tooltip()).toHaveAttribute('data-county-tooltip', 'pinned')
    const add = within(tooltip()!).getByRole('button', { name: /adaug/i })
    add.focus()
    expect(add).toHaveFocus()
    fireEvent.click(add)
    expect(alba).toBeChecked()
    expect(document.querySelector('path[stroke="blue"]')).toBeInTheDocument()
    expect(document.querySelector('path[stroke="red"]')).toBeInTheDocument()
    fireEvent.click(within(tooltip()!).getByRole('button', { name: /Scoate/ }))
    expect(alba).not.toBeChecked()
    fireEvent.keyDown(add, { key: 'Escape' })
    expect(alba).toHaveFocus()
    expect(tooltip()).toBeNull()
  })

  it('also suppresses a drag on the pinned toggle button', () => {
    render(<Picker />)
    const alba = checkbox(/Alba/)
    press(alba, 'touch')
    press(within(tooltip()!).getByRole('button'), 'touch', true)
    expect(alba).not.toBeChecked()
  })

  it('reports only the newly pinned county when a tap switches the reading', () => {
    const onActiveChange = vi.fn()
    render(<CountyMap layer={layer} legend="Indicator" onActiveChange={onActiveChange} selection={{ colors: new Map(), canAdd: true, onToggle: vi.fn() }} />)
    const cluj = checkbox(/Cluj/)
    act(() => cluj.focus())
    press(cluj, 'touch')
    expect(tooltip()).toHaveAttribute('data-county-tooltip', 'pinned')
    onActiveChange.mockClear()
    const alba = checkbox(/Alba/)
    const touch = { pointerType: 'touch', pointerId: 1 }
    fireEvent.pointerDown(alba, touch)
    act(() => alba.focus())
    fireEvent.pointerUp(alba, touch)
    fireEvent.click(alba, { detail: 1 })
    expect(onActiveChange.mock.calls).toEqual([['AB']])
    expect(tooltip()).toHaveTextContent('Alba')
  })

  it('toggles directly with a mouse, Enter and Space after a touch reading', () => {
    render(<Picker />)
    const alba = checkbox(/Alba/)
    press(alba, 'touch')
    expect(alba).not.toBeChecked()
    fireEvent.keyDown(alba, { key: 'Enter' })
    expect(alba).toBeChecked()
    fireEvent.keyDown(alba, { key: ' ' })
    expect(alba).not.toBeChecked()
    press(alba, 'mouse')
    expect(alba).toBeChecked()
  })

  it('reflects a county activated or cleared by the caller', () => {
    const props = { layer, legend: 'Indicator', selection: { colors: new Map(), canAdd: true, onToggle: vi.fn() } }
    const { rerender } = render(<CountyMap {...props} activeCode="CJ" />)
    expect(tooltip()).toHaveTextContent('Cluj · locul 1 din 2')
    rerender(<CountyMap {...props} activeCode="AB" />)
    expect(tooltip()).toHaveTextContent('Alba · locul 2 din 2')
    rerender(<CountyMap {...props} activeCode={undefined} />)
    expect(tooltip()).toBeNull()
  })

  it('lets a full selection read an unselected county on all inputs', () => {
    const onToggle = vi.fn()
    render(<CountyMap layer={layer} legend="Indicator" selection={{ colors: new Map([['CJ', 'red']]), canAdd: false, onToggle }} />)
    const alba = checkbox(/Alba/)
    expect(alba).toHaveAttribute('aria-disabled', 'true')
    press(alba, 'mouse')
    expect(onToggle).not.toHaveBeenCalled()
    fireEvent.keyDown(alba, { key: 'Enter' })
    expect(onToggle).not.toHaveBeenCalled()
    fireEvent.keyDown(alba, { key: ' ' })
    expect(onToggle).not.toHaveBeenCalled()
    press(alba, 'touch')
    expect(onToggle).not.toHaveBeenCalled()
    expect(alba).not.toBeChecked()
    expect(tooltip()).toHaveTextContent(/Alba · locul 2 din 2/)
    expect(within(tooltip()!).getByRole('button', { name: 'comparația e plină' })).toBeDisabled()
  })

  it.each(['mouse', 'touch'] as const)('suppresses a %s drag before the generated click', (pointer) => {
    render(<Picker />)
    const cluj = checkbox(/Cluj/)
    press(cluj, pointer, true)
    expect(cluj).toBeChecked()
    expect(tooltip()).toBeNull()
  })

  it('hatches an absent county and reads its missing value on focus and tap', () => {
    render(<Picker />)
    const missing = screen.getByRole('img', { name: /Ilfov/ })
    expect(missing.querySelector('path')?.getAttribute('fill')).toMatch(/^url\(#/)
    fireEvent.focus(missing)
    expect(tooltip()).toHaveTextContent(/Ilfov.*Fără valoare pentru 2025/)
    press(missing, 'touch')
    expect(tooltip()).toHaveAttribute('data-county-tooltip', 'pinned')
    expect(within(tooltip()!).queryByRole('button')).toBeNull()
  })
})
