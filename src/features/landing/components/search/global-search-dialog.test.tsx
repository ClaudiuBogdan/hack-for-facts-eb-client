import { useState, type ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor, within } from '@/test/test-utils'
import type { EntitySearchHit } from '@/schemas/entity-search'
import { GlobalSearchDialog } from './global-search-dialog'

/**
 * The site-wide search dialog, against the real landing search and its hook, with only the router and the API
 * replaced: what the dock, the quick actions and ⌘K open.
 */

const navigate = vi.fn()
const searchEntities = vi.fn()

vi.mock('@tanstack/react-router', async (original) => ({
  ...await original<typeof import('@tanstack/react-router')>(),
  useMatches: () => true,
  Link: ({ children, to, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly search?: Record<string, string> }) => (
    <a href={search ? `${to}?${new URLSearchParams(search)}` : to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => navigate,
  useSearch: () => ({}),
}))
vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({
  searchEntitiesLive: (...args: readonly unknown[]) => searchEntities(...args),
}))
vi.mock('@/lib/analytics', () => ({
  Analytics: { EVENTS: { EntitySearchPerformed: 'performed', EntitySearchSelected: 'selected' }, capture: vi.fn() },
}))

const IASI: EntitySearchHit = {
  id: 'organization:4541580', title: 'Municipiul Iași', docType: 'organization',
  href: '/entities/4541580', isExternal: false, identifiers: ['4541580'],
  countyName: 'Iași', subtitle: null, snippet: null, roles: ['organization'],
  isActive: true, docId: null, docKey: '4541580', url: null, score: null,
}
const FIRM: EntitySearchHit = {
  ...IASI, id: 'company:1', docType: 'company', title: 'Iași Construct SRL', href: '/companies/1', identifiers: ['1'],
}
const NGO: EntitySearchHit = {
  ...IASI, id: 'ngo:3', docType: 'ngo', title: 'Asociația Iași Verde', href: '/ngos/3', identifiers: ['1127/A/2026'],
}
const LAW: EntitySearchHit = {
  ...IASI, id: 'legal_act:7', docType: 'legal_act', title: 'Legea privind municipiul Iași', href: '/legislation/acts/7', identifiers: ['7'], countyName: null,
}
const DATASET: EntitySearchHit = {
  ...IASI, id: 'ins_dataset:POP107D', docType: 'ins_dataset', title: 'Populația Iașiului', href: '/ins/seturi/POP107D', identifiers: ['POP107D'], countyName: null,
}
const response = (hits: readonly EntitySearchHit[]) => ({
  hits, degraded: false,
  generation: { generationId: 'entities_build_1759593600000_k3x9q2', registryScopeKey: 'onrc:published:41:3:7' },
  companyScope: 'onrc:published:41:3:7', companyContribution: 'CURRENT', companyContributionReason: null,
  continuation: { candidatesReturned: hits.length, nextOffset: null },
})

/** A phone: the landing's own field never takes the focus there, the dialog's does. */
function narrowViewport() {
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
    matches: query.includes('max-width'), media: query, onchange: null,
    addListener: vi.fn(), removeListener: vi.fn(),
    addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
  }))
}

function Harness({ initiallyOpen = true }: { readonly initiallyOpen?: boolean }) {
  const [open, setOpen] = useState(initiallyOpen)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        open
      </button>
      <GlobalSearchDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

/** The combobox, once its code has arrived and taken over from the plain field. */
async function loadedCombobox() {
  const dialog = await screen.findByRole('dialog')
  await waitFor(() => expect(within(dialog).getByRole('combobox')).toHaveAttribute('data-list-empty'))
  return within(dialog).getByRole('combobox')
}

async function typeAndWait(term: string) {
  const user = userEvent.setup()
  const input = await loadedCombobox()
  await user.type(input, term)
  await waitFor(() => expect(within(screen.getByRole('dialog')).getAllByRole('option').length).toBeGreaterThan(0))
  return { user, input }
}

describe('GlobalSearchDialog', () => {
  beforeEach(() => {
    navigate.mockReset()
    searchEntities.mockReset()
    searchEntities.mockResolvedValue(response([IASI, FIRM]))
  })

  it('draws nothing while closed, on the server too', () => {
    expect(renderToString(<GlobalSearchDialog open={false} onOpenChange={() => undefined} />)).toBe('')
    render(<Harness initiallyOpen={false} />, { queryClient: createTestQueryClient() })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens with the field focused, on a phone too', async () => {
    narrowViewport()
    const user = userEvent.setup()
    render(<Harness initiallyOpen={false} />, { queryClient: createTestQueryClient() })
    await user.click(screen.getByRole('button', { name: 'open' }))
    const input = await loadedCombobox()
    await waitFor(() => expect(input).toHaveFocus())
  })

  it("shows the landing's results, every kind, inside the dialog", async () => {
    searchEntities.mockResolvedValue(response([IASI, FIRM, NGO, LAW, DATASET]))
    render(<Harness />, { queryClient: createTestQueryClient() })
    await typeAndWait('iasi')
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getAllByRole('option').map((row) => row.getAttribute('href'))).toEqual([
      '/entities/4541580?lang=en', '/companies/1?lang=en', '/ngos/3?lang=en', '/legislation/acts/7?lang=en', '/ins/seturi/POP107D?lang=en',
    ])
    // The landing's header over the rows.
    expect(dialog.querySelector('[data-search-header]')).not.toBeNull()
    expect(searchEntities).toHaveBeenCalledWith(
      expect.objectContaining({ q: 'iasi', docTypes: expect.arrayContaining(['organization', 'company', 'ngo', 'legal_act', 'ins_dataset']) }),
      expect.anything(),
    )
  })

  it('closes when a row is chosen', async () => {
    render(<Harness />, { queryClient: createTestQueryClient() })
    const { user } = await typeAndWait('iasi')
    await user.click(within(screen.getByRole('dialog')).getAllByRole('option')[1])
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('opens the first result on Enter, and closes', async () => {
    render(<Harness />, { queryClient: createTestQueryClient() })
    const { user } = await typeAndWait('iasi')
    await user.keyboard('{Enter}')
    expect(navigate).toHaveBeenCalledWith({ to: '/entities/4541580', search: { lang: 'en' } })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  })

  it('closes on Escape, with a list open', async () => {
    render(<Harness />, { queryClient: createTestQueryClient() })
    const { user } = await typeAndWait('iasi')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(navigate).not.toHaveBeenCalled()
  })

  it('gives the focus back to what opened it on Escape', async () => {
    const user = userEvent.setup()
    render(<Harness initiallyOpen={false} />, { queryClient: createTestQueryClient() })
    const opener = screen.getByRole('button', { name: 'open' })
    opener.focus()
    await user.keyboard('{Enter}')
    const input = await loadedCombobox()
    await waitFor(() => expect(input).toHaveFocus())
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(opener).toHaveFocus()
  })
})
