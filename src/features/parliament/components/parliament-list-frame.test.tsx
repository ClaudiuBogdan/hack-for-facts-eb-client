import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ParliamentListFrame, ParliamentListFramePending, ParliamentListSourceLine } from './parliament-list-frame'

describe('ParliamentListFrame', () => {
  it.each([
    ['voturi', 'Voturile din Parlament'],
    ['stenograme', 'Stenogramele Parlamentului'],
    ['proiecte', 'Proiecte de lege'],
    ['grupuri', 'Parlamentari'],
    ['comisii', 'Comisii parlamentare'],
    ['agenda', 'Ordinea de zi'],
  ] as const)('titles the %s list as the page’s one h1', (section, title) => {
    render(
      <ParliamentListFrame section={section}>
        <p>rows</p>
      </ParliamentListFrame>,
    )
    expect(screen.getAllByRole('heading', { level: 1 }).map((heading) => heading.textContent)).toEqual([title])
    expect(screen.getByText('rows')).toBeInTheDocument()
  })

  it('says today’s sentence under the title', () => {
    render(<ParliamentListFrame section="grupuri">{null}</ParliamentListFrame>)
    expect(screen.getByText('Deputații și senatorii, cu grupul din care fac parte și județul pe care îl reprezintă.')).toBeInTheDocument()
  })

  it('places the source line after the list in the reading order, beside the title from lg', () => {
    render(
      <ParliamentListFrame section="voturi" source={<ParliamentListSourceLine>Sursa: cdep.ro</ParliamentListSourceLine>}>
        <p>rows</p>
      </ParliamentListFrame>,
    )
    const source = screen.getByText('Sursa: cdep.ro').parentElement
    expect(source).toHaveClass('order-last', 'lg:col-start-2', 'lg:row-start-1')
  })

  it('keeps the title while the list loads', () => {
    render(<ParliamentListFramePending section="comisii" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Comisii parlamentare' })).toBeInTheDocument()
  })
})
