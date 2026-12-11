import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { getRouter } from '@/router'
import { registerTelemetryRouteMatcher, routeSafeProperties, telemetryAddress, telemetryPath } from './telemetry-address'
import { sanitizeJusticeTelemetryString } from './sensitive-route-sanitizer'

/**
 * TEL-001, PostHog back on (owner, 11 December 2026): an address leaves for PostHog only as its route template, the two public
 * institution routes' own code, and three campaign tags of a fixed shape. Nothing of the input is copied through.
 * The route templates are the real route tree's (`getRouter()` registers its matcher in the browser).
 */

const ORIGIN = 'https://transparenta.eu'
// A company's code (8 digits); and a public institution's.
const CODE = '14837428'
const INSTITUTION = '4267117'

/** The code's digits, anywhere in the output, once everything but digits is removed; or any run of five digits or more. */
const leaks = (out: string, code = CODE) => out.replace(/[^0-9]/gu, '').includes(code) || /\d{5,}/u.test(out)

let matcher: Parameters<typeof registerTelemetryRouteMatcher>[0] = null

beforeAll(() => {
  getRouter()
  // Kept to restore after the tests that remove it.
  matcher = registerTelemetryRouteMatcher(null)
  registerTelemetryRouteMatcher(matcher)
})

afterEach(() => {
  registerTelemetryRouteMatcher(matcher)
})

describe('telemetryPath (TEL-001)', () => {
  it.each([
    ['/companies/14837428', '/companies/$cui'],
    ['/procurement/suppliers/14837428', '/procurement/suppliers/$cui'],
    ['/procurement/contract-awards/winners/14837428', '/procurement/contract-awards/winners/$cui'],
    ['/entities/4267117/share-image.png', '/entities/$cui/share-image.png'],
    ['/entities/group/4267117,4305857', '/entities/group/$cuis'],
    ['/entities/', '/entities'],
    ['/', '/'],
  ])('%s → %s', (input, expected) => {
    expect(telemetryPath(input)).toBe(expected)
  })

  it('keeps a public institution’s own code, digits only, on its budget page alone (owner, 11 December 2026)', () => {
    expect(telemetryPath(`/entities/${INSTITUTION}`)).toBe(`/entities/${INSTITUTION}`)
    expect(telemetryPath(`/entities/RO${INSTITUTION}`)).toBe('/entities/$cui')
    expect(telemetryPath('/entities/12345678901')).toBe('/entities/$cui')
    // The site also links companies and NGOs there ('Vezi-l ca cumpărător'): a template (owner, second ruling).
    expect(telemetryPath(`/procurement/institutions/${INSTITUTION}`)).toBe('/procurement/institutions/$cui')
  })

  it('treats a path no page answers as unmatched, not as the nearest page (the router matches fuzzily)', () => {
    expect(telemetryPath(`/companies/${CODE}/foo`)).toBe('/(unmatched)')
    expect(telemetryPath(`/entities/${INSTITUTION}/x`)).toBe('/(unmatched)')
  })

  it('names no input for a path no page answers, and fails closed without a matcher or on an error', () => {
    expect(leaks(telemetryPath(`/no/such/page/${CODE}`))).toBe(false)
    registerTelemetryRouteMatcher(null)
    expect(telemetryPath(`/companies/${CODE}`)).toBe('/(unmatched)')
    registerTelemetryRouteMatcher(() => {
      throw new Error('boom')
    })
    expect(telemetryPath(`/companies/${CODE}`)).toBe('/(error)')
    // A template is the route tree's own text (`/api/v1/graphql`, `/buget-national-2026`); one holding what no route definition does is not trusted.
    registerTelemetryRouteMatcher(() => ({ routeId: '/companies/$cui', fullPath: `/companies/%31%34 ${CODE}`, params: {} }))
    expect(telemetryPath(`/companies/${CODE}`)).toBe('/(unmatched)')
  })
})

