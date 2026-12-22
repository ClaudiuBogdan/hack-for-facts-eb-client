import { describe, expect, it, vi } from 'vitest'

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
  readonly head: (input: { readonly match: { readonly context: { readonly locale: string }; readonly pathname: string } }) => {
    readonly links: readonly { readonly rel: string; readonly href: string }[]
    readonly meta: readonly Record<string, string>[]
  }
}

describe('2027 state budget proposal', () => {
  it('renders for readers and does not index a draft as the enacted budget', () => {
    expect(route.ssr).toBe(true)
    const head = route.head({ match: { context: { locale: 'ro' }, pathname: '/national-budget/2027/proiect' } })
    expect(head.links).toEqual([{ rel: 'stylesheet', href: expect.any(String) }])
    expect(head.meta[0]?.title).toContain('2027')
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex, follow' })
    expect(route.headers()).toMatchObject({ 'Cache-Control': 'private, no-store', 'CDN-Cache-Control': 'no-store' })
  })

  it('keeps the axis of a code, the selected reference, and the filtered table in a shareable address', () => {
    const view = { baza: 'prognoza', lista: 'institutii', ordine: 'diferenta', sens: 'schimbat', q: 'scoli' }
    expect(proposalSearch({ ...view, linie: 'i65', tracking: true })).toEqual({ ...view, linie: 'i65' })
    expect(proposalSearch({ linie: 'd65', baza: 'initial' })).toEqual({ linie: 'd65', baza: 'initial' })
    expect(proposalSearch({ linie: 'i03' }).linie).toBe('i03')
  })

  it('drops bad values without interpreting absent fields as an amount', () => {
    expect(proposalSearch({ linie: '65', baza: '2026', q: 2, sens: 1, lista: false, ordine: ['x'] })).toEqual({})
    expect(proposalSearch({ linie: 'd650', q: 'x'.repeat(100) })).toEqual({ q: 'x'.repeat(80) })
  })
})
