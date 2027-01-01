import type { ReactNode } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LegalActDetail, LegalTimelineEntry } from '@/schemas/legal'
import { act as acted, fireEvent, render, screen, within } from '@/test/test-utils'
import { legalActDetailFixture } from '../mocks/fixtures/legal-act-detail'
import { ActChangesSince } from './act-changes-since'

const navigate = vi.hoisted(() => vi.fn())
const address = vi.hoisted(() => ({ search: {} as Record<string, unknown> }))
vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<typeof import('@tanstack/react-router')>()),
  useNavigate: () => (options: { readonly search: (previous: Record<string, unknown>) => unknown }) => navigate({ ...options, search: options.search(address.search) }),
  useRouterState: ({ select }: { readonly select: (state: unknown) => unknown }) => select({ location: { search: address.search } }),
  Link: ({ children, params, search }: { readonly children: ReactNode; readonly params?: { readonly actId: string }; readonly search: (previous: Record<string, unknown>) => Record<string, string> }) => (
    <a href={`${params === undefined ? '' : `/legislation/acts/${params.actId}`}?${new URLSearchParams(Object.entries(search(address.search)).filter(([, value]) => value !== undefined)).toString()}`}>{children}</a>
  ),
}))

const limit = vi.hoisted(() => ({ value: '2026-05-19' as string | null }))
vi.mock('../lib/act-data-limit', () => ({
  get LEGAL_CHANGES_KNOWN_UNTIL() {
    return limit.value
  },
}))

const TODAY = '2026-12-31'
const change = (label: string, effectiveDate: string | null, relatedActId: string | null = '169492'): LegalTimelineEntry => ({ label, effectiveDate, eventSource: 'portal', kind: 'amendment', relatedActId })
const CHANGES = [change('modificare prin OUG nr. 26/2026', '2026-04-16'), change('completare prin OUG nr. 9/2026', '2026-02-27', '168526'), change('modificare prin Legea nr. 208/2022', '2022-09-10', '130468')]
const actWith = (timeline: LegalActDetail['timeline'], more: Partial<LegalActDetail> = {}): LegalActDetail => ({ ...legalActDetailFixture, timeline, timelineComplete: true, ...more })
const ask = (act: LegalActDetail, since?: string) => render(<ActChangesSince act={act} since={since} today={TODAY} />)
const said = () => screen.getByRole('status').textContent
const field = () => screen.getByLabelText('De la data de')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(`${TODAY}T10:00:00Z`) })
  navigate.mockReset()
  address.search = {}
  limit.value = '2026-05-19'
})
afterEach(() => {
  vi.useRealTimers()
})

