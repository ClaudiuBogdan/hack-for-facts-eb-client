import type { ReactNode } from 'react'
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
  }: {
    to: string
    search?: (previous: Record<string, unknown>) => Record<string, unknown>
    children: ReactNode
  }) => {
    // The address the 404 is read at: a shared English link with a record's own key.
    const next = typeof search === 'function' ? search({ lang: 'en', interventie: 'x' }) : {}
    const query = new URLSearchParams(Object.entries(next).map(([key, value]) => [key, String(value)])).toString()
    return <a href={query ? `${to}?${query}` : to}>{children}</a>
  },
}))

import { StenogramNotFoundPage } from './stenogram-not-found-page'

describe('StenogramNotFoundPage', () => {
  it('sits on the way-back line „Acasă / Parlament / Stenograme / Pagină negăsită", the language kept', () => {
    render(<StenogramNotFoundPage />)
    expect(screen.getByRole('link', { name: 'Vezi toate stenogramele' })).toHaveAttribute('href', '/parlament/stenograme?lang=en')
    const line = screen.getByRole('navigation', { name: 'Ești aici' })
    expect(line.textContent).toBe('Acasă/Parlament/Stenograme/Pagină negăsită')
    expect(within(line).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/?lang=en', '/parlament?lang=en', '/parlament/stenograme?lang=en'])
  })

  it('has one h1, the notice’s title, and no old Parliament head or tab row', () => {
    render(<StenogramNotFoundPage />)
    const headings = screen.getAllByRole('heading', { level: 1 })
    expect(headings).toHaveLength(1)
    expect(headings[0]).toHaveTextContent('Nu am găsit această intervenție')
    // The old head's h1 „Parlamentul / României", one word a line.
    expect(screen.queryByText('Parlamentul')).toBeNull()
    expect(screen.queryByText('României')).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Secțiuni Parlament' })).toBeNull()
    expect(document.querySelector('main')).toBeNull()
  })
})
