import { describe, expect, it } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { independent, result, votes } from '../../test/catalog-fixtures'
import { contendersOf, type Contender } from '../lib/contenders'
import { mayorRowsOf } from '../lib/election-views'
import { BetweenRounds, Hemicycle, MayorSquares } from './election-marks'

const seats = (label: string, value: string) => votes(label, value, null, { measure: 'mandates', allocationPhase: 'final' })

describe('a chamber’s seats', () => {
  it('are one dot each, and words for a reader who cannot see them', () => {
    const rows = contendersOf(result({ tallies: [seats('PARTIDUL SOCIAL DEMOCRAT', '86'), seats('ALIANȚA USR PLUS', '40')] }), 'chamber')
    const { container } = render(<Hemicycle rows={rows} label="Camera Deputaților" />)
    expect(screen.getByRole('img', { name: 'Camera Deputaților: PSD 86, Alianța USR PLUS 40' })).toBeInTheDocument()
    expect(container.querySelectorAll('circle')).toHaveLength(126)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['PSD86', 'Alianța USR PLUS40'])
  })

  it('draw nothing where no seat is served', () => {
    const { container } = render(<Hemicycle rows={contendersOf(result(), 'chamber')} label="Camera Deputaților" />)
    expect(container.querySelector('svg')).toBeNull()
  })
})

describe('the mayoralties', () => {
  it('are a square for ten, and a small list keeps its count', () => {
    render(<MayorSquares rows={mayorRowsOf({ lines: [{ key: 'psd', line: 'psd', name: 'PSD', value: 52 }, { key: 'pmp', line: 'pmp', name: 'PMP', value: 4 }], rest: 11, counted: 67, missing: 0 })} />)
    const picture = screen.getByRole('img', { name: 'Primării câștigate: PSD 52, PMP 4, Alte liste 11' })
    expect(picture.children).toHaveLength(6)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['PSD52', 'PMP4', 'Alte liste11'])
    expect(screen.getByText('Un pătrat: 10 primării')).toBeInTheDocument()
  })
})

describe('two rounds', () => {
  const round = (...counts: readonly (readonly [string, string])[]): readonly Contender[] => contendersOf(result({ tallies: counts.map(([name, value]) => votes(independent(name), value, '10.00')) }), 'president')

  it('say how many votes each finalist gained', () => {
    render(<BetweenRounds first={round(['ANA EXEMPLU', '300'], ['ION EXEMPLU', '250'], ['DAN EXEMPLU', '200'])} second={round(['ION EXEMPLU', '700'], ['ANA EXEMPLU', '400'])} />)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Ion Exemplu250 în turul 1, 700 în turul 2+450 între tururi', 'Ana Exemplu300 în turul 1, 400 în turul 2+100 între tururi'])
  })

  it.each([
    ['a finalist’s first count is missing', round(['ANA EXEMPLU', '300']), round(['ION EXEMPLU', '700'], ['ANA EXEMPLU', '400'])],
    ['a count fell', round(['ANA EXEMPLU', '500'], ['ION EXEMPLU', '250']), round(['ION EXEMPLU', '700'], ['ANA EXEMPLU', '400'])],
    ['there is one finalist', round(['ANA EXEMPLU', '300']), round(['ANA EXEMPLU', '400'])],
  ])('draw nothing where %s', (_reason, first, second) => {
    render(<BetweenRounds first={first} second={second} />)
    expect(screen.queryByRole('list')).toBeNull()
  })
})
