import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Answer, PopulationCounts } from '../../hooks/use-procurement-analytics'
import { POPULATIONS, queryOf, resolvePeriod, searchOf, type AnalyticsSearch } from '../../lib/analytics-model'
import { QUESTIONS } from '../../lib/analytics-questions'
import { monthText } from '../../lib/home-format'
import { populationGloss, type Namer } from '../../lib/analytics-text'
import { AnswerTime, NotesMarker } from './analytics-answer'
import { PopulationNav } from './analytics-head'
import { readoutNotes } from './analytics-view'
import { YearsBand } from './analytics-years'

/**
 * What the analysis says about contract records (owner, 30 December 2026): which are counted, how a joint win counts,
 * and that the year SEAP does not hold whole yet is incomplete — for contracts with the reason, for frameworks without
 * one. The numbers are the API's; only the words and the dashed bars are the page's.
 */

const address = vi.hoisted(() => ({ search: {} as Record<string, string> }))
vi.mock('@tanstack/react-router', async (importOriginal) => ({ ...(await importOriginal<typeof import('@tanstack/react-router')>()), useSearch: () => address.search }))

const CUTOFF = '2026-10'
const NAMER: Namer = { names: undefined, divisions: new Map(), counties: new Map(), localities: null }
const LATE = 'contractele subsecvente apar în SEAP, de obicei, abia la circa un an după semnare.'
const NOTE = { contracte: `Anul 2026 e incomplet: ${LATE}`, acorduri: 'Anul 2026 e incomplet.' } as const

function answerTo(search: AnalyticsSearch): Answer {
  return {
    period: resolvePeriod(queryOf(search).period, CUTOFF),
    cutoff: { direct: CUTOFF, contract: CUTOFF, contractFloor: '2018-01-01' },
    figures: { data: null },
    concentration: { data: null },
    ranking: { data: null },
    series: { data: null },
    years: {
      data: ['2024', '2025', '2026'].map((bucket, index) => ({ bucket, count: 100 - index, money: null })),
      isError: false,
      retry: vi.fn(),
    },
  } as unknown as Answer
}
const warnings = (search: AnalyticsSearch) => readoutNotes(queryOf(search), answerTo(search), search).warnings

describe('a period after the last data', () => {
  it('is a warning with the months shown instead, and a period with data is none', () => {
    expect(warnings({ tip: 'directe', perioada: '2027' })).toEqual([`Perioada cerută e după ultimele date; arătăm ultimele 12 luni (până în ${monthText(CUTOFF)}).`])
    expect(warnings({ tip: 'directe', perioada: '2026' })).toEqual([])
    expect(warnings({ tip: 'directe' })).toEqual([])
  })

  it('is said once by the marker, which counts it', () => {
    const search = { tip: 'directe', perioada: '2027' }
    address.search = search
    render(<NotesMarker query={queryOf(search)} answer={answerTo(search)} />)
    fireEvent.click(screen.getByRole('button', { name: /^1 / }))
    expect(screen.getAllByText(/Perioada cerută e după ultimele date/u)).toHaveLength(1)
  })
})