describe('the changes recorded since a day', () => {
  it('lists those of the period, newest first, each leading to the act that made it, in the address’s language', () => {
    address.search = { lang: 'en', de: '2026-01-01' }
    ask(actWith(CHANGES), '2026-01-01')
    expect(said()).toBe('De la January 1, 2026 până azi: 2 schimbări înregistrate.')
    expect(screen.getAllByRole('listitem').map((line) => line.textContent)).toEqual(['April 16, 2026modificare prin OUG nr. 26/2026Portal', 'February 27, 2026completare prin OUG nr. 9/2026Portal'])
    // The day is this act's: the other act opens without it.
    expect(screen.getByRole('link', { name: 'modificare prin OUG nr. 26/2026' })).toHaveAttribute('href', '/legislation/acts/169492?lang=en')
  })

  it('says one change in the singular, and links none that names no act', () => {
    ask(actWith([change('abrogare parțială', '2026-04-16', null)]), '2026-01-01')
    expect(said()).toBe('De la January 1, 2026 până azi: o schimbare înregistrată.')
    expect(within(screen.getByRole('listitem')).queryByRole('link')).toBeNull()
  })

  it('never says a bare „none”: the record’s limit stands beside it', () => {
    ask(actWith(CHANGES), '2026-06-01')
    expect(said()).toBe('În istoricul disponibil nu apar schimbări datate între June 1, 2026 și azi. Cele publicate după May 19, 2026 pot lipsi.')
    limit.value = null
    ask(actWith(CHANGES), '2026-06-02')
    expect(screen.getAllByRole('status')[1]).toHaveTextContent(/și azi\.$/u)
  })

  it('says beside each answer, and only there, that a change’s day is as a rule its act’s', () => {
    const words = 'De regulă, ziua unei schimbări este cea în care a intrat în vigoare actul care o face. Unele prevederi se aplică de la altă dată.'
    const view = ask(actWith(CHANGES), '2026-01-01')
    // Before the list, which can be long.
    expect(screen.getByText(words).compareDocumentPosition(screen.getAllByRole('listitem')[0])).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    view.rerender(<ActChangesSince act={actWith(CHANGES)} since="2026-06-01" today={TODAY} />)
    expect(said()).toMatch(/^În istoricul disponibil nu apar schimbări datate/u)
    expect(screen.getByText(words)).toBeInTheDocument()
    // Nothing asked, a day still ahead, no record here: no day is given, so none is explained.
    for (const [act, since] of [[actWith(CHANGES), undefined], [actWith(CHANGES), '2027-01-01'], [actWith(null), '2026-01-01']] as const) {
      view.rerender(<ActChangesSince act={act} since={since} today={TODAY} />)
      expect(screen.queryByText(words)).toBeNull()
    }
  })

  it('shows a change with no day, a repeal among them, and one still ahead, under names of their own', () => {
    ask(actWith([change('abrogare totală', null, null), change('modificare prin Legea nr. 5/2026', '2027-01-05')]), '2026-01-01')
    const under = (name: string) => within(screen.getByRole('heading', { name }).parentElement as HTMLElement)
    expect(under('Fără dată cunoscută').getByRole('listitem')).toHaveTextContent('fără datăabrogare totală')
    expect(under('Cu dată viitoare').getByRole('listitem')).toHaveTextContent('January 5, 2027modificare prin Legea nr. 5/2026')
  })

  it.each([
    ['cut', { timelineComplete: false }, /Lista nu este completă/u],
    ['of unknown extent', { timelineComplete: null }, /Nu știm dacă lista este completă\./u],
  ])('says that the list is %s, also when it finds nothing', (_case, more, sentence) => {
    ask(actWith(CHANGES, more), '2026-06-01')
    expect(said()).toMatch(sentence)
  })

  it('answers an address on an act without a record here, and a day still ahead, with no list', () => {
    const view = ask(actWith(null), '2026-01-01')
    expect(said()).toBe('Istoricul acestui act nu este disponibil aici.')
    view.rerender(<ActChangesSince act={actWith([], { dataSource: 'legal_v2', bridgedFields: [] })} since="2026-01-01" today={TODAY} />)
    expect(said()).toBe('Istoricul acestui act nu este disponibil aici.')
    // As the record's own row: an empty list that nobody vouches for is no list.
    view.rerender(<ActChangesSince act={actWith([], { timelineComplete: null })} since="2026-01-01" today={TODAY} />)
    expect(said()).toBe('Istoricul acestui act nu este disponibil aici.')
    view.rerender(<ActChangesSince act={actWith([])} since="2026-01-01" today={TODAY} />)
    expect(said()).toMatch(/^În istoricul disponibil nu apar schimbări datate/u)
    view.rerender(<ActChangesSince act={actWith(CHANGES)} since="2027-01-01" today={TODAY} />)
    expect(said()).toBe('Ziua aleasă este în viitor. Alege o zi până azi, inclusiv.')
    expect(screen.queryByRole('listitem')).toBeNull()
  })

  it('asks nothing of an act with no recorded change, or whose facts are left out', () => {
    expect(ask(actWith([])).container).toBeEmptyDOMElement()
    expect(ask(actWith(null)).container).toBeEmptyDOMElement()
    expect(ask(actWith(CHANGES, { withheldReason: 'several_acts' }), '2026-01-01').container).toBeEmptyDOMElement()
  })

  it('writes the day in the address beside what is there, once, and has a link to the address without it', () => {
    address.search = { lang: 'en', doc: 'f900011', nod: '1.10' }
    const view = ask(actWith(CHANGES))
    expect(screen.queryByRole('link', { name: 'Șterge data' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Arată' }))
    expect(navigate).not.toHaveBeenCalled()
    fireEvent.change(field(), { target: { value: '2026-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Arată' }))
    expect(navigate.mock.calls).toEqual([[{ to: '.', search: { lang: 'en', doc: 'f900011', nod: '1.10', de: '2026-01-01' }, resetScroll: false }]])

    address.search = { doc: 'f900011', de: '2026-01-01' }
    view.rerender(<ActChangesSince act={actWith(CHANGES)} since="2026-01-01" today={TODAY} />)
    fireEvent.click(screen.getByRole('button', { name: 'Arată' }))
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('link', { name: 'Șterge data' })).toHaveAttribute('href', '?doc=f900011')
  })

  it('takes the day out of the address when the field is emptied, and sends no year 27', () => {
    address.search = { lang: 'en', de: '2026-01-01' }
    ask(actWith(CHANGES), '2026-01-01')
    // „27" typed for 2027.
    fireEvent.change(field(), { target: { value: '0027-01-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Arată' }))
    expect(field()).toBeInvalid()
    expect(navigate).not.toHaveBeenCalled()
    fireEvent.change(field(), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Arată' }))
    expect(navigate.mock.calls).toEqual([[{ to: '.', search: { lang: 'en', de: undefined }, resetScroll: false }]])
  })

  it('follows the address: the field, and one announcement that stays in place', () => {
    const view = ask(actWith(CHANGES), '2026-01-01')
    const announced = screen.getByRole('status')
    fireEvent.change(field(), { target: { value: '2020-05-05' } })
    view.rerender(<ActChangesSince act={actWith(CHANGES)} since="2022-01-01" today={TODAY} />)
    expect(field()).toHaveValue('2022-01-01')
    expect(screen.getByRole('status')).toBe(announced)
    expect(announced).toHaveTextContent('De la January 1, 2022 până azi: 3 schimbări înregistrate.')
    view.rerender(<ActChangesSince act={actWith(CHANGES)} since={undefined} today={TODAY} />)
    expect(field()).toHaveValue('')
    expect(announced).toBeEmptyDOMElement()
  })

  it('opens a long list fifty at a time, with the focus on the first line added, and closes it for another day', () => {
    const many = Array.from({ length: 70 }, (_, index) => change(`schimbarea ${String(index + 1)}`, '2026-03-01', null))
    const view = ask(actWith(many), '2026-01-01')
    // All are in the page, for paper; those beyond what is shown stay off the screen.
    const lines = () => screen.getAllByRole('listitem')
    const onScreen = () => lines().filter((line) => !line.classList.contains('hidden'))
    expect([lines().length, onScreen().length]).toEqual([70, 12])
    expect(lines()[12]).toHaveClass('hidden', 'print:grid')
    fireEvent.click(screen.getByRole('button', { name: 'Arată încă 50' }))
    expect(onScreen()).toHaveLength(62)
    expect(lines()[12]).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Arată încă 8' }))
    expect(onScreen()).toHaveLength(70)
    expect(lines()[62]).toHaveFocus()
    expect(screen.queryByRole('button', { name: /Arată încă/u })).toBeNull()
    view.rerender(<ActChangesSince act={actWith(many)} since="2026-01-02" today={TODAY} />)
    expect(onScreen()).toHaveLength(12)
  })

  it('tells a screen reader which list each „Arată încă 50" opens', () => {
    const many = (day: string | null) => Array.from({ length: 70 }, (_, index) => change(`schimbarea ${String(index + 1)} ${String(day)}`, day, null))
    ask(actWith([...many('2026-03-01'), ...many('2027-03-01'), ...many(null)]), '2026-01-01')
    const [past, coming, undated] = screen.getAllByRole('button', { name: 'Arată încă 50' })
    expect(past).not.toHaveAttribute('aria-describedby')
    expect(coming).toHaveAccessibleDescription('Cu dată viitoare')
    expect(undated).toHaveAccessibleDescription('Fără dată cunoscută')
  })

  it('is whole in the server’s page, and its form asks the same address before the scripts run', () => {
    address.search = { lang: 'en', doc: 'f900011', nod: '1.10', de: '2026-01-01' }
    const page = document.createElement('div')
    page.innerHTML = renderToString(<ActChangesSince act={actWith(CHANGES)} since="2026-01-01" today={TODAY} />)
    expect(page.querySelector('[role="status"]')).toHaveTextContent('De la January 1, 2026 până azi: 2 schimbări înregistrate.')
    expect(page.querySelectorAll('li')).toHaveLength(2)
    expect(page.querySelector('form')).toHaveAttribute('method', 'get')
    expect([...page.querySelectorAll('form input')].map((input) => [input.getAttribute('name'), input.getAttribute('value')])).toEqual([['lang', 'en'], ['doc', 'f900011'], ['nod', '"1.10"'], ['de', '2026-01-01']])
  })

  it('takes the server’s day to start with and the clock’s after that, also when the reader comes back to an open page', async () => {
    const act = actWith([change('modificare prin Legea nr. 5/2026', '2027-01-01'), change('modificare prin Legea nr. 6/2026', '2027-01-02')])
    const page = document.body.appendChild(document.createElement('div'))
    page.innerHTML = renderToString(<ActChangesSince act={act} since="2026-12-31" today={TODAY} />)
    expect(page.querySelector('[role="status"]')).toHaveTextContent(/nu apar schimbări/u)
    // The page was made before midnight and opened after it.
    vi.setSystemTime(new Date('2027-01-01T00:10:00+02:00'))
    const mismatch = vi.fn()
    const root = await acted(async () => hydrateRoot(page, <ActChangesSince act={act} since="2026-12-31" today={TODAY} />, { onRecoverableError: mismatch }))
    expect(mismatch).not.toHaveBeenCalled()
    expect(page.querySelector('[role="status"]')).toHaveTextContent('De la December 31, 2026 până azi: o schimbare înregistrată.')
    vi.setSystemTime(new Date('2027-01-02T09:00:00+02:00'))
    fireEvent(document, new Event('visibilitychange'))
    expect(page.querySelector('[role="status"]')).toHaveTextContent('De la December 31, 2026 până azi: 2 schimbări înregistrate.')
    acted(() => root.unmount())
    page.remove()
  })

  it('takes up the new day within a minute of midnight on a page left in sight', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'], now: new Date('2026-12-31T23:59:30+02:00') })
    const view = ask(actWith([change('modificare prin Legea nr. 5/2026', '2027-01-01')]), '2026-12-31')
    expect(field()).toHaveAttribute('max', TODAY)
    expect(screen.getByRole('heading', { name: 'Cu dată viitoare' })).toBeInTheDocument()
    acted(() => void vi.advanceTimersByTime(60_000))
    expect(field()).toHaveAttribute('max', '2027-01-01')
    expect(said()).toBe('De la December 31, 2026 până azi: o schimbare înregistrată.')
    expect(screen.queryByRole('heading', { name: 'Cu dată viitoare' })).toBeNull()
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('prints an answer, and no question that was not asked', () => {
    const view = ask(actWith(CHANGES))
    expect(view.container.querySelector('section')).toHaveClass('print:hidden')
    view.rerender(<ActChangesSince act={actWith(CHANGES)} since="2026-01-01" today={TODAY} />)
    expect(view.container.querySelector('section')).not.toHaveClass('print:hidden')
    expect(view.container.querySelector('form')).toHaveClass('print:hidden')
  })
})
