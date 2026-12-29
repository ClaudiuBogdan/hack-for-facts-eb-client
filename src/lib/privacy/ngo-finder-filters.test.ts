import { describe, expect, it } from 'vitest'
import { withoutFinderFilters } from './ngo-finder-filters'
import { sanitizeJusticeTelemetryString } from './sensitive-route-sanitizer'

const SITE = 'https://transparenta.eu'
const FILTERED = `${SITE}/ngos/registry?county=CLUJ&cui=12345678&neighbours=yes&locality=a%26b&income=zero&trend=rising&activity=active%2Cunclear&relation=labc%2Cnone&groups=hidden&page=2`

describe('withoutFinderFilters', () => {
  it('takes the advanced filters out of the registry’s address and leaves the rest', () => {
    expect(withoutFinderFilters(FILTERED)).toBe(`${SITE}/ngos/registry?county=CLUJ&page=2`)
    expect(withoutFinderFilters('/ngos/registry?activity=active')).toBe('/ngos/registry')
    expect(withoutFinderFilters('failed on "/ngos/registry/?cui=12345678#top" twice')).toBe('failed on "/ngos/registry/#top" twice')
    expect(withoutFinderFilters(`${SITE}/ngos/registry?%63ui=12345678&lang=en`)).toBe(`${SITE}/ngos/registry?lang=en`)
  })

  it('finds them in an address nested in another, however often it was escaped', () => {
    const once = encodeURIComponent('/ngos/registry?county=CLUJ&locality=a%26b&cui=12345678')
    expect(withoutFinderFilters(`/cookies?redirect=${once}&lang=en`)).toBe(`/cookies?redirect=${encodeURIComponent('/ngos/registry?county=CLUJ')}&lang=en`)
    const twice = encodeURIComponent(encodeURIComponent('/ngos/registry?cui=12345678&page=2'))
    expect(withoutFinderFilters(`/cookies?redirect=${twice}`)).toBe(`/cookies?redirect=${encodeURIComponent(encodeURIComponent('/ngos/registry?page=2'))}`)
  })

  it('finds them where the address was escaped in part, or written in HTML', () => {
    expect(withoutFinderFilters('/cookies?redirect=/ngos/registry%3Flocality%3DTurda%26county%3DCLUJ%26activity%3Dactive&lang=en')).toBe('/cookies?redirect=/ngos/registry%3Fcounty%3DCLUJ&lang=en')
    expect(withoutFinderFilters('/cookies?redirect=/ngos/registry?county=CLUJ%26locality=Turda%26page=2')).toBe('/cookies?redirect=/ngos/registry?county=CLUJ%26page=2')
    expect(withoutFinderFilters('<a href="/ngos/registry?county=CLUJ&amp;activity=active&amp;page=2">')).toBe('<a href="/ngos/registry?county=CLUJ&amp;page=2">')
  })

  it.each([`${SITE}/ngos/registry?county=CLUJ&status=Radiat`, `${SITE}/procurement/analytics?activity=1&cui=2`, '/ngos/12345678', 'income=zero'])('leaves %s as it was', (address) => {
    expect(withoutFinderFilters(address)).toBe(address)
  })

  it('runs on every string an error report sends', () => {
    expect(sanitizeJusticeTelemetryString(`Navigated to ${FILTERED}`)).toBe(`Navigated to ${SITE}/ngos/registry?county=CLUJ&page=2`)
  })
})
