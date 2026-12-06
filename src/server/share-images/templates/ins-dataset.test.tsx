import { readFileSync } from 'node:fs'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { insShareView, type InsShareView } from '@/features/statistics/lib/ins-share-view'
import { insShareRead } from '@/features/statistics/test/ins-share-fixtures'
import { dynamicActivate } from '@/lib/i18n'
import { checkedTree, drawPng } from '../render'
import { renderInsDatasetShare } from './ins-dataset'

const LOGO = `data:image/png;base64,${readFileSync('public/logo.png').toString('base64')}`

type Styled = { readonly style?: Readonly<Record<string, unknown>>; readonly children?: ReactNode }

/** Every text run in the resolved tree with the font size it inherits. */
function textRuns(node: ReactNode, inherited = 16): { readonly text: string; readonly fontSize: number }[] {
  if (node == null || typeof node === 'boolean') return []
  if (typeof node === 'string' || typeof node === 'number') return String(node).trim() ? [{ text: String(node), fontSize: inherited }] : []
  if (Array.isArray(node)) return node.flatMap((child) => textRuns(child, inherited))
  if (!isValidElement<Styled>(node)) return []
  const size = node.props.style?.fontSize
  return textRuns(node.props.children, typeof size === 'number' ? size : inherited)
}

function hasSvg(node: ReactNode): boolean {
  if (Array.isArray(node)) return node.some(hasSvg)
  if (!isValidElement<Styled>(node)) return false
  return node.type === 'svg' || hasSvg(node.props.children)
}

const element = (view: InsShareView, locale: 'ro' | 'en' = 'ro'): ReactElement => renderInsDatasetShare({ data: { view, current: true }, locale, assets: { logo: LOGO } })
const texts = (view: InsShareView, locale: 'ro' | 'en' = 'ro') => textRuns(checkedTree(element(view, locale))).map((run) => run.text)

function viewOf(name: Parameters<typeof insShareRead>[0], locale: 'ro' | 'en' = 'ro'): InsShareView {
  const read = insShareRead(name)
  const view = insShareView({ dataset: read.tier0.dataset!, latest: read.tier0.latest, resolved: read.series, search: read.search, locale })
  if (!view) throw new Error('no view')
  return view
}

describe('renderInsDatasetShare', () => {
  beforeAll(async () => {
    await dynamicActivate('ro')
  })

  it('draws layout C', async () => {
    const view = viewOf('POP107D-siruta-65342')
    const shown = texts(view)
    for (const text of ['Populatia dupa domiciliu la 1 ianuarie', 'Târgoviște, Dâmbovița', 'maxim 100.971', 'POP107D', 'Statistici INS', '2026', 'INS Tempo, 2 apr. 2026'])
      expect(shown).toContain(text)
    expect(shown.filter((text) => text === '85.122')).toHaveLength(2)
    expect(hasSvg(checkedTree(element(view)))).toBe(true)
    const png = await drawPng(element(view))
    expect(png.byteLength).toBeLessThan(100_000)
  })

  it('keeps every text of its own at 22 px or more', () => {
    for (const name of ['POP107D-siruta-65342', 'POP107D', 'SOM101E-siruta-65342', 'SOM101F-siruta-65342'] as const) {
      // The brand column's source line is the shared, approved chrome (21 px in every family), not this template's.
      const small = textRuns(checkedTree(element(viewOf(name)))).filter((run) => run.fontSize < 22 && !run.text.startsWith('INS Tempo'))
      expect(small, name).toEqual([])
    }
  })

  it('ends the line at the last value, not at the empty months the page pads its year with', () => {
    const view = viewOf('SOM101F-siruta-65342')
    if (view.state.kind !== 'series') throw new Error('series expected')
    expect(view.state.points[view.state.points.length - 1]?.value).toBeNull()
    const shown = texts(view)
    expect(shown).toContain('iul. 2026')
    expect(shown).not.toContain('dec. 2026')
  })

  it('names the highest value on the line only where the line draws it (review finding 5)', () => {
    const view = viewOf('POP107D-siruta-65342')
    if (view.state.kind !== 'series') throw new Error('series expected')
    expect(texts(view)).toContain('maxim 100.971')
    const cut = { ...view, state: { ...view.state, points: view.state.points.filter((point) => point.period >= '2000') } }
    expect(texts(cut).some((text) => text.startsWith('maxim'))).toBe(false)
    expect(texts(cut)).toContain('100.971')
  })

  it('draws no line under three values', () => {
    const view = viewOf('POP107D-siruta-65342')
    if (view.state.kind !== 'series') throw new Error('series expected')
    const short = { ...view, state: { ...view.state, points: view.state.points.slice(-2) } }
    expect(hasSvg(checkedTree(element(short)))).toBe(false)
    expect(texts(short)).toContain('85.122')
  })

  it('draws the card', () => {
    const view: InsShareView = { ...viewOf('POP107D'), state: { kind: 'card', reason: 'Set de date fără observații încărcate' } }
    const shown = texts(view)
    expect(shown).toContain('Populatia dupa domiciliu la 1 ianuarie')
    expect(shown).toContain('România')
    expect(shown).toContain('Set de date fără observații încărcate')
    expect(hasSvg(checkedTree(element(view)))).toBe(false)
  })

  it('shows the status of a provisional latest value, and a dash for one without a value', () => {
    const view = viewOf('POP107D-siruta-65342')
    if (view.state.kind !== 'series') throw new Error('series expected')
    const flagged = { ...view, state: { ...view.state, latest: { ...view.state.latest, status: 'date provizorii' } } }
    expect(texts(flagged).some((text) => text.includes('date provizorii'))).toBe(true)
    const absent = { ...view, state: { ...view.state, latest: { ...view.state.latest, value: null, text: '—', absent: true, status: null }, peak: null, trough: null, mean: null, meanText: null } }
    expect(texts(absent)).toContain('—')
  })

  it('speaks English', () => {
    const shown = texts(viewOf('POP107D-siruta-65342', 'en'), 'en')
    for (const text of ['INS statistics', 'Latest value', 'Highest', 'Dataset']) expect(shown).toContain(text)
  })
})
