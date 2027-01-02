import type { ReactNode } from 'react'
import { fireEvent, render, screen, within } from '@/test/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NgoIndicator } from '../api'
import { ABSOLUT, BLANC, FUNKY, FUNKY_STATEMENTS, LISTED, NO_LISTS } from '../test/fixtures'
import { yearSeries } from '../model'
import { NgoOrganizationPage } from './ngo-organization-page'

vi.mock('@/features/statistics/lib/format', () => ({ activeNumberLocale: () => 'ro-RO' }))
// The page's language, which a test may set to English.
const lingui = vi.hoisted(() => ({ locale: 'ro' }))
vi.mock('@lingui/react/macro', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lingui/react/macro')>()
  return {
    ...actual,
    useLingui: () => ({
      i18n: { locale: lingui.locale, _: (message: string | { readonly id: string; readonly message?: string }) => (typeof message === 'string' ? message : (message.message ?? message.id)) },
    }),
  }
})
// The public money's reads, by the CUI they were asked for: none by default, so the band stays out (its own tests are in public-money-band.test.tsx).
const publicMoney = vi.hoisted(() => ({ asked: [] as (string | null)[], value: null as unknown }))
vi.mock('../public-money', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../public-money')>()
  return {
    ...actual,
    useNgoPublicMoney: (cui: string | null) => {
      publicMoney.asked.push(cui)
      return (
        publicMoney.value ?? {
          pnrr: { status: 'ready', value: { total: 0, projects: [] } },
          supplier: { status: 'ready', value: { window: { from: null, to: null }, directAcquisitions: { status: 'ready', value: { stats: { count: 0, withValue: 0, firstMonth: null, lastMonth: null, authoritiesRankedBy: 'value' }, topAuthorities: [], topCategories: [], recent: [] } }, contracts: { status: 'ready', value: null } } },
          buyer: { status: 'ready', value: { purchases: 0, counted: 0, countedValue: null, dataAsOf: '2026-12-01', years: null } },
        }
      )
    },
  }
})
vi.mock('@tanstack/react-router', () => ({
  useMatches: ({ select }: { readonly select: (matches: readonly unknown[]) => unknown }) => select([{ context: { locale: 'ro' } }]),
  Link: ({ children, to, search: _search, ...props }: { readonly children: ReactNode; readonly to: string; readonly search?: unknown }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}))

const onYear = vi.fn()
const onRetry = vi.fn()
const renderPage = (props: Partial<Parameters<typeof NgoOrganizationPage>[0]> = {}) =>
  render(
    <NgoOrganizationPage
      organization={FUNKY}
      statementsRead={{ status: 'ready', statements: FUNKY_STATEMENTS }}
      year={undefined}
      onYear={onYear}
      onRetry={onRetry}
      {...props}
    />,
  )
const band = (name: RegExp) => screen.getByRole('region', { name })
/** The innermost element whose whole text is this, across the spans inside it. */
const whole = (container: HTMLElement, text: string) =>
  within(container).getByText((_, element) => element?.textContent === text && ![...element.children].some((child) => child.textContent === text))

describe('NgoOrganizationPage', () => {
  beforeEach(() => {
    onYear.mockReset()
    onRetry.mockReset()
    publicMoney.asked = []
    publicMoney.value = null
    Element.prototype.scrollIntoView = vi.fn()
  })

  it('opens on the name, what it is and where, its chips and identifiers, and a bar of the bands in the company profile’s order', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Funky Citizens')
    expect(screen.getByText((_, element) => element?.tagName === 'P' && (element.textContent ?? '').startsWith('Asociație din Sectorul 3, București.'))).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copiază CIF 30339344' })).toBeInTheDocument()
    const bar = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(within(bar).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['#bani', '#scop', '#situatie', '#an-cu-an', '#registru'])
    // No band is numbered, as on the company profile; the public money is read by the organisation's CUI.
    expect(screen.queryByText(/^0\d \//)).not.toBeInTheDocument()
    expect(publicMoney.asked).toContain('30339344')
    // What the page computes from filed figures says so: the change on the year before, the revenue shares.
    expect(screen.getByRole('region', { name: 'Cifre-cheie' })).toHaveTextContent(/față de \d{4}calculat de Transparenta\.eu/)
    expect(band(/Cum stau finanțele/)).toHaveTextContent('Procentele din venituri: calculat de Transparenta.eu.')
  })

  it('draws the official lists that name it, each dated by its edition, and a county-only service by its county alone', () => {
    renderPage({ organization: { ...FUNKY, ...LISTED } })
    const bar = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(within(bar).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['#bani', '#scop', '#servicii', '#situatie', '#an-cu-an', '#registru'])
    const lists = band(/Servicii și acreditări/)
    expect(within(lists).getByText('Servicii sociale licențiate · 4')).toBeInTheDocument()
    // A town that names its county says it once; a service without a licence number says none.
    expect(whole(lists, 'Iași · capacitate 24 · licența 0000003/LF din 5 decembrie 2023')).toBeInTheDocument()
    expect(whole(lists, 'sector 1, BUCUREȘTI · capacitate 30')).toBeInTheDocument()
    // Protective or unclassified: never named protective, and the one with no type says only its code.
    expect(within(lists).getAllByText('Serviciu publicat doar cu județul')).toHaveLength(2)
    expect(whole(lists, 'cod 8899 CZ-PN-VII')).toBeInTheDocument()
    expect(whole(lists, 'Olt · capacitate 14 · licența LF/0000001 din 6 februarie 2024')).toBeInTheDocument()
    expect(whole(lists, 'Certificatul AF/001157 · decizia 174')).toBeInTheDocument()
    expect(whole(lists, 'Atestatul nr. 22 din 10 iunie 2025 · în listă: RETRAS')).toBeInTheDocument()
    expect(whole(lists, 'Certificatul SERIA DJ NR.18/00088 · din 11 ianuarie 2018')).toBeInTheDocument()
    // The ministry's and ANOFM's own words stay marked Romanian on a page in any language.
    expect(within(lists).getByText('Centrul de zi Exemplu')).toHaveAttribute('lang', 'ro')
    expect(within(lists).getByText('5.Centre rezidenţiale pentru copii în sistemul de protecție special')).toHaveAttribute('lang', 'ro')
    expect(within(lists).getByText('RETRAS')).toHaveAttribute('lang', 'ro')
    // The API carries no date for the ministry's lists: unavailable, not undated, and the import named as such; ANOFM's carry theirs.
    expect(within(lists).getAllByText('Data ediției nu este disponibilă; importată la 29 iunie 2026')).toHaveLength(2)
    expect(within(lists).getByText('Ediția din 31 mai 2026')).toBeInTheDocument()
    expect(within(lists).getByText('Ediția din 30 aprilie 2026')).toBeInTheDocument()
    const sources = screen.getByRole('link', { name: 'Registrul unic al întreprinderilor sociale (RUEIS), ANOFM' })
    expect(sources).toHaveAttribute('href', LISTED.socialEnterpriseCertificates.snapshot!.sourceUrl)
  })

  it('keeps a real zero capacity, says what RUEIS says of a validity, and an edition it cannot date', () => {
    const [service] = LISTED.socialServices.data!
    renderPage({
      organization: {
        ...FUNKY,
        ...LISTED,
        socialServices: { availability: 'available', snapshot: null, data: [{ ...service!, capacity: 0 }] },
        socialEnterpriseCertificates: {
          ...LISTED.socialEnterpriseCertificates,
          data: [{ certificateNumber: '7', certificateDate: '2021-03-01', validUntil: '2026-03-01', status: 'VALID' }],
        },
      },
    })
    const lists = band(/Servicii și acreditări/)
    expect(whole(lists, 'sector 1, BUCUREȘTI · capacitate 0')).toBeInTheDocument()
    expect(whole(lists, 'Atestatul nr. 7 din 1 martie 2021 · în listă: VALID, valabil până la 1 martie 2026')).toBeInTheDocument()
    expect(within(lists).getByText('Ediția listei nu e cunoscută')).toBeInTheDocument()
  })

  it('never shows a county-only service’s name or locality, even one that reached the page', () => {
    const [, , countyOnly] = LISTED.socialServices.data!
    const leaked = { ...countyOnly!, serviceName: 'Adăpost', locality: 'Caracal' }
    renderPage({ organization: { ...FUNKY, ...LISTED, socialServices: { ...LISTED.socialServices, data: [leaked] } } })
    const lists = band(/Servicii și acreditări/)
    expect(within(lists).queryByText(/Adăpost|Caracal/)).not.toBeInTheDocument()
    expect(whole(lists, 'Olt · capacitate 14 · licența LF/0000001 din 6 februarie 2024')).toBeInTheDocument()
  })

  it('draws a band of certificates alone where no service is listed', () => {
    renderPage({ organization: { ...FUNKY, employmentServiceAccreditations: LISTED.employmentServiceAccreditations } })
    const bar = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(within(bar).getByRole('link', { name: /Servicii/ })).toHaveAttribute('href', '#servicii')
    const lists = band(/Servicii și acreditări/)
    expect(within(lists).queryByText(/Servicii sociale licențiate/)).not.toBeInTheDocument()
    expect(whole(lists, 'Certificatul SERIA DJ NR.18/00088 · din 11 ianuarie 2018')).toBeInTheDocument()
  })

  it('shows six services, then all of them on request', () => {
    const [service] = LISTED.socialServices.data!
    const data = Array.from({ length: 8 }, (_, position) => ({ ...service!, serviceName: `Centrul ${position + 1}` }))
    renderPage({ organization: { ...FUNKY, ...LISTED, socialServices: { ...LISTED.socialServices, data } } })
    const lists = band(/Servicii și acreditări/)
    expect(within(lists).queryByText('Centrul 7')).not.toBeInTheDocument()
    fireEvent.click(within(lists).getByRole('button', { name: 'Arată toate cele 8' }))
    expect(within(lists).getByText('Centrul 8')).toBeInTheDocument()
    expect(within(lists).getByRole('button', { name: 'Arată mai puține' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('draws no services band where no list names it, or none is loaded: no fact is not „none"', () => {
    // A profile without a CUI shows no list, whatever a response says.
    for (const organization of [FUNKY, { ...FUNKY, ...NO_LISTS }, { ...BLANC, ...LISTED }]) {
      const { unmount } = renderPage({ organization })
      expect(screen.queryByRole('region', { name: /Servicii și acreditări/ })).not.toBeInTheDocument()
      expect(within(screen.getByRole('navigation', { name: 'Secțiunile paginii' })).queryByRole('link', { name: 'Servicii' })).not.toBeInTheDocument()
      expect(screen.queryByText(/RUEIS/)).not.toBeInTheDocument()
      unmount()
    }
  })

  it('reads the latest statement row by row, and another year on the reader’s choice', () => {
    renderPage()
    expect(within(band(/rând cu rând/)).getByRole('combobox')).toHaveValue('2024')
    fireEvent.click(within(band(/an cu an/)).getByRole('button', { name: 'Situația din 2021, rând cu rând' }))
    expect(onYear).toHaveBeenCalledWith(2021)
  })

  it('takes the reader’s focus to the statement a year in the matrix opens', () => {
    renderPage()
    fireEvent.click(within(band(/an cu an/)).getByRole('button', { name: 'Situația din 2021, rând cu rând' }))
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Situația financiară, rând cu rând' }))
  })

  it('says the registry’s observations disagree on the name, rather than presenting one as agreed', () => {
    renderPage({
      organization: {
        ...FUNKY,
        name: null,
        conflicts: ['name'],
        registryRecords: [
          { id: 'a', name: 'FUNKY CITIZENS', nameWithheld: false },
          { id: 'b', name: 'ASOCIATIA FUNKY CITIZENS', nameWithheld: false },
        ],
      },
    })
    expect(screen.getByText(/Registrul o trece sub mai multe nume/)).toBeInTheDocument()
  })

  it('reads a filed plan on a phone, where the plan’s column is hidden', () => {
    renderPage()
    expect(within(band(/rând cu rând/)).getAllByText('prevăzut').length).toBeGreaterThan(0)
  })

  it('opens the year the address asks for', () => {
    renderPage({ year: 2021 })
    expect(within(band(/rând cu rând/)).getByRole('combobox')).toHaveValue('2021')
  })

  it('keeps a missing year an empty column, not a zero, and a row its year’s form lacks empty, not „—"', () => {
    renderPage()
    const matrix = band(/an cu an/)
    expect(within(matrix).getByText('2022: nicio situație pe platformă')).toBeInTheDocument()
    expect(within(matrix).queryByRole('button', { name: /2022/ })).not.toBeInTheDocument()
    // The 2021 form has no „Casa și conturi la bănci" row (the rows changed in 2024): said as absent, never as a blank cell.
    const cash = within(matrix).getByRole('rowheader', { name: 'Casa și conturi la bănci' }).closest('tr')!
    expect(within(cash).getAllByText('rândul nu există în formularul anului').length).toBeGreaterThan(0)
  })

  it('says statements that are not loaded are not loaded, once, and drops the bands with nothing to show', () => {
    renderPage({ organization: ABSOLUT, statementsRead: { status: 'ready', statements: [] } })
    expect(screen.queryByRole('region', { name: /an cu an/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /rând cu rând/ })).not.toBeInTheDocument()
    expect(screen.getByText('Nu avem situații financiare disponibile pentru acest ONG. Lipsa lor nu înseamnă că organizația nu le-a depus.')).toBeInTheDocument()
    expect(screen.queryByText(/Nicio situație/)).not.toBeInTheDocument()
    const bar = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(within(bar).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['#bani', '#scop', '#registru'])
  })

  it('says a failed read failed — once, never „none" — and reads again on request, busy while it does', () => {
    const { rerender } = renderPage({ statementsRead: { status: 'failed' } })
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Situațiile financiare nu s-au încărcat.')
    expect(screen.queryByText(/Nicio situație/)).not.toBeInTheDocument()
    fireEvent.click(within(alert).getByRole('button', { name: 'Încearcă din nou' }))
    expect(onRetry).toHaveBeenCalled()
    rerender(
      <NgoOrganizationPage organization={FUNKY} statementsRead={{ status: 'failed' }} year={undefined} onYear={onYear} onRetry={onRetry} retrying />,
    )
    expect(within(screen.getByRole('alert')).getByRole('button', { name: 'Se încarcă…' })).toBeDisabled()
  })

  it('says a year the address asks for that has no statement, and shows the latest', () => {
    renderPage({ year: 2022 })
    expect(within(band(/rând cu rând/)).getByRole('combobox')).toHaveValue('2024')
    expect(band(/rând cu rând/)).toHaveTextContent('Nicio situație pe platformă pentru 2022; se arată 2024.')
  })

  it('says where the server asks a statement verified — above its rows, on its chart year, in its table column — the values as published', () => {
    const sorted = [...FUNKY_STATEMENTS].sort((a, b) => b.fiscalYear - a.fiscalYear)
    const [latest, older] = sorted
    const flagged = {
      ...older!,
      quality: {
        ruleVersion: 'ngo-revenue-v1',
        assessment: 'assessed',
        suspected: true,
        reasons: [{ code: 'REVENUE_EQUALS_FIXED_ASSETS', detail: 'I38 = I1' }],
      },
    }
    const year = older!.fiscalYear
    // The fixture's two latest years are consecutive: the flagged one is the latest's year before.
    expect(latest!.fiscalYear - 1).toBe(year)
    const { unmount } = renderPage({ statementsRead: { status: 'ready', statements: [latest!, flagged, ...sorted.slice(2)] }, year })
    // Open on the flagged year, the latest's figures and sources stay unmarked; only the change says its base is to verify.
    const openFigures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(openFigures).not.toHaveTextContent(new RegExp(`Venituri, ${latest!.fiscalYear}\\s*·\\s*de verificat`))
    expect(openFigures).toHaveTextContent(`față de ${year}, an de verificat`)
    expect(band(/Cum stau finanțele/)).not.toHaveTextContent('după activitate · de verificat')
    expect(band(/Cum stau finanțele/)).not.toHaveTextContent('sunt de verificat')
    const statement = band(/rând cu rând/)
    const note = within(statement).getByRole('note')
    expect(note).toHaveTextContent(/^De verificat: veniturile totale \(I38\), .+ lei, sunt egale cu activele imobilizate \(I1\)\./)
    expect(note).toHaveTextContent('Un semnal de verificare, nu o eroare confirmată; valorile sunt cele publicate.')
    // The chart reads the flagged year as to verify: the arrow key steps from the latest to it.
    const chart = within(band(/Cum stau finanțele/)).getByRole('slider')
    fireEvent.focus(chart)
    fireEvent.keyDown(chart, { key: 'ArrowLeft' })
    expect(chart.getAttribute('aria-valuetext')).toMatch(new RegExp(`^${year}: venituri .*, de verificat$`))
    const column = screen.getByRole('button', { name: `Situația din ${year}, rând cu rând, de verificat` })
    // The mark is seen, not read: the name says it.
    expect(column.querySelector('svg[aria-hidden="true"]')).not.toBeNull()
    expect(screen.getByRole('button', { name: `Situația din ${latest!.fiscalYear}, rând cu rând` }).querySelector('svg')).toBeNull()
    unmount()
    // The latest statement, which no rule flags, says nothing — its figures neither, the year before's flag said only of that year.
    renderPage({ statementsRead: { status: 'ready', statements: [latest!, flagged, ...sorted.slice(2)] } })
    expect(within(band(/rând cu rând/)).queryByRole('note')).not.toBeInTheDocument()
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(figures).toHaveTextContent(`față de ${year}, an de verificat`)
    expect(figures).not.toHaveTextContent(new RegExp(`Venituri, ${latest!.fiscalYear}\\s*·\\s*de verificat`))
    expect(band(/Cum stau finanțele/)).not.toHaveTextContent('sunt de verificat')
  })

  it('marks a flagged latest statement wherever its revenue shows: figures, money sentence, sources, statement', () => {
    const [latest, ...rest] = [...FUNKY_STATEMENTS].sort((a, b) => b.fiscalYear - a.fiscalYear)
    const flagged = {
      ...latest!,
      quality: { ruleVersion: 'ngo-revenue-v1', assessment: 'assessed', suspected: true, reasons: [{ code: 'REVENUE_EQUALS_FIXED_ASSETS', detail: 'I38 = I1' }] },
    }
    const year = latest!.fiscalYear
    renderPage({ statementsRead: { status: 'ready', statements: [flagged, ...rest] } })
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    // On its own label, as the sources label carries it.
    expect(figures).toHaveTextContent(new RegExp(`Venituri, ${year}\\s*·\\s*de verificat`))
    const money = band(/Cum stau finanțele/)
    expect(money).toHaveTextContent(`Veniturile din ${year} sunt de verificat: un semnal al platformei, nu o eroare confirmată.`)
    expect(money).toHaveTextContent(`Veniturile din ${year}, după activitate · de verificat`)
    expect(within(band(/rând cu rând/)).getByRole('note')).toHaveTextContent('De verificat:')
  })

  it('keeps a negative revenue negative: in the sentence, and below a zero line in the chart (QA NG-005, NG-006)', () => {
    const [latest, ...rest] = [...FUNKY_STATEMENTS].sort((a, b) => b.fiscalYear - a.fiscalYear)
    const year = latest!.fiscalYear
    const negative = { ...latest!, indicators: latest!.indicators.map((indicator) => (indicator.code === 'I38' ? { ...indicator, value: '-915733' } : indicator)) }
    renderPage({ statementsRead: { status: 'ready', statements: [negative, ...rest] } })
    const money = band(/Cum stau finanțele/)
    expect(money).toHaveTextContent(new RegExp(`În ${year}, venituri de -915\\.733 lei și cheltuieli de`))
    // The zero line is drawn where a negative figure puts it above the floor, and the year reads its revenue with its sign.
    expect(money.querySelector('line.stroke-foreground\\/40')).not.toBeNull()
    expect(within(money).getByRole('slider').getAttribute('aria-valuetext')).toMatch(new RegExp(`^${year}: venituri -915`))
  })

  it('draws an all-positive chart from the floor: no zero line, a revenue bar per filed year, a missing year shaded', () => {
    renderPage()
    const money = band(/Cum stau finanțele/)
    expect(money.querySelector('line.stroke-foreground\\/40')).toBeNull()
    const filed = yearSeries(FUNKY_STATEMENTS).filter((point) => point.statement && point.revenue)
    expect(money.querySelectorAll('rect[data-bar="revenue"]')).toHaveLength(filed.length)
    // 2022 has no statement on the platform: a shaded slot, not a zero.
    expect(money.querySelectorAll('rect.fill-muted\\/60')).toHaveLength(1)
    expect(money).toHaveTextContent('Fără situație pe platformă')
  })

  it('leaves out a figure the latest form does not give, never a zero, and calls a zero result neither', () => {
    const [latest, ...rest] = [...FUNKY_STATEMENTS].sort((a, b) => b.fiscalYear - a.fiscalYear)
    const blank = (pattern: RegExp) => (indicator: NgoIndicator) => (pattern.test(indicator.label) ? { ...indicator, value: null } : indicator)
    const zero = (pattern: RegExp) => (indicator: NgoIndicator) => (pattern.test(indicator.label) ? { ...indicator, value: '0' } : indicator)
    const edited = {
      ...latest!,
      indicators: latest!.indicators.map(blank(/^Venituri totale.*31\.12/iu)).map(zero(/Excedent|Deficit/iu)),
    }
    renderPage({ statementsRead: { status: 'ready', statements: [edited, ...rest] } })
    const figures = screen.getByRole('region', { name: 'Cifre-cheie' })
    expect(figures).not.toHaveTextContent('Venituri, 2024')
    expect(figures).toHaveTextContent('Rezultat, 2024')
    expect(figures).not.toHaveTextContent(/Excedent|Deficit/)
  })

  it('opens the bands on the registry’s purpose, as published and dated, a long one behind „Arată mai multe"', () => {
    const text = `Promovarea transparenței.\n${'Participare civică și educație. '.repeat(25)}`
    renderPage({ organization: { ...FUNKY, purpose: { availability: 'available', text } } })
    const band = screen.getByRole('region', { name: 'Ce își propune' })
    expect(within(band).getByText(/citit la/)).toBeInTheDocument()
    const purpose = band.querySelector('#ngo-profile-purpose')!
    expect(purpose).toHaveTextContent(/^Promovarea transparenței\./)
    expect(purpose).toHaveClass('whitespace-pre-wrap', 'line-clamp-[8]')
    fireEvent.click(within(band).getByRole('button', { name: 'Arată mai multe' }))
    expect(purpose).not.toHaveClass('line-clamp-[8]')
    expect(within(band).getByRole('button', { name: 'Arată mai puține' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('shows what the registry hid as a badge — never the bare „<PERSON>" — and why on a click', async () => {
    renderPage({ organization: { ...FUNKY, purpose: { availability: 'available', text: 'Ocrotirea <PERSON> din <LOCATION>.' } } })
    const purpose = screen.getByRole('region', { name: 'Ce își propune' }).querySelector('#ngo-profile-purpose')!
    expect(purpose).not.toHaveTextContent('<PERSON>')
    expect(purpose).toHaveTextContent('Ocrotirea persoană din loc.')
    fireEvent.click(within(purpose as HTMLElement).getByRole('button', { name: 'Ascuns în registru: persoană. De ce?' }))
    const dialog = await screen.findByRole('dialog', { name: 'Text ascuns în registru' })
    expect(dialog).toHaveAccessibleDescription(/semnul <PERSON> ține locul unuia sau mai multor cuvinte/)
    expect(within(dialog).getByText('<PERSON>')).toBeInTheDocument()
    expect(within(dialog).getByRole('button', { name: 'Închide' })).toBeInTheDocument()
  })

  it('keeps the badges the clamp hides out of the Tab order, until the text is open', () => {
    const text = `${'Educație civică. '.repeat(40)}Sprijinirea <PERSON>.`
    renderPage({ organization: { ...FUNKY, purpose: { availability: 'available', text } } })
    const band = screen.getByRole('region', { name: 'Ce își propune' })
    const badge = within(band).getByRole('button', { name: 'Ascuns în registru: persoană. De ce?' })
    expect(badge).toHaveAttribute('tabindex', '-1')
    fireEvent.click(within(band).getByRole('button', { name: 'Arată mai multe' }))
    expect(badge).not.toHaveAttribute('tabindex')
  })

  it('marks the registry’s and the dictionary’s own words as Romanian, the page’s own badge in its language (QA NG-010)', () => {
    renderPage()
    const purpose = document.querySelector('#ngo-profile-purpose')!
    expect(purpose).toHaveAttribute('lang', 'ro')
    // The mask's badge is the page's words, inside the Romanian text: in the page's language.
    expect(within(purpose as HTMLElement).getByRole('button')).toHaveAttribute('lang', 'ro')
    // On the English page, the badge is English inside the Romanian text.
    lingui.locale = 'en'
    try {
      const english = renderPage()
      const englishPurpose = english.container.querySelectorAll('#ngo-profile-purpose')
      const last = englishPurpose[englishPurpose.length - 1] as HTMLElement
      expect(last).toHaveAttribute('lang', 'ro')
      expect(within(last).getByRole('button')).toHaveAttribute('lang', 'en')
      english.unmount()
    } finally {
      lingui.locale = 'ro'
    }
    // Each form row's label (not the section titles, which are the page's).
    const rows = [...band(/rând cu rând/).querySelectorAll('th[scope="row"]')]
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.querySelector('span[lang="ro"]') !== null)).toBe(true)
  })

  it('opens the bands on the money where there is no purpose', () => {
    renderPage({ organization: { ...FUNKY, purpose: { availability: 'not_loaded', text: null } } })
    const bar = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
    expect(within(bar).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['#bani', '#situatie', '#an-cu-an', '#registru'])
  })

  it('shows nothing for a purpose that is only blank space', () => {
    renderPage({ organization: { ...FUNKY, purpose: { availability: 'available', text: '   ' } } })
    expect(screen.queryByRole('region', { name: 'Ce își propune' })).not.toBeInTheDocument()
  })

  it('shows no purpose where it is not published or blank, and names the disagreement', () => {
    renderPage({ organization: { ...FUNKY, purpose: { availability: 'not_released', text: null }, conflicts: ['purpose'] } })
    // Observations that disagree are named, never shown as one purpose.
    expect(screen.getAllByText(/scopul/).length).toBeGreaterThan(0)
    expect(screen.queryByRole('region', { name: 'Ce își propune' })).not.toBeInTheDocument()
  })

  it('never shows a name the registry withholds, and serves no person: no CNP-like number on the page (owner, 30 November 2026)', () => {
    const { container } = renderPage({
      organization: { ...FUNKY, name: null, registryRecords: [{ id: 'w', name: 'NUME RETINUT DE TEST', nameWithheld: true }, ...FUNKY.registryRecords] },
    })
    expect(screen.queryByText(/NUME RETINUT DE TEST/i)).not.toBeInTheDocument()
    expect(within(band(/Datele din registru/)).getByText('Nume nepublicat')).toBeInTheDocument()
    expect(container.textContent).not.toMatch(/(?<!\d)[1-8]\d{12}(?!\d)/)
  })

  describe('without an admitted CUI (read by registry number)', () => {
    const renderUnlinked = () => renderPage({ organization: BLANC, statementsRead: { status: 'ready', statements: [] } })

    it('draws the purpose and the registry, and no band read by CUI', () => {
      renderUnlinked()
      const bar = screen.getByRole('navigation', { name: 'Secțiunile paginii' })
      expect(within(bar).getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['#scop', '#registru'])
      expect(screen.queryByRole('region', { name: /Cum stau finanțele/ })).not.toBeInTheDocument()
      // Nothing is read by a CUI it does not have: no public money band either.
      expect(publicMoney.asked.every((cui) => cui === null)).toBe(true)
      expect(screen.queryByRole('region', { name: 'Bani publici' })).not.toBeInTheDocument()
      const registry = band(/Datele din registru/)
      expect(within(registry).queryByText('ANAF')).not.toBeInTheDocument()
      expect(within(registry).getByText('Niciun CIF legat')).toBeInTheDocument()
    })

    it('says once, in the head, why ANAF and the statements are not here', () => {
      renderUnlinked()
      expect(screen.getAllByText(/Datele ANAF, situațiile financiare și banii publici se citesc după CIF/)).toHaveLength(1)
      expect(screen.getByText('Fără CIF legat')).toBeInTheDocument()
      expect(screen.queryByText(/^CIF$/)).not.toBeInTheDocument()
      // The registry number is the identifier a reader copies, in the head as in the registry's facts.
      expect(screen.getAllByText('3117/A/2026').length).toBeGreaterThan(0)
    })

    it('lists every registry row of its number, and names where they disagree', () => {
      renderUnlinked()
      const registry = band(/Datele din registru/)
      expect(within(registry).getAllByText('BLANC')).toHaveLength(2)
      expect(within(registry).getByText('instanța')).toBeInTheDocument()
    })
  })
})
