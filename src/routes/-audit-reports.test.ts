import { describe, expect, it, vi } from 'vitest'
import { Route } from './audit-reports'
import { auditCounties, auditSearchSchema } from '@/features/court-audits/search'

vi.mock('@/lib/i18n', () => ({ translatorFor: () => ({ _: (message: string) => message }) }))

describe('audit reports route', () => {
  it('renders on the server and keeps the national list out of search', async () => {
    const head = await Route.options.head?.({ match: { context: { locale: 'ro' }, pathname: '/audit-reports' } } as never)
    expect(Route.options.ssr).toBe(true)
    expect(head?.meta).toContainEqual({ title: 'Rapoarte de audit ale Curții de Conturi — Transparenta.eu' })
    expect(head?.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    expect(head?.meta).toContainEqual({ name: 'description', content: expect.any(String) })
  })

  it('drops invalid parameters independently and accepts both year boundaries', () => {
    const current = new Date().getFullYear()
    expect(auditSearchSchema.parse({ page: -1, year: 2010, county: 'Exemplu', kind: 'example', q: 'x'.repeat(101) })).toEqual({})
    expect(auditSearchSchema.parse({ q: 112, kind: 'follow-up' })).toEqual({ q: '112', kind: 'follow-up' })
    expect(auditSearchSchema.parse({ q: {}, year: [2024], page: [2], kind: 'other', county: 'Cluj' })).toEqual({ county: 'Cluj' })
    expect(auditSearchSchema.parse({ q: ' Cluj\n Napoca' })).toEqual({ q: 'Cluj Napoca' })
    expect(auditSearchSchema.parse({ q: ['abc', 'cluj'], year: '2024' })).toEqual({ year: 2024 })
    // The clock is no bound; an address with a later year finds nothing, and the filter shows it.
    expect(auditSearchSchema.parse({ year: current + 1 }).year).toBe(current + 1)
    for (const year of [2011, current]) expect(auditSearchSchema.parse({ year }).year).toBe(year)
    const counties = auditCounties()
    expect(new Set(counties.map(({ value }) => value)).size).toBe(42)
    for (const { value } of counties) expect(value).toMatch(/^[a-zA-Z-]+$/)
  })
})
