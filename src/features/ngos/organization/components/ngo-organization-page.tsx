import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { BookText, ChartColumn, FileText, HeartHandshake, Landmark, Table2, Target, type LucideIcon } from 'lucide-react'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { formatNgoMoney } from '@/features/ngos/hub/ngo-format'
import { CompanySectionBar } from '@/features/private-companies/components/company-section-bar'
import { BAND_GRID_CLASS, ProfileBand } from '@/features/private-companies/components/profile/company-profile-band'
import { HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import type { NgoOrganization, NgoStatementsRead } from '../api'
import { listedSections } from '../lists'
import { latestStatement, needsReview, yearSeries } from '../model'
import { organizationName, profileFacts, purposeText, type ProfileFacts } from '../words'
import { NgoProfileHead } from './ngo-profile-head'
import { NgoYearsChart } from './ngo-years-chart'
import { AnafFacts, ProfileSources, RegistryFacts, RevenueSources, StatementReviewNote, StatementTable, YearSelect } from './profile-parts'
import { publicMoneyBlocks, publicMoneySettled, useNgoPublicMoney } from '../public-money'
import { NgoPublicMoneyBand } from './public-money-band'
import { PurposeSection } from './purpose-section'
import { ServiceListsBand } from './service-lists'
import { YearsMatrix } from './years-matrix'

/**
 * `/ngos/$cui` — one NGO in the company profile's language (`/companies/$cui`,
 * reusing its parts): a compact head that says who it is, its status and
 * identifiers; the pinned bar with an icon per band; the figures band with the
 * newest statement's values; then one unnumbered band per question — how its
 * money goes year by year, what it says it is for, the official lists of
 * services and accreditations that name it, the statement as filed, the key
 * rows year by year, the public money linked to its CUI (PNRR, SEAP as a
 * supplier and as a buyer, each with a link to the full page on its CUI), and
 * what ANAF and the registry say.
 *
 * The statements are read apart from the profile: where they fail, the page
 * stands and says so, with a way to read them again. The public money is read
 * by the browser after the page, each source on its own; a source with nothing
 * draws nothing.
 *
 * A profile read by registry number may have no CUI the platform admits
 * (`/ngos/registry/$number`): ANAF, the statements and the public money are
 * read by CUI, so their bands are not drawn (and nothing is read), and the head
 * says why, once.
 */

type SectionId = 'bani' | 'scop' | 'servicii' | 'situatie' | 'an-cu-an' | 'bani-publici' | 'registru'

const ICONS: Readonly<Record<SectionId, LucideIcon>> = {
  bani: ChartColumn,
  scop: Target,
  servicii: HeartHandshake,
  situatie: FileText,
  'an-cu-an': Table2,
  'bani-publici': Landmark,
  registru: BookText,
}

export function NgoOrganizationPage({
  organization,
  statementsRead,
  year,
  onYear,
  onRetry,
  retrying = false,
}: {
  readonly organization: NgoOrganization
  readonly statementsRead: NgoStatementsRead
  /** The statement read row by row (`?an=`); the latest when absent or not filed. */
  readonly year: number | undefined
  readonly onYear: (year: number) => void
  /** Reads the statements again after a failure. */
  readonly onRetry: () => void
  /** A read again is under way. */
  readonly retrying?: boolean
}) {
  const { i18n } = useLingui()
  const rootRef = useRef<HTMLDivElement>(null)
  const money = useNgoPublicMoney(organization.cui)
  // The public money arrives after the page: its blocks get the same arrival once every read has settled.
  useRevealOnView(rootRef, (block, delay) => countUpWithin(block, delay), publicMoneySettled(money))
  // The count-up driver is module state; an unmount mid-flight would leave it ticking against removed nodes.
  useEffect(() => () => stopCounting(), [])

  const statements = statementsRead.status === 'ready' ? statementsRead.statements : []
  const failed = statementsRead.status === 'failed'
  const series = yearSeries(statements)
  const latest = latestStatement(statements)
  const chosen = statements.find((statement) => statement.fiscalYear === (year ?? latest?.fiscalYear)) ?? latest
  const facts = profileFacts(statements)
  const purpose = purposeText(organization)
  const name = organizationName(organization)
  // A year the address asks for that has no statement on the platform: said, and the latest shown instead.
  const unfiled = year !== undefined && chosen !== null && chosen.fiscalYear !== year ? year : null
  const cui = organization.cui
  const linked = cui !== null
  // Only the official lists that name the organisation: the band is not drawn where none does.
  const listed = listedSections(organization).length > 0
  const publicMoney = linked && publicMoneyBlocks(money).length > 0
  const shown: readonly { readonly id: SectionId; readonly label: string }[] = [
    ...(linked ? [{ id: 'bani' as const, label: t`Finanțele` }] : []),
    ...(purpose ? [{ id: 'scop' as const, label: t`Scopul` }] : []),
    ...(listed ? [{ id: 'servicii' as const, label: t`Servicii` }] : []),
    ...(chosen ? [{ id: 'situatie' as const, label: t`Situația financiară` }] : []),
    ...(series.length > 0 ? [{ id: 'an-cu-an' as const, label: t`An cu an` }] : []),
    ...(publicMoney ? [{ id: 'bani-publici' as const, label: t`Bani publici` }] : []),
    { id: 'registru' as const, label: t`Registru` },
  ]
  const sections = shown.map((section) => ({ ...section, icon: ICONS[section.id] }))
  // A year chosen in the matrix opens its statement in the band above it, and the reader's focus goes with it.
  const openYear = (next: number) => {
    onYear(next)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    document.getElementById('situatie')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    const heading = document.getElementById('ngo-profile-statement')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }
  // Said once, in the money band: with no statement, the statement's and the years' bands are not drawn at all.
  const missing = failed ? <StatementsFailed onRetry={onRetry} retrying={retrying} /> : <NoStatements organization={organization} />

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background">
      <RevealStyles />
      <SmearFilters />

      <NgoProfileHead organization={organization} />

      <CompanySectionBar name={name} sections={sections} />

      {facts ? (
        <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
          <RuledFrame>
            <HubFiguresBand facts={profileFactRow(facts)} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow />
          </RuledFrame>
        </section>
      ) : null}

      {linked ? (
        <ProfileBand id="bani" titleId="ngo-profile-money">
          <HubSectionHead
            titleId="ngo-profile-money"
            title={<Trans>Cum stau finanțele</Trans>}
            lede={facts && facts.revenue !== null ? <MoneyLede facts={facts} /> : null}
          />
          {series.length > 0 ? (
            <div className="mt-8" data-reveal>
              <NgoYearsChart series={series} />
            </div>
          ) : null}
          {latest ? (
            <div className={`${BAND_GRID_CLASS} mt-10`} data-reveal>
              <div className="min-w-0 lg:col-span-6">
                <p className="text-xs leading-relaxed text-muted-foreground">
                  <LatestSourcesLabel year={latest.fiscalYear} review={needsReview(latest)} />
                </p>
                <div className="mt-3">
                  <RevenueSources statement={latest} />
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-8">{missing}</div>
          )}
        </ProfileBand>
      ) : null}

      {purpose ? <PurposeSection organization={organization} text={purpose} /> : null}

      {listed ? <ServiceListsBand organization={organization} /> : null}

      {chosen ? (
        <ProfileBand id="situatie" titleId="ngo-profile-statement">
          <HubSectionHead
            titleId="ngo-profile-statement"
            title={<Trans>Situația financiară, rând cu rând</Trans>}
            aside={<YearSelect series={series} value={chosen.fiscalYear} onChange={onYear} />}
          />
          <div className="mt-8" data-reveal>
            {unfiled !== null ? (
              <p className="mb-6 text-sm text-muted-foreground">
                <UnfiledYear asked={unfiled} shown={chosen.fiscalYear} />
              </p>
            ) : null}
            <StatementReviewNote statement={chosen} className="mb-6" />
            <StatementTable statement={chosen} />
          </div>
        </ProfileBand>
      ) : null}

      {series.length > 0 ? (
        <ProfileBand id="an-cu-an" titleId="ngo-profile-years">
          <HubSectionHead
            titleId="ngo-profile-years"
            title={<Trans>Situațiile financiare, an cu an</Trans>}
            lede={
              <Trans>
                Fiecare coloană e o situație depusă. Un an fără situație pe platformă rămâne gol: nu e un zero. „—" e o celulă goală în sursă; un rând pe
                care formularul anului nu îl are rămâne gol.
              </Trans>
            }
          />
          <div className="mt-8" data-reveal>
            <YearsMatrix statements={statements} chosenYear={chosen?.fiscalYear ?? null} onChoose={openYear} />
          </div>
        </ProfileBand>
      ) : null}

      {cui !== null ? <NgoPublicMoneyBand cui={cui} money={money} /> : null}

      <ProfileBand id="registru" titleId="ngo-profile-registry" last>
        <HubSectionHead titleId="ngo-profile-registry" title={<Trans>Datele din registru</Trans>} />
        <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12" data-reveal>
          <div>
            <p className="text-xs text-muted-foreground">
              <Trans>Registrul național ONG</Trans>
            </p>
            <div className="mt-3">
              <RegistryFacts organization={organization} />
            </div>
          </div>
          {linked ? (
            <div>
              <p className="text-xs text-muted-foreground">
                <Trans>ANAF</Trans>
              </p>
              <div className="mt-3">
                <AnafFacts organization={organization} />
              </div>
            </div>
          ) : null}
        </div>
        <div className="mt-10">
          <ProfileSources organization={organization} statements={statements} />
        </div>
      </ProfileBand>
    </div>
  )
}

