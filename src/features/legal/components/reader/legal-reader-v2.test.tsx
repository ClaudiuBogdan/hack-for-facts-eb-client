/**
 * The reader on legal_v2 (server LEGAL_SOURCE=v2): forms with opaque
 * `f<form_id>` ids, the consolidation banner LEG-X3AV requires wherever a
 * consolidation's text is shown, old numeric `?doc=` links still landing on
 * this act's form (and never on another act's), the version selector, and
 * "text not yet available" for a form with no text.
 *
 * The render transport and the act-scoped `resolveDocument` lookup are
 * mocked here, so the test controls which form the server says a page id
 * resolves to; the body is the server converter's own output for a real unit.
 */

import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { LegalActDetail } from '@/schemas/legal'
import {
  act,
  render as renderShared,
  screen,
  fireEvent,
  waitFor,
  within,
  createTestQueryClient,
} from '@/test/test-utils'
import { LegalRenderFailureError } from '../../lib/legal-render-error'
import type { LegalRenderData } from '../../lib/tldf/schemas'
import {
  LEGAL_ACT_NEWER_VERSION_NOTICE,
  legalActDetailV2Fixture,
  legalActDetailV2LatestNotAvailableFixture,
  legalActDetailV2NoKnownFormFixture,
  legalActDetailV2NoTextFixture,
  legalActDetailV2UndatedOriginalFixture,
  legalActDetailV2UnbridgedFixture,
} from '../../mocks/fixtures/legal-act-detail'
import { ActReadingLayout } from './legal-reader-page'

const navigateMock = vi.fn()
/** Where the reader stands: where they left the entry on show (Back), or at the top (a link). */
let leftAtStart = false
const comeTo = (left: number | null) => {
  leftAtStart = left === 0
  vi.stubGlobal('scrollY', left ?? 0)
}
const forgetPlaces = () => {
  leftAtStart = false
  vi.unstubAllGlobals()
}
// It asks the router itself, which has only stand-ins here (on a real one: legal-reader-return.router.test.tsx).
vi.mock('../../hooks/use-left-at-start', () => ({ useLeftAtStart: () => leftAtStart }))

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  // The real module under the stand-ins: the contents' links are written by the app's own search serializer.
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  // The stand-in reads the state the way the app asks for it (`select`), from an address of the act's page.
  useRouterState: ({ select }: { readonly select: (state: unknown) => unknown }) => select({ location: { pathname: '/legislation/acts/1', search: {} } }),
  Link: ({ children, to }: { readonly children: ReactNode; readonly to: string }) => (
    <a href={to}>{children}</a>
  ),
  // The search as the router would write it over an English address at a provision of the text left.
  useNavigate: () => (options: { readonly search: (previous: Record<string, unknown>) => unknown }) => navigateMock({ ...options, search: options.search({ lang: 'en', nod: 'r10' }) }),
}))

vi.mock('../../api/legal-outline-api', () => ({
  fetchLegalOutline: vi.fn(async () => []),
}))

const rows = JSON.parse(
  readFileSync(
    join(process.cwd(), 'src/features/legal/mocks/fixtures/tldf/render-rows-v2-f900012.json'),
    'utf8',
  ),
) as { tldf: Record<string, unknown> }[]

/** What the server's render route answers for a form id. */
const envelopeFor = (formId: string): LegalRenderData =>
  ({
    documentId: formId,
    kind: 'envelope',
    chunkIndex: 0,
    chunkCount: 1,
    tldf: { ...rows[0]?.tldf, document_id: formId },
  }) as unknown as LegalRenderData

/** Old page id → what `LegalAct.resolveDocument` answers for this act. */
const PAGE_TO_FORM: Record<string, string | null> = {
  '900012': 'f900012', // the page of this act's default consolidation
  '777': 'f900011', // a page of THIS act's original
  '54260': 'f555', // an answer naming no version of this act (I-17)
  '31337': null, // a page that names no form of this act
}

vi.mock('../../api/legal-resolve-document-api', () => ({
  resolveLegalDocument: vi.fn(async (_actId: string, documentId: string) =>
    PAGE_TO_FORM[documentId] ?? null,
  ),
}))

/** The servedForm a test lays on the next render answer (REST meta). */
let nextServedForm: LegalRenderData['servedForm'] = undefined

vi.mock('../../api/legal-render-api', () => ({
  fetchLegalRender: vi.fn(async (documentId: string) => {
    if (documentId === 'f900013') {
      throw new LegalRenderFailureError({
        kind: 'unavailable',
        documentId,
        renderStatus: 'not_loaded',
        message: 'document f900013 has no servable text (not_loaded)',
        retryable: false,
      })
    }
    const data = envelopeFor(documentId)
    return nextServedForm === undefined ? data : { ...data, servedForm: nextServedForm }
  }),
}))

import { fetchLegalOutline } from '../../api/legal-outline-api'
import { fetchLegalRender } from '../../api/legal-render-api'
import { resolveLegalDocument } from '../../api/legal-resolve-document-api'

const render = (ui: Parameters<typeof renderShared>[0]) =>
  renderShared(ui, { queryClient: createTestQueryClient() })

const readerText = (container: HTMLElement) =>
  container.querySelector('#reader-content')?.textContent ?? ''

const requestedIds = () => vi.mocked(fetchLegalRender).mock.calls.map(([id]) => id)

