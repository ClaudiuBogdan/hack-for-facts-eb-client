import type * as React from 'react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { EntitySearchNode } from '@/schemas/entities'
import { createTestQueryClient, render, screen, within } from '@/test/test-utils'
import { EntitySearchInput } from './index'

const searchMock = vi.hoisted(() => vi.fn())
vi.mock('@/lib/api/entities', () => ({ searchEntities: searchMock }))
vi.mock('@/lib/hooks/useDebouncedValue', () => ({ useDebouncedValue: <T,>(value: T) => value }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, search: _search, preload: _preload, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}))

const CLUJ: EntitySearchNode = { cui: '4305857', name: 'MUNICIPIUL CLUJ-NAPOCA' }
const APAHIDA: EntitySearchNode = { cui: '4485243', name: 'COMUNA APAHIDA' }

async function type(term: string, props: Partial<React.ComponentProps<typeof EntitySearchInput>> = {}) {
  render(<EntitySearchInput {...props} />, { queryClient: createTestQueryClient() })
  await userEvent.setup().type(screen.getByRole('combobox'), term)
}

beforeEach(() => {
  searchMock.mockReset()
  searchMock.mockResolvedValue([CLUJ, APAHIDA])
})

describe('EntitySearchInput: its own texts', () => {
  it('says that it is searching', async () => {
    searchMock.mockReturnValue(new Promise(() => undefined))
    await type('cluj')
    expect(await screen.findByText('Se caută…')).toHaveClass('text-xl')
  })

  it('says that nothing was found, with the words searched for in bold', async () => {
    searchMock.mockResolvedValue([])
    await type('xyzq')
    const term = await screen.findByText('xyzq')
    expect(term.tagName).toBe('STRONG')
    expect(term.parentElement?.textContent).toBe('Nicio instituție găsită pentru „xyzq”.')
  })

  it('says that the search did not answer', async () => {
    searchMock.mockRejectedValue(new Error('down'))
    await type('cluj')
    expect(await screen.findByText('Căutarea nu a răspuns. Încearcă din nou.')).toHaveClass('text-red-500')
  })
})

describe('EntitySearchInput: the icon of a result', () => {
  it('is the one for opening a page', async () => {
    await type('cluj')
    const results = await screen.findAllByRole('option')
    for (const result of results) expect(result.querySelectorAll('svg.lucide-external-link')).toHaveLength(1)
  })

  it('is the caller’s for each result, when it gives one', async () => {
    await type('cluj', { renderResultIcon: (entity) => <svg data-testid={`icon-${entity.cui}`} /> })
    const [cluj, apahida] = await screen.findAllByRole('option')
    expect(within(cluj as HTMLElement).getByTestId('icon-4305857')).toBeInTheDocument()
    expect(within(apahida as HTMLElement).getByTestId('icon-4485243')).toBeInTheDocument()
    expect(document.querySelector('.lucide-external-link')).toBeNull()
  })
})

describe('EntitySearchInput: the name of a result', () => {
  it('has one line', async () => {
    await type('cluj')
    for (const { name } of [CLUJ, APAHIDA]) expect(await screen.findByText(name)).toHaveClass('truncate')
  })

  it('has two in every result, when the caller asks for them', async () => {
    await type('cluj', { wrapResultNames: true })
    for (const { name } of [CLUJ, APAHIDA]) expect(await screen.findByText(name)).toHaveClass('line-clamp-2')
  })
})
