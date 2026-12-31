import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { QueryClientProvider } from '@tanstack/react-query'
import { Building2, ChartNoAxesCombined } from 'lucide-react'
import { fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createTestQueryClient, render, screen, waitFor, within } from '@/test/test-utils'
import type { EntitySearchHit } from '@/schemas/entity-search'
import { lawRow } from '@/features/landing/api/law-search'
import { LandingSearch } from '@/features/landing/components/search/landing-search'
import { legalStatusOfHit } from '@/features/landing/components/search/search-parts'

/**
 * Rendered against the real hook, with only the router and the API replaced.
 *
 * Testing the component through a mocked hook would assert that a `switch`
 * dispatches, which is not where anything breaks. What breaks is the wiring
 * between the two — `aria-activedescendant` pointing at an id no option has,
 * the highlight running on the raw term while the request ran on the trimmed
 * one, the clear button and the shortcut hint both claiming the same slot. All
 * of that needs the real hook underneath.
 */

const navigate = vi.fn()
const searchEntities = vi.fn()
const searchLaws = vi.fn()

vi.mock('@tanstack/react-router', async (original) => ({
  ...await original<typeof import('@tanstack/react-router')>(),
  useMatches: () => true,
  // The search object goes into the href, so a link that drops it shows (Codex review, round 1).
  Link: ({ children, to, search, ...props }: { readonly children: ReactNode; readonly to: string; readonly search?: Record<string, string> }) => (
    <a href={typeof to === 'string' ? `${to}${search ? `?${new URLSearchParams(search).toString()}` : ''}` : '#'} {...props}>
      {children}
    </a>
  ),
  useNavigate: () => navigate,
  useSearch: () => ({}),
}))

vi.mock('@/features/entity-search/api/entity-search-api.live', () => ({
  searchEntitiesLive: (...args: readonly unknown[]) => searchEntities(...args),
}))

vi.mock('@/features/landing/api/law-search', async (original) => ({
  ...await original<typeof import('@/features/landing/api/law-search')>(),
  searchLawsLive: (...args: readonly unknown[]) => searchLaws(...args),
}))

vi.mock('@/lib/analytics', () => ({
  Analytics: {
    EVENTS: {
      EntitySearchPerformed: 'entity_search_performed',
      EntitySearchSelected: 'entity_search_selected',
    },
    capture: vi.fn(),
  },
}))

const IASI: EntitySearchHit = {
  id: 'organization:4541580', title: 'Municipiul Iași', docType: 'organization',
  href: '/entities/4541580', isExternal: false, identifiers: ['4541580'],
  countyName: 'Iași', subtitle: null, snippet: null, roles: ['organization'],
  isActive: true, docId: null, docKey: '4541580', url: null, score: null,
}
const CLUJ: EntitySearchHit = {
  ...IASI, id: 'organization:4305857', title: 'Municipiul Cluj-Napoca',
  href: '/entities/4305857', identifiers: ['4305857'], countyName: 'Cluj',
}
/**
 * What `searchEntitiesLive` hands the field under the shared-search contract
 * r4: an undegraded CURRENT initial page whose generation was built for its
 * company scope, with no next page. Only such an answer's emptiness is a
 * "no results"; the hook reads the contribution and the continuation.
 */
const response = (hits: readonly EntitySearchHit[]) => ({
  hits,
  degraded: false,
  generation: { generationId: 'entities_build_1759593600000_k3x9q2', registryScopeKey: 'onrc:published:41:3:7' },
  companyScope: 'onrc:published:41:3:7',
  companyContribution: 'CURRENT',
  companyContributionReason: null,
  continuation: { candidatesReturned: hits.length, nextOffset: null },
})

function setup() {
  const user = userEvent.setup()
  render(<LandingSearch />, { queryClient: createTestQueryClient() })
  return { user, input: screen.getByRole('combobox') }
}

/**
 * Types and waits for rows.
 *
 * Waiting for the listbox is not enough: the listbox *is* the panel, so it
 * exists from the first keystroke, through `pending` and `loading`. Waiting on
 * options is what waits for the request.
 */
async function typeAndWait(user: ReturnType<typeof userEvent.setup>, term: string) {
  const input = screen.getByRole('combobox')
  await user.click(input)
  await user.type(input, term)
  await waitFor(() => expect(screen.getAllByRole('option').length).toBeGreaterThan(0))
  return input
}