function toBand(hash: string): HubFact['link'] {
  return function BandLink(label: ReactNode, className: string) {
    return (
      <a href={`#${hash}`} className={className}>
        {label}
      </a>
    )
  }
}

/**
 * The latest statement's figures; with none, no band at all. A figure its
 * year's form does not give (a blank cell, or no such row) is left out,
 * never drawn as a zero, and a zero result is neither surplus nor deficit.
 */
function profileFactRow(facts: ProfileFacts): readonly HubFact[] {
  // The figures band counts up to a number: the money's scale (as formatNgoMoney's) picked here, the figure kept numeric.
  const money = (value: number) => {
    const magnitude = Math.abs(value)
    if (magnitude >= 1e9) return { value: Math.round(value / 1e8) / 10, digits: 1, unit: t`mld. lei` }
    if (magnitude >= 1e6) return { value: Math.round(value / 1e5) / 10, digits: 1, unit: t`mil. lei` }
    return { value, digits: 0, unit: t`lei` }
  }
  const { year, revenue, expenses, result } = facts
  const [first, last] = facts.span ?? [null, null]
  const row: HubFact[] = []
  if (revenue !== null)
    row.push({
      key: 'revenue',
      ...money(revenue),
      label: (
        <>
          <Trans>Venituri, {year}</Trans>
          {facts.review ? <ReviewMark leading /> : null}
        </>
      ),
      note: revenueNote(facts),
      link: toBand('bani'),
    })
  if (expenses !== null) row.push({ key: 'expenses', ...money(expenses), label: <Trans>Cheltuieli, {year}</Trans>, note: '', link: toBand('bani') })
  if (result !== null)
    row.push({
      key: 'result',
      ...money(Math.abs(result)),
      label: result < 0 ? <Trans>Deficit, {year}</Trans> : result > 0 ? <Trans>Excedent, {year}</Trans> : <Trans>Rezultat, {year}</Trans>,
      note: '',
      link: toBand('situatie'),
    })
  row.push({
    key: 'filed',
    value: facts.filed,
    digits: 0,
    label: <Trans>Situații financiare publicate</Trans>,
    note:
      first !== null ? (
        <Trans>
          {first}–{last}
        </Trans>
      ) : (
        ''
      ),
    link: toBand('situatie'),
  })
  return row
}

