/**
 * A reader who jumps past the loaded end (End key, a dragged scrollbar, a
 * fragment link far down) while only the first part of a chunked act has
 * loaded must still get the rest. An IntersectionObserver reports nothing
 * for a jump that carries the sentinel from below the viewport to above it
 * without ever crossing it, so the fake observer here, like a browser, sends
 * only the initial entry on observe and stays silent after.
 *
 * Every way of loading a part keeps to the same rules: a part is fetched
 * only while it waits (or after it failed, by the retry), never again once
 * on screen, and one part at a time.
 */
import { notifyManager } from '@tanstack/react-query'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createTestQueryClient, render } from '@/test/test-utils'
import { fetchLegalRenderMock } from '../../api/legal-render-api.mock'
import { classifyRenderFailure, LegalRenderFailureError } from '../../lib/legal-render-error'
import {
  LEGACY_FORM_FIELDS,
  legalActDetailFixture,
} from '../../mocks/fixtures/legal-act-detail'
import { ActReadingLayout } from './legal-reader-page'

import type { LegalRenderData } from '../../lib/tldf/schemas'
import type { ReactNode } from 'react'

/** What the page's quoting tool is told of the text. */
let toldOfText = ''
let textSettled: () => boolean = () => false
vi.mock('../../agent/use-legal-act-agent-tools', () => ({
  useLegalActAgentTools: (told: { readonly text: { readonly status: string }; readonly textSettled: () => boolean }) => {
    toldOfText = told.text.status
    textSettled = told.textSettled
  },
}))

/** Whether the reader comes back to the start they left. The hook asks the router itself, which has only stand-ins here. */
let leftAtStart = false
vi.mock('../../hooks/use-left-at-start', () => ({ useLeftAtStart: () => leftAtStart }))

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

/** What the app's logger was asked to report as an error, each argument as text (an Error by its message). */
const loggedErrors = vi.hoisted((): string[] => [])
vi.mock('@/lib/logger', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/logger')>()
  return {
    ...original,
    createLogger: (args: Parameters<typeof original.createLogger>[0]) => {
      const real = original.createLogger(args)
      return {
        ...real,
        error: (...call: Parameters<typeof real.error>) => {
          loggedErrors.push(call.map((arg) => (arg instanceof Error ? arg.message : JSON.stringify(arg))).join(' '))
          real.error(...call)
        },
      }
    },
  }
})

/**
 * Chunk requests by index; a hold on any chunk the test wants to release by
 * hand; chunks whose next request fails once (with the render lane's
 * transport error, with a plain Error, with a payload of the wrong kind, or
 * with an answer of the server's);
 * and the base (manifest) calls.
 */
const requests: number[] = []
const held = new Map<number, () => void>()
const holdChunks = new Set<number>()
const failOnce = new Set<number>()
const failPlainOnce = new Set<number>()
const wrongKindOnce = new Set<number>()
const answerOnce = new Map<number, { readonly status: number; readonly error: string }>()
let baseCalls = 0
/** What the server answers from now on for the whole text: closed (it does not say that it exists), or one of a single part. */
let wholeText: 'as it was' | 'closed' | 'replaced' = 'as it was'
/** Keeps the next answer for the whole text back until the test lets it go. */
let holdWhole: Promise<void> | null = null
/** A second text in parts, with the blocks of the first. */
const TWIN = '100019b'
const fixtureOf = (documentId: string) => (documentId === TWIN ? '100019' : documentId)
/** The text that took its place, of another generation. */
const replaced = <T extends { readonly generation: { readonly run_id: number } }>(tldf: T): T => ({ ...tldf, generation: { ...tldf.generation, run_id: tldf.generation.run_id + 1 } })

