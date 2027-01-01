import { describe, expect, it, vi } from 'vitest'
import { indexedLinks } from '@/test/route-head'

vi.mock('@/config/env', () => ({ getSiteUrl: () => 'https://transparenta.eu' }))

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
}))

vi.mock('@/lib/i18n', async (importOriginal) => {
  const { i18n } = await import('@lingui/core')
  return { ...(await importOriginal<Record<string, unknown>>()), translatorFor: () => i18n }
})

const { proposalSearch } = await import('@/features/national-budget/proposal-search')
const { Route } = await import('./national-budget.2027.proiect')
const route = Route as unknown as {
  readonly ssr: boolean
  readonly headers: () => Record<string, string>
  readonly head: (input: { readonly match: { readonly context: { readonly locale: string }; readonly pathname: string; readonly search: Record<string, unknown> } }) => {
    readonly links: readonly { readonly rel: string; readonly href: string }[]
    readonly meta: readonly Record<string, string>[]
  }
}

describe('2027 state budget proposal', () => {
  it('indexes the proposal and canonicalizes filtered views', () => {
    expect(route.ssr).toBe(true)
    const match = { context: { locale: 'ro' }, pathname: '/national-budget/2027/proiect', search: {} }
    const head = route.head({ match })
    const canonical = { rel: 'canonical', href: 'https://transparenta.eu/national-budget/2027/proiect' }
    expect(head.links).toEqual([{ rel: 'stylesheet', href: expect.any(String) }, ...indexedLinks(canonical.href)])
    expect(head.meta[0]?.title).toContain('2027 – Proiect de lege')
    expect(head.meta).toContainEqual({ name: 'robots', content: 'index,follow' })
    expect(head.meta).toContainEqual({ property: 'og:url', content: canonical.href })
    const image = head.meta.find(tag => tag.property === 'og:image')?.content
    expect(image).toMatch(/^https:\/\/transparenta\.eu\/assets\/images\/buget-2027/)
    expect(head.meta).toContainEqual({ name: 'twitter:image', content: image })
    const filtered = route.head({ match: { ...match, search: { vedere: 'cine' } } })
    expect(filtered.links).toEqual([{ rel: 'stylesheet', href: expect.any(String) }, canonical])
    expect(filtered.meta).toContainEqual({ name: 'robots', content: 'noindex,follow' })
    expect(route.headers()).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
  })

  it('keeps the axis of a code, the selected reference, and the filtered table in a shareable address', () => {
    const view = { vedere: 'cine', baza: 'prognoza', lista: 'institutii', ordine: 'diferenta', sens: 'schimbat', q: 'scoli' }
    expect(proposalSearch({ ...view, linie: 'i65', tracking: true })).toEqual({ ...view, linie: 'i65' })
    expect(proposalSearch({ linie: 'd65', baza: 'initial' })).toEqual({ linie: 'd65', baza: 'initial' })
    expect(proposalSearch({ linie: 'i03' }).linie).toBe('i03')
  })

  it('drops bad values without interpreting absent fields as an amount', () => {
    expect(proposalSearch({ vedere: 'ce' })).toEqual({ vedere: 'ce' })
    expect(proposalSearch({ vedere: 'bad', linie: '65', baza: '2026', q: 2, sens: 1, lista: false, ordine: ['x'] })).toEqual({})
    expect(proposalSearch({ linie: 'd650', q: 'x'.repeat(100) })).toEqual({ q: 'x'.repeat(80) })
  })
})

describe('table links', () => {
  it('keeps only the supported directions and sort keys', () => {
    for (const sens of ['crestere','scadere','schimbat']) {
      for (const ordine of ['diferenta','procent','nume']) expect(proposalSearch({sens,ordine})).toEqual({sens,ordine})
    }
  })
})
