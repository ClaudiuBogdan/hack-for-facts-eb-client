/**
 * One document's outline is that record's own content, public in full (owner clarification of the
 * 1 December 2026 paging rule): the reader's table of contents reads every outline page as it
 * reads the first, with no session, so a long act (the Fiscal Code) keeps its whole TOC for a
 * reader who is not signed in.
 *
 * Exercised through the real transport (`graphqlQuery`), over a fetch that answers the way the
 * API does once the outline is open: 100 entries a page, whatever page size is asked.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({
  createLogger: vi.fn(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() })),
}))
vi.mock('@/config/env', () => ({ getApiBaseUrl: vi.fn(() => 'https://api.example.com') }))

import { configureBrowserApi } from '@/lib/api/request-credentials'
import { fetchLegalOutlineLive } from './legal-outline-api.live'

const DOCUMENT_ID = '171282'
const ENTRY_COUNT = 250
const SERVED_PAGE = 100

const entry = (orderIndex: number) => ({
  documentId: DOCUMENT_ID,
  path: `/art${orderIndex}`,
  nodeKind: 'articol',
  label: `Articolul ${orderIndex}`,
  numberKey: String(orderIndex),
  numberStatus: null,
  depth: 6,
  orderIndex,
  charStart: null,
  charEnd: null,
})

function jsonResponse(body: unknown): Response {
  return { ok: true, status: 200, statusText: 'OK', text: vi.fn().mockResolvedValue(JSON.stringify(body)) } as unknown as Response
}

describe('a document’s outline is read in full without a session', () => {
  const sent: { readonly after: unknown; readonly authorization: string | null }[] = []
  const getBearer = vi.fn(async () => 'token')

  beforeEach(() => {
    sent.length = 0
    getBearer.mockClear()
    // A browser with a signed-in session available: a gated read would ask for its token.
    configureBrowserApi({ getBearer })
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      const { variables } = JSON.parse(String(init.body)) as { variables: { after: string | null } }
      sent.push({ after: variables.after, authorization: new Headers(init.headers).get('authorization') })
      const start = variables.after ? Number(variables.after) : 0
      const end = Math.min(start + SERVED_PAGE, ENTRY_COUNT)
      return jsonResponse({
        data: {
          legalDocumentOutline: {
            entries: Array.from({ length: end - start }, (_, index) => entry(start + index)),
            next: end < ENTRY_COUNT ? String(end) : null,
          },
        },
      })
    }))
  })

  it('follows every outline cursor to the end, each page public, and returns the whole TOC', async () => {
    const outline = await fetchLegalOutlineLive(DOCUMENT_ID)

    expect(outline).toHaveLength(ENTRY_COUNT)
    expect(new Set(outline.map((item) => item.path)).size).toBe(ENTRY_COUNT)
    expect(sent.map((request) => request.after)).toEqual([null, '100', '200'])
    expect(sent.map((request) => request.authorization)).toEqual([null, null, null])
    expect(getBearer).not.toHaveBeenCalled()
  })
})