/**
 * The revenue figure's note: the change on the year before (whose figure, where the server flags it, is said to be
 * to verify), labelled as calculated by Transparenta.eu, or that the year before has no statement. Empty where there is nothing to say, so the band draws no
 * note. The year's own flag is on the label, not here.
 */
function revenueNote(facts: ProfileFacts): ReactNode {
  const { change, previousYear } = facts
  const before = change ? (
    facts.previousReview ? (
      <Trans>
        {change} față de {previousYear}, an de verificat
      </Trans>
    ) : (
      <Trans>
        {change} față de {previousYear}
      </Trans>
    )
  ) : facts.previousFiled ? null : (
    <Trans>Fără situație pe platformă pentru {previousYear}</Trans>
  )
  // The change is the page's own arithmetic on two filed figures: said so.
  return change ? (
    <>
      {before}
      <span className="block">
        <Trans>calculat de Transparenta.eu</Trans>
      </span>
    </>
  ) : (before ?? '')
}

function LatestSourcesLabel({ year, review }: { readonly year: number; readonly review: boolean }) {
  return (
    <>
      <Trans>Veniturile din {year}, după activitate</Trans>
      {review ? <ReviewMark leading /> : null}
    </>
  )
}

/** „de verificat" beside a figure of a statement the server flags for review, in the warning's colour; kept on one line. */
function ReviewMark({ leading = false }: { readonly leading?: boolean }) {
  return (
    <>
      {leading ? ' · ' : null}
      <span className="whitespace-nowrap text-amber-800 dark:text-amber-300">
        <Trans>de verificat</Trans>
      </span>
    </>
  )
}

