import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MarkList } from './mark-list'
import { YearMarks } from './year-marks'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search: _search,
    ...props
  }: {
    readonly children: ReactNode
    readonly to: string
    readonly params: { readonly id: string }
    readonly search?: unknown
  }) => (
    <a href={to.replace('$id', params.id)} {...props}>
      {children}
    </a>
  ),
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: 'ro' } }]),
}))
vi.mock('@/lib/utils', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/utils')>()), getUserLocale: () => 'ro' }))

const mark = (id: string, amount: number) => ({ id, day: '2025-05-14', amount, title: `Contractul ${id}` })
const scaleOf = (container: HTMLElement) => [...container.querySelectorAll('.whitespace-nowrap')].map((label) => label.textContent)

describe('YearMarks', () => {
  it('draws an amount under 100 lei on the lowest line, said as such, still linked and with its exact amount', async () => {
    const { container } = render(<YearMarks marks={[mark('mic', 0.01), mark('mare', 5_000)]} from="2025-01" label="Contracte" />)
    expect(scaleOf(container)).toEqual(['10.000', '1.000', 'sub 100'])
    const small = container.querySelector<HTMLElement>('a[href="/procurement/contract-awards/mic"]')!
    expect(small.style.top).toBe('100%')
    fireEvent.focus(small)
    expect((await screen.findAllByText(/^0,01\slei$/u)).length).toBeGreaterThan(0)
  })

  it('says that amount in the list as in the drawing, never rounded over the line it stands under', () => {
    render(<MarkList marks={[mark('a', 99.99)]} />)
    expect(screen.getByText(/^99,99\slei$/u)).toBeInTheDocument()
  })

  it('says 100 lei on that line when no contract is smaller', () => {
    const { container } = render(<YearMarks marks={[mark('a', 100), mark('b', 5_000)]} from="2025-01" label="Contracte" />)
    expect(scaleOf(container)).toEqual(['10.000', '1.000', '100'])
  })

  // A point is a link for a pointer that can hover; a finger, which cannot, gets its words first.
  const draw = () => {
    render(<YearMarks marks={[{ id: 'ca-1', day: '2025-03-04', amount: 1_200_000, title: 'Pod peste Mureș' }]} from="2025-01" label="Contractele din 2025" />)
    return document.querySelector<HTMLAnchorElement>('a[href="/procurement/contract-awards/ca-1"]')!
  }
  const tip = () => screen.queryByRole('tooltip')?.textContent ?? null

  it('says the contract at a tap and stays on the page', () => {
    const mark = draw()
    fireEvent.pointerDown(mark, { pointerType: 'touch' })
    fireEvent.pointerUp(mark, { pointerType: 'touch' })
    // `fireEvent` is false when the click was held back: the link is not followed.
    expect(fireEvent.click(mark)).toBe(false)
    expect(tip()).toMatch(/1,2\smil\.\slei/u)
    expect(tip()).toContain('Pod peste Mureș')
    expect(tip()).toContain('4 martie 2025')
  })

  it('follows its link at a mouse click', () => {
    const mark = draw()
    fireEvent.pointerDown(mark, { pointerType: 'mouse' })
    fireEvent.pointerUp(mark, { pointerType: 'mouse' })
    expect(fireEvent.click(mark)).toBe(true)
  })

  it('draws a point dark enough to be read on the page', () => {
    expect(draw().querySelector('span')).toHaveClass('bg-primary/65')
  })
})
