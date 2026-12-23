import { mockAllIsIntersecting } from 'react-intersection-observer/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { independent, result, votes } from '../../test/catalog-fixtures'
import { contendersOf, type Contender } from '../lib/contenders'
import type { CountyResult, CountyResults } from '../lib/view-counties'
import { LeadersMap } from './leaders-map'

const country = contendersOf(result({ tallies: [votes(independent('ANA EXEMPLU'), '700', '40.00'), votes('PARTIDUL SOCIAL DEMOCRAT', '600', '35.00'), votes(independent('ION EXEMPLU'), '300', '25.00')] }), 'president')
const row = (name: string, share: number): Contender => ({ ...country.find((item) => item.name === name)!, votes: 10, share })
const at = (...items: readonly (readonly [string, CountyResult['leader']])[]): CountyResults => new Map(items.map(([code, leader]) => [code, { rows: leader && leader !== 'tie' ? [leader] : [], leader }]))

async function draw(results: CountyResults, chosen?: string) {
  const onChoose = vi.fn()
  render(<LeadersMap results={results} country={country} label="Cine a fost primul" onChoose={onChoose} {...(chosen ? { chosen } : {})} />)
  mockAllIsIntersecting(true)
  await screen.findByRole('button', { name: /^Cluj: /u })
  return { onChoose, county: (name: RegExp) => screen.getByRole('button', { name }) }
}

describe('the map of who came first', () => {
  it('names every county with its first and the figure, a tie, and a county not in the data', async () => {
    const { county } = await draw(at(['CJ', row('Ana Exemplu', 0.5)], ['TR', row('PSD', 0.6)], ['AB', 'tie'], ['B', null]))
    expect(county(/^Cluj: Ana Exemplu, 50[.,]0%$/u)).toBeInTheDocument()
    expect(county(/^Alba: egalitate$/u)).toBeInTheDocument()
    expect(county(/^București: nu e stabilit din date$/u)).toBeInTheDocument()
    expect(county(/^Timiș: nu e în date$/u)).toBeInTheDocument()
    // The legend counts them all: 2 leaders, a tie, and the rest of the 42.
    expect(screen.getAllByText(/^\d+ (?:de )?județe?$/u).map((item) => item.textContent)).toEqual(['1 județ', '1 județ', '1 județ', '39 de județe'])
  })

  it('tells two independents apart in the map as in the legend', async () => {
    const { county } = await draw(at(['CJ', row('Ana Exemplu', 0.5)], ['TR', row('Ion Exemplu', 0.6)]))
    const classOf = (name: RegExp) => county(name).querySelector('path')?.getAttribute('class')
    expect(classOf(/^Teleorman:/u)).toContain('opacity-60')
    expect(classOf(/^Cluj:/u)).not.toContain('opacity-60')
  })

  it('shades the counties by share where one name leads them all', async () => {
    await draw(at(['CJ', row('PSD', 0.2)], ['TR', row('PSD', 0.7)]))
    expect(screen.getByText('Partea din voturi: PSD')).toBeInTheDocument()
    expect(screen.queryByText(/^2 județe$/u)).toBeNull()
  })

  it('chooses a county, frees the chosen one, and says every county in a closed table', async () => {
    const { onChoose, county } = await draw(at(['CJ', row('Ana Exemplu', 0.5)], ['TR', row('PSD', 0.6)]), 'TR')
    fireEvent.click(county(/^Cluj:/u))
    expect(onChoose).toHaveBeenLastCalledWith('CJ')
    fireEvent.click(county(/^Teleorman:/u))
    expect(onChoose).toHaveBeenLastCalledWith(undefined)
    const table = screen.getByRole('table', { name: 'Cine a fost primul', hidden: true })
    expect(table.closest('details')).not.toHaveAttribute('open')
    const rows = within(table).getAllByRole('row', { hidden: true })
    expect(rows).toHaveLength(43)
    expect(rows.find((item) => item.textContent?.startsWith('Cluj'))?.textContent).toMatch(/^ClujAna Exemplu50[.,]0%$/u)
    expect(rows.find((item) => item.textContent?.startsWith('Timiș'))).toHaveTextContent('nu e în date')
  })
})
