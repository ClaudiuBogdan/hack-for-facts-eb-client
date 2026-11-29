import { describe, expect, it } from 'vitest'
import {
  isEntityPageStateVariant,
  resolveEntityPageCanonicalPathname,
  resolveEntityPageIndexability,
  resolveEntityPageRouteHeadContract,
  resolveEntityPageRoutePolicy,
  resolveEntityPageShareImagePathname,
} from './entity-page-route-policy'

describe('isEntityPageStateVariant', () => {
  const keys = ['lang', 'year', 'view', 'normalization']

  it('treats the bare page and its language twin as the page itself', () => {
    expect(isEntityPageStateVariant(undefined, keys)).toBe(false)
    expect(isEntityPageStateVariant({}, keys)).toBe(false)
    expect(isEntityPageStateVariant({ lang: 'en' }, keys)).toBe(false)
  })

  it('treats any of the page own view keys as a variant', () => {
    expect(isEntityPageStateVariant({ year: 2023 }, keys)).toBe(true)
    expect(isEntityPageStateVariant({ lang: 'en', view: 'ins' }, keys)).toBe(true)
  })

  it('ignores keys the page does not own', () => {
    expect(isEntityPageStateVariant({ utm_source: 'x', q: 'cluj' }, keys)).toBe(false)
  })
})

describe('entity-page-route-policy', () => {
  it('keeps /entities as the indexed canonical owner', () => {
    expect(
      resolveEntityPageCanonicalPathname({
        routeId: 'entities',
        cui: '4305857',
      }),
    ).toBe('/entities/4305857')
    expect(
      resolveEntityPageShareImagePathname({
        routeId: 'entities',
        cui: '4305857',
      }),
    ).toBe('/entities/4305857/share-image.png')
    expect(
      resolveEntityPageIndexability({
        routeId: 'entities',
        cui: '4305857',
      }),
    ).toBe(true)
  })

  it('keeps /primarie non-canonical and non-indexable during migration', () => {
    expect(
      resolveEntityPageCanonicalPathname({
        routeId: 'primarie',
        cui: '4305857',
      }),
    ).toBe('/entities/4305857')
    expect(
      resolveEntityPageShareImagePathname({
        routeId: 'primarie',
        cui: '4305857',
      }),
    ).toBe('/entities/4305857/share-image.png')
    expect(
      resolveEntityPageIndexability({
        routeId: 'primarie',
        cui: '4305857',
      }),
    ).toBe(false)
  })

  it('encodes and trims the cui in generated pathnames', () => {
    const policy = resolveEntityPageRoutePolicy({
      routeId: 'primarie',
      cui: ' 12/34 ',
    })

    expect(policy).toEqual({
      routeId: 'primarie',
      canonicalPathname: '/entities/12%2F34',
      shareImagePathname: '/entities/12%2F34/share-image.png',
      isIndexable: false,
    })
  })

  it('builds an explicit route-head contract from route policy and caller context', () => {
    const seoSnapshot = {
      cui: '4305857',
      name: 'MUNICIPIUL CLUJ-NAPOCA',
    }

    expect(
      resolveEntityPageRouteHeadContract({
        routeId: 'primarie',
        cui: '4305857',
        requestOrigin: 'https://transparenta.eu',
        localeSearchContext: { lang: 'en' },
        seoSnapshot,
      }),
    ).toEqual({
      cui: '4305857',
      routePolicy: {
        routeId: 'primarie',
        canonicalPathname: '/entities/4305857',
        shareImagePathname: '/entities/4305857/share-image.png',
        isIndexable: false,
      },
      requestOrigin: 'https://transparenta.eu',
      localeSearchContext: { lang: 'en' },
      seoSnapshot,
    })
  })
})
