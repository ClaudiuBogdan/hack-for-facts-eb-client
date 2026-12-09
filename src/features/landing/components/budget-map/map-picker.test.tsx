import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@/test/test-utils'
import type { MeasureId } from '../../lib/budget-map-measures'
import { MapPicker } from './map-picker'

// Under a mouse: the list, not the phone's bottom sheet.
vi.mock('@/hooks/use-media-query', () => ({ useMediaQuery: () => false }))

function Harness({ onChange }: { readonly onChange: (id: MeasureId) => void }) {
  const [value, setValue] = useState<MeasureId>('balance')
  return (
    <div>
      <button type="button">Elsewhere</button>
      <MapPicker
        value={value}
        onChange={(id) => {
          setValue(id)
          onChange(id)
        }}
      />
    </div>
  )
}

const trigger = () => screen.getByRole('combobox', { name: /Harta afișată/ })

describe('MapPicker under a mouse', () => {
  // Radix's Select is always modal: it locks <body> (pointer events, scroll, aria-hidden on the rest) on every open
  // and close, which restyles the whole page (INP, steady-input §2.3).
  it('opens its list without locking the page behind it', async () => {
    const user = userEvent.setup()
    render(<Harness onChange={vi.fn()} />)
    await user.click(trigger())
    expect(await screen.findByRole('listbox')).toBeInTheDocument()
    expect(document.body.style.pointerEvents).not.toBe('none')
    expect(document.body).not.toHaveAttribute('data-scroll-locked')
    expect(screen.getByRole('button', { name: 'Elsewhere' }).closest('[aria-hidden="true"]')).toBeNull()
  })

  // Radix's viewport scrolled on the vertical axis only (overflow: hidden auto); a row wider than the list never
  // brings a horizontal scrollbar.
  it('scrolls its list on the vertical axis only', async () => {
    const user = userEvent.setup()
    render(<Harness onChange={vi.fn()} />)
    await user.click(trigger())
    const scroller = (await screen.findByRole('option', { name: 'Sold bugetar' })).closest('.overflow-y-auto')
    expect(scroller).not.toBeNull()
    expect(scroller).toHaveClass('overflow-x-hidden')
  })

  it('names each map by its title alone, and marks the shown one', async () => {
    const user = userEvent.setup()
    render(<Harness onChange={vi.fn()} />)
    await user.click(trigger())
    const options = await screen.findAllByRole('option')
    expect(options.map((option) => option.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false'])
    expect(screen.getByRole('option', { name: 'Sold bugetar' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Venituri totale' })).toBeInTheDocument()
  })

  it('chooses a map with a click', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    await user.click(trigger())
    await user.click(await screen.findByRole('option', { name: 'Venituri totale' }))
    expect(onChange).toHaveBeenCalledWith('income')
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(trigger()).toHaveAccessibleName(/Venituri totale/)
  })

  it('works from the keyboard, and Escape closes it back onto the trigger', async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<Harness onChange={onChange} />)
    trigger().focus()
    await user.keyboard('{Enter}')
    expect(await screen.findByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(trigger()).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(await screen.findByRole('listbox')).toBeInTheDocument()
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledWith('income')
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
    expect(trigger()).toHaveFocus()
  })

  it('closes on a click outside it', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    render(<Harness onChange={vi.fn()} />)
    await user.click(trigger())
    expect(await screen.findByRole('listbox')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Elsewhere' }))
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull())
  })
})