vi.mock('../../api/legal-render-api', () => ({
  fetchLegalRender: vi.fn(
    async (
      documentId: string,
      options: { readonly chunkIndex?: number; readonly signal?: AbortSignal } = {},
    ): Promise<LegalRenderData> => {
      if (options.chunkIndex === undefined) {
        baseCalls += 1
        if (holdWhole !== null) await holdWhole
        if (wholeText === 'closed') throw new LegalRenderFailureError(classifyRenderFailure(404, { ok: false, error: 'NOT_FOUND', message: 'test' }, documentId))
        // The fixture's manifest, given a third group so a chain past part 2 can be seen.
        const base = await fetchLegalRenderMock(fixtureOf(documentId))
        if (base.kind !== 'manifest') return base
        if (wholeText === 'replaced') return { ...base, chunkCount: 2, tldf: { ...replaced(base.tldf), chunks: base.tldf.chunks.slice(0, 1) } }
        const [first] = base.tldf.chunks
        if (first === undefined) return base
        return {
          ...base,
          chunkCount: 4,
          tldf: {
            ...base.tldf,
            // A refetch brings the same generation and text, so the same reader key,
            // as a new object (a field outside the key and the pin changes).
            ...(baseCalls > 1 && { compiler_version: `refetch-${String(baseCalls)}` }),
            chunks: [...base.tldf.chunks, { ...first, block_id: 'jump-end-3', chunk_index: 3 }],
          },
        }
      }
      const index = options.chunkIndex
      requests.push(index)
      if (holdChunks.has(index)) {
        // A held part never answers on its own; like the live lane, it gives up only when its signal aborts.
        await new Promise<void>((resolve, reject) => {
          held.set(index, resolve)
          options.signal?.addEventListener('abort', () => {
            const reason: unknown = options.signal?.reason
            const message = reason instanceof Error ? reason.message : 'This operation was aborted'
            reject(new LegalRenderFailureError({ kind: 'transport', documentId, message: `Render request failed: ${message}`, retryable: true }))
          })
        })
      }
      if (failOnce.delete(index)) {
        throw new LegalRenderFailureError({ kind: 'transport', documentId, message: 'Render request failed: test', retryable: true })
      }
      if (failPlainOnce.delete(index)) {
        throw new Error('boom-detail: socket hang up')
      }
      const refusal = answerOnce.get(index)
      if (refusal !== undefined) {
        answerOnce.delete(index)
        throw new LegalRenderFailureError(classifyRenderFailure(refusal.status, { ok: false, error: refusal.error, message: 'test' }, documentId))
      }
      if (wrongKindOnce.delete(index)) {
        // The base read's manifest, where a chunk was asked for.
        return fetchLegalRenderMock(documentId)
      }
      // Part 3 reuses part 1's blocks: only its arrival matters here.
      const data = await fetchLegalRenderMock(fixtureOf(documentId), { chunkIndex: index === 3 ? 1 : index })
      return data.kind === 'chunk' ? { ...data, chunkIndex: index, tldf: wholeText === 'replaced' ? replaced(data.tldf) : data.tldf } : data
    },
  ),
}))

const owning = (...documentIds: readonly string[]): typeof legalActDetailFixture => ({
  ...legalActDetailFixture,
  documents: [
    ...legalActDetailFixture.documents,
    ...documentIds.map((documentId) => ({
      documentId,
      versionKind: 'republicare',
      versionDate: null,
      isCanonical: false,
      title: null,
      firstPublicationDate: null,
      render: null,
      ...LEGACY_FORM_FIELDS,
    })),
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
  failOnce.clear()
  failPlainOnce.clear()
  wrongKindOnce.clear()
  answerOnce.clear()
  wholeText = 'as it was'
  holdWhole = null
  loggedErrors.length = 0
  baseCalls = 0
  sentinelTop = 2_000
  window.IntersectionObserver = InitialEntryOnlyObserver as unknown as typeof IntersectionObserver
  const zero = rectAt(0)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return isSentinel(this) ? rectAt(sentinelTop) : zero
  })
})

afterEach(() => {
  vi.useRealTimers()
  window.IntersectionObserver = originalObserver
  vi.restoreAllMocks()
})

const renderChunkedAct = ({ nod }: { readonly nod?: string } = {}) => {
  const queryClient = createTestQueryClient()
  const page = (docOverride: string) => <ActReadingLayout act={owning('100019', '100023', TWIN)} docOverride={docOverride} {...(nod !== undefined && { nod })} lead={null} fisa={null} />
  const view = render(page('100019'), { queryClient })
  return { ...view, queryClient, show: (docOverride: string) => view.rerender(page(docOverride)) }
}

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100))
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

