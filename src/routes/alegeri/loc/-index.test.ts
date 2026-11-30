import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => options,
  redirect: (target: Record<string, unknown>) => ({ redirect: target }),
}))
vi.mock('@/assets/data/uat-cui-map.csv?raw', () => ({ default: 'cui,natcode\n4305857,54975\n4288110,CJ\n' }))

const { Route } = await import('./index')
const route = Route as unknown as {
  readonly validateSearch: (search: Record<string, unknown>) => { readonly cui?: number }
  readonly beforeLoad: (input: { readonly search: { readonly cui?: number } }) => Promise<void>
}

const redirectOf = async (cui?: number, lang?: string) => {
  try {
    await route.beforeLoad({ search: { ...(cui === undefined ? {} : { cui }), ...(lang ? { lang } : {}) } })
  } catch (thrown) {
    return (thrown as { readonly redirect: Record<string, unknown> }).redirect
  }
  throw new Error('no redirect')
}

describe('/alegeri/loc?cui=, where the places search lands', () => {
  it('reads a CUI as digits, written bare, and nothing else', () => {
    expect(route.validateSearch({ cui: 4305857 })).toEqual({ cui: 4305857 })
    expect(route.validateSearch({ cui: '4305857' })).toEqual({ cui: 4305857 })
    expect(route.validateSearch({ cui: 'x' })).toEqual({ cui: undefined })
  })

  it('goes on to the place page, to the country’s map for a CUI with no place, to the front door without one', async () => {
    expect(await redirectOf(4305857)).toMatchObject({ to: '/alegeri/loc/$siruta', params: { siruta: '54975' } })
    expect(await redirectOf(4288110)).toMatchObject({ to: '/alegeri/analize', search: { tip: 'harta' } })
    expect(await redirectOf()).toMatchObject({ to: '/alegeri' })
  })

  it('keeps the reader’s explicit language', async () => {
    expect(await redirectOf(4305857, 'en')).toMatchObject({ to: '/alegeri/loc/$siruta', search: { lang: 'en' } })
    expect(await redirectOf(4288110, 'en')).toMatchObject({ search: { lang: 'en', tip: 'harta' } })
  })
})