describe('ActReadingLayout on legal_v2', () => {
  it('leaves the page its one main part, and leads to the text\'s place also when there is no text', () => {
    vi.mocked(fetchLegalRender).mockReturnValueOnce(new Promise(() => undefined))
    const { container } = render(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />)
    expect(container.querySelector('main')).toBeNull()
    const place = container.querySelector(screen.getByRole('link', { name: 'Sari la textul actului' }).getAttribute('href') ?? '')
    expect(place).toHaveAttribute('tabindex', '-1')
  })

  /** The page of one act over a cache of its own, so that a second opening finds what the first one read. */
  const openings = () => {
    const queryClient = new QueryClient()
    const onMasthead = vi.fn()
    const page = ({ nod }: { readonly nod?: string | undefined } = {}) => <ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} onMasthead={onMasthead} {...(nod !== undefined && { nod })} />
    return { queryClient, onMasthead, page, open: (props: { readonly nod?: string | undefined } = {}) => renderShared(page(props), { queryClient }) }
  }
  const blockOf = (container: HTMLElement) => container.querySelector('[id^="tldf-"]')
  const refusal = (kind: 'restricted' | 'transport') => new LegalRenderFailureError({ kind, documentId: 'f900012', message: kind, retryable: kind === 'transport' })

  it('draws the refusal alone when a form read before is refused on the next opening', async () => {
    const { onMasthead, open } = openings()
    const first = open()
    await waitFor(() => expect(blockOf(first.container)).not.toBeNull())
    first.unmount()
    vi.mocked(fetchLegalRender).mockRejectedValueOnce(refusal('restricted'))
    const second = open()
    expect(blockOf(second.container)).toBeNull()
    await screen.findByText('Textul acestui document este restricționat')
    expect(blockOf(second.container)).toBeNull()
    expect(onMasthead).toHaveBeenLastCalledWith(null)
  })

  it('takes the text, and what it gave the header, away when the same opening is refused later', async () => {
    const { queryClient, onMasthead, open } = openings()
    const { container } = open()
    await waitFor(() => expect(onMasthead).toHaveBeenLastCalledWith(expect.objectContaining({ lifted: expect.any(Boolean) })))
    vi.mocked(fetchLegalRender).mockRejectedValueOnce(refusal('restricted'))
    await act(async () => void (await queryClient.invalidateQueries({ queryKey: ['legal', 'render'] })))
    await screen.findByText('Textul acestui document este restricționat')
    expect(blockOf(container)).toBeNull()
    expect(onMasthead).toHaveBeenLastCalledWith(null)
  })

  it('keeps the place of a text read before while its answer is awaited, for Back to land where the reader left', async () => {
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(1234)
    const watched = new Map<Element, () => void>()
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly callback: () => void) {}
      observe(element: Element) {
        watched.set(element, this.callback)
      }
      unobserve() {}
      disconnect() {}
    })
    try {
      const { open } = openings()
      const first = open()
      await waitFor(() => expect(blockOf(first.container)).not.toBeNull())
      // The phone is turned: the same text is taller.
      height.mockReturnValue(4321)
      watched.get(first.container.querySelector('#reader-content')?.parentElement as Element)?.()
      first.unmount()
      let answer: (data: LegalRenderData) => void = () => undefined
      vi.mocked(fetchLegalRender).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      const second = open()
      const place = screen.getByRole('status', { name: 'Se încarcă textul…' }).parentElement
      expect(place).toHaveStyle({ minHeight: '4321px' })
      await act(async () => answer(envelopeFor('f900012')))
      await waitFor(() => expect(blockOf(second.container)).not.toBeNull())
      expect(place).not.toHaveStyle({ minHeight: '4321px' })
    } finally {
      height.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('leaves a reader who came back where the router put them, and lands one who came by a link', async () => {
    const landed: string[] = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      landed.push(this.id)
    }
    const { queryClient, open, page } = openings()
    const openAt = async (left: number | null, nod: string | undefined = '0.1.1.7') => {
      comeTo(left)
      const view = open({ nod })
      await waitFor(() => expect(blockOf(view.container)).not.toBeNull())
      await act(async () => undefined)
      return { landings: landed.length, close: view.unmount, show: (next: string) => view.rerender(page({ nod: next })) }
    }
    try {
      const byLink = await openAt(null)
      expect(byLink.landings).toBe(1)
      byLink.close()
      // Left at the act's start, under an address that names the provision.
      const backToStart = await openAt(0)
      expect(backToStart.landings).toBe(1)
      backToStart.close()
      const back = await openAt(900)
      expect(back.landings).toBe(1)
      // A place chosen in the contents from there is a landing of its own.
      back.show('0.1.1.6')
      await waitFor(() => expect(landed).toEqual(['tldf-0.1.1.7', 'tldf-0.1.1.6']))
      back.close()
      const again = await openAt(null)
      expect(again.landings).toBe(3)
      again.close()

      // The same provision chosen again in the contents while the text of a return is awaited: the reader asked for it.
      vi.mocked(fetchLegalOutline).mockImplementation(async (documentId) => [
        { documentId, path: '0.1.1.7', nodeKind: 'articol', label: 'Articolul 1', numberKey: null, numberStatus: null, depth: 7, orderIndex: 0, charStart: 0, charEnd: 10 },
      ])
      await queryClient.invalidateQueries({ queryKey: ['legal', 'outline'], refetchType: 'none' })
      let answer: (data: LegalRenderData) => void = () => undefined
      vi.mocked(fetchLegalRender).mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))
      comeTo(900)
      open({ nod: '0.1.1.7' })
      fireEvent.click(within(await screen.findByRole('navigation', { name: /Cuprinsul actului/ })).getByRole('link', { name: /Articolul 1/ }))
      expect(landed).toHaveLength(3)
      await act(async () => answer(envelopeFor('f900012')))
      await waitFor(() => expect(landed).toHaveLength(4))
    } finally {
      vi.mocked(fetchLegalOutline).mockImplementation(async () => [])
      forgetPlaces()
      Element.prototype.scrollIntoView = original
    }
  })

  it('leaves a reader who left at the start there, also while an old page id is looked up anew', async () => {
    const landed: string[] = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      landed.push(this.id)
    }
    try {
      for (const [place, landings] of [[0, 0], [null, 1]] as const) {
        comeTo(place)
        const view = render(<ActReadingLayout act={legalActDetailV2Fixture} docOverride="900012" nod="0.1.1.7" lead={null} fisa={null} />)
        await waitFor(() => expect(blockOf(view.container)).not.toBeNull())
        await act(async () => undefined)
        expect(landed).toHaveLength(landings)
        view.unmount()
      }
    } finally {
      forgetPlaces()
      Element.prototype.scrollIntoView = original
    }
  })

  it('does not land again when the router’s record changes under a reader who stays', async () => {
    const landed: string[] = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      landed.push(this.id)
    }
    vi.mocked(fetchLegalOutline).mockImplementation(async (documentId) => [
      { documentId, path: '0.1.1.7', nodeKind: 'articol', label: 'Articolul 1', numberKey: null, numberStatus: null, depth: 7, orderIndex: 0, charStart: 0, charEnd: 10 },
    ])
    try {
      const { open, page } = openings()
      const view = open({ nod: '0.1.1.7' })
      await waitFor(() => expect(landed).toHaveLength(1))
      // The provision the address names, chosen again: the address stays as it is.
      fireEvent.click(within(await screen.findByRole('navigation', { name: /Cuprinsul actului/ })).getByRole('link', { name: /Articolul 1/ }))
      await waitFor(() => expect(landed).toHaveLength(2))
      // Another question on the page gives its entry the place of the one before; a link away, while it loads, none.
      for (const place of [true, false]) {
        leftAtStart = place
        view.rerender(page({ nod: '0.1.1.7' }))
        await act(async () => undefined)
      }
      expect(landed).toHaveLength(2)
    } finally {
      vi.mocked(fetchLegalOutline).mockImplementation(async () => [])
      forgetPlaces()
      Element.prototype.scrollIntoView = original
    }
  })

  it('leaves a reader who comes back from another law or version where the router put them, the page kept in place', async () => {
    const landed: string[] = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      landed.push(this.id)
    }
    const view = renderShared(<div />, { queryClient: new QueryClient() })
    const show = async (left: number | null, props: Partial<Parameters<typeof ActReadingLayout>[0]>) => {
      comeTo(left)
      let answer: () => void = () => undefined
      vi.mocked(fetchLegalRender).mockImplementationOnce((documentId) => new Promise((resolve) => (answer = () => resolve(envelopeFor(documentId)))))
      view.rerender(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} {...props} />)
      expect(blockOf(view.container)).toBeNull()
      await act(async () => answer())
      await waitFor(() => expect(blockOf(view.container)).not.toBeNull())
    }
    try {
      await show(null, { nod: '0.1.1.7' })
      expect(landed).toEqual(['tldf-0.1.1.7'])
      await show(null, { act: legalActDetailV2UnbridgedFixture })
      await show(900, { nod: '0.1.1.7' })
      expect(landed).toHaveLength(1)
      await show(null, { docOverride: 'f900011' })
      await show(0, { nod: '0.1.1.7' })
      expect(landed).toHaveLength(1)
      // Back before an old page id was looked up, of the other law or of this one.
      for (const other of [legalActDetailV2UnbridgedFixture, legalActDetailV2Fixture]) {
        vi.mocked(resolveLegalDocument).mockReturnValueOnce(new Promise(() => undefined))
        view.rerender(<ActReadingLayout act={other} docOverride="777" lead={null} fisa={null} />)
        await show(900, { nod: '0.1.1.7' })
        expect(landed).toHaveLength(1)
      }
      // By a link from the other law, the same place is landed on.
      await show(900, { act: legalActDetailV2UnbridgedFixture })
      await show(null, { nod: '0.1.1.7' })
      expect(landed).toEqual(['tldf-0.1.1.7', 'tldf-0.1.1.7'])
    } finally {
      forgetPlaces()
      Element.prototype.scrollIntoView = original
    }
  })

  it('leaves a reader who came back also when the contents, which place the provision, come after the text', async () => {
    const landed: string[] = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      landed.push(this.id)
    }
    // The path asked for has no block of its own; the contents place it in `0.1.1.7`.
    const nod = '0.1.1.7.99'
    const entry = { documentId: 'f900012', path: '0.1.1.7', nodeKind: 'articol', label: 'Articolul 1', numberKey: null, numberStatus: null, depth: 7, orderIndex: 0, charStart: 0, charEnd: 10 }
    const openAt = async (left: number | null) => {
      let contents: (entries: readonly (typeof entry)[]) => void = () => undefined
      vi.mocked(fetchLegalOutline).mockReturnValueOnce(new Promise((resolve) => (contents = resolve as typeof contents)))
      comeTo(left)
      const { open } = openings()
      const view = open({ nod })
      await waitFor(() => expect(blockOf(view.container)).not.toBeNull())
      expect(view.container.querySelector(`[id="tldf-${nod}"]`)).toBeNull()
      const before = landed.length
      await act(async () => contents([entry]))
      await screen.findByRole('navigation', { name: /Cuprinsul actului/ })
      return { landings: landed.length - before, close: view.unmount }
    }
    try {
      const byLink = await openAt(null)
      expect(byLink.landings).toBe(1)
      byLink.close()
      expect((await openAt(900)).landings).toBe(0)
    } finally {
      forgetPlaces()
      Element.prototype.scrollIntoView = original
    }
  })

  it('says on a return too that the text has no such provision', async () => {
    try {
      const { open } = openings()
      const first = open({ nod: '9.9' })
      await screen.findByText(/Nu am găsit fragmentul cerut/)
      first.unmount()
      comeTo(900)
      open({ nod: '9.9' })
      expect(await screen.findByText(/Nu am găsit fragmentul cerut/)).toBeInTheDocument()
    } finally {
      forgetPlaces()
    }
  })

  it('lands on the provision asked for once more after a failure and a retry', async () => {
    const nod = '0.1.1.7'
    const landed: string[] = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      landed.push(this.id)
    }
    try {
      const { queryClient, open } = openings()
      open({ nod })
      await waitFor(() => expect(landed).toEqual([`tldf-${nod}`]))
      vi.mocked(fetchLegalRender).mockRejectedValueOnce(refusal('transport'))
      await act(async () => void (await queryClient.invalidateQueries({ queryKey: ['legal', 'render'] })))
      fireEvent.click(await screen.findByRole('button', { name: 'Încearcă din nou' }))
      await waitFor(() => expect(landed).toEqual([`tldf-${nod}`, `tldf-${nod}`]))
    } finally {
      Element.prototype.scrollIntoView = original
    }
  })

  beforeEach(() => {
    vi.mocked(fetchLegalRender).mockClear()
    vi.mocked(resolveLegalDocument).mockClear()
    navigateMock.mockClear()
    nextServedForm = undefined
  })

  it('labels the default consolidation with the LEG-X3AV banner, outside the text', async () => {
    const { container } = render(
      <ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />,
    )
    const banner = await screen.findByText(/Formă consolidată neoficială, cu caracter informativ\./)
    const note = banner.closest('[role="note"]')
    expect(note).not.toBeNull()
    expect(note).toHaveTextContent(/Portalul Legislativ indică „consolidarea din .*2024.*”\./)
    expect(note).toHaveTextContent(
      'Pentru a stabili dispozițiile aplicabile la o dată, consultă în Monitorul Oficial actul, republicările, actele modificatoare și dispozițiile tranzitorii relevante.',
    )
    expect(note).not.toHaveTextContent(/în vigoare la/)
    // The guidance and the Portal link are folded under „Detalii" (owner, 26 November 2026).
    fireEvent.click(within(note as HTMLElement).getByRole('button', { name: 'Detalii' }))
    expect(
      screen.getByRole('link', { name: /Forma consolidată pe Portalul Legislativ/ }),
    ).toHaveAttribute('href', 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/900012')
    // The label is never part of the law's text.
    await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
    expect(readerText(container)).not.toMatch(/Formă consolidată neoficială/)
    expect(requestedIds()).toEqual(['f900012'])
  })

  it('shows no consolidation banner on the original form', async () => {
    const { container } = render(
      <ActReadingLayout act={legalActDetailV2Fixture} docOverride="f900011" lead={null} fisa={null} />,
    )
    await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
    expect(screen.queryByText(/Formă consolidată neoficială/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Versiunea textului/)).toHaveValue('f900011')
  })

  it("asks the server's act-scoped lookup for an old page id, even one a form's sourceUrl names", async () => {
    render(
      <ActReadingLayout act={legalActDetailV2Fixture} docOverride="900012" lead={null} fisa={null} />,
    )
    await screen.findByText(/Formă consolidată neoficială, cu caracter informativ\./)
    expect(vi.mocked(resolveLegalDocument)).toHaveBeenCalledWith('900001', '900012', expect.anything())
    // The text is read by the form id the lookup answered — no render probe.
    expect(requestedIds()).toEqual(['f900012'])
    expect(screen.queryByText(/nu aparține acestui act/)).not.toBeInTheDocument()
  })

  it("reads the form the lookup names when it is one of this act's versions", async () => {
    const { container } = render(
      <ActReadingLayout act={legalActDetailV2Fixture} docOverride="777" lead={null} fisa={null} />,
    )
    await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
    expect(requestedIds()).toEqual(['f900011'])
    expect(screen.queryByText(/nu aparține acestui act/)).not.toBeInTheDocument()
    // The answer names the original: no consolidation banner, selector on it.
    expect(screen.queryByText(/Formă consolidată neoficială/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Versiunea textului/)).toHaveValue('f900011')
  })

  it('tells the record which version the address asks for by the id it resolved to, never the old page id', async () => {
    const record = ({ ownDocumentId }: { readonly ownDocumentId: string | null }) => <p>record for {String(ownDocumentId)}</p>
    // an old page id: nothing while the lookup runs, then the form it names
    const { unmount } = render(<ActReadingLayout act={legalActDetailV2Fixture} docOverride="777" lead={null} fisa={record} />)
    expect(await screen.findByText('record for f900011')).toBeInTheDocument()
    expect(screen.queryByText('record for 777')).not.toBeInTheDocument()
    unmount()
    // a refused id names no version of the act
    const refused = render(<ActReadingLayout act={legalActDetailV2Fixture} docOverride="54260" lead={null} fisa={record} />)
    await screen.findByText(/nu aparține acestui act/)
    expect(screen.getByText('record for null')).toBeInTheDocument()
    refused.unmount()
    // no ?doc=: none
    render(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={record} />)
    expect(screen.getByText('record for null')).toBeInTheDocument()
  })

  it.each([
    ['names no version of this act', '54260'],
    ['names no form at all', '31337'],
  ])('refuses a page id whose lookup %s, and reads the default (I-17)', async (_case, page) => {
    render(
      <ActReadingLayout act={legalActDetailV2Fixture} docOverride={page} lead={null} fisa={null} />,
    )
    expect(await screen.findByText(/nu aparține acestui act/)).toBeInTheDocument()
    await screen.findByText(/Formă consolidată neoficială, cu caracter informativ\./)
    // The other act's text is never fetched.
    expect(requestedIds()).toEqual(['f900012'])
  })

  it('takes no ?nod= into the default text when the lookup refuses the page id (astra-client-11)', async () => {
    // A block of the body: the masthead's publication line (block 3) hides behind the head's „Publicat în", which
    // states the Portal's own line on an act matched to no issue (owner, 26 November 2026).
    const blocks = (rows[0]?.tldf.blocks as { id: string }[] | undefined) ?? []
    const nod = blocks[blocks.length - 1]?.id ?? ''
    const scrollIntoView = vi.fn()
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scrollIntoView
    try {
      const { container } = render(
        <ActReadingLayout act={legalActDetailV2Fixture} docOverride="54260" nod={nod} lead={null} fisa={null} />,
      )
      expect(await screen.findByText(/nu aparține acestui act/)).toBeInTheDocument()
      await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
      expect(container.querySelector(`[id="tldf-${nod}"]`)).not.toBeNull()
      await new Promise((resolve) => setTimeout(resolve, 50))
      expect(scrollIntoView).not.toHaveBeenCalled()
      expect(screen.queryByText(/Nu am găsit fragmentul cerut/)).not.toBeInTheDocument()
    } finally {
      Element.prototype.scrollIntoView = original
    }
  })

  it('says the publication once: the text\'s own line hides behind the head\'s, and only when it names the same issue', async () => {
    // The act is matched to no issue: the head states the Portal's masthead line, nr. 67 of 3 April 1996 (owner,
    // 26 November 2026), and the text's publicare block (0.1.1.4) names that same issue.
    const { container } = render(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />)
    await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
    expect(container.querySelector('[id="tldf-0.1.1.4"]')).toBeNull()
    expect(readerText(container)).not.toMatch(/MONITORUL OFICIAL nr\. 67/)
    // a head that states another issue leaves the text's line where it is
    const canonical = legalActDetailV2Fixture.canonical
    if (canonical === null) throw new Error('the legal_v2 fixture lost its canonical')
    const other = { ...legalActDetailV2Fixture, canonical: { ...canonical, publicationRaw: 'MONITORUL OFICIAL nr. 68 din 3 aprilie 1996' } }
    const second = render(<ActReadingLayout act={other} lead={null} fisa={null} />)
    await waitFor(() => expect(readerText(second.container).length).toBeGreaterThan(100))
    expect(second.container.querySelector('[id="tldf-0.1.1.4"]')).not.toBeNull()
  })

  it("labels the text by the render's servedForm, the authoritative account of what was served", async () => {
    // The version list calls f900011 the original; the server says the text
    // it served is a consolidation — the banner follows the server.
    nextServedForm = {
      documentId: 'f900011',
      versionKind: 'consolidare',
      caveat: 'unofficial_consolidation',
      portalLabelRaw: 'actualizat până la',
      portalLabelDate: '2023-01-05',
      sourceUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/5551',
    }
    render(
      <ActReadingLayout act={legalActDetailV2Fixture} docOverride="f900011" lead={null} fisa={null} />,
    )
    const banner = await screen.findByText(/Formă consolidată neoficială, cu caracter informativ\./)
    expect(banner.closest('[role="note"]')).toHaveTextContent(/„actualizat până la .*2023.*”/)
    fireEvent.click(screen.getByRole('button', { name: 'Detalii' }))
    expect(
      screen.getByRole('link', { name: /Forma consolidată pe Portalul Legislativ/ }),
    ).toHaveAttribute('href', 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/5551')
  })

  it('says "text not yet available" for a form whose text is not loaded, with no retry and no banner', async () => {
    render(
      <ActReadingLayout act={legalActDetailV2Fixture} docOverride="f900013" lead={null} fisa={null} />,
    )
    expect(await screen.findByText('Textul nu este încă disponibil')).toBeInTheDocument()
    expect(screen.getByText(/textul ei nu este încă încărcat aici/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Încearcă din nou/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/Formă consolidată neoficială/)).not.toBeInTheDocument()
    // The escape hatch is the shown form's own Portal page.
    expect(screen.getByRole('link', { name: /legislatie\.just\.ro/ })).toHaveAttribute(
      'href',
      'https://legislatie.just.ro/Public/DetaliiDocumentAfis/900013',
    )
  })

  it('lists only readable versions in the selector, marks the default, and navigates by ?doc=', async () => {
    render(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />)
    const select = await screen.findByLabelText(/Versiunea textului/)
    const options = Array.from(select.querySelectorAll('option')).map((option) => ({
      value: option.getAttribute('value'),
      label: option.textContent,
    }))
    // Newest first; the not-loaded consolidation (f900013) is not a choice.
    expect(options.map((option) => option.value)).toEqual(['f900012', 'f900011'])
    expect(options[0]?.label).toMatch(/formă consolidată neoficială.*\(implicită\)/)

    fireEvent.change(select, { target: { value: 'f900011' } })
    expect(navigateMock).toHaveBeenCalledWith(
      expect.objectContaining({ search: { doc: 'f900011', lang: 'en' }, hash: 'act-text' }),
    )
    fireEvent.change(select, { target: { value: 'f900012' } })
    expect(navigateMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ search: { lang: 'en' }, hash: 'act-text' }),
    )
  })

  it('keeps the notice\'s first sentence, the Portal\'s dated note and the Portal link in sight when folded; only the guidance folds', async () => {
    render(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />)
    const first = await screen.findByText('Formă consolidată neoficială, cu caracter informativ.')
    const note = first.closest('[role="note"]') as HTMLElement
    const dated = within(note).getByText(/Portalul Legislativ indică „consolidarea din .*2024.*”\./)
    const guidance = within(note).getByText(/Pentru a stabili dispozițiile aplicabile la o dată/)
    // folded: the first sentence and the Portal's dated note are never inside the folded part
    expect(first.closest('.hidden')).toBeNull()
    expect(dated.closest('.hidden')).toBeNull()
    const fold = guidance.closest('.hidden')
    expect(fold).not.toBeNull()
    // The Portal link stays in sight (owner, 29 November 2026: public with warnings, each with a link to the Portal).
    const portal = within(note).getByRole('link', { name: /Forma consolidată pe Portalul Legislativ/ })
    expect(portal.closest('.hidden')).toBeNull()
    expect(portal).toHaveAttribute('target', '_blank')
    expect(portal).toHaveAttribute('rel', 'noopener noreferrer')
    // folded on screen only: on paper the guidance is printed, and the switch is not
    expect(fold).toHaveClass('print:block')
    expect(fold).not.toHaveAttribute('hidden')
    const details = within(note).getByRole('button', { name: 'Detalii' })
    expect(details).toHaveClass('print:hidden')
    expect(details).toHaveAttribute('aria-expanded', 'false')
    expect(details.getAttribute('aria-controls')).toBe(fold?.id)
    fireEvent.click(details)
    expect(guidance.closest('.hidden')).toBeNull()
    expect(within(note).getByRole('link', { name: /Forma consolidată pe Portalul Legislativ/ })).toBeInTheDocument()
    expect(within(note).getByRole('button', { name: 'Mai puțin' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('sets the version select in the box about the text shown, names the version whole, and writes ?doc= through the router', async () => {
    render(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />)
    const about = await screen.findByRole('complementary', { name: 'Despre textul afișat' })
    const select = within(about).getByLabelText(/Versiunea textului/)
    // the face names the version by the Portal's date and its kind, nothing cut: read from the drawn face, not
    // from the options under it (which say the same and would hide a face left empty)
    const face = select.parentElement as HTMLElement
    const drawn = face.firstElementChild as HTMLElement
    expect(drawn.tagName).toBe('SPAN')
    expect(drawn).toHaveTextContent(/2024/)
    expect(drawn).toHaveTextContent(/formă consolidată neoficială/)
    // the keyboard's ring is on the face (the select itself is unseen): 2 px, and an outline where colours are forced
    expect(face).toHaveClass('has-[select:focus-visible]:ring-2', 'forced-colors:has-[select:focus-visible]:outline')
    fireEvent.change(select, { target: { value: 'f900011' } })
    expect(navigateMock).toHaveBeenLastCalledWith({
      to: '.',
      search: { doc: 'f900011', lang: 'en' },
      hash: 'act-text',
      replace: true,
      resetScroll: false,
    })
  })

  it("names a consolidation by the Portal's own date, never by the list's ordering date", async () => {
    const act = {
      ...legalActDetailV2Fixture,
      documents: legalActDetailV2Fixture.documents.map((doc) =>
        doc.documentId === 'f900012' ? { ...doc, portalLabelDate: '2023-11-30' } : doc,
      ),
      canonical:
        legalActDetailV2Fixture.canonical === null
          ? null
          : { ...legalActDetailV2Fixture.canonical, portalLabelDate: '2023-11-30' },
    }
    render(<ActReadingLayout act={act} lead={null} fisa={null} />)
    const select = await screen.findByLabelText(/Versiunea textului/)
    const option = Array.from(select.querySelectorAll('option')).find((o) => o.value === 'f900012')
    expect(option?.textContent).toMatch(/2023/)
    expect(option?.textContent).not.toMatch(/2024/)
    await screen.findByText('Formă consolidată neoficială, cu caracter informativ.')
    expect(select.parentElement).toHaveTextContent(/2023/)
    expect(select.parentElement).not.toHaveTextContent(/2024/)
  })

  it('marks a deep-linked note nested in a note, over the parent note\'s own ground', async () => {
    const nod = '0.1.1.12.3.1.2.1'
    const { container } = render(
      <ActReadingLayout act={legalActDetailV2Fixture} nod={nod} lead={null} fisa={null} />,
    )
    await waitFor(() => expect(container.querySelector(`[id="tldf-${nod}"]`)).not.toBeNull())
    const target = container.querySelector(`[id="tldf-${nod}"]`) as HTMLElement
    expect(target.parentElement?.closest('[data-kind="nota"]')).not.toBeNull()
    await waitFor(() => expect(target).toHaveClass('bg-foreground/10!'))
  })

  it('opens a folded note of the Portal that holds a deep-linked block', async () => {
    // The fixture's notes are short; the outer one is made long enough to fold (its span alone decides it).
    type Block = { id: string; span: [number, number]; children?: Block[] }
    const tldf = structuredClone(rows[0]?.tldf) as { blocks: Block[] }
    const lengthen = (blocks: Block[]) => {
      for (const block of blocks) {
        if (block.id === '0.1.1.12.3.1') block.span = [block.span[0], block.span[0] + 1200]
        lengthen(block.children ?? [])
      }
    }
    lengthen(tldf.blocks)
    vi.mocked(fetchLegalRender).mockImplementationOnce(async (documentId: string) => ({
      ...envelopeFor(documentId),
      tldf: { ...tldf, document_id: documentId },
    }) as unknown as LegalRenderData)
    const nod = '0.1.1.12.3.1.2.1'
    // The note must be open WHEN the target is brought into view: its state is read at the moment of the call.
    const foldAtScroll: (string | null)[] = []
    const original = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      if (this.id === `tldf-${nod}`) foldAtScroll.push(this.closest('[data-note-fold]')?.getAttribute('data-note-fold') ?? null)
    }
    try {
      const { container } = render(
        <ActReadingLayout act={legalActDetailV2Fixture} nod={nod} lead={null} fisa={null} />,
      )
      await waitFor(() => expect(container.querySelector(`[id="tldf-${nod}"]`)).not.toBeNull())
      const target = container.querySelector(`[id="tldf-${nod}"]`) as HTMLElement
      const holder = target.closest('[data-note-fold]')
      expect(holder).not.toBeNull()
      // folded until the jump, open once the deep link has landed
      await waitFor(() => expect(holder).toHaveAttribute('data-note-fold', 'open'))
      await waitFor(() => expect(foldAtScroll.length).toBeGreaterThan(0))
      expect(foldAtScroll.every((state) => state === 'open')).toBe(true)
      // the mark keeps the block's text at full contrast on its tint
      expect(target).toHaveClass('bg-foreground/10!', 'text-foreground!')
    } finally {
      Element.prototype.scrollIntoView = original
    }
  })

  it('keeps the text in place, and a note the reader opened, when the same version comes back in a new generation', async () => {
    const queryClient = createTestQueryClient()
    const { container } = renderShared(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />, { queryClient })
    await waitFor(() => expect(container.querySelector('#reader-content')).not.toBeNull())
    const before = container.querySelector('#reader-content')
    const calls = vi.mocked(fetchLegalRender).mock.calls.length
    vi.mocked(fetchLegalRender).mockImplementationOnce(async (documentId: string) => {
      const data = envelopeFor(documentId) as unknown as { tldf: { generation: Record<string, unknown> } }
      return { ...data, tldf: { ...data.tldf, generation: { ...data.tldf.generation, run_id: 'a-later-generation' } } } as unknown as LegalRenderData
    })
    await queryClient.invalidateQueries()
    await waitFor(() => expect(vi.mocked(fetchLegalRender).mock.calls.length).toBeGreaterThan(calls))
    // Settled on the new generation: the same element still holds the text (a remount would have replaced it).
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(container.querySelector('#reader-content')).toBe(before)
  })

  it('shows a static label, not a dropdown, when one version is readable', async () => {
    render(<ActReadingLayout act={legalActDetailV2UnbridgedFixture} lead={null} fisa={null} />)
    expect(await screen.findByText(/Versiunea afișată: forma publicată/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Versiunea textului/)).not.toBeInTheDocument()
  })

  describe('the default form under latest_any_kind (defaultBasis)', () => {
    it('current: reads the canonical with no "not current" notice and no tie note', async () => {
      render(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />)
      await screen.findByText(/Formă consolidată neoficială, cu caracter informativ\./)
      expect(requestedIds()).toEqual(['f900012'])
      expect(screen.queryByText(/nu este versiunea curentă/)).not.toBeInTheDocument()
      expect(screen.queryByText(/regulă fixă/)).not.toBeInTheDocument()
    })

    it('latest_not_available: reads the latest form with text and says plainly it is not current', async () => {
      const { container } = render(
        <ActReadingLayout act={legalActDetailV2LatestNotAvailableFixture} lead={null} fisa={null} />,
      )
      await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
      expect(requestedIds()).toEqual(['f900012'])
      const notice = screen.getByText(/Cea mai recentă versiune a actului/).closest('[role="note"]')
      expect(notice).toHaveTextContent(
        /Cea mai recentă versiune a actului \(republicare, .*2025.*\) nu are încă text disponibil\./,
      )
      expect(notice).toHaveTextContent(
        /Afișăm versiunea din .*2024.* \(formă consolidată neoficială\), care nu este versiunea curentă\./,
      )
      // The shown text is a consolidation: its LEG-X3AV label stays.
      expect(
        screen.getByText(/Formă consolidată neoficială, cu caracter informativ\./),
      ).toBeInTheDocument()
      // No "not this act's document" notice: this is the default reading.
      expect(screen.queryByText(/nu aparține acestui act/)).not.toBeInTheDocument()
    })

    it('latest_not_available: the selector lists the latest form as "text indisponibil", never selectable', async () => {
      render(
        <ActReadingLayout act={legalActDetailV2LatestNotAvailableFixture} lead={null} fisa={null} />,
      )
      const select = await screen.findByLabelText(/Versiunea textului/)
      const options = Array.from(select.querySelectorAll('option'))
      const latest = options.find((option) => option.value === 'f900014')
      expect(latest).toBeDefined()
      expect(latest?.disabled).toBe(true)
      expect(latest?.textContent).toMatch(/republicare .* — text indisponibil/)
      const shown = options.find((option) => option.value === 'f900012')
      expect(shown?.textContent).toMatch(/\(afișată implicit, nu e curentă\)/)
      expect(select).toHaveValue('f900012')
      // Choosing the default reading clears ?doc=.
      fireEvent.change(select, { target: { value: 'f900011' } })
      fireEvent.change(select, { target: { value: 'f900012' } })
      expect(navigateMock).toHaveBeenLastCalledWith(expect.objectContaining({ search: { lang: 'en' } }))
    })

    it("dates the consolidation it shows by the Portal's own date, not the list's ordering date", async () => {
      const act = {
        ...legalActDetailV2LatestNotAvailableFixture,
        documents: legalActDetailV2LatestNotAvailableFixture.documents.map((doc) =>
          doc.documentId === 'f900012' ? { ...doc, portalLabelDate: '2023-11-30' } : doc,
        ),
      }
      render(<ActReadingLayout act={act} lead={null} fisa={null} />)
      const notice = (await screen.findByText(/Cea mai recentă versiune a actului/)).closest('[role="note"]')
      expect(notice).toHaveTextContent(/Afișăm versiunea din .*2023.* \(formă consolidată neoficială\)/)
      expect(notice).not.toHaveTextContent(/Afișăm versiunea din .*2024/)
    })

    it("names the latest form the server picks (latestDocumentId), not the client's guess", async () => {
      // A same-day tie: the server's rule picked the consolidation f900013
      // (not loaded), not the republication the newest-first guess would name.
      const act = {
        ...legalActDetailV2LatestNotAvailableFixture,
        latestDocumentId: 'f900013',
      }
      render(<ActReadingLayout act={act} lead={null} fisa={null} />)
      const notice = (await screen.findByText(/Cea mai recentă versiune a actului/)).closest(
        '[role="note"]',
      )
      expect(notice).toHaveTextContent(/\(formă consolidată neoficială, .*2020.*\)/)
      const select = screen.getByLabelText(/Versiunea textului/)
      const disabled = Array.from(select.querySelectorAll('option')).filter((o) => o.disabled)
      expect(disabled.map((o) => o.value)).toEqual(['f900013'])
    })

    it('falls back to the newest unreadable version when the server does not name the latest', async () => {
      const act = { ...legalActDetailV2LatestNotAvailableFixture, latestDocumentId: null }
      render(<ActReadingLayout act={act} lead={null} fisa={null} />)
      const notice = (await screen.findByText(/Cea mai recentă versiune a actului/)).closest(
        '[role="note"]',
      )
      expect(notice).toHaveTextContent(/\(republicare, .*2025.*\)/)
    })

    it.each([
      ['latest_not_available with no form that has text', legalActDetailV2NoTextFixture, 'Fără text încă'],
      ['no_known_form', legalActDetailV2NoKnownFormFixture, 'Textul nu este disponibil aici'],
    ])('%s: keeps the no-text state and requests no text', async (_case, act, title) => {
      render(<ActReadingLayout act={act} lead={null} fisa={null} />)
      expect(await screen.findByText(title)).toBeInTheDocument()
      // an act with no text is not said to be a text without contents
      expect(screen.queryByText('Acest text nu are un cuprins.')).not.toBeInTheDocument()
      expect(requestedIds()).toEqual([])
      expect(screen.queryByText(/Afișăm versiunea/)).not.toBeInTheDocument()
    })

    // Contract C/D (legislation-prod and root, 29 November 2026): no text here, said in the contract's words, with the
    // newest form's Portal page when there is one; an act with no known form has no page to link.
    it('latest_not_available with no text at all: says no version has text here, linking the newest on the Portal', async () => {
      render(<ActReadingLayout act={legalActDetailV2NoTextFixture} lead={null} fisa={null} />)
      expect(await screen.findByText('Nicio versiune a acestui act nu are încă text aici.')).toBeInTheDocument()
      const newest = screen.getByRole('link', { name: /Versiunea cea mai nouă pe Portalul Legislativ/ })
      expect(newest).toHaveAttribute('href', 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/900014')
      expect(newest).toHaveAttribute('target', '_blank')
      expect(newest).toHaveAttribute('rel', 'noopener noreferrer')
      expect(screen.queryByText('Fără expresie canonică')).not.toBeInTheDocument()
    })

    it('no_known_form: says the text is not available here, and links nothing', async () => {
      render(<ActReadingLayout act={legalActDetailV2NoKnownFormFixture} lead={null} fisa={null} />)
      expect(await screen.findByText('Nu avem nicio formă a textului acestui act.')).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: /Portalul Legislativ|legislatie\.just\.ro/ })).not.toBeInTheDocument()
    })

    it('no default named, but a readable undated original: shows its text with the date notice, never "no text"', async () => {
      const { container } = render(
        <ActReadingLayout act={legalActDetailV2UndatedOriginalFixture} lead={null} fisa={null} />,
      )
      await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
      expect(requestedIds()).toEqual(['f900011'])
      expect(
        screen.getByText(
          /Data acestei versiuni nu este cunoscută, deci nu o putem ordona față de\s+celelalte versiuni\. Afișăm singurul text disponibil\./,
        ),
      ).toBeInTheDocument()
      expect(screen.queryByText('Fără expresie canonică')).not.toBeInTheDocument()
      // undated: the bar names the version alone („Forma din" needs a date)
      expect(container.textContent).not.toMatch(/Forma din/)
    })

    it('with several readable undated versions, shows the original first and lists the others', async () => {
      const act = {
        ...legalActDetailV2UndatedOriginalFixture,
        documents: [
          ...legalActDetailV2UndatedOriginalFixture.documents,
          {
            ...legalActDetailV2Fixture.documents[1]!,
            documentId: 'f900015',
            versionKind: 'republicare',
            versionDate: null,
            isCanonical: false,
            caveat: null,
          },
        ],
      }
      render(<ActReadingLayout act={act} lead={null} fisa={null} />)
      await screen.findByText(/Afișăm una dintre versiunile cu text/)
      expect(requestedIds()).toEqual(['f900011'])
      const select = screen.getByLabelText(/Versiunea textului/)
      const values = Array.from(select.querySelectorAll('option'))
        .filter((option) => !option.disabled)
        .map((option) => option.value)
      expect(values).toEqual(expect.arrayContaining(['f900011', 'f900015']))
      expect(select).toHaveValue('f900011')
    })

    it('says quietly when same-day versions were ordered by the fixed rule', async () => {
      render(
        <ActReadingLayout
          act={{ ...legalActDetailV2Fixture, defaultOrderReviewed: false }}
          lead={null}
          fisa={null}
        />,
      )
      expect(
        await screen.findByText(
          'Versiunile cu aceeași dată au fost ordonate după o regulă fixă, nu de un verificator.',
        ),
      ).toBeInTheDocument()
    })
  })
})

