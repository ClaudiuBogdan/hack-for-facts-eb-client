import { describe, expect, it, vi } from 'vitest'
import userEvent from '@testing-library/user-event'
import { render, screen, waitFor } from '@/test/test-utils'
import { SupportMenu } from './support-menu'

vi.mock('@lingui/core/macro', () => ({
  t: (strings: TemplateStringsArray) => strings[0],
  msg: (strings: TemplateStringsArray) => strings[0],
}))
vi.mock('@/components/sentry/SendErrorAction', () => ({ SendErrorAction: () => null }))
vi.mock('@/components/sentry/SendFeedbackAction', () => ({ SendFeedbackAction: () => null }))

function renderMenu() {
  render(
    <div>
      <button type="button">Elsewhere</button>
      <SupportMenu trigger={<button type="button">Help</button>} includeFeedback={false} />
    </div>,
  )
  return { trigger: screen.getByRole('button', { name: 'Help' }), elsewhere: screen.getByRole('button', { name: 'Elsewhere' }) }
}

describe('SupportMenu', () => {
  // A modal menu sets `pointer-events: none` on <body>, locks its scroll and hides the rest of the page from assistive
  // technology: three whole-document style changes on every open and close (INP, steady-input §2.3).
  it('opens without locking the page behind it', async () => {
    const user = userEvent.setup()
    const { trigger, elsewhere } = renderMenu()
    await user.click(trigger)
    expect(await screen.findByRole('menu')).toBeInTheDocument()
    expect(document.body.style.pointerEvents).not.toBe('none')
    expect(document.body).not.toHaveAttribute('data-scroll-locked')
    expect(elsewhere.closest('[aria-hidden="true"]')).toBeNull()
  })

  it('opens from the keyboard on its first item, and Escape closes it back onto the trigger', async () => {
    const user = userEvent.setup()
    const { trigger } = renderMenu()
    trigger.focus()
    await user.keyboard('{Enter}')
    const items = await screen.findAllByRole('menuitem')
    await waitFor(() => expect(items[0]).toHaveFocus())
    await user.keyboard('{ArrowDown}')
    expect(items[1]).toHaveFocus()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(trigger).toHaveFocus()
  })

  it('closes on a click outside it', async () => {
    // Modal or not, an outside press closes it; the check would refuse the press under a modal menu's lock.
    const user = userEvent.setup({ pointerEventsCheck: 0 })
    const { trigger, elsewhere } = renderMenu()
    await user.click(trigger)
    expect(await screen.findByRole('menu')).toBeInTheDocument()
    await user.click(elsewhere)
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })
})
