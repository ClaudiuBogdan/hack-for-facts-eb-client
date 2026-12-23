import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    search,
    ...rest
  }: {
    children: ReactNode
    to: string
    params: Record<string, string>
    search: (previous: Record<string, unknown>) => Record<string, string>
    className?: string
  }) => (
    <a href={`${to.replace('$actId', params.actId ?? '')}?${new URLSearchParams(search({ lang: 'en', tab: 'x' })).toString()}`} {...rest}>
      {children}
    </a>
  ),
}))

const { BillLawName } = await import('./bill-law-name')

describe('BillLawName', () => {
  it("links the law's name to its page on the site, in the language of the page it is on", () => {
    render(<BillLawName law={{ lawNumber: '423', lawYear: 2023, actId: '145905' }} />)
    expect(screen.getByRole('link', { name: 'Legea nr. 423/2023' })).toHaveAttribute('href', '/legislation/acts/145905?lang=en')
  })

  it("prints the act's own title when it has one", () => {
    render(<BillLawName law={{ lawNumber: '423', lawYear: 2023, actId: '145905', actTitle: 'LEGE nr. 423 din 2023' }} />)
    expect(screen.getByRole('link', { name: 'LEGE nr. 423 din 2023' })).toBeInTheDocument()
  })

  it('is plain text for a law that has no page here', () => {
    const { container } = render(<BillLawName law={{ lawNumber: '78', lawYear: 2026 }} />)
    expect(container).toHaveTextContent('Legea nr. 78/2026')
    expect(screen.queryByRole('link')).toBeNull()
  })
})
