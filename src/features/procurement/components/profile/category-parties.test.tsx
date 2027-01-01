import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { CategoryPartiesRows } from './category-parties'

vi.mock('@tanstack/react-router', () => ({
  useMatches: () => false,
  Link: ({ children, className }: { readonly children: string; readonly className?: string }) => (
    <a href="/firma" className={className}>
      {children}
    </a>
  ),
}))
vi.mock('./mark-tip', () => ({ MarkTip: ({ children }: { readonly children: unknown }) => children, TipLines: () => null }))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const ROWS = [
  {
    division: '45',
    name: { ro: 'Lucrări de construcții', en: 'Construction work' },
    value: 1_000,
    count: 4,
    parties: [{ key: '30153499', name: 'Upper Level SRL', code: '30153499', value: 600 }],
  },
]

/** The drawing's end and its legend; what each page puts in it is in the pages' own tests. */
describe('CategoryPartiesRows', () => {
  it('ends with what the other categories hold, with no bar, and only when they hold money', () => {
    const page = render(<CategoryPartiesRows rows={ROWS} other={{ value: 4_685_781, count: 290 }} year={2025} />)
    const rows = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[1]).toHaveTextContent(/^Celelalte categorii 290 de achiziții directe4,7\smil\.\slei$/u)
    expect(rows[1]!.querySelector('[style]')).toBeNull()
    page.unmount()
    render(<CategoryPartiesRows rows={ROWS} other={null} year={2025} />)
    expect(screen.queryByText(/Celelalte categorii/u)).toBeNull()
  })

  it('gives the suppliers under a bar a line a finger can hit on a phone', () => {
    render(<CategoryPartiesRows rows={ROWS} other={null} year={2025} />)
    // 24 px a line, with no gap between two: the links' own height, as they are blocks of the line.
    expect(screen.getByRole('link', { name: 'Upper Level SRL' }).closest('p')).toHaveClass('max-sm:leading-6', 'max-sm:gap-y-0')
  })
})
