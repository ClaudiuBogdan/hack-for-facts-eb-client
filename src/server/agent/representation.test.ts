import { describe, expect, it } from 'vitest'
import {
  passesRouterHtmlCheck,
  prefersMarkdown,
  readMarkdownRequest,
  REPRESENTATION_HEADER,
  routeAgentRequest,
  stripMarkdownSuffix,
} from './representation'

describe('prefersMarkdown', () => {
  it.each([
    ['text/markdown', true],
    ['text/markdown, text/html;q=0.9', true],
    ['text/html, text/markdown', true],
    ['text/html, text/markdown;q=0.5', false],
    ['text/markdown;q=0', false],
    ['text/html,application/xhtml+xml,*/*;q=0.8', false],
    ['*/*', false],
    ['application/json', false],
  ])('%s → %s', (accept, expected) => {
    expect(prefersMarkdown(accept)).toBe(expected)
  })

  it('is false without a header', () => {
    expect(prefersMarkdown(null)).toBe(false)
  })
})

describe('passesRouterHtmlCheck', () => {
  it('mirrors the router: text/html or */* anywhere, and no header at all', () => {
    expect(passesRouterHtmlCheck(null)).toBe(true)
    expect(passesRouterHtmlCheck('text/html')).toBe(true)
    expect(passesRouterHtmlCheck('image/png, */*;q=0.1')).toBe(true)
    expect(passesRouterHtmlCheck('application/json')).toBe(false)
    expect(passesRouterHtmlCheck('text/plain')).toBe(false)
  })
})

describe('stripMarkdownSuffix', () => {
  it('maps a page address with .md to the page, and nothing else', () => {
    expect(stripMarkdownSuffix('/entities/4267117.md')).toBe('/entities/4267117')
    expect(stripMarkdownSuffix('/entities/4267117')).toBeNull()
    expect(stripMarkdownSuffix('/.md')).toBeNull()
    expect(stripMarkdownSuffix('/x/.md')).toBeNull()
  })
})

const request = (url: string, init: RequestInit = {}) => new Request(`https://transparenta.eu${url}`, init)

describe('routeAgentRequest', () => {
  it('turns a markdown request into a marked HTML request the router accepts', () => {
    const routed = routeAgentRequest(request('/entities/1?year=2023', { headers: { accept: 'text/markdown' } }))

    expect(routed.headers.get('accept')).toBe('text/html')
    expect(readMarkdownRequest(routed)).toBe('accept')
    expect(new URL(routed.url).pathname).toBe('/entities/1')
    expect(new URL(routed.url).search).toBe('?year=2023')
  })

  it('strips a .md suffix and marks the request, whatever its Accept', () => {
    const routed = routeAgentRequest(request('/entities/1.md?lang=en', { headers: { accept: '*/*' } }))

    expect(new URL(routed.url).pathname).toBe('/entities/1')
    expect(new URL(routed.url).search).toBe('?lang=en')
    expect(readMarkdownRequest(routed)).toBe('suffix')
  })

  it('serves any other agent Accept as HTML instead of the router 500, keeping its own types first', () => {
    const routed = routeAgentRequest(request('/entities/1', { headers: { accept: 'application/json' } }))

    expect(routed.headers.get('accept')).toBe('application/json, text/html;q=0.01')
    expect(passesRouterHtmlCheck(routed.headers.get('accept'))).toBe(true)
    expect(readMarkdownRequest(routed)).toBeNull()
  })

  it('leaves a browser request and every POST untouched', () => {
    const browser = request('/entities/1', { headers: { accept: 'text/html,*/*;q=0.8' } })
    const post = request('/api/v1/graphql', { method: 'POST', headers: { accept: 'text/markdown' }, body: '{}' })

    expect(routeAgentRequest(browser)).toBe(browser)
    expect(routeAgentRequest(post)).toBe(post)
  })

  it('drops a marker a client sent itself', () => {
    const routed = routeAgentRequest(request('/entities/1', { headers: { accept: 'text/html', [REPRESENTATION_HEADER]: 'accept' } }))

    expect(readMarkdownRequest(routed)).toBeNull()
  })
})