describe('telemetryAddress (TEL-001)', () => {
  it('keeps the origin, the template and the three campaign tags of a same-origin address; nothing else', () => {
    expect(telemetryAddress(`${ORIGIN}/companies/${CODE}?lang=en&utm_source=newsletter&utm_medium=email&utm_campaign=dec-2026&utm_term=x&gclid=abc#top`, ORIGIN)).toBe(
      `${ORIGIN}/companies/$cui?utm_source=newsletter&utm_medium=email&utm_campaign=dec-2026`,
    )
    expect(telemetryAddress(`/procurement/suppliers/${CODE}`, ORIGIN)).toBe(`${ORIGIN}/procurement/suppliers/$cui`)
    expect(telemetryAddress(`${ORIGIN}/entities/${INSTITUTION}?utm_campaign=winter2026`, ORIGIN)).toBe(`${ORIGIN}/entities/${INSTITUTION}?utm_campaign=winter2026`)
  })

  it.each([`utm_campaign=${CODE}`, 'utm_campaign=Newsletter', `utm_source=${'a'.repeat(41)}`, 'utm_source=a%20b', 'utm_medium=a.b', 'utm_source='])(
    'drops a campaign tag of the wrong shape: %s',
    (query) => {
      expect(telemetryAddress(`${ORIGIN}/?${query}`, ORIGIN)).toBe(`${ORIGIN}/`)
    },
  )

  it('keeps only the origin of another site’s address, and fails closed on what it cannot read', () => {
    expect(telemetryAddress(`https://www.google.com/search?q=SRL+${CODE}`, ORIGIN)).toBe('https://www.google.com')
    expect(telemetryAddress(`https://user:pw@evil.example:8443/companies/${CODE}`, ORIGIN)).toBe('https://evil.example:8443')
    expect(telemetryAddress('javascript:alert(1)', ORIGIN)).toBe(`${ORIGIN}/(error)`)
    expect(telemetryAddress('http://[::1', ORIGIN)).toBe(`${ORIGIN}/(error)`)
  })
})

/** Every spelling of a party address the reviews found (Sol, 25 November 2026), around `{C}`; and their kin. */
const KNOWN = [
  '/procurement/supplier%73/%23{C}',
  '/companie%73/%3F{C}',
  '/cookies?redirect=%2Fprocurement%2Fsuppliers%2F%252f{C}',
  '/cookies?redirect=%2Fprocurement%2Fsuppliers%2F14%253F837428',
  '/cookies?redirect=%2525252Fprocurement%2525252Fsuppliers%2525252F{C}',
  '/procurement/suppliers/%2f{C}',
  '/procurement/suppliers/%2F{C}',
  '/procurement/suppliers;x=1/{C}',
  '/procurement/suppliers/{C};v=1',
  'https://transparenta.eu\\procurement\\suppliers\\{C}',
  '/procurement/suppliers%5C{C}',
  '/procurement//suppliers/{C}',
  '/procurement/suppliers//{C}',
  '/procurement/suppliers/./{C}',
  '/procurement/suppliers/other/../{C}',
  '/procurement/suppliers/%2e/{C}',
  '/procurement/suppliers/{C}.',
  '/other/../companies/{C}',
  '//transparenta.eu/companies/{C}',
  '/companies/analytics/../{C}',
  '/companies/analytics%3F/../{C}',
  '/companies/search#/../{C}',
  "https://transparenta.eu/procurement/suppliers/'{C}'",
  '/procurement/analytics?furnizor%20=%20{C}',
  'https://user:pw@transparenta.eu:8443/PROCUREMENT/Winners/{C}',
  '/procurement/suppli\ters/{C}',
  '/procurement/suppli\ners/{C}',
  '%2Fprocurement%2Fsuppli%09ers%2F{C}',
  '/companies/analytics%3F{C}',
  '/companies/search%23{C}',
  '/procurement/procedures/companies/search%23{C}',
].map((spelling) => spelling.split('{C}').join(CODE))

