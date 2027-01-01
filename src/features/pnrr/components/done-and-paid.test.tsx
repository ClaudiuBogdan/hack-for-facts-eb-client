import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DoneAndPaidKey, DoneAndPaidText } from './done-and-paid'

const heard = (container: HTMLElement) => container.querySelector('.sr-only')?.textContent
const seen = (container: HTMLElement) => container.querySelector('[aria-hidden]')?.textContent

describe('done and paid', () => {
  it.each([
    [{ done: 15, paid: 5.45 }, '15% done5.45% paid', 'Done 15%. Paid 5.45% at the end of October 2025.'],
    [{ done: 0, paid: null }, '0% donefinancial percentage not published', 'Done 0%. Financial percentage not published.'],
    [{ done: null, paid: 101 }, 'technical percentage not published101% paid', 'Technical percentage not published. Paid 101% at the end of October 2025.'],
  ])('says %j to the eye and once, in full, to a screen reader', (percentages, visible, spoken) => {
    const { container } = render(<DoneAndPaidText {...percentages} />)

    expect(seen(container)).toBe(visible)
    expect(heard(container)).toBe(spoken)
  })

  it('names the two dates the bars stand for', () => {
    render(<DoneAndPaidKey listDate="15 Oct 2026" />)

    expect(screen.getByText('Done: technical progress, in the list of 15 Oct 2026')).toBeInTheDocument()
    expect(screen.getByText('Paid: financial progress, end of October 2025')).toBeInTheDocument()
  })
})
