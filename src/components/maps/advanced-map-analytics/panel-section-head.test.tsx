import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { EmptyLine, PanelSection } from './panel-section-head'

describe('PanelSection', () => {
  it('is one collapse button with the name and a count chip, hidden at 0, and the „+” beside it', () => {
    const onToggle = vi.fn()
    const { rerender } = render(
      <PanelSection id="series" title="Data series" count={2} collapsed={false} onToggle={onToggle} add={<button type="button">Add</button>}>
        <p>Body</p>
      </PanelSection>,
    )
    const head = screen.getByRole('button', { name: /^Data series/ })
    expect(head).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('panel-section-count')).toHaveTextContent('2')
    expect(screen.getByRole('heading', { level: 2, name: /^Data series/ })).toContainElement(head)
    expect(screen.getByRole('region', { name: /^Data series/ })).toContainElement(screen.getByRole('button', { name: 'Add' }))
    expect(screen.queryByText(/configured/)).toBeNull()

    fireEvent.click(head)
    expect(onToggle).toHaveBeenCalledTimes(1)

    rerender(
      <PanelSection id="series" title="Data series" count={0} collapsed onToggle={onToggle}>
        <p>Body</p>
      </PanelSection>,
    )
    expect(screen.getByRole('button', { name: /^Data series/ })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByTestId('panel-section-count')).toBeNull()
    expect(screen.getByText('Body')).not.toBeVisible()
  })
})

describe('EmptyLine', () => {
  it('is a muted sentence with a link-button, and only the sentence without an action', () => {
    const onAction = vi.fn()
    const { rerender } = render(
      <EmptyLine action="Add a series" onAction={onAction}>
        Nothing here yet.
      </EmptyLine>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Add a series' }))
    expect(onAction).toHaveBeenCalledTimes(1)

    rerender(<EmptyLine>Nothing here yet.</EmptyLine>)
    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).toBeNull()
  })
})