describe('chunked reader: each part fetched once, in order', () => {
  it('never fetches a part already on screen again when the manifest comes back as a new object', async () => {
    const { queryClient } = renderChunkedAct()
    await partOneShown()
    const textBefore = document.querySelector('#reader-content')?.textContent ?? ''
    expect(textBefore.length).toBeGreaterThan(0)

    // A repeat request for part 1 would fail: it must not be made at all.
    failOnce.add(1)
    await act(async () => {
      await queryClient.invalidateQueries()
    })
    await waitFor(() => expect(baseCalls).toBeGreaterThan(1), { timeout: 15_000 })
    await settle()

    expect(requests).toEqual([1])
    expect(document.body.textContent).not.toContain('nu s-a încărcat')
    expect(document.querySelector('#reader-content')?.textContent ?? '').toBe(textBefore)
  }, 60_000)

  it('chains a ?nod= deep link one part at a time', async () => {
    const chunk2 = await fetchLegalRenderMock('100019', { chunkIndex: 2 })
    const nod = chunk2.kind === 'chunk' ? (chunk2.tldf.blocks[0]?.id ?? '') : ''
    expect(nod).not.toBe('')
    holdChunks.add(1)
    renderChunkedAct({ nod })

    // The chain knows its target once the outline answers; part 1 is still loading.
    await screen.findByRole('navigation', { name: /Cuprinsul actului/ }, { timeout: 15_000 })
    await waitFor(() => expect(held.has(1)).toBe(true), { timeout: 15_000 })
    await settle()
    expect(requests).toEqual([1])

    await act(async () => {
      held.get(1)?.()
    })
    await waitFor(() => expect(requests).toEqual([1, 2]), { timeout: 15_000 })
    await settle()
    // The target is in part 2: the chain stops there.
    expect(requests).toEqual([1, 2])
  }, 60_000)

  it('keeps the next-part button in place but idle while a part loads', async () => {
    holdChunks.add(2)
    renderChunkedAct()
    await partOneShown()

    const next = screen.getByRole('button', { name: /Încarcă partea următoare/ })
    fireEvent.click(next)
    await waitFor(() => expect(held.has(2)).toBe(true), { timeout: 15_000 })

    // Part 2 is loading: the button stays where it was, says it is unavailable, and starts nothing.
    const waiting = screen.getByRole('button', { name: /Încarcă partea următoare/ })
    fireEvent.click(waiting)
    await settle()
    expect(requests).toEqual([1, 2])
    expect(waiting).toHaveAttribute('aria-disabled', 'true')

    await act(async () => {
      held.get(2)?.()
    })
    await waitFor(() => expect(document.body.textContent).toContain('Afișate 2 din 3 părți'), { timeout: 15_000 })
    const ready = screen.getByRole('button', { name: /Încarcă partea următoare/ })
    expect(ready).not.toHaveAttribute('aria-disabled')
    fireEvent.click(ready)
    await waitFor(() => expect(requests).toEqual([1, 2, 3]), { timeout: 15_000 })
  }, 60_000)

  it('asks for a failed part exactly once more when the reader retries it', async () => {
    failOnce.add(2)
    renderChunkedAct()
    await partOneShown()

    jumpPastTheEnd()
    const retry = await screen.findByRole('button', { name: /Reîncearcă partea 2/ }, { timeout: 15_000 })
    expect(requests).toEqual([1, 2])

    fireEvent.click(retry)
    fireEvent.click(retry)
    await waitFor(() => expect(document.body.textContent).not.toContain('nu s-a încărcat'), { timeout: 15_000 })
    await settle()
    expect(requests.filter((index) => index === 2)).toHaveLength(2)
  }, 60_000)

  it('gives up on a part that has not answered after 30 seconds, and asks for it again on retry', async () => {
    holdChunks.add(2)
    renderChunkedAct()
    await partOneShown()

    // Only the timers are faked, and only from here: the click, the request and its time limit all start synchronously.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    fireEvent.click(screen.getByRole('button', { name: /Încarcă partea următoare/ }))
    expect(held.has(2)).toBe(true)
    expect(document.body.textContent).toContain('Se încarcă partea 2 din 3')

    // One moment short of the limit, the part is still loading.
    await act(async () => {
      vi.advanceTimersByTime(29_999)
    })
    expect(screen.queryByRole('button', { name: /Reîncearcă partea 2/ })).toBeNull()

    await act(async () => {
      vi.advanceTimersByTime(1)
    })
    vi.useRealTimers()

    // The part failed: the retry card replaces the loading line, in plain words.
    const retry = await screen.findByRole('button', { name: /Reîncearcă partea 2/ }, { timeout: 15_000 })
    const text = document.body.textContent ?? ''
    expect(text).not.toContain('Se încarcă partea')
    expect(text).toContain('nu a sosit în 30 de secunde')
    expect(text).not.toMatch(/Render request failed|abort|timed out|timeout/i)

    // A retry asks for the part again, with a fresh limit; this time it answers.
    holdChunks.delete(2)
    fireEvent.click(retry)
    await waitFor(() => expect(document.body.textContent).toContain('Afișate 2 din 3 părți'), { timeout: 15_000 })
    expect(requests).toEqual([1, 2, 2])
    expect(screen.getByRole('button', { name: /Încarcă partea următoare/ })).not.toHaveAttribute('aria-disabled')
  }, 60_000)
})

