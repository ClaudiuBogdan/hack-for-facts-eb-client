import { expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { loadCharts } from './charts'
vi.mock('@lingui/react/macro', async (original) => {
  const { t } = await import('@lingui/core/macro')
  return { ...await original<object>(), useLingui: () => ({ t }) }
})

// The only router dependency is a link to Play. A real chart supplies every
// number. Extract text cells, never executable markup or state from a session.
vi.mock('./links', () => ({ useStudyLinks: () => ({ url: () => '/play' }) }))

it('keeps the first-response alternatives equal to every interactive data table', { timeout: 30000 }, async () => {
  const entries = []
  for (const [id, load] of Object.entries(loadCharts)) {
    const Chart = await load()
    const root = document.createElement('div')
    root.innerHTML = renderToStaticMarkup(<Chart />)
    const table = root.querySelector('table')!
    expect(table, id).toBeTruthy()
    const [columns, ...rows] = Array.from(table.rows, row => Array.from(row.cells, cell => cell.textContent))
    expect(rows.length, id).toBeGreaterThan(0)
    const title = root.querySelector('h3')!.textContent
    const description = root.querySelector('h3 + div p')!
    const intro = id === 'metro'
      ? Array.from(description.parentElement!.querySelector('div')!.childNodes, node => node.textContent).join(' ') + ' ' + description.textContent
      : description.textContent
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('figure a[href^="http"], figure a[href^="/ins/seturi/"]'), a => [a.textContent, a.getAttribute('href')])
    entries.push([id, { title, intro, columns, rows, links }])
  }
  const actual = Object.fromEntries(entries)
  await expect(JSON.stringify(actual) + '\n').toMatchFileSnapshot('./tables.json')
})