/** A small seeded generator: the same inputs on every run, many shapes. */
function* generated(count: number): Generator<string> {
  let seed = 20261211
  const next = (n: number) => {
    seed = (seed * 1103515245 + 12345) % 2 ** 31
    return seed % n
  }
  const prefixes = ['/procurement/suppliers/', '/companies/', '/procurement/contract-awards/winners/', '/procurement/analytics?furnizor=', '/procurement/analytics?cumparator=', '/cookies?redirect=/companies/', '/?q=', '/procurement/analytics?tip=directe&x=', '/charts/', '/ngos/', '/pnrr/organizatii/', '/public-enterprises/', '/intreprinderi-publice/', '/primarie/', '/procurement/institutions/', '/entities/group/']
  const spell = [
    (c: string) => c,
    (c: string) => encodeURIComponent(encodeURIComponent(c)),
    (c: string) => [...c].map((d) => `%${d.charCodeAt(0).toString(16)}`).join(''),
    (c: string) => [...c].map((d) => String.fromCharCode(0xff10 + Number(d))).join(''),
    (c: string) => `${c.slice(0, 3)}-${c.slice(3)}`,
    (c: string) => `'${c}'`,
    (c: string) => `%23${c}`,
    (c: string) => `%3F${c}`,
    (c: string) => `RO${c}`,
  ]
  const wrap = [
    (u: string) => u,
    (u: string) => u.toUpperCase(),
    (u: string) => u.split('/').join('\\'),
    (u: string) => u.split('/').join('//'),
    (u: string) => `${ORIGIN}${u}`,
    (u: string) => encodeURIComponent(u),
    (u: string) => `/cookies?redirect=${encodeURIComponent(encodeURIComponent(u))}`,
    (u: string) => `${u}#/../x`,
    (u: string) => `${u};p=1`,
    (u: string) => `${ORIGIN}/?utm_campaign=${encodeURIComponent(u)}`,
    (u: string) => `see ${u} now`,
    (u: string) => ` ${u} `,
    (u: string) => `line\n${u}\nend`,
    (u: string) => `a\r\n${u}`,
    (u: string) => `\t${u}\t`,
    // The next line names a code: an address running on across the line break must not swallow its label.
    (u: string) => `${u}\nCUI ${CODE} x`,
  ]
  for (let index = 0; index < count; index += 1) {
    const prefix = prefixes[next(prefixes.length)]!
    yield wrap[next(wrap.length)]!(`${prefix}${spell[next(spell.length)]!(CODE)}`)
  }
}

describe('no address keeps a party code (TEL-001 property)', () => {
  const inputs = [...KNOWN, ...generated(600)]

  it.each(KNOWN)('telemetryAddress drops the code from %s', (input) => {
    expect(leaks(telemetryAddress(input, ORIGIN))).toBe(false)
  })

  it('telemetryAddress and telemetryPath, on every known and generated spelling', () => {
    const bad = inputs.flatMap((input) => [telemetryAddress(input, ORIGIN), telemetryPath(input)].filter((out) => leaks(out)).map((out) => `${input} → ${out}`))
    expect(bad).toEqual([])
  })

  it('every PostHog address field, nested or not, on every known and generated spelling', () => {
    const bad = inputs.filter((input) => {
      const event = routeSafeProperties(
        {
          event: '$pageview',
          properties: { $current_url: input, $pathname: input, $referrer: input, $prev_pageview_pathname: input, $initial_person_info: { r: input, u: input }, $session_entry_url: input, message: input, nested: { detail: input } },
          $set_once: { $initial_current_url: input, $initial_pathname: input, $initial_referrer: input, $initial_utm_campaign: input },
        },
        ORIGIN,
      )
      return leaks(JSON.stringify(event))
    })
    expect(bad).toEqual([])
  })
})

