/**
 * A reader who jumps past the loaded end (End key, a dragged scrollbar, a
 * fragment link far down) while only the first part of a chunked act has
 * loaded must still get the rest. An IntersectionObserver reports nothing
 * for a jump that carries the sentinel from below the viewport to above it
 * without ever crossing it, so the fake observer here, like a browser, sends
 * only the initial entry on observe and stays silent after.
 */
import { act, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createTestQueryClient, render } from '@/test/test-utils'
import { fetchLegalRenderMock } from '../../api/legal-render-api.mock'
import {
  LEGACY_FORM_FIELDS,
  legalActDetailFixture,
} from '../../mocks/fixtures/legal-act-detail'
import { ActReadingLayout } from './legal-reader-page'

import type { LegalRenderData } from '../../lib/tldf/schemas'
import type { ReactNode } from 'react'

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  useRouterState: ({ select }: { readonly select: (state: unknown) => unknown }) =>
    select({ location: { pathname: '/legislation/acts/1', search: {} } }),
  Link: ({ children, to, ...props }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))

/** Chunk requests by index, and a hold on any chunk the test wants to release by hand. */
const requests: number[] = []
const held = new Map<number, () => void>()
const holdChunks = new Set<number>()

vi.mock('../../api/legal-render-api', () => ({
  fetchLegalRender: vi.fn(
    async (documentId: string, options: { readonly chunkIndex?: number } = {}): Promise<LegalRenderData> => {
      if (options.chunkIndex === undefined) {
        // The fixture's manifest, given a third group so a chain past part 2 can be seen.
        const base = await fetchLegalRenderMock(documentId)
        if (base.kind !== 'manifest') return base
        const [first] = base.tldf.chunks
        if (first === undefined) return base
        return {
          ...base,
          chunkCount: 4,
          tldf: { ...base.tldf, chunks: [...base.tldf.chunks, { ...first, block_id: 'jump-end-3', chunk_index: 3 }] },
        }
      }
      const index = options.chunkIndex
      requests.push(index)
      if (holdChunks.has(index)) {
        await new Promise<void>((resolve) => held.set(index, resolve))
      }
      // Part 3 reuses part 1's blocks: only its arrival matters here.
      const data = await fetchLegalRenderMock(documentId, { chunkIndex: index === 3 ? 1 : index })
      return data.kind === 'chunk' ? { ...data, chunkIndex: index } : data
    },
  ),
}))

const owning = (documentId: string): typeof legalActDetailFixture => ({
  ...legalActDetailFixture,
  documents: [
    ...legalActDetailFixture.documents,
    {
      documentId,
      versionKind: 'republicare',
      versionDate: null,
      isCanonical: false,
      title: null,
      firstPublicationDate: null,
      render: null,
      ...LEGACY_FORM_FIELDS,
    },
  ],
})

/** Where the "load the next part" sentinel sits relative to the viewport (jsdom: 768 px tall). */
let sentinelTop = 2_000
const isSentinel = (element: Element): boolean =>
  element.tagName === 'DIV' && element.firstElementChild?.matches('p[aria-live="polite"]') === true
const rectAt = (top: number): DOMRect =>
  ({ x: 0, y: top, top, bottom: top + 80, left: 0, right: 1024, width: 1024, height: 80, toJSON: () => ({}) }) as DOMRect

/** A browser's observer: one initial entry per observed element, then silence (a jump crosses nothing). */
class InitialEntryOnlyObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null
  readonly rootMargin: string = ''
  readonly scrollMargin: string = ''
  readonly thresholds: readonly number[] = [0]
  private live = true
  constructor(private readonly callback: IntersectionObserverCallback) {}
  observe(target: Element): void {
    queueMicrotask(() => {
      if (!this.live) return
      const boundingClientRect = target.getBoundingClientRect()
      const rootBounds = rectAt(0)
      const isIntersecting = boundingClientRect.top < window.innerHeight && boundingClientRect.bottom > 0
      const entry = {
        target,
        boundingClientRect,
        rootBounds: { ...rootBounds, bottom: window.innerHeight, height: window.innerHeight },
        intersectionRect: isIntersecting ? boundingClientRect : rectAt(0),
        intersectionRatio: isIntersecting ? 1 : 0,
        isIntersecting,
        time: 0,
      } as unknown as IntersectionObserverEntry
      this.callback([entry], this)
    })
  }
  unobserve(): void {}
  disconnect(): void {
    this.live = false
  }
  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
}

const originalObserver = window.IntersectionObserver

beforeEach(() => {
  requests.length = 0
  held.clear()
  holdChunks.clear()
  sentinelTop = 2_000
  window.IntersectionObserver = InitialEntryOnlyObserver as unknown as typeof IntersectionObserver
  const zero = rectAt(0)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return isSentinel(this) ? rectAt(sentinelTop) : zero
  })
})

afterEach(() => {
  window.IntersectionObserver = originalObserver
  vi.restoreAllMocks()
})

const renderChunkedAct = () =>
  render(<ActReadingLayout act={owning('100019')} docOverride="100019" lead={null} fisa={null} />, {
    queryClient: createTestQueryClient(),
  })

const partOneShown = async () => {
  await waitFor(() => expect(requests).toEqual([1]), { timeout: 15_000 })
  await waitFor(() => expect(document.body.textContent).toContain('Afișate 1 din 3 părți'), { timeout: 15_000 })
}

/** The reader jumps: the sentinel is now above the viewport, and the page fires its scroll events. */
const jumpPastTheEnd = (scrollEvents = 1) => {
  sentinelTop = -5_000
  act(() => {
    for (let i = 0; i < scrollEvents; i += 1) window.dispatchEvent(new Event('scroll'))
  })
}

describe('chunked reader: a jump past the loaded end', () => {
  it('loads the next part when the reader jumps past the sentinel without crossing it', async () => {
    renderChunkedAct()
    await partOneShown()

    jumpPastTheEnd()

    await waitFor(() => expect(requests).toContain(2), { timeout: 15_000 })
  }, 60_000)

  it('asks for each part once, one at a time, and goes on to the end while the reader stays past it', async () => {
    holdChunks.add(2)
    renderChunkedAct()
    await partOneShown()

    // Several scroll events before React commits: still one request for part 2.
    jumpPastTheEnd(3)
    await waitFor(() => expect(held.has(2)).toBe(true), { timeout: 15_000 })
    jumpPastTheEnd(2)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    // Part 3 waits for part 2: no parallel burst.
    expect(requests).toEqual([1, 2])

    await act(async () => {
      held.get(2)?.()
    })
    // The reader is still past the end, with no further scroll: part 3 follows on its own.
    await waitFor(() => expect(requests).toEqual([1, 2, 3]), { timeout: 15_000 })
    await waitFor(() => expect(document.body.textContent).toContain('3 părți afișate integral'), { timeout: 15_000 })
    expect(requests).toEqual([1, 2, 3])
  }, 60_000)

  it('loads nothing more for a reader still above the sentinel', async () => {
    renderChunkedAct()
    await partOneShown()

    act(() => {
      window.dispatchEvent(new Event('scroll'))
      window.dispatchEvent(new Event('resize'))
    })
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50))
    })
    expect(requests).toEqual([1])
  }, 60_000)
})
