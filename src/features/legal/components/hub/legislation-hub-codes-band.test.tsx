import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, within } from '@/test/test-utils'
import userEvent from '@testing-library/user-event'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, params, className }: { readonly children: ReactNode; readonly params?: { readonly actId?: string }; readonly className?: string }) => (
    <a href={`/legislation/acts/${params?.actId ?? ''}`} className={className}>
      {children}
    </a>
  ),
}))
vi.mock('../../api/legal-hub-codes-api', () => ({ fetchHubCodesTexts: vi.fn() }))

import { fetchHubCodesTexts } from '../../api/legal-hub-codes-api'
import { fetchHubCodesTextsMock } from '../../api/legal-hub-codes-api.mock'
import { CodesBand } from './legislation-hub-codes-band'

const textsMock = vi.mocked(fetchHubCodesTexts)

beforeEach(() => {
  textsMock.mockReset()
  textsMock.mockImplementation(() => fetchHubCodesTextsMock())
})

const list = () => screen.getByTestId('legal-hub-codes')

/** The codes band (owner, 29 November 2026: all 16, the most relevant first, the rest behind „Arată toate"). */
describe('the hub codes band', () => {
  it('shows the six first and counts the current texts among all 16', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(within(list()).getAllByRole('listitem')).toHaveLength(6)
    expect(screen.getByText('10')).toBeInTheDocument()
    expect(within(list()).getByText('Constituția României')).toBeInTheDocument()
    expect(within(list()).queryByText('Codul vamal')).not.toBeInTheDocument()
  })

  it('links a name only when its current text is here (root, 29 November 2026)', async () => {
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const hrefs = within(list())
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'))
    expect(hrefs).toEqual(['/legislation/acts/66150', '/legislation/acts/99147'])
    expect(within(list()).getByText('Codul civil').closest('a')).toBeNull()
    expect(within(list()).getAllByText('Textul la zi nu e încă aici')).toHaveLength(4)
  })

  it('opens all 16 in place and folds them back', async () => {
    const user = userEvent.setup()
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    const toggle = screen.getByRole('button', { name: 'Arată toate cele 16' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await user.click(toggle)
    expect(within(list()).getAllByRole('listitem')).toHaveLength(16)
    expect(within(list()).getAllByRole('link')).toHaveLength(10)
    expect(screen.getByRole('button', { name: 'Arată mai puține' })).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Arată mai puține' }))
    expect(within(list()).getAllByRole('listitem')).toHaveLength(6)
  })

  it('keeps the names but links none and claims nothing when the read fails', async () => {
    textsMock.mockReset()
    textsMock.mockRejectedValue(new Error('down'))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText('Această parte nu s-a încărcat.')
    expect(within(list()).getAllByRole('listitem')).toHaveLength(6)
    expect(within(list()).queryAllByRole('link')).toHaveLength(0)
    expect(screen.queryByText(/Text la zi/)).not.toBeInTheDocument()
    expect(screen.queryByText('Textul la zi nu e încă aici')).not.toBeInTheDocument()
  })

  it('links none for an act that did not come back', async () => {
    textsMock.mockReset()
    textsMock.mockResolvedValue(new Map([['66150', null]]))
    render(<CodesBand />, { queryClient: createTestQueryClient() })
    await screen.findByText(/din 16/)
    expect(within(list()).queryAllByRole('link')).toHaveLength(0)
  })
})