describe('routeSafeProperties (TEL-001)', () => {
  it('maps the address fields by key, drops the title, the keyword and the campaign fields outside the three tags, and scrubs free text', () => {
    const out = routeSafeProperties(
      {
        $current_url: `${ORIGIN}/procurement/suppliers/${CODE}?utm_source=newsletter&furnizor=${CODE}`,
        $pathname: `/companies/${CODE}`,
        $host: 'transparenta.eu',
        $referrer: `https://www.google.com/search?q=SRL+${CODE}&gclid=x`,
        $referring_domain: 'www.google.com',
        $search_engine: 'google',
        ph_keyword: `srl ${CODE}`,
        title: `Example SRL (CUI ${CODE})`,
        utm_source: 'newsletter',
        utm_campaign: CODE,
        utm_term: 'x',
        gclid: 'abc',
        $prev_pageview_pathname: `/companies/${CODE}`,
        $initial_person_info: { r: '$direct', u: `${ORIGIN}/companies/${CODE}` },
        $session_entry_url: `${ORIGIN}/entities/${INSTITUTION}`,
        $session_entry_utm_medium: 'email',
        $session_entry_fbclid: 'x',
        note: `see /companies/${CODE}`,
        q: 'Cluj',
        chart_id: '7f3c2a10-2b4e-4b0a-9d55-0b6e4a1c2d33',
        $set_once: { $initial_pathname: `/companies/${CODE}`, $initial_utm_source: 'newsletter', $initial_gclid: 'x', $initial_title: 'Example SRL' },
      },
      ORIGIN,
    )
    expect(out).toEqual({
      $current_url: `${ORIGIN}/procurement/suppliers/$cui?utm_source=newsletter`,
      $pathname: '/companies/$cui',
      $host: 'transparenta.eu',
      $referrer: 'https://www.google.com',
      $referring_domain: 'www.google.com',
      $search_engine: 'google',
      utm_source: 'newsletter',
      $prev_pageview_pathname: '/companies/$cui',
      $initial_person_info: { r: '$direct', u: `${ORIGIN}/companies/$cui` },
      // The institution's code stays: the free-text scrub never runs over a template (it masks what follows `/institutions/`).
      $session_entry_url: `${ORIGIN}/entities/${INSTITUTION}`,
      $session_entry_utm_medium: 'email',
      note: expect.not.stringContaining(CODE) as unknown,
      q: expect.not.stringContaining('Cluj') as unknown,
      $set_once: { $initial_pathname: '/companies/$cui', $initial_utm_source: 'newsletter' },
    })
  })

  it('keeps an institution’s code under /entities in every address field, and none under /procurement/institutions', () => {
    const out = routeSafeProperties({ $current_url: `${ORIGIN}/entities/${INSTITUTION}`, $pathname: `/entities/${INSTITUTION}`, $referrer: `${ORIGIN}/procurement/institutions/${CODE}` }, ORIGIN)
    expect(out).toEqual({ $current_url: `${ORIGIN}/entities/${INSTITUTION}`, $pathname: `/entities/${INSTITUTION}`, $referrer: `${ORIGIN}/procurement/institutions/$cui` })
  })

  it('sends no foreign host that holds a code, and maps an address padded with spaces or split by a newline', () => {
    expect(telemetryAddress(`https://ro${CODE}.example.com/a`, ORIGIN)).toBe(`${ORIGIN}/(error)`)
    const out = routeSafeProperties({ a: ` /primarie/${CODE}`, b: `/intreprinderi-publice/${CODE}?x=1 `, c: `${ORIGIN}/ngos/${CODE}\nnext`, d: `Navigated to ${ORIGIN}/public-enterprises/${CODE}` }, ORIGIN)
    expect(JSON.stringify(out)).not.toContain(CODE)
  })

  it('drops an address field that is not text, and never throws on a cycle or depth', () => {
    const cyclic: Record<string, unknown> = { $current_url: 42 }
    cyclic.self = cyclic
    expect(() => routeSafeProperties(cyclic, ORIGIN)).not.toThrow()
    expect(routeSafeProperties({ $current_url: 42 }, ORIGIN)).toEqual({})
    let deep: Record<string, unknown> = { $current_url: `${ORIGIN}/companies/${CODE}` }
    for (let level = 0; level < 20; level += 1) deep = { nested: deep }
    expect(leaks(JSON.stringify(routeSafeProperties(deep, ORIGIN)))).toBe(false)
  })
})

describe('review findings (TEL-001 review B, 11 December 2026)', () => {
  it.each(['1483-7428', '1483_7428', '1850_1011_2345_6', 'a1b2c3d4e5'])('a campaign tag holds at most four digits in all: %s is dropped', (value) => {
    expect(telemetryAddress(`${ORIGIN}/?utm_campaign=${value}`, ORIGIN)).toBe(`${ORIGIN}/`)
    expect(routeSafeProperties({ utm_campaign: value, $initial_utm_source: value }, ORIGIN)).toEqual({})
  })

  it('keeps an institution’s code only on its exact page, not under a deeper path no page answers', () => {
    expect(telemetryPath(`/entities/${INSTITUTION}/extra/more`)).not.toContain(INSTITUTION)
    expect(telemetryPath(`/procurement/institutions/${INSTITUTION}/extra`)).not.toContain(INSTITUTION)
    expect(telemetryPath(`/entities/${INSTITUTION}`)).toBe(`/entities/${INSTITUTION}`)
  })

  it('maps an address inside longer text, on any route family, and its query', () => {
    const out = routeSafeProperties(
      {
        note: `see ${ORIGIN}/intreprinderi-publice/${CODE}?nume=Ion+Popescu and /ngos/${CODE} or /pnrr/organizatii/${CODE}.`,
        nested: { message: `GET failed {"href":"${ORIGIN}/pnrr/organizatii/${CODE}?nume=Ion+Popescu"}` },
      },
      ORIGIN,
    )
    expect(JSON.stringify(out)).not.toContain(CODE)
    expect(JSON.stringify(out)).not.toContain('Popescu')
  })

  it('drops a key that is an address or holds a code', () => {
    expect(routeSafeProperties({ [`/companies/${CODE}`]: 1, [`${ORIGIN}/pnrr/organizatii/${CODE}`]: true, [`x${CODE}`]: 1, ok: 1 }, ORIGIN)).toEqual({ ok: 1 })
  })

  it('leaves the SDK’s random ids whole: the long-digit mask must not break a uuid', () => {
    const uuid = '01a265e7-5015-77c2-84ad-123456789012'
    expect(routeSafeProperties({ uuid, $session_id: uuid, $pageview_id: uuid, $window_id: uuid, $device_id: uuid, distinct_id: uuid, $insert_id: 'k9x2p4', other: `x ${CODE}123` }, ORIGIN)).toEqual({
      uuid,
      $session_id: uuid,
      $pageview_id: uuid,
      $window_id: uuid,
      $device_id: uuid,
      distinct_id: uuid,
      $insert_id: 'k9x2p4',
      other: expect.not.stringContaining(`${CODE}123`) as unknown,
    })
  })
})

