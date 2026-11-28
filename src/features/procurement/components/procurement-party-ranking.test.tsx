import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { mapPartyBucket } from '../api/graphql/procurement-mappers'
import { ProcurementPartyRanking } from './procurement-party-ranking'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string> }) => {
    let href = to
    for (const [key, value] of Object.entries(params ?? {})) href = href.replace(`$${key}`, value)
    return <a href={href}>{children}</a>
  },
  useSearch: () => ({}),
}))

const bucket = (key: string, displayKind: string, displayName: string | null) => ({ key, kind: 'top', displayKind, displayName, recordCount: '4', withValueCount: '4', valueSum: '1000', shareOfScope: '0.25' })

/**
 * An institution's slice ranking of its direct-purchase suppliers (root, 24
 * November 2026; PROC-KR9T): a supplier's page names a sole trader by the
 * registry's full name, so only a supplier served as a company links to it.
 */
describe('ProcurementPartyRanking — direct-purchase suppliers', () => {
  it('links a company to its page, and says a masked or code-only supplier as plain text', () => {
    const rows = [
      mapPartyBucket(bucket('14837428', 'company', 'FLORARIA IRIS SRL') as never, 'direct_acquisition', 'supplier'),
      mapPartyBucket(bucket('30111222', 'person_masked', 'Ion P*** PFA') as never, 'direct_acquisition', 'supplier'),
      mapPartyBucket(bucket('30111223', 'code_only', null) as never, 'direct_acquisition', 'supplier'),
      // A company the API served with no name: its code, never a link to a page that would name it.
      mapPartyBucket(bucket('4305857', 'company', null) as never, 'direct_acquisition', 'supplier'),
    ]
    const page = renderToStaticMarkup(<ProcurementPartyRanking title="Furnizori" rows={rows} kind="supplier" grain="direct_acquisition" />)
    expect(page).toContain('href="/procurement/suppliers/14837428"')
    expect(page).toContain('Ion P*** PFA (CUI 30111222)')
    expect(page).toContain('CUI 30111223 (nume nepublicat)')
    expect(page).not.toContain('href="/procurement/suppliers/30111222"')
    expect(page).not.toContain('href="/procurement/suppliers/30111223"')
    expect(page).toContain('CUI 4305857 (denumire indisponibilă în registrul firmelor)')
    expect(page).not.toContain('href="/procurement/suppliers/4305857"')
  })

  it('never hides a contract award’s reserved groups behind „more": the card’s limit counts firms, the groups unranked', () => {
    const firms = Array.from({ length: 6 }, (_, index) => mapPartyBucket(bucket(String(1001 + index), 'company', `FIRMA ${index + 1} SRL`) as never, 'contract', 'supplier'))
    const groups = [mapPartyBucket(bucket('withheld', 'withheld', null) as never, 'contract', 'supplier'), mapPartyBucket(bucket('joint', 'joint', null) as never, 'contract', 'supplier')]
    const html = renderToStaticMarkup(<ProcurementPartyRanking title="Furnizori" rows={[...firms, ...groups]} kind="supplier" grain="contract" />)
    expect(html).toContain('Furnizori nenumiți')
    expect(html).toContain('Contracte în asociere, neatribuite unei firme')
    expect(html).toContain('FIRMA 5 SRL')
    expect(html).not.toContain('FIRMA 6 SRL')
  })

  it('links a contract supplier only as a company the API names, and an institution as before (owner, 28 November 2026)', () => {
    const named = mapPartyBucket(bucket('14837428', 'company', 'FLORARIA IRIS SRL') as never, 'contract', 'supplier', new Map([['supplier:14837428', 'SPINE NAME']]))
    expect(renderToStaticMarkup(<ProcurementPartyRanking title="Furnizori" rows={[named]} kind="supplier" grain="contract" />)).toContain('href="/procurement/suppliers/14837428"')
    // A company the API serves with no name, and a masked one: no page, nor a pair view, even in an embedded slice.
    for (const row of [
      mapPartyBucket(bucket('14837428', 'company', null) as never, 'contract', 'supplier', new Map([['supplier:14837428', 'SPINE NAME']])),
      mapPartyBucket(bucket('30111222', 'person_masked', 'Ion P*** PFA') as never, 'contract', 'supplier'),
    ]) {
      const html = renderToStaticMarkup(<ProcurementPartyRanking title="Furnizori" rows={[row]} kind="supplier" grain="contract" pairScope={{ kind: 'authority', cui: '4305857' } as never} />)
      expect(html).not.toContain('href=')
      expect(html).not.toContain('SPINE NAME')
    }
    const authority = mapPartyBucket(bucket('4204003', 'authority', 'Institutul Clinic Fundeni') as never, 'direct_acquisition', 'authority', new Map([['authority:4204003', 'Institutul Clinic Fundeni']]))
    expect(renderToStaticMarkup(<ProcurementPartyRanking title="Instituții" rows={[authority]} kind="authority" grain="direct_acquisition" />)).toContain('href="/procurement/institutions/4204003"')
  })
})