/**
 * The server's notices about the act's text (spec 2026-12-08, the owner's form B): a newer version on the Portal is
 * one sentence inside the consolidation box under the default text; without that box, and for every other kind, a
 * warning under the version selector with the act's Portal page. A version the reader chose gets the sentence that
 * stays true there, with no count.
 */
describe('ActReadingLayout: the act\'s notices', () => {
  beforeEach(() => {
    vi.mocked(fetchLegalRender).mockClear()
    vi.mocked(resolveLegalDocument).mockClear()
    nextServedForm = undefined
  })

  const DEFAULT_SENTENCE = 'Portalul listează și 4 versiuni mai noi, ultima: Consolidarea din 08.08.2026. Nu sunt încă disponibile aici.'
  const CHOSEN_SENTENCE = 'Nici cea mai nouă versiune de aici nu este ultima de pe Portal: acolo este listată Consolidarea din 08.08.2026.'
  const CHECK_LINK = 'Verifică pe Portalul Legislativ (legislatie.just.ro)'
  const withNotices = (act: LegalActDetail, notices: LegalActDetail['notices'] = [LEGAL_ACT_NEWER_VERSION_NOTICE]): LegalActDetail => ({ ...act, notices })
  const consolidationNote = async () =>
    (await screen.findByText(/Formă consolidată neoficială, cu caracter informativ\./)).closest('[role="note"]') as HTMLElement

  it('says a newer version inside the consolidation box under the default text, once, with no link of its own, outside the text', async () => {
    const { container } = render(<ActReadingLayout act={withNotices(legalActDetailV2Fixture)} lead={null} fisa={null} />)
    const note = await consolidationNote()
    expect(within(note).getByText(DEFAULT_SENTENCE)).toBeInTheDocument()
    expect(screen.getAllByText(DEFAULT_SENTENCE)).toHaveLength(1)
    expect(screen.queryByRole('link', { name: CHECK_LINK })).not.toBeInTheDocument()
    await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
    expect(readerText(container)).not.toMatch(/Portalul listează/)
    // The Portal's label, a date and a count only: never the act's title.
    expect(within(note).getByText(DEFAULT_SENTENCE).textContent).not.toMatch(/Hotărârea|HOTĂRÂRE/)
  })

  it('says it as a warning with the act\'s Portal page when the text shown is not a consolidation', async () => {
    const { container } = render(<ActReadingLayout act={withNotices(legalActDetailV2UnbridgedFixture)} lead={null} fisa={null} />)
    await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
    const note = screen.getByText(DEFAULT_SENTENCE).closest('[role="note"]') as HTMLElement
    expect(note).not.toHaveTextContent(/Formă consolidată neoficială/)
    expect(within(note).getByRole('link', { name: CHECK_LINK })).toHaveAttribute(
      'href',
      'https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679',
    )
    // In the box about the text shown, under the version selector.
    expect(note.closest('aside')).toHaveAccessibleName('Despre textul afișat')
  })

  it('says the chosen version\'s sentence, never the count, for a version the reader chose', async () => {
    const { container } = render(
      <ActReadingLayout act={withNotices(legalActDetailV2Fixture)} docOverride="f900011" lead={null} fisa={null} />,
    )
    await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
    expect(screen.getByText(CHOSEN_SENTENCE).closest('[role="note"]')).not.toHaveTextContent(/versiuni mai noi/)
    expect(screen.queryByText(DEFAULT_SENTENCE)).not.toBeInTheDocument()
  })

  it('says the chosen version\'s sentence inside the box when the version chosen is a consolidation', async () => {
    nextServedForm = {
      documentId: 'f900011',
      versionKind: 'consolidare',
      caveat: 'unofficial_consolidation',
      portalLabelRaw: null,
      portalLabelDate: '2023-01-05',
      sourceUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/5551',
    }
    render(<ActReadingLayout act={withNotices(legalActDetailV2Fixture)} docOverride="f900011" lead={null} fisa={null} />)
    expect(await consolidationNote()).toHaveTextContent(CHOSEN_SENTENCE)
    expect(screen.queryByText(DEFAULT_SENTENCE)).not.toBeInTheDocument()
  })

  it.each([
    ['names the default version itself', 'f900012'],
    ['is refused', '54260'],
  ])('says the default text\'s sentence when ?doc= %s', async (_case, doc) => {
    render(<ActReadingLayout act={withNotices(legalActDetailV2Fixture)} docOverride={doc} lead={null} fisa={null} />)
    expect(await consolidationNote()).toHaveTextContent(DEFAULT_SENTENCE)
    expect(screen.queryByText(CHOSEN_SENTENCE)).not.toBeInTheDocument()
  })

  it('says the chosen version\'s sentence when the render serves another edition than the default asked for', async () => {
    // By the edition actually shown, not the one requested (Codex, 9 December 2026).
    nextServedForm = {
      documentId: 'f900011',
      versionKind: 'original',
      caveat: null,
      portalLabelRaw: null,
      portalLabelDate: null,
      sourceUrl: 'https://legislatie.just.ro/Public/DetaliiDocumentAfis/900011',
    }
    const { container } = render(<ActReadingLayout act={withNotices(legalActDetailV2Fixture)} lead={null} fisa={null} />)
    await waitFor(() => expect(readerText(container).length).toBeGreaterThan(100))
    expect(requestedIds()).toEqual(['f900012'])
    expect(await screen.findByText(CHOSEN_SENTENCE)).toBeInTheDocument()
    expect(screen.queryByText(DEFAULT_SENTENCE)).not.toBeInTheDocument()
  })

  it('keeps every other notice as a warning under the box, in the order served', async () => {
    const differ = { ...LEGAL_ACT_NEWER_VERSION_NOTICE, kind: 'text_may_differ', newestListedDate: null, newestListedLabel: null, newerVersions: null }
    const second = { ...LEGAL_ACT_NEWER_VERSION_NOTICE, newestListedLabel: 'Consolidarea din 01.07.2026' }
    render(
      <ActReadingLayout act={withNotices(legalActDetailV2Fixture, [differ, LEGAL_ACT_NEWER_VERSION_NOTICE, second])} lead={null} fisa={null} />,
    )
    const box = await consolidationNote()
    const notes = within(box.closest('aside') as HTMLElement).getAllByRole('note')
    expect(notes.map((note) => note === box)).toEqual([true, false, false])
    expect(box).toHaveTextContent(DEFAULT_SENTENCE)
    expect(notes[1]).toHaveTextContent('Textul de aici poate diferi de cel de pe Portalul Legislativ.')
    expect(notes[2]).toHaveTextContent('Portalul listează și 4 versiuni mai noi, ultima: Consolidarea din 01.07.2026. Nu sunt încă disponibile aici.')
  })

  it('adds nothing to the box without notices', async () => {
    render(<ActReadingLayout act={legalActDetailV2Fixture} lead={null} fisa={null} />)
    const box = await consolidationNote()
    expect(within(box.closest('aside') as HTMLElement).getAllByRole('note')).toEqual([box])
    expect(screen.queryByText(/Portalul listează|Nici cea mai nouă versiune|Verifică pe Portalul/)).not.toBeInTheDocument()
  })

  it('is in the server-rendered HTML, before the text loads', () => {
    const html = renderToString(
      <QueryClientProvider client={createTestQueryClient()}>
        <ActReadingLayout act={withNotices(legalActDetailV2Fixture)} lead={null} fisa={null} />
      </QueryClientProvider>,
    )
    expect(html).toContain(DEFAULT_SENTENCE)
    expect(html).toContain('href="https://legislatie.just.ro/Public/DetaliiDocumentAfis/234679"')
  })
})