describe('delta review of the fix commit (root, 11 December 2026)', () => {
  it.each(['Example SRL\nCUI 14837428', 'x\nsuppliers/14837428', 'x\nfurnizor=14837428', 'Example SRL\r\nCUI 14837428', 'Example SRL\tCUI 14837428', 'line one\r\nline two'])(
    'keeps the line breaks of free text, so the scrubs read it as before: %j',
    (text) => {
      const out = routeSafeProperties({ text }, ORIGIN).text
      expect(out).toBe(sanitizeJusticeTelemetryString(text))
      expect(out).not.toContain(CODE)
    },
  )

  it('maps each address inside text once, to its exact template', () => {
    expect(
      routeSafeProperties(
        {
          a: `err ${ORIGIN}/ngos/${CODE} x`,
          b: `see /ngos/${CODE} now`,
          c: `GET failed {"href":"${ORIGIN}/pnrr/organizatii/${CODE}?nume=Ion+Popescu"}`,
          d: `first\n/procurement/suppli\ters/${CODE}`,
          e: `/procurement/suppli\ters/${CODE}`,
        },
        ORIGIN,
      ),
    ).toEqual({
      a: `err ${ORIGIN}/ngos/$cui x`,
      b: 'see /ngos/$cui now',
      c: `GET failed {"href":"${ORIGIN}/pnrr/organizatii/$cui"}`,
      d: 'first\n/procurement/suppliers/$cui',
      e: '/procurement/suppliers/$cui',
    })
  })
})

describe('verify review of the delta fix (root, 11 December 2026)', () => {
  it.each([
    [`GET /api/x\nCUI ${CODE} not found`, 'GET /(unmatched) _ not found'],
    [`see /\nCUI ${CODE}`, 'see /(unmatched) _'],
    [`at https://x.ro/a\nCUI ${CODE}`, 'at https://x.ro _'],
  ])('reads a named code on the line after an address before the address takes the line break: %j', (text, expected) => {
    expect(routeSafeProperties({ text }, ORIGIN).text).toBe(expected)
  })

  it('sends no filter hash: a hash of the whole filter gives back a code that differs from the defaults', () => {
    expect(routeSafeProperties({ filter_hash: '1a2b3c4d', fn_codes_len: 2, $set: { filter_hash: 'x' } }, ORIGIN)).toEqual({ fn_codes_len: 2, $set: {} })
  })
})

describe('chart ids (owner, 11 December 2026, after the third review)', () => {
  it('sends no chart or series id: a chart built from a link takes a hash of an institution’s code or a filter as its id', () => {
    expect(
      routeSafeProperties({ chart_id: '1a2b3c4d', new_chart_id: '7f3c2a10-2b4e-4b0a-9d55-0b6e4a1c2d33', series_id: '9e8d7c6b', annotation_id: '0b6e4a1c-2b4e-4b0a-9d55-7f3c2a102d33', view: 'config', occurrences: 2 }, ORIGIN),
    ).toEqual({ annotation_id: '0b6e4a1c-2b4e-4b0a-9d55-7f3c2a102d33', view: 'config', occurrences: 2 })
  })
})

