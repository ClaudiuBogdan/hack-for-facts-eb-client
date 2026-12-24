import { describe, expect, it } from 'vitest'
import { Route as Entities } from './entities/index'
import { Route as JusticeDeep } from './justitie/$'
import { Route as Justice } from './justitie/index'

type Thrown = { readonly options?: { readonly to?: string; readonly search?: unknown } }

/** Where an old address sends its reader, and what of the search goes along. */
function sentTo(route: { readonly options: { readonly beforeLoad?: unknown } }, search: object) {
  try {
    ;(route.options.beforeLoad as (context: object) => void)({ search })
  } catch (thrown) {
    const { to, search: carried } = (thrown as Thrown).options ?? (thrown as NonNullable<Thrown['options']>)
    return { to, search: carried }
  }
  return null
}

describe('an old address keeps the language of the link, and nothing else of it', () => {
  it.each([
    ['/entities', Entities, '/public-institutions'],
    ['/justitie', Justice, '/justice'],
    ['/justitie/dosare/1', JusticeDeep, '/justice'],
  ] as const)('%s', (_, route, to) => {
    expect(sentTo(route, { lang: 'en', nume: 'typed' })).toEqual({ to, search: { lang: 'en' } })
    expect(sentTo(route, { nume: 'typed' })).toEqual({ to, search: {} })
  })
})
