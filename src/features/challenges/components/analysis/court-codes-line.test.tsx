import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@/test/test-utils'
import { ChallengeEntityAnalysisExplainer } from './challenge-entity-analysis-explainer'
import { CourtCodesLine } from './court-codes-line'

const language = vi.hoisted(() => ({ current: undefined as { lang: 'en' } | undefined }))
vi.mock('@/lib/hooks/use-link-language', () => ({ useLinkLanguage: () => language.current }))
vi.mock('@tanstack/react-router', async (original) => ({
  ...await original<typeof import('@tanstack/react-router')>(),
  Link: ({ children, to, params, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly params: Record<string, string>; readonly search?: Record<string, string> }) => (
    <a href={`${to.replace(/\$(\w+)/gu, (_all, key: string) => params[key] ?? '')}${search ? `?${new URLSearchParams(search).toString()}` : ''}`} {...props}>{children}</a>
  ),
}))

const STAFF = { cui: '47373251', name: 'TRIBUNAL VASLUI', holds: 'STAFF_COSTS' } as const
const OTHER = { cui: '7072330', name: 'TRIBUNALUL VASLUI', holds: 'OTHER_COSTS' } as const

/** A court with two fiscal codes: each page says what the other one has (ENT-Y1J0; the owner's sentences, 25 December 2026). */
describe('CourtCodesLine', () => {
  beforeEach(() => {
    language.current = undefined
  })

  it('sends the reader of the old code to the staff costs, with the law', () => {
    const { container } = render(<CourtCodesLine counterpart={STAFF} />)
    expect(container).toHaveTextContent(
      'Din 2023, cheltuielile de personal ale instanței și cele legate de ele sunt cuprinse în bugetul Înaltei Curți de Casație și Justiție (Legea 304/2022, art. 142). Le găsiți la Tribunal Vaslui, cod fiscal 47373251.',
    )
    expect(screen.getByRole('link', { name: 'Legea 304/2022' })).toHaveAttribute('href', '/legislation/acts/133621')
    // The other code's own name, which can differ from this page's.
    expect(screen.getByRole('link', { name: 'Tribunal Vaslui, cod fiscal 47373251' })).toHaveAttribute('href', '/entities/47373251')
  })

  it('sends the reader of the new code to the other costs and the purchases', () => {
    const { container } = render(<CourtCodesLine counterpart={OTHER} />)
    expect(container).toHaveTextContent(
      'Aici sunt, din 2023, cheltuielile de personal ale instanței și cele legate de ele, cuprinse în bugetul Înaltei Curți de Casație și Justiție. Celelalte cheltuieli și achizițiile sunt la Tribunalul Vaslui, cod fiscal 7072330.',
    )
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('keeps the page’s language in both links', () => {
    language.current = { lang: 'en' }
    render(<CourtCodesLine counterpart={STAFF} />)
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/legislation/acts/133621?lang=en', '/entities/47373251?lang=en'])
  })

  it('opens the notice box, before the paragraph every page has', () => {
    render(<ChallengeEntityAnalysisExplainer locale="ro" reportType="DETAILED" inflationAdjusted={false} copyVariant="entity" courtLine={<CourtCodesLine counterpart={OTHER} />} />)
    const line = screen.getByText(/^Aici sunt, din 2023/u)
    expect(line.compareDocumentPosition(screen.getByText(/Datele din această pagină arată doar/u)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})