describe('LandingSearch', () => {
  beforeEach(() => {
    navigate.mockReset()
    searchEntities.mockReset()
    searchEntities.mockResolvedValue(response([IASI, CLUJ]))
    searchLaws.mockReset().mockResolvedValue([])
  })

  describe('acts of the laws’ own search', () => {
    const LAW: EntitySearchHit = {
      ...IASI, id: 'law:72159', docType: 'legal_act', title: 'LEGE nr. 98 din 19 mai 2016', subtitle: 'Legea nr. 98/2016, in-vigoare',
      href: '/legislation/acts/72159', identifiers: ['Legea nr. 98/2016'], countyName: null, roles: [], isActive: null, docKey: '72159',
    }

    it('draws them as a named group after the field’s own rows, which stay as they were', async () => {
      searchLaws.mockResolvedValue([LAW])
      const { user } = setup()
      await typeAndWait(user, 'achizitii')
      const group = await screen.findByRole('group', { name: 'Legislație' })
      expect(within(group).getByRole('option')).toHaveAttribute('href', '/legislation/acts/72159?lang=en')
      expect(within(group).getByText('Legea nr. 98/2016')).toBeInTheDocument()
      expect(screen.getAllByRole('option').map((row) => row.getAttribute('href'))).toEqual([
        '/entities/4541580?lang=en', '/entities/4305857?lang=en', '/legislation/acts/72159?lang=en',
      ])
    })

    it('with no row of the field’s own, says so above the acts, and Enter opens the first (owner, 25 December 2026)', async () => {
      searchEntities.mockResolvedValue(response([]))
      searchLaws.mockResolvedValue([LAW])
      const { user } = setup()
      await typeAndWait(user, 'achizitii')
      expect(screen.getAllByRole('option')).toHaveLength(1)
      const sentence = screen.getByText(/în afara legislației\.$/u, { selector: 'p' })
      expect(sentence).toHaveTextContent(/^Niciun rezultat pentru achizitii în afara legislației\.$/u)
      expect(sentence.compareDocumentPosition(screen.getByRole('option')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // Never the plain „no result": the law under it may be the one looked for.
      expect(screen.queryByText(/Încearcă numele complet/u)).toBeNull()
      await user.keyboard('{Enter}')
      expect(navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/legislation/acts/72159' }))
    })

    it('draws the status the laws’ search served, and none for an act without one, whatever its citation ends in', async () => {
      const law = (actId: string, displayCitation: string, status: string | null) => lawRow({ actId, displayCitation, status, everydayName: null, canonical: { den: `Actul ${actId}`, title: null } })
      searchLaws.mockResolvedValue([law('1', 'Legea nr. 1/2009', 'ABROGAT'), law('2', 'Regulament din 2009, abrogat', null)])
      const { user } = setup()
      await typeAndWait(user, 'regulament')
      const [repealed, unknown] = within(await screen.findByRole('group', { name: 'Legislație' })).getAllByRole('option')
      expect(repealed).toHaveTextContent('Abrogat')
      expect(unknown).not.toHaveTextContent('Abrogat')
    })

    it('says "no result" as before when the laws’ search fails', async () => {
      searchEntities.mockResolvedValue(response([]))
      searchLaws.mockRejectedValue(new Error('down'))
      const { user, input } = setup()
      await user.click(input)
      await user.type(input, 'achizitii')
      await waitFor(() => expect(screen.getByText(/Niciun rezultat pentru/i)).toBeInTheDocument())
      expect(screen.queryByRole('option')).toBeNull()
    })
  })

  it('renders companies, public enterprises and NGOs with their own links', async () => {
    searchEntities.mockResolvedValue(response([
      { ...IASI, id: 'company:1', docType: 'company', title: 'Private company', href: '/companies/1' },
      { ...IASI, id: 'public_enterprise:2', docType: 'public_enterprise', title: 'Public enterprise', href: '/public-enterprises/2' },
      { ...IASI, id: 'ngo:3', docType: 'ngo', title: 'An NGO', href: '/ngos/3' },
    ]))
    const { user } = setup()
    await typeAndWait(user, 'company')
    expect(screen.getAllByRole('option').map((row) => row.getAttribute('href'))).toEqual([
      '/companies/1?lang=en', '/public-enterprises/2?lang=en', '/ngos/3?lang=en',
    ])
    expect(screen.getByText('ONG · Iași')).toBeInTheDocument()
  })

  it('says when the NGO registry no longer counts an organisation as registered', async () => {
    searchEntities.mockResolvedValue(response([
      { ...IASI, id: 'ngo:1', docType: 'ngo', title: 'Struck off', href: '/ngos/13245720', countyName: 'NEDETERMINAT', ngoRegistryNumber: '24957/A/2006', ngoRegistryStatus: 'Radiat' },
      { ...IASI, id: 'ngo:2', docType: 'ngo', title: 'Registered', href: '/ngos/registry/3117-A-2026', countyName: 'BUCURESTI', ngoRegistryNumber: '3117/A/2026', ngoRegistryStatus: 'Inregistrat' },
    ]))
    const user = userEvent.setup()
    render(<LandingSearch entityTags={['source::rnong']} fixedScope={{ label: 'ONG-uri', Icon: Building2 }} />, { queryClient: createTestQueryClient() })
    await typeAndWait(user, 'asociatia')
    expect(searchEntities).toHaveBeenCalledWith(expect.objectContaining({ entityTags: ['source::rnong'] }), expect.any(AbortSignal))
    const [closed, open] = screen.getAllByRole('option')
    expect(closed).toHaveTextContent('Radiată')
    // The registry's own spellings: no county said for „NEDETERMINAT", „BUCURESTI" said as the profile says it.
    expect(closed).not.toHaveTextContent('NEDETERMINAT')
    expect(open).toHaveTextContent('București')
    expect(open).not.toHaveTextContent('Înregistrată')
    expect(open).toHaveAttribute('href', '/ngos/registry/3117-A-2026?lang=en')
  })

  it('shows an organisation no page holds as a plain row, which Enter never passes over', async () => {
    // An exact CUI comes first; the firm after it only shares the number's start.
    searchEntities.mockResolvedValue(response([
      { ...IASI, id: 'ngo_4408836_x', docType: 'organization_unclassified', title: 'Crucea Roșie, Filiala Sibiu', href: '', countyName: 'Sibiu', identifiers: ['4408836'] },
      { ...IASI, id: 'company:44088366', docType: 'company', title: 'Another firm', href: '/companies/44088366', identifiers: ['44088366'] },
    ]))
    const { user, input } = setup()
    await typeAndWait(user, '4408836')
    const [plain, linked] = screen.getAllByRole('option')
    expect(plain).not.toHaveAttribute('href')
    expect(plain).toHaveAttribute('aria-disabled', 'true')
    expect(plain).toHaveTextContent('Organizație · Sibiu · fără profil pe platformă')
    expect(plain).toHaveTextContent('4408836')
    expect(linked).toHaveAttribute('href', '/companies/44088366?lang=en')
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(navigate).not.toHaveBeenCalled()
    // The answer stays in view.
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(input).toHaveValue('4408836')
  })

  it('does nothing for a plain row chosen with the keyboard or the pointer', async () => {
    const chosen = vi.fn()
    searchEntities.mockResolvedValue(response([
      { ...IASI, id: 'ngo_10860991_x', docType: 'organization_unclassified', title: 'Crucea Roșie, Filiala Cluj', href: '', countyName: 'Cluj', identifiers: ['10860991'] },
    ]))
    const user = userEvent.setup()
    render(<LandingSearch onSelect={chosen} />, { queryClient: createTestQueryClient() })
    const input = await typeAndWait(user, '10860991')
    await user.keyboard('{ArrowDown}{Enter}')
    await user.click(screen.getByRole('option'))
    expect(chosen).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    expect(input).toHaveValue('10860991')
  })

  it('opens where a domain page points a result, on the row and on Enter alike', async () => {
    const user = userEvent.setup()
    const hrefOf = (hit: EntitySearchHit) => (hit.href.startsWith('/entities/') ? hit.href.replace('/entities/', '/procurement/institutions/') : null)
    render(<LandingSearch hrefOf={hrefOf} fixedScope={{ label: 'Achiziții', Icon: Building2 }} />, { queryClient: createTestQueryClient() })
    const input = await typeAndWait(user, 'municipiul')
    expect(screen.getAllByRole('option').map((row) => row.getAttribute('href'))).toEqual(['/procurement/institutions/4541580?lang=en', '/procurement/institutions/4305857?lang=en'])
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(navigate).toHaveBeenCalledWith({ to: '/procurement/institutions/4541580', search: { lang: 'en' } })
  })

  it('blocks highlighted stale results when the query changes', async () => {
    const chosen = vi.fn()
    const user = userEvent.setup()
    render(<LandingSearch onSelect={chosen} />, { queryClient: createTestQueryClient() })
    await typeAndWait(user, 'Iasi')
    await user.keyboard('{ArrowDown}')
    searchEntities.mockImplementation(() => new Promise(() => {}))
    await user.keyboard('x{Enter}')
    expect(chosen).not.toHaveBeenCalled()
    expect(navigate).not.toHaveBeenCalled()
    expect(screen.getAllByRole('option').every((row) => row.getAttribute('aria-disabled') === 'true')).toBe(true)
  })

  describe('focus on mount', () => {
    const narrow = (matches: boolean) =>
      vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
        matches, media: query, onchange: null,
        addListener: vi.fn(), removeListener: vi.fn(),
        addEventListener: vi.fn(), removeEventListener: vi.fn(), dispatchEvent: vi.fn(),
      }))

    it('never server-renders an autofocus attribute, which would reach phones too', () => {
      // React writes the attribute only on the server; the client focuses
      // instead. So the markup a phone parses before hydration is the test.
      const html = renderToString(
        <QueryClientProvider client={createTestQueryClient()}>
          <LandingSearch autoFocus />
        </QueryClientProvider>,
      )
      expect(html).toContain('role="combobox"')
      expect(html).not.toMatch(/autofocus/i)
    })

    it('focuses the field after mount on a wide viewport, without the keyboard ring', () => {
      narrow(false)
      render(<LandingSearch autoFocus />, { queryClient: createTestQueryClient() })
      const input = screen.getByRole('combobox')
      expect(input).toHaveFocus()
      expect(input.closest('[aria-label="Căutare"]')?.className).not.toContain('outline-ring')
    })

    it('leaves a narrow viewport unfocused, and the first keyboard focus still draws its ring', () => {
      narrow(true)
      render(<LandingSearch autoFocus />, { queryClient: createTestQueryClient() })
      const input = screen.getByRole('combobox')
      expect(input).not.toHaveFocus()
      fireEvent.focus(input)
      expect(input.closest('[aria-label="Căutare"]')?.className).toContain('outline-ring')
      narrow(false)
    })

    it('does not take focus when a resize turns autofocus on after mount', () => {
      narrow(false)
      const { rerender } = render(<LandingSearch autoFocus={false} />, { queryClient: createTestQueryClient() })
      expect(screen.getByRole('combobox')).not.toHaveFocus()
      rerender(<LandingSearch autoFocus />)
      expect(screen.getByRole('combobox')).not.toHaveFocus()
    })
  })

  describe('a fixed scope', () => {
    it('shows the caller\'s hint, and drops the family word the pill already says', async () => {
      searchEntities.mockResolvedValue(response([
        { ...IASI, id: 'ins_dataset:POP107D', docType: 'ins_dataset', title: 'Populatia dupa domiciliu', href: '/ins/seturi/POP107D', countyName: null, identifiers: ['POP107D'] },
      ]))
      const user = userEvent.setup()
      render(<LandingSearch docTypes={['ins_dataset']} fixedScope={{ label: 'Statistici INS', Icon: ChartNoAxesCombined }} placeholder="Salariu sau cod INS..." />, {
        queryClient: createTestQueryClient(),
      })
      const input = screen.getByRole('combobox')
      expect(input).toHaveAttribute('placeholder', 'Salariu sau cod INS...')
      await typeAndWait(user, 'populatia')
      const row = screen.getByRole('option')
      expect(row).not.toHaveTextContent('Statistici INS')
      // No place line, so the title may take a second line.
      expect(row.querySelector('.line-clamp-2')).not.toBeNull()
    })

    it('keeps the generic hint when the caller wrote none', () => {
      render(<LandingSearch fixedScope={{ label: 'Firme', Icon: Building2 }} />, { queryClient: createTestQueryClient() })
      expect(screen.getByRole('combobox')).toHaveAttribute('placeholder', 'Nume sau identificator...')
    })
  })

  describe('the field', () => {
    it('is a combobox that starts collapsed', () => {
      const { input } = setup()

      expect(input).toHaveAttribute('aria-expanded', 'false')
      expect(input).toHaveAttribute('aria-autocomplete', 'list')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })

    it('opens nothing when focused on an empty field', async () => {
      const { user, input } = setup()

      await user.click(input)

      expect(input).toHaveAttribute('aria-expanded', 'false')
    })

    it('advertises the shortcut until there is something to clear', async () => {
      const { user, input } = setup()

      expect(document.querySelector('kbd')).toBeInTheDocument()
      expect(screen.queryByLabelText(/[Șș]terge/u)).not.toBeInTheDocument()

      await user.click(input)
      await user.type(input, 'Ia')

      // The hint and the clear button share one slot, so exactly one of them is
      // present at any time.
      expect(document.querySelector('kbd')).not.toBeInTheDocument()
      expect(screen.getByLabelText(/[Șș]terge/u)).toBeInTheDocument()
    })

    it('names the modifier key this platform actually uses', async () => {
      setup()

      // jsdom reports a non-Apple user agent, so the ⌘ the server rendered has
      // to be corrected after hydration. Shipping ⌘ to a Windows reader is the
      // bug this guards, and it is invisible on a Mac.
      await waitFor(() => expect(document.querySelector('kbd')).toHaveTextContent('CtrlK'))
    })

    it("labels the phone keyboard's action key as search", () => {
      const { input } = setup()

      // Without it iOS shows a plain "return" on a field whose Enter opens
      // the first result.
      expect(input).toHaveAttribute('enterkeyhint', 'search')
    })

    it('empties the field from the clear button and keeps focus', async () => {
      const { user, input } = setup()

      await user.click(input)
      await user.type(input, 'Iasi')
      await user.click(screen.getByLabelText(/[Șș]terge/u))

      expect(input).toHaveValue('')
      expect(input).toHaveFocus()
    })
  })

  describe('the states', () => {
    it('asks for more characters below the threshold, without querying', async () => {
      const { user, input } = setup()

      await user.click(input)
      await user.type(input, 'Ia')

      expect(screen.getByText(/încă un caracter/i)).toBeInTheDocument()
      expect(searchEntities).not.toHaveBeenCalled()
    })

    it('counts the noun down correctly at two characters remaining', async () => {
      const { user, input } = setup()

      await user.click(input)
      await user.type(input, 'I')

      expect(screen.getByText(/încă 2 caractere/i)).toBeInTheDocument()
    })

    it('lists the results, with the CUI beside each name', async () => {
      const { user } = setup()
      await typeAndWait(user, 'Iasi')

      const options = screen.getAllByRole('option')
      expect(options).toHaveLength(2)
      expect(within(options[0]).getByText(/Municipiul/)).toBeInTheDocument()
      expect(within(options[0]).getByText('4541580')).toBeInTheDocument()
      // Iași is the seat of Iași county, so the county adds nothing and the
      // line must not read 'Iași · Jud. Iași'.
      expect(within(options[0]).queryByText(/Jud\./)).not.toBeInTheDocument()
    })

    it('says so when there is nothing, quoting the term back', async () => {
      searchEntities.mockResolvedValue(response([]))
      const { user, input } = setup()

      await user.click(input)
      await user.type(input, 'Xyzzy')

      await waitFor(() => expect(screen.getByText(/niciun rezultat pentru/i)).toBeInTheDocument())
      expect(screen.getByText('Xyzzy')).toBeInTheDocument()
    })

    it('reports a failed request without blaming the reader', async () => {
      searchEntities.mockRejectedValue(new Error('down'))
      const { user, input } = setup()

      await user.click(input)
      await user.type(input, 'Iasi')

      // Twice on purpose: once drawn in the dropdown, once in the live region.
      // A single match would mean one of the two audiences was not told.
      await waitFor(() => expect(screen.getAllByText(/nu a răspuns/i)).toHaveLength(2))
      expect(screen.getByText(/încearcă din nou/i)).toBeInTheDocument()
    })
  })

  describe('the match highlight', () => {
    it('marks the accented original when the reader types without diacritics', async () => {
      const { user } = setup()
      await typeAndWait(user, 'Iasi')

      // The name is 'Municipiul Iași'; the query has no diacritics. Anything
      // other than the accented span here means the ranges slipped.
      const marks = screen.getAllByText('Iași')
      expect(marks.length).toBeGreaterThan(0)
      expect(marks[0].tagName).toBe('MARK')
    })

    it('marks a partial CUI', async () => {
      const { user } = setup()
      await typeAndWait(user, '45415')

      const option = screen.getAllByRole('option')[0]
      expect(within(option).getByText('45415').tagName).toBe('MARK')
    })

    it('marks nothing when the match is only on another field', async () => {
      const { user } = setup()
      await typeAndWait(user, 'Iasi')

      const cluj = screen.getAllByRole('option')[1]
      expect(within(cluj).queryByText('Iasi')).not.toBeInTheDocument()
    })
  })

  describe('keyboard wiring', () => {
    it('points aria-activedescendant at the highlighted option', async () => {
      const { user } = setup()
      const input = await typeAndWait(user, 'Iasi')

      expect(input).not.toHaveAttribute('aria-activedescendant')

      await user.keyboard('{ArrowDown}')

      const active = screen.getAllByRole('option')[0]
      // Base UI reports the active row with `data-highlighted` rather than
      // `aria-selected`; `aria-activedescendant` is what actually carries it to
      // a screen reader, and that is the assertion that matters.
      await waitFor(() => expect(active).toHaveAttribute('data-highlighted'))
      expect(input).toHaveAttribute('aria-activedescendant', active.id)
    })

    it('draws the row it highlights', async () => {
      const { user } = setup()
      await typeAndWait(user, 'Iasi')

      await user.keyboard('{ArrowDown}')

      const [active, next] = screen.getAllByRole('option')
      await waitFor(() => expect(active).toHaveAttribute('data-highlighted'))

      // The assertion the first version of this suite was missing, which is why
      // arrowing through the list shipped invisible: every keyboard test above
      // passed while the highlighted row and the row below it rendered
      // identically. `data-highlighted` is set by Base UI on the element and
      // never travels back into React, so the row was being drawn from a
      // hardcoded `isActive={false}` and the styling had nothing to hang on.
      // A highlight nothing draws is a highlight that does not exist.
      expect(active.className).toContain('data-highlighted:bg-muted')
      expect(next).not.toHaveAttribute('data-highlighted')
    })

    it('reopens on ArrowUp after Escape without preselecting a row', async () => {
      const { user, input } = setup()
      await typeAndWait(user, 'Iasi')

      await user.keyboard('{Escape}')
      expect(input).toHaveAttribute('aria-expanded', 'false')

      // The other way the wrap could come back. WAI-ARIA allows Up on a closed
      // combobox to open it with the *last* option focused, which would undo
      // the rule below by routing round it — Escape, Up, and the highlight is
      // at the bottom of the list. Base UI opens with nothing highlighted, so
      // Up means the same thing whether the panel is open or shut: stay here.
      await user.keyboard('{ArrowUp}')
      await waitFor(() => expect(input).toHaveAttribute('aria-expanded', 'true'))
      expect(input).not.toHaveAttribute('aria-activedescendant')
    })

    it('walks down into the results and back out to the field, and stops there', async () => {
      const { user, input } = setup()
      await typeAndWait(user, 'Iasi')

      await user.keyboard('{ArrowDown}')
      await waitFor(() => expect(input).toHaveAttribute('aria-activedescendant'))

      await user.keyboard('{ArrowUp}')
      await waitFor(() => expect(input).not.toHaveAttribute('aria-activedescendant'))

      // And stays. Base UI's own default would wrap round to the last row here,
      // so a reader pressing Up once more than they needed — to get back to
      // what they typed — would land at the bottom of the list instead. Opting
      // that handler out needs `preventBaseUIHandler()`; `preventDefault()`
      // leaves it running.
      await user.keyboard('{ArrowUp}')
      expect(input).not.toHaveAttribute('aria-activedescendant')
    })

    it('names a popup that exists even when there is no list to show', async () => {
      const { user, input } = setup()

      await user.click(input)
      await user.type(input, 'Ia')

      // The invariant, whichever way an implementation meets it: if the field
      // says a popup is open, `aria-controls` must resolve to something. A
      // screen-reader user told a popup opened and given no way to reach it is
      // worse off than one told nothing happened. 'short' draws a message
      // rather than rows, which is exactly where this used to break.
      expect(screen.queryAllByRole('option')).toHaveLength(0)
      if (input.getAttribute('aria-expanded') === 'true') {
        const controlled = document.getElementById(input.getAttribute('aria-controls') ?? '')
        expect(controlled).toBeInTheDocument()
      }
    })

    it('controls the listbox it names', async () => {
      const { user } = setup()
      const input = await typeAndWait(user, 'Iasi')

      expect(input).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByRole('listbox').id).toBe(input.getAttribute('aria-controls'))
    })

    /**
     * jsdom is not the authority on this one.
     *
     * This test passed while the browser was doing both stages on a single
     * press: Radix listens for Escape on the document, React flushes the close
     * before the input's own handler runs, and that handler then sees `isOpen`
     * as false and clears. jsdom does not reproduce the ordering, so the fix
     * lives in `onEscapeKeyDown={(e) => e.preventDefault()}` on the popover
     * content and is verified in a real browser. Do not remove that line
     * because this test stays green without it.
     */
    it('reopens on Enter after Escape, so the first Escape is reversible', async () => {
      const { user } = setup()
      const input = await typeAndWait(user, 'Iasi')

      await user.keyboard('{Escape}')
      expect(screen.queryAllByRole('option')).toHaveLength(0)
      expect(input).toHaveValue('Iasi')

      await user.keyboard('{Enter}')

      // The term survives the first Escape on purpose. Without a way back to
      // its answer, that stage keeps the question and throws away the answer,
      // and the only route back is retyping a query still sitting in the field.
      await waitFor(() => expect(screen.getAllByRole('option').length).toBeGreaterThan(0))
      expect(input).toHaveValue('Iasi')
    })

    it('does not reopen on Enter when the field is empty', async () => {
      const { user, input } = setup()

      await user.click(input)
      await user.keyboard('{Enter}')

      expect(screen.queryAllByRole('option')).toHaveLength(0)
    })

    it('takes the first result on Enter when nothing is highlighted', async () => {
      const chosen = vi.fn()
      const user = userEvent.setup()
      render(<LandingSearch onSelect={chosen} />, { queryClient: createTestQueryClient() })
      await typeAndWait(user, 'Iasi')

      await user.keyboard('{Enter}')

      // Nothing is auto-highlighted, so this is a convenience rather than a
      // side effect of results arriving — and it is gated on the list actually
      // answering what is in the box.
      await waitFor(() => expect(chosen).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'organization:4541580' }),
      ))
    })

    /**
     * An IME confirms a candidate with Enter and cancels one with Escape, and
     * both reach the input as keydowns. Neither may act on the search: the
     * Enter took the first result and navigated away mid-word in a real
     * browser, which is the bug this pins. Two shapes are fired because
     * browsers disagree — Chrome sets `isComposing`, Safari sends the real key
     * with `isComposing` false and only `keyCode` 229 gives it away.
     */
    it('ignores Enter while an IME is composing', async () => {
      const chosen = vi.fn()
      const user = userEvent.setup()
      render(<LandingSearch onSelect={chosen} />, { queryClient: createTestQueryClient() })
      const input = await typeAndWait(user, 'Iasi')

      fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
      fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })

      expect(chosen).not.toHaveBeenCalled()
      expect(input).toHaveValue('Iasi')
    })

    it('ignores Escape while an IME is composing, even on a closed field', async () => {
      const { user } = setup()
      const input = await typeAndWait(user, 'Iasi')

      // Closed, so a plain Escape here would be the second stage and clear.
      await user.keyboard('{Escape}')
      expect(input).toHaveAttribute('aria-expanded', 'false')

      fireEvent.keyDown(input, { key: 'Escape', isComposing: true })
      expect(input).toHaveValue('Iasi')

      fireEvent.keyDown(input, { key: 'Escape', keyCode: 229 })
      expect(input).toHaveValue('Iasi')
    })

    it('dismisses on the first Escape and clears on the second', async () => {
      const { user } = setup()
      const input = await typeAndWait(user, 'Iasi')

      await user.keyboard('{Escape}')
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
      expect(input).toHaveValue('Iasi')

      await user.keyboard('{Escape}')
      expect(input).toHaveValue('')
    })

    it('selects the highlighted result on Enter', async () => {
      const chosen = vi.fn()
      const user = userEvent.setup()
      render(<LandingSearch onSelect={chosen} />, { queryClient: createTestQueryClient() })
      await typeAndWait(user, 'Iasi')

      await user.keyboard('{ArrowDown}{Enter}')

      // The row *is* the anchor, so the router follows it rather than being
      // called — which is the whole reason Cmd-click opens a tab here. What can
      // be asserted in jsdom is the selection contract.
      await waitFor(() => expect(chosen).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'organization:4541580' }),
      ))
    })

    it('gives every result a real href, so a modified click reaches the browser', async () => {
      const { user } = setup()
      await typeAndWait(user, 'Iasi')

      const options = screen.getAllByRole('option')
      expect(options[0].tagName).toBe('A')
      expect(options[0]).toHaveAttribute('href', '/entities/4541580?lang=en')
    })
  })

  describe('the panel joined to the field', () => {
    it('draws the field and the panel as one surface', async () => {
      const { user, input } = setup()
      await typeAndWait(user, 'Iasi')

      // The field is the group around the input, not the input: chips sit
      // inside the border, so the border belongs to what contains both. Base
      // UI anchors the popup to the group and puts the open/side state on it.
      const field = input.closest('[role="group"]')
      expect(field).not.toBeNull()
      const fieldClass = field?.className ?? ''

      // Focus looks the same whether the results are showing or not. This is
      // the assertion, not a detail of it: an indicator that appears on focus
      // and vanishes when the reader types tells them focus moved when it did
      // not, and that is worse than the colour problem it was introduced to
      // fix. Same border, same lift, under `focus-within:` and under
      // `data-popup-open:` alike — `focus-within` because the caret may be in
      // the input or on a chip's remove button, and the field is focused
      // either way.
      for (const state of ['focus-within:', 'data-popup-open:']) {
        expect(fieldClass).toContain(`${state}border-foreground/55`)
        expect(fieldClass).toContain(`${state}shadow-lg`)
      }

      // Neutral, not the app's focus blue. The input itself draws nothing —
      // no border, no ring — or the two outlines would fight at the seam.
      expect(fieldClass).not.toContain('border-ring')
      expect(input.className).toContain('outline-hidden')
      expect(input.className).not.toContain('border')

      const popup = screen.getByRole('listbox').closest('[class*="max-h-"]')
      expect(popup?.className).toContain('border-foreground/55')
      expect(popup?.className).toContain('shadow-lg')

      // The field drops its border along the seam too, so the divider under the
      // header is the single line between the query and the answers. Two rules
      // 45px apart around a tinted strip boxes the field off as its own object
      // again, which is the opposite of the point.
      expect(fieldClass).toContain('data-popup-open:data-[popup-side=bottom]:border-b-0')
      expect(fieldClass).toContain('data-popup-open:data-[popup-side=top]:border-t-0')

      // Both sides, because Base UI flips when the room below runs out and a
      // join that assumes "below" inverts instead of moving: wrong corners
      // squared, wrong border dropped. Pinning the panel below to avoid that
      // was tried first and was worse — with the field near the bottom edge the
      // panel went entirely off-screen, zero rows reachable where the floating
      // version flipped and showed all five.
      expect(fieldClass).toContain('data-[popup-side=bottom]:rounded-b-none')
      expect(fieldClass).toContain('data-[popup-side=top]:rounded-t-none')
      expect(popup?.className).toContain('data-[side=bottom]:rounded-t-none')
      expect(popup?.className).toContain('data-[side=bottom]:border-t-0')
      expect(popup?.className).toContain('data-[side=top]:rounded-b-none')
      expect(popup?.className).toContain('data-[side=top]:border-b-0')

      // The group carries the state the styles key off. Open now, below.
      expect(field).toHaveAttribute('data-popup-open')
    })
  })

  describe('keyboard focus', () => {
    it('rings the field when focus arrives by Tab, and not when it arrives by click', async () => {
      const { user, input } = setup()
      const field = input.closest('[role="group"]') as HTMLElement

      await user.click(input)
      expect(input).toHaveFocus()
      expect(field.className).not.toContain('outline-ring')

      await user.click(document.body)
      await user.tab()
      expect(input).toHaveFocus()
      expect(field.className).toContain('outline-ring')

      await user.tab()
      expect(field.className).not.toContain('outline-ring')
    })
  })

  describe('filter chips', () => {
    const DEDEMAN: EntitySearchHit = {
      ...IASI, id: 'company:2816464', title: 'DEDEMAN SRL', docType: 'company',
      href: '/companies/2816464', identifiers: ['2816464'], countyName: 'Bacău',
      subtitle: 'SRL', roles: ['company'],
    }
    const UAT_CLUJ: EntitySearchHit = { ...CLUJ, subtitle: null, isUat: true }
    const COURT_CLUJ: EntitySearchHit = {
      ...IASI, id: 'organization:1', title: 'Tribunalul Cluj', href: '/entities/1',
      identifiers: ['1'], countyName: 'Cluj', subtitle: 'public_entity, admin_court',
    }

    async function typeUntilSuggested(user: ReturnType<typeof userEvent.setup>, term: string) {
      const input = screen.getByRole('combobox')
      await user.click(input)
      await user.type(input, term)
      await waitFor(() => expect(screen.getByRole('option', { name: /filtru/i })).toBeInTheDocument())
      return input
    }

    it('offers a filter as the first option when the text names a kind', async () => {
      searchEntities.mockResolvedValue(response([DEDEMAN, IASI]))
      const { user } = setup()
      await typeUntilSuggested(user, 'firma dedeman')
      await waitFor(() => expect(screen.getAllByRole('option').length).toBeGreaterThan(1))

      const options = screen.getAllByRole('option')
      expect(options[0]).toHaveTextContent('Firme')
      expect(options[0]).toHaveTextContent('Filtru')
      // The suggestion is not a link; the results still are.
      expect(options[0].tagName).not.toBe('A')
      expect(options[1].tagName).toBe('A')
    })

    it('turns the word into an inline chip and requests the filtered rows', async () => {
      searchEntities.mockImplementation((input: { docTypes?: readonly string[] }) => Promise.resolve(response(input.docTypes?.includes('company') ? [DEDEMAN] : [DEDEMAN, IASI])))
      const { user } = setup()
      const input = await typeUntilSuggested(user, 'firma dedeman')

      await user.click(screen.getByRole('option', { name: /filtru/i }))

      // The chip is in the field, with its own remove button; the word is gone.
      expect(screen.getByLabelText('Elimină filtrul Firme')).toBeInTheDocument()
      expect(input).toHaveValue('dedeman')
      expect(input).toHaveFocus()
      // Focus came back by way of a mouse press, so no keyboard ring.
      expect(input.closest('[role="group"]')?.className).not.toContain('outline-ring')
      // The list stays open — the chip has just changed what it shows.
      await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
      expect(screen.getAllByRole('option')[0]).toHaveAttribute('href', '/companies/2816464?lang=en')
      // The header names the scope.
      expect(document.querySelector('[data-search-header]')).toHaveTextContent('Firme')
      // The scope reaches the API before pagination.
      expect(searchEntities).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'dedeman', docTypes: ['company'] }), expect.any(AbortSignal),
      )
      expect(searchEntities.mock.calls.every(([input]) => !('roles' in (input as object)))).toBe(true)
    })

    it.each(['a click', 'the keyboard'])('searches a law by its whole citation under the chip taken by %s', async (way) => {
      searchEntities.mockResolvedValue(response([DEDEMAN]))
      const { user } = setup()
      const input = await typeUntilSuggested(user, 'Legea 98/2016')

      if (way === 'a click') await user.click(screen.getByRole('option', { name: /filtru/i }))
      else await user.keyboard('{ArrowDown}{Enter}')

      expect(screen.getByLabelText('Elimină filtrul Legislație')).toBeInTheDocument()
      expect(input).toHaveValue('Legea 98/2016')
      await waitFor(() => expect(searchEntities).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'Legea 98/2016', docTypes: ['legal_act'] }), expect.any(AbortSignal)))
    })

    it('accepts a suggestion from the keyboard with ArrowDown and Enter', async () => {
      searchEntities.mockImplementation((input: { isUat?: boolean }) => Promise.resolve(response(input.isUat ? [UAT_CLUJ] : [UAT_CLUJ, COURT_CLUJ])))
      const { user } = setup()
      const input = await typeUntilSuggested(user, 'primaria cluj')

      await user.keyboard('{ArrowDown}{Enter}')

      expect(screen.getByLabelText('Elimină filtrul Primării')).toBeInTheDocument()
      // Server-side isUat makes the category word unnecessary.
      expect(input).toHaveValue('cluj')
      expect(navigate).not.toHaveBeenCalled()
      // The API result contains the UAT even without a subtitle.
      await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
      expect(screen.getAllByRole('option')[0]).toHaveTextContent('Cluj-Napoca')
      expect(searchEntities).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'cluj', isUat: true }), expect.any(AbortSignal))
    })

    it('shows an empty result for the filtered server query', async () => {
      searchEntities.mockImplementation((input: { docTypes?: readonly string[] }) => Promise.resolve(response(input.docTypes?.includes('company') ? [] : [IASI, CLUJ])))
      const { user } = setup()
      await typeUntilSuggested(user, 'firma iasi')

      await user.click(screen.getByRole('option', { name: /filtru/i }))

      await waitFor(() => expect(screen.getByText(/Niciun rezultat pentru/i)).toBeInTheDocument())
      expect(screen.queryByText(/printre primele rezultate/i)).not.toBeInTheDocument()
    })

    it('offers a public-entity tag by keyword and keeps it inside the search field', async () => {
      const { user, input } = setup()
      expect(screen.queryByRole('button', { name: /spital/i })).not.toBeInTheDocument()
      await typeUntilSuggested(user, 'spital sibiu')
      await user.click(screen.getByRole('option', { name: /filtru/i }))
      expect(input).toHaveValue('sibiu')
      const chip = screen.getByLabelText('Elimină filtrul Institution type: Hospital')
      expect(input.closest('[role="group"]')).toContainElement(chip)
      await waitFor(() => expect(searchEntities).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'sibiu', entityTags: ['kind::hospital'] }), expect.any(AbortSignal)))
      await user.click(chip)
      await waitFor(() => expect(searchEntities).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ entityTags: ['kind::hospital'] }), expect.any(AbortSignal)))
    })

    it('asks for a name when only a chip is left', async () => {
      const { user } = setup()
      const input = await typeUntilSuggested(user, 'firma')

      await user.click(screen.getByRole('option', { name: /filtru/i }))

      expect(input).toHaveValue('')
      // Drawn in the panel and announced in the live region — both audiences.
      expect(screen.getAllByText(/scrie un nume/i)).toHaveLength(2)
      // Nothing to search for: no request went out for the bare chip.
      expect(searchEntities).not.toHaveBeenCalled()
    })

    it('removes the last chip with Backspace on an empty field, and from its own button', async () => {
      const { user } = setup()
      const input = await typeUntilSuggested(user, 'firma')
      await user.click(screen.getByRole('option', { name: /filtru/i }))
      expect(screen.getByLabelText('Elimină filtrul Firme')).toBeInTheDocument()

      await user.keyboard('{Backspace}')
      expect(screen.queryByLabelText('Elimină filtrul Firme')).not.toBeInTheDocument()

      await user.type(input, 'ong')
      await user.click(screen.getByRole('option', { name: /filtru/i }))
      await user.click(screen.getByLabelText('Elimină filtrul ONG-uri'))
      expect(screen.queryByLabelText(/Elimină filtrul/)).not.toBeInTheDocument()
      expect(input).toHaveFocus()
    })

    it('clears the chips with the text, from the clear button and from the second Escape', async () => {
      const { user } = setup()
      const input = await typeUntilSuggested(user, 'firma dedeman')
      await user.click(screen.getByRole('option', { name: /filtru/i }))

      await user.click(screen.getByLabelText(/[Șș]terge/u))
      expect(screen.queryByLabelText(/Elimină filtrul/)).not.toBeInTheDocument()
      expect(input).toHaveValue('')

      await user.type(input, 'firma dedeman')
      await user.click(await screen.findByRole('option', { name: /filtru/i }))
      await user.keyboard('{Escape}{Escape}')
      expect(screen.queryByLabelText(/Elimină filtrul/)).not.toBeInTheDocument()
      expect(input).toHaveValue('')
    })

    it('does not offer a filter that is already on', async () => {
      const { user } = setup()
      const input = await typeUntilSuggested(user, 'firma')
      await user.click(screen.getByRole('option', { name: /filtru/i }))

      await user.type(input, 'firma')
      expect(screen.queryByRole('option', { name: /filtru/i })).not.toBeInTheDocument()
    })

    it('tells a screen reader that a filter is on offer', async () => {
      const { user } = setup()
      await typeUntilSuggested(user, 'firma dedeman')

      await waitFor(() =>
        expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent('Un filtru sugerat'),
      )
    })
  })

  describe('announcements', () => {
    it('tells a screen reader how many results arrived', async () => {
      const { user } = setup()
      await typeAndWait(user, 'Iasi')

      const live = document.querySelector('[aria-live="polite"]')
      expect(live).toHaveTextContent('2 rezultate')
    })

    it('announces an empty result rather than going silent', async () => {
      searchEntities.mockResolvedValue(response([]))
      const { user, input } = setup()

      await user.click(input)
      await user.type(input, 'Xyzzy')

      await waitFor(() =>
        expect(document.querySelector('[aria-live="polite"]')).toHaveTextContent(
          'Niciun rezultat',
        ),
      )
    })
  })
})


