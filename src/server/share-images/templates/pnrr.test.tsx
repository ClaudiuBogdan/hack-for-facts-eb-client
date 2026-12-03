import { isValidElement, type ReactNode } from 'react'
import { describe, expect, it } from 'vitest'
import { pnrrOverviewSchema, type PnrrLiveRelease } from '@/schemas/pnrr-live'
import { checkedTree } from '../render'
import { pnrrShareModel, type PnrrShareImageFacts } from '../existing/pnrr-data'
import { renderPnrrShare } from './pnrr'

const NB = ' '
const RELEASE_ID = 'pnrr-release-v1:mipe-20261015T000000Z'
const release: PnrrLiveRelease = {
  releaseId: RELEASE_ID,
  releaseKind: 'mipe_scoped',
  state: 'degraded',
  sourceSnapshotAt: '2026-10-15T00:00:00Z',
  completedAt: '2026-11-14T11:00:00Z',
  limitation: 'ORDS payment facts are withheld in this release.',
  lanes: [{ lane: 'mipe_projects', state: 'served', asOf: '2026-10-15T00:00:00Z', suspended: false, reasonCodes: [] }],
}
const money = (amount: string | null, currency: 'RON' | 'EUR') => ({ factType: 'fixture', amount, currency, aggregationState: amount === null ? 'withheld' : 'additive', coveredCount: 0, totalCount: 0 })

function facts(program: { readonly paid?: string | null; readonly allocation?: string | null } = {}): PnrrShareImageFacts {
  const overview = pnrrOverviewSchema.parse({
    meta: { state: 'degraded', reasonCodes: [], caveats: [], provenance: [], coverage: [], release },
    program: {
      snapshotDate: '2026-10-15',
      projectCount: 21710,
      allocationEur: money(program.allocation === undefined ? '21410527592.99' : program.allocation, 'EUR'),
      receivedEur: money('10100000000.00', 'EUR'),
      paidEur: money(program.paid ?? null, 'EUR'),
    },
    beneficiaryPayments: { count: null, firstDate: null, lastDate: null, netRon: money(null, 'RON'), grossRon: money(null, 'RON'), reversalRon: money(null, 'RON') },
    commitments: { count: null, additiveCount: null, unresolvedCount: null, additiveRon: money(null, 'RON') },
    delivery: { observedCount: 24891, completedCount: 3000, overHundredCount: 12, missingFinancialProgressCount: 40, missingPhysicalProgressCount: 41 },
  })
  return { release, overview }
}

function texts(node: ReactNode): string[] {
  if (node == null || typeof node === 'boolean') return []
  if (typeof node === 'string' || typeof node === 'number') return [String(node)]
  if (Array.isArray(node)) return node.flatMap(texts)
  if (!isValidElement<{ children?: ReactNode }>(node)) return []
  return texts(node.props.children)
}

describe('pnrrShareModel: the live overview\'s own figures, each standing alone (the owner approved round 10)', () => {
  it('states the allocation, the EU receipts and the projects, and leaves out a withheld payment figure', () => {
    expect(pnrrShareModel({ facts: facts(), locale: 'ro' })).toEqual({
      section: 'PNRR',
      period: '15 oct. 2026',
      source: 'MIPE, indicatori naționali',
      title: 'Planul Național de Redresare și Reziliență',
      headline: { value: `21,41${NB}mld.${NB}EUR`, label: 'alocarea planului' },
      figures: [
        { label: 'Sume primite de la UE', value: `10,10${NB}mld.${NB}EUR`, note: 'indicator național MIPE' },
        { label: 'Proiecte', value: '21.710', note: '3.000 marcate finalizate' },
      ],
    })
  })

  it('shows the paid indicator when the release has it', () => {
    expect(pnrrShareModel({ facts: facts({ paid: '9000000000' }), locale: 'ro' })?.figures[1]).toEqual({ label: 'Sume plătite', value: `9,00${NB}mld.${NB}EUR`, note: 'indicator național MIPE' })
  })

  it('serves the static image without an allocation or without facts', () => {
    expect(pnrrShareModel({ facts: facts({ allocation: null }), locale: 'ro' })).toBeNull()
    expect(pnrrShareModel({ facts: null, locale: 'ro' })).toBeNull()
  })

  it('speaks English only when asked', () => {
    const model = pnrrShareModel({ facts: facts({ paid: '9000000000' }), locale: 'en' })
    expect(model?.period).toBe('15 Oct 2026')
    expect(model?.headline).toEqual({ value: `21.41${NB}bn${NB}EUR`, label: 'plan allocation' })
    expect(model?.figures.map((figure) => figure.label)).toEqual(['EU receipts', 'Paid', 'Projects'])
    expect(model?.figures[2]?.note).toBe('3,000 marked completed')
  })

  it('never prints the release identifier', () => {
    const model = pnrrShareModel({ facts: facts(), locale: 'ro' })!
    const words = texts(checkedTree(renderPnrrShare({ data: model, locale: 'ro', assets: { logo: 'data:image/png;base64,AA==' } }))).join(' ')
    expect(words).toContain('Planul Național')
    expect(words).not.toContain('pnrr-release')
  })
})
