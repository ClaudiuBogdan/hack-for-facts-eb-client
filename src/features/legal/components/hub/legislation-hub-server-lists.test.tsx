import { act, type ReactNode } from 'react'
import { dehydrate, hydrate, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ServedText } from '../../lib/legal-hub-codes'
import { HUB_CODES } from '../../lib/legal-hub-codes'
import { hubChangesCountKey, hubChangesKey, hubCodesHeldKey, hubCodesKey } from '../../lib/legal-hub-lists'
import { bucharestToday } from '../../lib/legal-coverage'
import { changesWindow } from './legislation-hub-lib'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  useHydrated: (await importOriginal<typeof import('@tanstack/react-router')>()).useHydrated,
  Link: ({ children, to, params, search, className }: { readonly children: ReactNode; readonly to: string; readonly params?: Record<string, string>; readonly search?: unknown; readonly className?: string }) => (
    <a href={to.replace('$actId', params?.actId ?? '')} className={className} data-language={typeof search === 'function' ? search({ lang: 'en', clasament: 'citate' }).lang : undefined}>
      {children}
    </a>
  ),
}))
vi.mock('../../api/legal-hub-codes-api', () => ({ fetchHubCodesTexts: vi.fn(() => new Promise(() => undefined)), fetchHubCodesFormDates: vi.fn(() => new Promise(() => undefined)) }))
vi.mock('../../api/legal-changes-api', () => ({ fetchRecentChangesPage: vi.fn(() => new Promise(() => undefined)), fetchRecentChangesCount: vi.fn(() => new Promise(() => undefined)) }))

import { ChangesBand } from './legislation-hub-bands'
import { CodesBand } from './legislation-hub-codes-band'

const TEXTS = new Map<string, ServedText | null>(HUB_CODES.map((code) => [code.actId, { canonicalDocumentId: `f${code.actId}`, newerNotAvailable: 0, versionDate: '2026-05-03' }]))
const { since, until } = changesWindow(bucharestToday())
const CHANGES = {
  items: ['121318', '53515'].map((actId) => ({ eventId: `e${actId}`, eventKind: 'modificare', effectiveDate: '2026-12-01', eventSource: 'portal', sourceAct: null, actId, displayCitation: `OUG nr. ${actId}`, status: null })),
  endCursor: null,
}

const page = (queryClient: QueryClient) => (
  <QueryClientProvider client={queryClient}>
    <CodesBand />
    <ChangesBand />
  </QueryClientProvider>
)
function serverClient(held: readonly string[]) {
  const queryClient = new QueryClient()
  queryClient.setQueryData(hubCodesKey, TEXTS)
  queryClient.setQueryData(hubCodesHeldKey, held)
  queryClient.setQueryData(hubChangesKey(until), CHANGES)
  queryClient.setQueryData(hubChangesCountKey(since, until), 7)
  return queryClient
}
const actLinks = (box: Element) => [...box.querySelectorAll('a')].map((link) => link.getAttribute('href')).filter((href) => href?.startsWith('/legislation/acts/'))

let root: Root | null = null
async function open(client: QueryClient) {
  const box = document.createElement('div')
  box.innerHTML = renderToString(page(client))
  document.body.append(box)
  const before = { links: actLinks(box), nodes: [...box.querySelectorAll('a')], text: box.textContent }
  const errors: unknown[] = []
  const browser = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  hydrate(browser, dehydrate(client))
  await act(async () => {
    root = hydrateRoot(box, page(browser), { onRecoverableError: (error) => errors.push(error) })
  })
  return { box, before, errors }
}

/** The hub's lists in the server's HTML, and the same rows once the browser has the page. */
describe('the hub lists the server filled', () => {
  beforeEach(() => void (document.body.innerHTML = ''))
  afterEach(() => {
    act(() => root?.unmount())
    root = null
  })

  it('are links in the HTML: the six codes a reader sees first, and the newest changes', async () => {
    const { before, box, errors } = await open(serverClient([]))
    expect(before.links).toEqual([...HUB_CODES.slice(0, 6).map((code) => `/legislation/acts/${code.actId}`), '/legislation/acts/121318', '/legislation/acts/53515'])
    expect(before.text).toContain('Codul fiscal')
    // An English page leads to the acts' English pages.
    expect(before.nodes.filter((node) => node.getAttribute('href')?.startsWith('/legislation/acts/') && node.getAttribute('data-language') !== 'en')).toEqual([])
    expect(errors).toEqual([])
    expect(before.nodes.filter((node) => !node.isConnected)).toEqual([])
    expect(box.textContent).toBe(before.text)
  })

  it('a code held back is written in the HTML without its link, and has it once the page is the browser\'s', async () => {
    const { before, box, errors } = await open(serverClient(['33629']))
    expect(before.links).not.toContain('/legislation/acts/33629')
    expect(before.text).toContain('Codul civil')
    expect(errors).toEqual([])
    expect(actLinks(box)).toContain('/legislation/acts/33629')
    expect(box.textContent).toBe(before.text)
  })
})