it('accepts an INS keyword chip and renders a matrix code linked to its detail page', async () => {
  const matrix = { ...IASI, id: 'ins_dataset_POP107D_digest', docType: 'ins_dataset',
    title: 'Populația după domiciliu', countyName: null, roles: [],
    identifiers: ['POP107D'], docKey: 'POP107D', href: '/ins/seturi/POP107D' }
  searchEntities.mockResolvedValue(response([matrix]))
  const { user, input } = setup()
  expect(screen.queryByRole('option')).not.toBeInTheDocument()
  await user.click(input)
  await user.type(input, 'INS populație')
  const suggestion = await screen.findByRole('option', { name: /Statistici INS.*filtru/i })
  await user.click(suggestion)
  expect(input).toHaveValue('populație')
  expect(screen.getByLabelText('Elimină filtrul Statistici INS')).toBeInTheDocument()
  await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
  expect(screen.getByRole('option')).toHaveAttribute('href', '/ins/seturi/POP107D?lang=en')
  expect(screen.getByRole('option')).toHaveTextContent('POP107D')
  expect(searchEntities).toHaveBeenLastCalledWith({ q: 'populație', docTypes: ['ins_dataset'], limit: 8 }, expect.any(AbortSignal))
})

describe('LandingSearch — the way on to a fuller search (the legislation hub, owner 27 November 2026)', () => {
  const more = {
    link: (term: string) => ({ to: '/legislation/search', search: { q: term } }),
    label: 'Căutare avansată',
    row: (term: string) => `Caută „${term}” în căutarea avansată`,
    empty: (term: string) => `Niciun act pentru ${term}.`,
  }

  beforeEach(() => {
    navigate.mockReset()
    searchEntities.mockReset()
    searchEntities.mockResolvedValue(response([IASI, CLUJ]))
  })

  describe('a search made again in another form (PRJ-NZ93; owner, 25 December 2026)', () => {
    const again = (query: string, searchedFor: string | null, hits: readonly EntitySearchHit[]) => ({ ...response(hits), query, searchedFor })
    afterEach(() => searchLaws.mockReset().mockResolvedValue([]))

    it('says above the results what was typed, that it found nothing, and what was searched', async () => {
      searchEntities.mockResolvedValue(again('SC Dedeman SRL', 'Dedeman', [IASI]))
      const { user } = setup()
      await typeAndWait(user, 'SC Dedeman SRL')
      const said = 'Nu am găsit nimic pentru „SC Dedeman SRL”. Am căutat „Dedeman”.'
      const line = await screen.findByText(said)
      expect(line.compareDocumentPosition(screen.getByRole('option', { name: /Municipiul Iași/u })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      // Read out too, before the number of results.
      expect(screen.getByText(`${said} 1 rezultat.`, { exact: false })).toBeInTheDocument()
    })

    it('claims nothing of a text longer than ten words, which is searched by its first ten alone', async () => {
      const ten = 'unu doi trei patru cinci sase sapte opt noua zece'
      searchEntities.mockResolvedValue(again(`${ten} unsprezece`, ten, []))
      const { user, input } = setup()
      await user.click(input)
      await user.type(input, `${ten} unsprezece`)
      // Nothing found: the answer names the words searched, not the ones typed.
      expect(await screen.findByText(/Niciun rezultat pentru/u)).toHaveTextContent(`Niciun rezultat pentru ${ten}.`)
      expect(screen.queryByText(/Am căutat/u)).toBeNull()

      searchEntities.mockResolvedValue(again(`${ten} doisprezece`, ten, [IASI]))
      await user.clear(input)
      await user.type(input, `${ten} doisprezece`)
      expect(await screen.findByText(`Am căutat „${ten}”.`)).toBeInTheDocument()
      expect(screen.queryByText(/Nu am găsit nimic pentru/u)).toBeNull()
    })

    it('names the ten words searched when only laws were found for a longer text', async () => {
      const ten = 'unu doi trei patru cinci sase sapte opt noua zece'
      searchEntities.mockResolvedValue(again(`${ten} unsprezece`, ten, []))
      searchLaws.mockResolvedValue([{ ...IASI, id: 'law:1', docType: 'legal_act', title: 'Legea unu', href: '/legislation/acts/1', identifiers: [] }])
      const { user, input } = setup()
      await user.click(input)
      await user.type(input, `${ten} unsprezece`)
      expect(await screen.findByText(/în afara legislației\.$/u, { selector: 'p' })).toHaveTextContent(`Niciun rezultat pentru ${ten} în afara legislației.`)
    })

    it('says nothing of a text searched as typed', async () => {
      searchEntities.mockResolvedValue(again('dedeman', null, [IASI]))
      const { user } = setup()
      await typeAndWait(user, 'dedeman')
      expect(screen.queryByText(/Am căutat/u)).toBeNull()
    })
  })

  it('adds nothing without the prop: no row after an answer, the plain empty sentence, and Enter on no answer stays', async () => {
    const { user, input } = setup()
    await typeAndWait(user, 'iasi')
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(document.querySelector('[data-search-more]')).toBeNull()
    expect(screen.queryByText(/căutarea avansată/)).toBeNull()
    searchEntities.mockResolvedValue(response([]))
    await user.clear(input)
    await user.type(input, 'qqxzzv')
    await waitFor(() => expect(screen.getByText(/Niciun rezultat pentru/i)).toBeInTheDocument())
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    await user.keyboard('{Enter}')
    expect(navigate).not.toHaveBeenCalled()
  })

  it('ends an answer with the way on, as the last option, reached by the arrows, with the words typed', async () => {
    const user = userEvent.setup()
    render(<LandingSearch docTypes={['legal_act']} fixedScope={{ label: 'Legislație', Icon: Building2 }} more={more} />, { queryClient: createTestQueryClient() })
    const input = await typeAndWait(user, 'legea 98')
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(3)
    const last = options[2]
    expect(last).toHaveAttribute('data-search-more', 'row')
    expect(last).toHaveTextContent('Caută „legea 98” în căutarea avansată')
    expect(last).toHaveAttribute('href', '/legislation/search?q=legea+98')
    // the arrows reach it like any row
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(input.getAttribute('aria-activedescendant')).toBe(last?.id)
    // Enter with nothing highlighted still opens the first result, as before
    await user.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}{ArrowUp}')
    expect(input.getAttribute('aria-activedescendant')).toBeFalsy()
    await user.keyboard('{Enter}')
    expect(navigate).toHaveBeenCalledTimes(1)
    expect(navigate).not.toHaveBeenCalledWith(expect.objectContaining({ to: '/legislation/search' }))
  })

  it('with no answer, says so beside the button, and Enter takes the words on', async () => {
    searchEntities.mockResolvedValue(response([]))
    const user = userEvent.setup()
    render(<LandingSearch docTypes={['legal_act']} fixedScope={{ label: 'Legislație', Icon: Building2 }} more={more} />, { queryClient: createTestQueryClient() })
    const input = screen.getByRole('combobox')
    await user.click(input)
    await user.type(input, 'achizitii publice')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
    const row = screen.getByRole('option')
    expect(row).toHaveAttribute('data-search-more', 'empty')
    // the answer is said above the row, not in the link; the row is the one under results (owner, 27 November 2026)
    expect(row).toHaveTextContent('Caută „achizitii publice” în căutarea avansată')
    expect(row).not.toHaveTextContent('Niciun act')
    const sentence = screen.getByText('Niciun act pentru achizitii publice.')
    expect(sentence.closest('[role=option]')).toBeNull()
    expect(sentence.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // reached by the arrows, the row is described by the answer, which names what this box searches (Codex review, round 2)
    expect(row).toHaveAccessibleDescription('Niciun act pentru achizitii publice.')
    // said once: the row carries the empty answer, the generic sentence is not drawn under it
    expect(screen.queryByText(/Niciun rezultat pentru/i)).toBeNull()
    // no row is highlighted to say what Enter does: the announcement says it
    expect(screen.getByText(/Enter: Căutare avansată\./)).toBeInTheDocument()
    await user.keyboard('{Enter}')
    expect(navigate).toHaveBeenCalledWith({ to: '/legislation/search', search: { q: 'achizitii publice' } })
  })

  it('offers no way on before the search has run: not under the „type more" hint (owner, 27 November 2026)', async () => {
    const user = userEvent.setup()
    render(<LandingSearch docTypes={['legal_act']} fixedScope={{ label: 'Legislație', Icon: Building2 }} more={more} />, { queryClient: createTestQueryClient() })
    const input = screen.getByRole('combobox')
    await user.click(input)
    await user.type(input, '98')
    await waitFor(() => expect(screen.getByText(/caracter/)).toBeInTheDocument())
    // past the debounce: a two-character query that became eligible would have fired by now (Codex review, round 1)
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(document.querySelector('[data-search-more]')).toBeNull()
    expect(searchEntities).not.toHaveBeenCalled()
  })

  it('disables the way on while the answer is out of date, and leaves the search as it is on a new-tab click', async () => {
    const user = userEvent.setup()
    render(<LandingSearch docTypes={['legal_act']} fixedScope={{ label: 'Legislație', Icon: Building2 }} more={more} />, { queryClient: createTestQueryClient() })
    const input = await typeAndWait(user, 'legea 98')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(3))
    // a new tab: the words and the list stay here
    fireEvent.click(screen.getAllByRole('option')[2] as HTMLElement, { ctrlKey: true })
    expect(input).toHaveValue('legea 98')
    expect(screen.getAllByRole('option')).toHaveLength(3)
    // more words: until the answer catches up, the way on carries words the list does not show, so it is off
    await user.type(input, ' x')
    const rows = screen.getAllByRole('option')
    const last = rows[rows.length - 1]
    expect(last).toHaveAttribute('data-search-more')
    expect(last).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('LandingSearch — an act says its status (owner, 27 November 2026)', () => {
  const act = (subtitle: string | null, id: string): EntitySearchHit => ({
    ...IASI, id: `legal_act:${id}`, docType: 'legal_act', title: `LEGE nr. ${id}`, href: `/legislation/acts/${id}`,
    identifiers: [`Legea ${id}/2009`], countyName: null, subtitle,
  })

  beforeEach(() => {
    navigate.mockReset()
    searchEntities.mockReset()
  })

  it('reads the last part of a subtitle with several commas, only on an act, and puts the word in the option\'s accessible name', async () => {
    const ngo: EntitySearchHit = { ...IASI, id: 'organization:7', title: 'Regulament ONG', subtitle: 'Regulament, anexa 2, abrogat-partial' }
    searchEntities.mockResolvedValue(response([act('Regulament, anexa 2, abrogat-partial', '77'), ngo]))
    const user = userEvent.setup()
    render(<LandingSearch />, { queryClient: createTestQueryClient() })
    await typeAndWait(user, 'regulament')
    const rows = () => screen.getAllByRole('option').filter((option) => option.hasAttribute('href'))
    await waitFor(() => expect(rows()).toHaveLength(2))
    const [actRow, ngoRow] = rows()
    expect(actRow).toHaveAccessibleName(/Abrogat parțial/)
    expect(ngoRow).not.toHaveAccessibleName(/Abrogat parțial/)
    // the word is hidden for the eye at rest, and shown on the highlighted row from sm only, in full contrast: on a
    // phone it would squeeze the title out beside a long identifier (Codex review, round 2)
    const word = screen.getByText('Abrogat parțial')
    expect(word).toHaveClass('sr-only', 'sm:group-data-highlighted:not-sr-only', 'sm:group-data-highlighted:text-foreground')
    expect(word.className).not.toMatch(/(^|\s)group-data-highlighted:/)
    expect(word.className).not.toMatch(/text-muted-foreground/)
    // and the row is not described by an empty answer: only the lone way on is
    expect(actRow).not.toHaveAttribute('aria-describedby')
  })

  it('takes a status served in its own field before the words of the subtitle', async () => {
    searchEntities.mockResolvedValue(response([
      { ...act('Regulament din 2009, abrogat', '1'), legalStatus: null },
      { ...act('Legea nr. 2/2009', '2'), legalStatus: 'suspendat' },
    ]))
    const user = userEvent.setup()
    render(<LandingSearch docTypes={['legal_act']} fixedScope={{ label: 'Legislație', Icon: Building2 }} />, { queryClient: createTestQueryClient() })
    await typeAndWait(user, 'regulament')
    const [none, suspended] = screen.getAllByRole('option')
    expect(none?.querySelector('svg')).toBeNull()
    expect(none).not.toHaveTextContent('Abrogat')
    expect(suspended).toHaveTextContent('Suspendat')
  })

  it('draws the status the search serves at the end of the subtitle, with the act page\'s mark, and none it does not know', async () => {
    searchEntities.mockResolvedValue(response([
      act('Legea nr. 98/2009, in-vigoare', '3825'),
      act('Legea nr. 227/2015, abrogat-partial', '66150'),
      act('Legea nr. 1/2000, ceva-nou', '1'),
      act(null, '2'),
    ]))
    const user = userEvent.setup()
    render(<LandingSearch docTypes={['legal_act']} fixedScope={{ label: 'Legislație', Icon: Building2 }} />, { queryClient: createTestQueryClient() })
    await typeAndWait(user, 'legea')
    const [inForce, partly, unknown, none] = screen.getAllByRole('option')
    expect(inForce).toHaveTextContent('În vigoare')
    expect(inForce?.querySelector('svg')).not.toBeNull()
    // the mark alone before the title, its word hidden for the eye and on hover: the row stays one line
    expect(inForce?.querySelector('[title="În vigoare"]')).not.toBeNull()
    expect(screen.getAllByText('În vigoare')[0]).toHaveClass('sr-only')
    expect(partly).toHaveTextContent('Abrogat parțial')
    // a value outside the statuses, or no subtitle: no mark, no word
    expect(unknown?.querySelector('svg')).toBeNull()
    expect(none?.querySelector('svg')).toBeNull()
    expect(unknown).not.toHaveTextContent('ceva-nou')
  })
})

describe('LandingSearch — rows that are not an act with a known status are drawn as before (root, 27 November 2026)', () => {
  it('draws an act with no status, an act with an unknown last part and a non-act row whose subtitle ends like a status exactly as a row with no subtitle', async () => {
    const actRow = (subtitle: string | null): EntitySearchHit => ({ ...IASI, id: `legal_act:${String(subtitle)}`, docType: 'legal_act', title: 'LEGE nr. 1', href: '/legislation/acts/1', identifiers: ['Legea 1/2000'], countyName: null, subtitle })
    const ngo: EntitySearchHit = { ...IASI, id: 'organization:9', subtitle: 'Asociația X, in-vigoare' }
    searchEntities.mockResolvedValue(response([actRow(null), actRow('Legea nr. 1/2000, ceva-nou'), actRow('Legea nr. 1/2000'), ngo, { ...ngo, id: 'organization:10', subtitle: null }]))
    const user = userEvent.setup()
    render(<LandingSearch />, { queryClient: createTestQueryClient() })
    await typeAndWait(user, 'lege')
    // the result rows only (the word also brings a filter suggestion, first and sooner)
    const resultRows = () => screen.getAllByRole('option').filter((option) => option.hasAttribute('href'))
    await waitFor(() => expect(resultRows()).toHaveLength(5))
    const [noSubtitle, unknown, noStatus, ngoRow, ngoBare] = resultRows()
    // no mark anywhere, and each act row's markup equals the one with no subtitle at all
    // the status mark is the 12-unit shape (the unscoped rows carry their kind's own icon besides)
    for (const row of [noSubtitle, unknown, noStatus, ngoRow, ngoBare]) expect(row?.querySelector('svg[viewBox="0 0 12 12"]')).toBeNull()
    expect(unknown?.innerHTML).toBe(noSubtitle?.innerHTML)
    expect(noStatus?.innerHTML).toBe(noSubtitle?.innerHTML)
    expect(ngoRow?.innerHTML).toBe(ngoBare?.innerHTML)
  })
})

describe('legalStatusOfHit', () => {
  it('reads the last part of the subtitle when it is an act status, and nothing else', () => {
    expect(legalStatusOfHit('Legea nr. 98/2009, in-vigoare')).toBe('in-vigoare')
    expect(legalStatusOfHit('COD PROCEDURA FISCALA din 24 decembrie 2003 (*republicat*), abrogat')).toBe('abrogat')
    expect(legalStatusOfHit('HG nr. 1705/2005, modificat')).toBe('modificat')
    for (const subtitle of [null, '', 'Legea nr. 98/2009', 'Legea nr. 98/2009, In-Vigoare', 'Legea, ceva']) expect(legalStatusOfHit(subtitle)).toBeNull()
  })
})

describe('⌘K in the combobox', () => {
  it('leaves ⌘K in the field, and in another field, to the browser, as `useHotkeys` leaves form fields', () => {
    render(
      <>
        <LandingSearch />
        <input aria-label="Alt câmp" />
      </>,
      { queryClient: createTestQueryClient() },
    )
    const input = screen.getByRole('combobox')
    input.focus()
    expect(fireEvent.keyDown(input, { key: 'k', code: 'KeyK', ctrlKey: true })).toBe(true)
    expect(input).toHaveFocus()
    const other = screen.getByRole('textbox', { name: 'Alt câmp' })
    other.focus()
    expect(fireEvent.keyDown(other, { key: 'k', code: 'KeyK', ctrlKey: true })).toBe(true)
    expect(other).toHaveFocus()
  })
})
