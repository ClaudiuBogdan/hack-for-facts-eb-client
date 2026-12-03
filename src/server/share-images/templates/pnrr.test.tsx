import { isValidElement, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { checkedTree } from '../render'
import { pnrrShareModel } from '../adapters/pnrr'
import { pnrrFixtureFacts, pnrrFixtureRelease } from '../adapters/pnrr-share.fixture'
import { renderPnrrShare } from './pnrr'

const NB = ' '

/** Every text run in the resolved tree with the font size it inherits. */
function runs(node: ReactNode): string[] {
  if (node == null || typeof node === 'boolean') return []
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  if (Array.isArray(node)) return node.flatMap(runs)
  if (!isValidElement<{ children?: ReactNode }>(node)) return []
  return runs(node.props.children)
}

const drawn = (model: NonNullable<ReturnType<typeof pnrrShareModel>>) => runs(checkedTree(renderPnrrShare({ data: model, locale: 'ro', assets: { logo: 'data:image/png;base64,AA==' } })))

describe('pnrrShareModel: what /pnrr shows, nothing more (the owner chose variant C, 3 Dec 2026)', () => {
  it('states the official allocation, the projects and their completed count, the share of value completed and the top three components', () => {
    expect(pnrrShareModel({ facts: pnrrFixtureFacts(), locale: 'ro' })).toEqual({
      section: 'PNRR',
      period: '15 oct. 2026',
      source: 'Situația proiectelor MIPE',
      title: 'Planul Național de Redresare și Reziliență',
      headline: { value: `20,11${NB}mld.${NB}EUR`, label: 'alocat total PNRR' },
      ranking: {
        caption: 'Top componente',
        items: [
          { label: 'C4 Transport sustenabil', value: '26,43%', share: 26.43 },
          { label: 'C15 Educație', value: '13,26%', share: 13.26 },
          { label: 'C5 Valul Renovării', value: '10,43%', share: 10.43 },
        ],
      },
      figures: [
        { label: 'Proiecte', value: '21.710', note: '8.242 marcate finalizate' },
        { label: 'Ponderea valorii proiectelor marcate finalizate', value: '33,98%', wrap: true },
      ],
    })
  })

  it('dates the image by the MIPE projects lane, as the page header does (review of Task 4, #5)', () => {
    const facts = pnrrFixtureFacts()
    const noLane = { ...facts, release: { ...facts.release, lanes: facts.release.lanes.filter((lane) => lane.lane !== 'mipe_projects') } }
    expect(pnrrShareModel({ facts: noLane, locale: 'ro' })?.period).toBe('')
    expect(pnrrFixtureRelease().lanes.find((lane) => lane.lane === 'mipe_projects')?.asOf).toBe('2026-10-15T00:00:00Z')
  })

  it('headlines the listed EU funding in RON without an official allocation, as the page does', () => {
    expect(pnrrShareModel({ facts: pnrrFixtureFacts({ official: null }), locale: 'ro' })?.headline).toEqual({ value: `108,37${NB}mld.${NB}RON`, label: 'finanțare UE listată' })
  })

  it('leaves out the completed share without listed funding, and serves the static image with nothing to headline', () => {
    expect(pnrrShareModel({ facts: pnrrFixtureFacts({ rawTotalValue: 0 }), locale: 'ro' })?.figures.map((figure) => figure.label)).toEqual(['Proiecte'])
    expect(pnrrShareModel({ facts: pnrrFixtureFacts({ official: null, rawTotalValue: 0 }), locale: 'ro' })).toBeNull()
    expect(pnrrShareModel({ facts: null, locale: 'ro' })).toBeNull()
  })

  it('draws no component list without components', () => {
    const facts = pnrrFixtureFacts()
    const bare = { ...facts, overview: { ...facts.overview, overview: { ...facts.overview.overview, topComponents: [] } } }
    expect(pnrrShareModel({ facts: bare, locale: 'ro' })?.ranking).toBeUndefined()
  })

  it('speaks English only when asked', () => {
    const model = pnrrShareModel({ facts: pnrrFixtureFacts(), locale: 'en' })
    expect(model).toMatchObject({ period: '15 Oct 2026', source: 'MIPE project snapshot', title: 'National Recovery and Resilience Plan', headline: { value: `20.11${NB}bn${NB}EUR`, label: 'total PNRR allocation' } })
    expect(model?.ranking?.caption).toBe('Top components')
    expect(model?.figures).toEqual([
      { label: 'Projects', value: '21,710', note: '8,242 marked as completed' },
      { label: 'Share of value of projects marked as completed', value: '33.98%', wrap: true },
    ])
  })

  it('draws the component list beside the headline, a long name cut to its row', () => {
    const facts = pnrrFixtureFacts()
    const long = { ...facts, overview: { ...facts.overview, overview: { ...facts.overview.overview, topComponents: [{ prefix: 'C9', label: 'Suport pentru sectorul privat, cercetare, dezvoltare și inovare', pct: 30 }] } } }
    const words = drawn(pnrrShareModel({ facts: long, locale: 'ro' })!)
    expect(words).toContain('Top componente')
    expect(words).toContain('30%')
    const label = words.find((word) => word.startsWith('C9 '))!
    expect(label.endsWith('…')).toBe(true)
    expect(label.length).toBeLessThan(30)
  })

  it('never prints the release identifier', () => {
    const words = drawn(pnrrShareModel({ facts: pnrrFixtureFacts(), locale: 'ro' })!).join(' ')
    expect(words).toContain('Planul Național')
    expect(words).not.toContain('pnrr-release')
  })
})
