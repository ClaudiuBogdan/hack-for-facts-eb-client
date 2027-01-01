import type { ReactNode } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HEADLINE_ROOM } from '@/components/filters/filter-sheet/headline-room'
import type { AnalyticsCutoff } from '../../api/procurement-analytics-api'
import type { Answer } from '../../hooks/use-procurement-analytics'
import { queryOf } from '../../lib/analytics-model'
import type { Namer } from '../../lib/analytics-text'
import { AnalyticsHead } from './analytics-head'

/** The page's language, as its links keep it. */
const address = vi.hoisted(() => ({ language: undefined as { readonly lang: 'en' } | undefined }))
vi.mock('@/lib/hooks/use-link-language', () => ({ useLinkLanguage: () => address.language }))

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@tanstack/react-router')>()),
  Link: ({ children, className, search }: { readonly children: ReactNode; readonly className?: string; readonly search?: unknown }) => (
    <a href="/procurement" className={className} data-search={JSON.stringify(search ?? {})}>
      {children}
    </a>
  ),
}))

// The head's own layout is under test, not the search box, the questions, the link or the notes.
vi.mock('./analytics-controls', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./analytics-controls')>()),
  AddFilter: () => <button type="button">Adaugă un filtru</button>,
  QuestionsMenu: () => <button type="button">Întrebări</button>,
}))
vi.mock('./analytics-answer', () => ({ ShareIcon: () => null, NotesMarker: () => null }))

afterEach(cleanup)

const CUTOFF: AnalyticsCutoff = { direct: '2026-10', contract: '2026-10', builds: { direct: '13', contract: '13' }, build: '13' }
const PERIOD = { from: '2025-11', to: '2026-10', previous: { from: '2024-11', to: '2025-10' } }

const answerWith = (patch: Partial<Answer>) =>
  ({
    cutoff: CUTOFF,
    period: PERIOD,
    cutoffFailed: false,
    retryCutoff: () => undefined,
    figures: { data: undefined, isError: false, retry: () => undefined },
    concentration: { data: undefined, isError: false },
    ranking: { data: undefined, isError: false, isFetching: false, retry: () => undefined },
    series: { data: undefined, isError: false, retry: () => undefined },
    years: { data: undefined, isError: false, retry: () => undefined },
    scopes: { now: null, years: null },
    ...patch,
  }) as unknown as Answer

const namer: Namer = { names: undefined, divisions: new Map(), counties: new Map(), localities: null }

function renderHead(search: Record<string, string>, answer: Answer) {
  return render(<AnalyticsHead query={queryOf(search)} answer={answer} namer={namer} onChange={() => undefined} onFilters={() => undefined} />)
}

describe('the procurement analytics head, as the companies analysis has it', () => {
  it('puts the period under the headline, first among the controls, and keeps only the data date at the top', () => {
    const { container } = renderHead({ tip: 'directe' }, answerWith({}))
    const heading = screen.getByRole('heading', { level: 1 })
    const period = screen.getByRole('button', { name: /Perioada/u })
    // The dropdown follows the headline in the document, before „Adaugă un filtru".
    expect(heading.compareDocumentPosition(period) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(period.compareDocumentPosition(screen.getByRole('button', { name: 'Adaugă un filtru' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(container.textContent).toContain('Date actualizate până la')
  })

  it('sets the headline in the shared room, whose parent is the container its steps read', () => {
    renderHead({ tip: 'directe' }, answerWith({}))
    const room = screen.getByRole('heading', { level: 1 }).parentElement!
    expect(room.className).toBe(HEADLINE_ROOM)
    expect(room.parentElement!.className).toContain('@container')
  })

  it('keeps the CPV line whether or not a category is chosen, so the headline does not move', () => {
    renderHead({ tip: 'directe' }, answerWith({}))
    const slot = screen.getByRole('heading', { level: 1 }).parentElement!.previousElementSibling!
    expect(slot.className).toContain('h-11')
    expect(slot.textContent).toBe('')
    cleanup()
    renderHead({ tip: 'directe', cpv: '30200000-1' }, answerWith({}))
    const chosen = screen.getByRole('heading', { level: 1 }).parentElement!.previousElementSibling!
    expect(chosen.className).toBe(slot.className)
    expect(chosen.textContent).toContain('CPV')
  })

  it('keeps the period dropdown while the period is read, and when its read fails', () => {
    renderHead({ tip: 'directe' }, answerWith({ period: null, cutoff: null, cutoffFailed: true }))
    expect(screen.getByRole('button', { name: /Perioada/u })).toBeTruthy()
  })

  it('keeps the reader’s language on the way back', () => {
    address.language = { lang: 'en' }
    renderHead({ tip: 'directe' }, answerWith({}))
    address.language = undefined
    expect(screen.getByRole('link', { name: 'Achiziții publice' }).dataset.search).toBe('{"lang":"en"}')
  })

  it('renders the same head on the server', () => {
    const html = renderToString(<AnalyticsHead query={queryOf({ tip: 'directe' })} answer={answerWith({})} namer={namer} onChange={() => undefined} onFilters={() => undefined} />)
    expect(html).toContain('Perioada')
    expect(html).toContain('@container')
  })
})