describe('chunked reader: a failed part says only that it failed', () => {
  const TECHNICAL = /Render request failed|Error|boom-detail|socket|unexpected|payload|manifest|TLDF/

  /**
   * Part 2 fails once; the retry card is its title, the retry button and the source link — no message line, no
   * technical text — and a retry asks for the part again and shows it.
   */
  const failPartTwoThenRetry = async () => {
    renderChunkedAct()
    await partOneShown()

    jumpPastTheEnd()
    const retry = await screen.findByRole('button', { name: /Reîncearcă partea 2/ }, { timeout: 15_000 })
    const title = screen.getByText('O parte a textului nu s-a încărcat')
    const card = title.closest('div')
    const cardText = card?.textContent ?? ''
    expect(cardText).toContain('Reîncearcă partea 2')
    expect(cardText).not.toMatch(TECHNICAL)
    // No message paragraph: the only paragraphs are the title and the source link's.
    const messageLines = [...(card?.querySelectorAll('p') ?? [])].filter((p) => p !== title && p.querySelector('a') === null)
    expect(messageLines).toHaveLength(0)

    fireEvent.click(retry)
    await waitFor(() => expect(document.body.textContent).toContain('Afișate 2 din 3 părți'), { timeout: 15_000 })
    expect(requests.filter((index) => index === 2)).toHaveLength(2)
  }

  it('shows no message line, and no transport detail, when a part fails in transport', async () => {
    failOnce.add(2)
    await failPartTwoThenRetry()
    // The render lane logs its own failures; the reader does not report them twice.
    expect(loggedErrors.join('\n')).not.toContain('Render request failed')
  }, 60_000)

  it('shows no message line, and no error text, when a part fails with a plain Error, and logs the detail', async () => {
    failPlainOnce.add(2)
    await failPartTwoThenRetry()
    expect(loggedErrors.some((entry) => entry.includes('boom-detail'))).toBe(true)
  }, 60_000)

  it('shows no message line when a part answers with a payload of the wrong kind, and logs the kind', async () => {
    wrongKindOnce.add(2)
    await failPartTwoThenRetry()
    expect(loggedErrors.some((entry) => entry.includes('manifest'))).toBe(true)
  }, 60_000)
})