function MoneyLede({ facts }: { readonly facts: ProfileFacts }) {
  const text = (value: number | null) => {
    if (value === null) return '—'
    const money = formatNgoMoney(value)
    return `${money.value} ${money.unit}`
  }
  const year = facts.year
  // Revenue and expenses as published, a negative one with its sign; the result as its size, „deficit" or „excedent" saying which.
  const revenue = text(facts.revenue)
  const expenses = text(facts.expenses)
  const result = text(facts.result === null ? null : Math.abs(facts.result))
  // The year's statement flagged for review: said after the figures, which stay as published.
  const review = facts.review ? (
    <>
      {' '}
      <Trans>Veniturile din {year} sunt de verificat: un semnal al platformei, nu o eroare confirmată.</Trans>
    </>
  ) : null
  return (
    <>
      <MoneyFigures facts={facts} year={year} revenue={revenue} expenses={expenses} result={result} />
      {review}
    </>
  )
}

function MoneyFigures({
  facts,
  year,
  revenue,
  expenses,
  result,
}: {
  readonly facts: ProfileFacts
  readonly year: number
  readonly revenue: string
  readonly expenses: string
  readonly result: string
}) {
  if (facts.result === null) return <Trans>În {year}, venituri de {revenue} și cheltuieli de {expenses}.</Trans>
  if (facts.result === 0) return <Trans>În {year}, venituri de {revenue} și cheltuieli de {expenses}: nici excedent, nici deficit.</Trans>
  return facts.result < 0 ? (
    <Trans>
      În {year}, venituri de {revenue} și cheltuieli de {expenses}: un deficit de {result}.
    </Trans>
  ) : (
    <Trans>
      În {year}, venituri de {revenue} și cheltuieli de {expenses}: un excedent de {result}.
    </Trans>
  )
}

function NoStatements({ organization }: { readonly organization: NgoOrganization }) {
  return (
    <p className="max-w-[60ch] border-y py-4 text-sm text-muted-foreground">
      {organization.financials.availability === 'not_released' ? (
        <Trans>Situațiile financiare ale acestei organizații nu sunt publicate pe platformă.</Trans>
      ) : organization.financials.availability === 'not_loaded' ? (
        <Trans>Nu avem situații financiare disponibile pentru acest ONG. Lipsa lor nu înseamnă că organizația nu le-a depus.</Trans>
      ) : (
        <Trans>Nicio situație financiară pe platformă pentru acest CUI. Asta nu dovedește că organizația nu a depus.</Trans>
      )}
    </p>
  )
}

/** The statements could not be read this time: the page says so, never „none", and offers to read them again. */
function StatementsFailed({ onRetry, retrying }: { readonly onRetry: () => void; readonly retrying: boolean }) {
  return (
    <div role="alert" className="max-w-[60ch] space-y-3 border-y py-4 text-sm text-muted-foreground">
      <p>
        <Trans>Situațiile financiare nu s-au încărcat. Asta nu spune nimic despre organizație.</Trans>
      </p>
      <button
        type="button"
        onClick={onRetry}
        disabled={retrying}
        aria-busy={retrying}
        className="inline-flex min-h-9 items-center rounded-sm border px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-60"
      >
        {retrying ? <Trans>Se încarcă…</Trans> : <Trans>Încearcă din nou</Trans>}
      </button>
    </div>
  )
}

/** The address asked for a year with no statement on the platform: said, with the year shown instead. */
function UnfiledYear({ asked, shown }: { readonly asked: number; readonly shown: number }) {
  return <Trans>Nicio situație pe platformă pentru {asked}; se arată {shown}.</Trans>
}
