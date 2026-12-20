import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { signed, trend } from '../../findings/national-values'
import { Directions } from './changes'
import { directions } from './data.json'

it('shows the urban balance with the same sign in every bar and table row', () => {
  const root = document.createElement('div')
  root.innerHTML = renderToStaticMarkup(<Directions />)
  const rows = root.querySelectorAll('tbody tr')
  const bars = root.querySelectorAll('button[aria-pressed]')
  expect(rows).toHaveLength(directions.length)
  expect(bars).toHaveLength(directions.length)
  for (const [i, { year, inward, outward }] of directions.entries()) {
    const balance = inward - outward
    const cell = rows[i].lastElementChild
    expect(cell?.textContent).toBe(signed(balance))
    expect(cell?.getAttribute('data-trend')).toBe(trend(balance))
    expect(bars[i].getAttribute('aria-label')).toContain(year + ' · sold urban ' + signed(balance))
  }
  expect(root.querySelector('a[href*="wikisource"]')?.textContent).toContain('1/1989')
})