describe('chunked reader: a part the server answers with a refusal', () => {
  const textOnPage = () => document.querySelector('#reader-content [id^="tldf-"]')

  it('takes the whole text away when the text is closed, until the document is opened again', async () => {
    const view = renderChunkedAct()
    await partOneShown()
    expect(textOnPage()).not.toBeNull()

    answerOnce.set(2, { status: 403, error: 'RENDER_RESTRICTED' })
    jumpPastTheEnd()
    await screen.findByText('Textul acestui document este restricționat', undefined, { timeout: 15_000 })
    expect(document.querySelector('[id^="tldf-"]')).toBeNull()
    expect(toldOfText).toBe('failed')
    expect(screen.queryByRole('button', { name: /Reîncearcă|Încarcă partea/ })).toBeNull()

    // The list of its parts answered again on the same opening (a reconnection) does not bring it back.
    await act(() => view.queryClient.invalidateQueries({ queryKey: ['legal', 'render'] }))
    await settle()
    expect(document.querySelector('[id^="tldf-"]')).toBeNull()

    // Another text of the act is not touched by it, and the way back asks for this one anew.
    sentinelTop = 2_000
    view.show('100023')
    await waitFor(() => expect(textOnPage()).not.toBeNull(), { timeout: 15_000 })
    const asked = requests.length
    view.show('100019')
    await waitFor(() => expect(document.body.textContent).toContain('Afișate 1 din 3 părți'), { timeout: 15_000 })
    expect(textOnPage()).not.toBeNull()
    expect(requests.length).toBeGreaterThan(asked)
  }, 60_000)

  it('does not take away the text open now when a part asked for before it was left is refused late', async () => {
    holdChunks.add(2)
    const view = renderChunkedAct()
    await partOneShown()
    answerOnce.set(2, { status: 403, error: 'RENDER_RESTRICTED' })
    jumpPastTheEnd()
    await waitFor(() => expect(held.has(2)).toBe(true))
    sentinelTop = 2_000
    view.show('100023')
    await waitFor(() => expect(textOnPage()).not.toBeNull(), { timeout: 15_000 })
    // The same text opened again, with an answer of its own.
    view.show('100019')
    await waitFor(() => expect(document.body.textContent).toContain('Afișate 1 din 3 părți'), { timeout: 15_000 })
    await act(async () => held.get(2)?.())
    await settle()
    expect(answerOnce.has(2)).toBe(false)
    expect(textOnPage()).not.toBeNull()
  }, 60_000)

  it('keeps a refused text away when a part of the text left before it is refused late', async () => {
    holdChunks.add(2)
    const view = renderChunkedAct()
    await partOneShown()
    jumpPastTheEnd()
    await waitFor(() => expect(held.has(2)).toBe(true))
    holdChunks.clear()
    sentinelTop = 2_000
    view.show(TWIN)
    await waitFor(() => expect(document.body.textContent).toContain('Afișate 1 din 3 părți'), { timeout: 15_000 })
    answerOnce.set(2, { status: 403, error: 'RENDER_RESTRICTED' })
    jumpPastTheEnd()
    await screen.findByText('Textul acestui document este restricționat', undefined, { timeout: 15_000 })
    answerOnce.set(2, { status: 403, error: 'RENDER_RESTRICTED' })
    await act(async () => held.get(2)?.())
    await settle()
    expect(answerOnce.has(2)).toBe(false)
    expect(document.querySelector('[id^="tldf-"]')).toBeNull()
  }, 60_000)

  it.each([
    ['no such part', 404, 'NOT_FOUND'],
    ['no text to serve', 409, 'RENDER_UNAVAILABLE'],
  ])('asks for the whole text again after %s, and takes it away when that is refused too', async (_what, status, error) => {
    renderChunkedAct()
    await partOneShown()
    expect(toldOfText).toBe('ready')
    answerOnce.set(2, { status, error })
    wholeText = 'closed'
    let answer: () => void = () => undefined
    holdWhole = new Promise((resolve) => (answer = resolve))
    jumpPastTheEnd()
    await waitFor(() => expect(baseCalls).toBe(2), { timeout: 15_000 })
    // Nothing is quoted while the question is open, nor after.
    await waitFor(() => expect(toldOfText).toBe('loading'))
    await act(async () => answer())
    await waitFor(() => expect(document.querySelector('[id^="tldf-"]')).toBeNull(), { timeout: 15_000 })
    expect(toldOfText).toBe('failed')
    expect(screen.queryByRole('button', { name: /Reîncearcă partea|Încarcă partea/ })).toBeNull()
  }, 60_000)

  it.each([
    ['as it was', 'ready'],
    ['closed', 'failed'],
    ['replaced', 'ready'],
  ] as const)('tells the quoting tool at once that the text is asked for again, and that it is %s', async (whole, told) => {
    const view = renderChunkedAct()
    await partOneShown()
    expect(textSettled()).toBe(true)
    // The query's word to the page is held back: the tool asks the query itself.
    const words: (() => void)[] = []
    notifyManager.setScheduler((word) => void words.push(word))
    try {
      wholeText = whole
      const asked = view.queryClient.invalidateQueries({ queryKey: ['legal', 'render'] })
      expect([toldOfText, textSettled()]).toEqual(['ready', false])
      await asked
      // Refused or another one, and the page still shows the text, whether or not it was drawn again meanwhile.
      if (whole !== 'as it was') expect([textSettled(), textOnPage() !== null]).toEqual([false, true])
    } finally {
      notifyManager.setScheduler((word) => void setTimeout(word))
    }
    await act(async () => words.forEach((word) => word()))
    await waitFor(() => expect(toldOfText).toBe(told))
    expect(textSettled()).toBe(whole !== 'closed')
  }, 60_000)

  it('has nothing of a text on the page as soon as a part is refused', async () => {
    holdChunks.add(2)
    renderChunkedAct()
    await partOneShown()
    answerOnce.set(2, { status: 403, error: 'RENDER_RESTRICTED' })
    jumpPastTheEnd()
    await waitFor(() => expect(held.has(2)).toBe(true))
    held.get(2)?.()
    // No timer and no other task in between.
    for (let i = 0; i < 20; i += 1) await Promise.resolve()
    expect(answerOnce.has(2)).toBe(false)
    expect(document.querySelector('[id^="tldf-"]')).toBeNull()
    expect(toldOfText).toBe('failed')
  }, 60_000)

  it('starts anew with the text that took the place of one of more parts', async () => {
    renderChunkedAct()
    await partOneShown()
    answerOnce.set(2, { status: 404, error: 'NOT_FOUND' })
    wholeText = 'replaced'
    jumpPastTheEnd()
    // Only the new text, of one part, is at its end.
    await screen.findByText(/Sfârșitul textului/, undefined, { timeout: 15_000 })
    expect(textOnPage()).not.toBeNull()
    expect(screen.queryByRole('button', { name: /Reîncearcă partea/ })).toBeNull()
  }, 60_000)

  it('leaves the part failed, and the others shown, when the whole text is answered as it was', async () => {
    renderChunkedAct()
    await partOneShown()
    answerOnce.set(2, { status: 404, error: 'NOT_FOUND' })
    jumpPastTheEnd()
    await screen.findByRole('button', { name: /Reîncearcă partea 2/ }, { timeout: 15_000 })
    await settle()
    expect(baseCalls).toBe(2)
    await waitFor(() => expect(toldOfText).toBe('ready'))
    expect(textOnPage()).not.toBeNull()
    expect(screen.getByRole('button', { name: /Reîncearcă partea 2/ })).toBeInTheDocument()
  }, 60_000)

  it('leaves a reader who comes back to its start there, and lands one who comes by a link', async () => {
    const landed = vi.fn()
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = landed
    try {
      const part = await fetchLegalRenderMock('100019', { chunkIndex: 1 })
      const nod = part.kind === 'chunk' ? (part.tldf.blocks[part.tldf.blocks.length - 1]?.id ?? '') : ''
      for (const [back, landings] of [[true, 0], [false, 1]] as const) {
        leftAtStart = back
        const view = renderChunkedAct({ nod })
        await waitFor(() => expect(document.getElementById(`tldf-${nod}`)).not.toBeNull(), { timeout: 15_000 })
        await settle()
        expect(landed).toHaveBeenCalledTimes(landings)
        view.unmount()
      }
    } finally {
      leftAtStart = false
      Element.prototype.scrollIntoView = original
    }
  }, 60_000)

  it.each([
    ['a sign-in asked for', 401, 'UNAUTHENTICATED'],
    ['a fault of the server', 503, 'SERVICE_UNAVAILABLE'],
    ['a refusal that is not the text’s', 403, 'FORBIDDEN'],
  ])('keeps the parts shown after %s', async (_what, status, error) => {
    renderChunkedAct()
    await partOneShown()
    answerOnce.set(2, { status, error })
    jumpPastTheEnd()
    await screen.findByRole('button', { name: /Reîncearcă partea 2/ }, { timeout: 15_000 })
    expect(textOnPage()).not.toBeNull()
  }, 60_000)
})