describe('the incomplete year of contracts and frameworks', () => {
  it.each(['contracte', 'acorduri'] as const)('is said for %s once the window reaches it, and not a month before', (tip) => {
    expect(warnings({ tip, perioada: '2025' })).toEqual([])
    expect(warnings({ tip, perioada: '2025-01..2025-12' })).toEqual([])
    expect(warnings({ tip, perioada: '2025-02..2026-01' })).toEqual([NOTE[tip]])
    expect(warnings({ tip, perioada: '2026' })).toEqual([NOTE[tip]])
  })

  it('is not said of direct purchases, whose own cutoff month marks them', () => {
    expect(warnings({ tip: 'directe', perioada: '2026' })).toEqual([])
    expect(POPULATIONS.directe.openFrom).toBeUndefined()
  })

  it('names a bar the period cuts with the months it shows, and opens those', () => {
    const search = { tip: 'directe', perioada: '2024-06..2025-05', dupa: 'an' }
    const answer = { ...answerTo(search), series: { data: ['2024', '2025'].map((bucket) => ({ bucket, count: 10, money: 1000 })) } } as unknown as Answer
    const onChange = vi.fn()
    render(<AnswerTime query={queryOf(search)} answer={answer} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: /^2024 \(din [^)]+\): /u }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ period: { kind: 'months', from: '2024-06', to: '2024-12' } }))
  })

  it('is said once where the ready question over quarters already says it', () => {
    const search = searchOf(QUESTIONS.find((question) => question.id === 'trimestre')!.query)
    const notes = readoutNotes(queryOf(search), answerTo(search), search)
    // A warning, so the marker is amber and counts it.
    expect(notes.warnings).toEqual([`Ultimele trimestre sunt incomplete: ${LATE}`])
    expect(notes.trap).toBeNull()
  })

  it.each(['contracte', 'acorduri'] as const)('keeps the bars of %s for 2026 dashed, and says why when a reader points at one', (tip) => {
    const search = { tip, perioada: '2025' }
    const { container } = render(<YearsBand query={queryOf(search)} answer={answerTo(search)} onChange={() => undefined} />)
    const years = [...container.querySelectorAll('figure > ol:first-of-type > li')]
    expect(years.map((year) => year.querySelector('.outline-dashed, .border-dashed') !== null)).toEqual([false, false, true])
    const bar = screen.getByRole('button', { name: /^2026/u })
    expect(bar).toHaveAccessibleName(expect.stringContaining(NOTE[tip]))
    fireEvent.focus(bar)
    expect(screen.getByText(NOTE[tip])).toBeInTheDocument()
    fireEvent.focus(screen.getByRole('button', { name: /^2025/u }))
    expect(screen.queryByText(NOTE[tip])).toBeNull()
  })

  it('stands on the populations’ counts in the server’s HTML, before any script runs', () => {
    const period = { from: '2025-11', to: CUTOFF }
    const counts = { directe: { value: 5, period, drops: false }, contracte: { value: 3, period, drops: false }, acorduri: { value: 2, period, drops: false } } as unknown as PopulationCounts
    const html = renderToString(<PopulationNav query={queryOf({ tip: 'contracte' })} namer={NAMER} counts={counts} onChange={() => undefined} />)
    expect(html).toContain(NOTE.contracte)
    expect(html).toContain('Anul 2026 e incomplet.')
  })
})

describe('what a contract count holds', () => {
  const trapOf = (id: string) => {
    const search = searchOf(QUESTIONS.find((question) => question.id === id)!.query)
    return readoutNotes(queryOf(search), answerTo(search), search).trap
  }
  const SAID: readonly (readonly [string, string])[] = [
    [
      'Contracte obișnuite și contracte subsecvente (comenzi în baza unui acord-cadru). Acordurile-cadru nu intră aici. Un contract câștigat de mai multe firme se numără o dată în total și nu e trecut la niciuna în clasamentul firmelor. Banii sunt provizorii.',
      'Ordinary contracts and subsequent contracts (orders under a framework agreement). Framework agreements are not included. A contract won by several companies counts once in the total and is credited to none of them in the company ranking. The money is provisional.',
    ],
    ['Un contract pentru mai multe loturi sau câștigat de mai multe firme se numără o singură dată.', 'A contract covering several lots, or won by several companies, counts only once.'],
    ['Contractele câștigate împreună cu alte firme apar separat. O firmă cu două CUI-uri apare de două ori.', 'Contracts won together with other companies are shown separately. A company with two tax codes appears twice.'],
    ['Se numără contractele obișnuite și cele subsecvente; acordurile-cadru nu intră.', 'Ordinary and subsequent contracts are counted; framework agreements are not.'],
    ['un contract câștigat în asociere apare o singură dată', 'a contract won jointly appears once'],
    [`Ultimele trimestre sunt incomplete: ${LATE}`, 'The last quarters are incomplete: subsequent contracts usually appear in SEAP only about a year after signing.'],
    [`Anul {year} e incomplet: ${LATE}`, 'The year {year} is incomplete: subsequent contracts usually appear in SEAP only about a year after signing.'],
    ['Anul {year} e incomplet.', 'The year {year} is incomplete.'],
  ]

  it('is said as the owner approved it', () => {
    expect(populationGloss('contracte')).toBe(SAID[0]![0])
    expect([trapOf('atribuie-contracte'), trapOf('castiga-contracte'), trapOf('proceduri')]).toEqual([SAID[1]![0], SAID[2]![0], SAID[3]![0]])
  })

  it('is said in English too', () => {
    const entries = readFileSync(resolve(process.cwd(), 'src/locales/en/messages.po'), 'utf8').split('\n\n')
    const text = (block: string, key: 'msgid' | 'msgstr') => [...(new RegExp(`^${key} ((?:"[^\\n]*"\\n?)+)`, 'mu').exec(block)?.[1] ?? '').matchAll(/"([^\n]*)"/gu)].map((match) => match[1]).join('')
    for (const [romanian, english] of SAID) {
      const entry = entries.find((block) => text(block, 'msgid') === romanian)
      expect(entry && text(entry, 'msgstr'), romanian).toBe(english)
    }
  })
})
