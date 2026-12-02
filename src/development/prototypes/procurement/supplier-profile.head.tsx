import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { CopyCui, IdentifierLine, StatusChips, StatusNotice } from '@/features/private-companies/components/profile/company-profile-head'
import { companySentence, nameLength } from '@/features/private-companies/lib/company-profile-text'
import { ProfileTopRow } from '@/features/procurement/components/profile/profile-top-row'
import { ProfileYearSelect } from '@/features/procurement/components/profile/profile-year-select'
import { countyName } from '@/features/procurement/lib/buyer-text'
import { OTHER_CATEGORY, UNKNOWN_CATEGORY } from '@/features/procurement/lib/home-categories'
import { contractsCount, directPurchasesCount, institutionsCount, lowerFirst, moneyText } from '@/features/procurement/lib/home-format'
import { homeYear } from '@/features/procurement/lib/home-model'
import { choiceOf, type PeriodChoice } from '@/features/procurement/lib/profile-period'
import { periodLongText, recentOptionOf } from '@/features/procurement/lib/profile-period-text'
import { hasAnyRecord, knownClientName, scanIsWhole, type SupplierView } from '@/features/procurement/lib/supplier-model'
import { contractsStateText, headSentence } from '@/features/procurement/lib/supplier-text'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { AnalyticsUrlSearch } from '@/features/procurement/lib/analytics-model'
import { analyticsLinkOf, exactPrefixOf } from './supplier-profile.links'
import { AnalyticsLink } from './supplier-profile.parts'

/**
 * The page's head, at parity with the company profile's: the way back in
 * plain text, the whole name in the hubs' type, what the firm is and what it
 * sold in the period in a few sentences whose facts are links into the
 * analysis (as the company profile's lead into the companies analysis), its
 * status and identifiers, the ways out. The period sits at the right end of the top row with the data's date,
 * as on the page today.
 *
 * `aside` is the open choice: nothing (the company profile's head, „fără
 * grafic" — the years are the first band), or the years chart beside the name
 * (the page today).
 */

const HEADING: Record<ReturnType<typeof nameLength>, string> = {
  short: 'text-4xl sm:text-6xl lg:text-7xl',
  medium: 'text-3xl sm:text-5xl lg:text-6xl',
  long: 'text-2xl sm:text-4xl lg:text-5xl',
}

const OUT_LINK = 'inline-flex min-h-11 items-center gap-1 font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0'

/** The way back, in plain text (the company profile's rule, not mono capitals). */
function Kicker({ county }: { readonly county: string | null }) {
  return (
    <nav aria-label={t`Unde se află pagina`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      <Link to="/procurement" className="group inline-flex items-center gap-1.5 hover:text-foreground">
        <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        <span>
          <Trans>Achiziții publice</Trans>
        </span>
      </Link>
      <span className="hidden items-center gap-2 sm:flex">
        <span aria-hidden="true">/</span>
        <span>
          <Trans>Furnizor</Trans>
        </span>
        {county ? (
          <>
            <span aria-hidden="true">/</span>
            <span>{countyName(county)}</span>
          </>
        ) : null}
      </span>
    </nav>
  )
}

function TopRow({ county, choice, onChoice, profile }: { readonly county: string | null; readonly choice: PeriodChoice; readonly onChoice: (choice: PeriodChoice) => void; readonly profile: SupplierView | null }) {
  // The date shows once the read of the period asked has landed.
  const shown = profile && choiceOf(profile.period) === choice ? profile : null
  return (
    <ProfileTopRow kicker={<Kicker county={county} />} read={shown}>
      <ProfileYearSelect
        points={profile ? { direct: profile.directYears, contracts: profile.contractYears } : null}
        value={choice}
        latest={profile?.latest ?? homeYear()}
        recent={recentOptionOf(profile ? { period: profile.period, cutoff: profile.cutoff, directValue: profile.direct.value, contracts: profile.contracts.count } : null)}
        emptyLabel={profile?.contractsUnavailable ? t`fără achiziții directe` : t`fără vânzări`}
        uncovered={profile ? (year) => !profile.contractYearsCovered.has(year) : undefined}
        uncoveredLabel={t`fără achiziții directe`}
        onChoice={onChoice}
      />
    </ProfileTopRow>
  )
}

const FACT_CLASS = 'font-normal text-foreground underline decoration-primary/50 decoration-2 underline-offset-[0.3em]'
const FACT_LINK_CLASS = cn(FACT_CLASS, 'rounded-[1px] transition-colors hover:decoration-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring')

/** Where a fact of the sentence leads: the analytics page on its question (`search`, null when it cannot answer exactly it), or a band of this page. */
type FactLink = { readonly search: AnalyticsUrlSearch | null; readonly hint: string; readonly kind: string } | { readonly hash: string; readonly hint: string }

/** A fact inside the head's sentences, underlined in the value tier, as the company profile's; a link where it leads somewhere. */
function Fact({ children, link }: { readonly children: ReactNode; readonly link: FactLink }) {
  if ('hash' in link) {
    return (
      <a href={`#${link.hash}`} className={FACT_LINK_CLASS} title={link.hint}>
        {children}
        <span className="sr-only"> ({link.hint})</span>
      </a>
    )
  }
  if (!link.search) return <strong className={FACT_CLASS}>{children}</strong>
  return (
    <AnalyticsLink search={link.search} hint={link.hint} kind={link.kind} className={FACT_LINK_CLASS}>
      {children}
    </AnalyticsLink>
  )
}

/** A category leads the sentence when it holds at least this much of the direct-purchase money. */
const LEAD_CATEGORY_SHARE = 0.2

/**
 * What the firm sold in the period, its figures links into the analysis: the money to the direct purchases behind it,
 * the institutions to their ranking, the contracts to their list, what it mostly sells to the firms that sell the same
 * (when the category is one CPV code the analysis can filter by; else to the band), and its largest direct client to
 * what that institution bought from it. The states the page's own sentence says whole — nothing ever, nothing in the
 * period — keep its words; a contract read that is not there is said, never counted as none.
 */
function SoldSentences({ profile }: { readonly profile: SupplierView }) {
  const { i18n } = useLingui()
  if (profile.withheld) return null
  const directCount = profile.direct.count ?? 0
  const contracts = profile.contracts.count
  if (!hasAnyRecord(profile) || (directCount === 0 && contracts === 0)) return <>{headSentence(profile)}</>
  const { cui, period } = profile
  const when = periodLongText(period)
  const money = profile.direct.value !== null ? moneyText(profile.direct.value) : null
  const clients = profile.direct.clients
  const clientsText = clients ? (profile.direct.clientsAtLeast ? t`peste ${institutionsCount(clients)}` : institutionsCount(clients)) : null
  const purchases = directPurchasesCount(directCount)
  const directLink: FactLink = { search: analyticsLinkOf({ tip: 'directe', furnizor: cui, period, dupa: 'inregistrari' }), hint: t`achizițiile directe de la firmă din perioadă, în analiză`, kind: 'head-direct' }
  const buyersLink: FactLink = { search: analyticsLinkOf({ tip: 'directe', furnizor: cui, period, dupa: 'institutie' }), hint: t`instituțiile care au cumpărat direct de la firmă, în analiză`, kind: 'head-buyers' }
  const wonLink: FactLink = { search: analyticsLinkOf({ tip: 'contracte', furnizor: cui, period, dupa: 'inregistrari' }), hint: t`contractele câștigate de firmă în perioadă, în analiză; acordurile-cadru sunt numărate separat acolo`, kind: 'head-contracts' }
  const together = profile.contracts.together
  // How many were won with others is said only when every award was read: else it is a floor.
  const jointly =
    contracts === 0 || together === 0 || !scanIsWhole(profile)
      ? ''
      : together === contracts
        ? contracts === 1
          ? t`, în asociere`
          : t`, toate în asociere`
        : together === 1
          ? t`, unul în asociere`
          : t`, ${together} în asociere`
  const won = contractsCount(contracts)
  const unread = directCount > 0 ? contractsStateText(profile) : null

  const lead = profile.directCategories.find((row) => (row.value ?? 0) > 0)
  const leads = lead && (lead.share ?? 0) >= LEAD_CATEGORY_SHARE && lead.category.key !== OTHER_CATEGORY.key && lead.category.key !== UNKNOWN_CATEGORY.key ? lead : null
  const category = leads ? lowerFirst(i18n._(leads.category.label)) : null
  const prefix = leads ? exactPrefixOf(leads.category) : null
  const categoryLink: FactLink = prefix
    ? { search: analyticsLinkOf({ tip: 'directe', cpv: prefix, period, dupa: 'firma' }), hint: t`firmele care vând același lucru statului prin achiziții directe, în analiză`, kind: 'head-category' }
    : { hash: 'ce', hint: t`ce vinde firma, mai jos` }
  const top = profile.directClients.rankedBy === 'value' ? profile.directClients.rows[0] : undefined
  const buyer = top && top.share !== null ? knownClientName(profile, top.cui) : null
  const buyerLink: FactLink = { search: top ? analyticsLinkOf({ tip: 'directe', cumparator: top.cui, furnizor: cui, period, dupa: 'inregistrari' }) : null, hint: t`ce a cumpărat instituția direct de la firmă, în analiză`, kind: 'head-buyer' }

  return (
    <>
      {directCount === 0 ? null : money && clientsText ? (
        <Trans>
          În {when} a vândut direct de <Fact link={directLink}>{money}</Fact>, fără TVA, la <Fact link={buyersLink}>{clientsText}</Fact>.
        </Trans>
      ) : money ? (
        <Trans>
          În {when} a vândut direct de <Fact link={directLink}>{money}</Fact>, fără TVA.
        </Trans>
      ) : (
        <Trans>
          În {when} a avut <Fact link={directLink}>{purchases}</Fact>.
        </Trans>
      )}
      {contracts === 0 ? null : directCount === 0 ? (
        <Trans>
          În {when} a câștigat <Fact link={wonLink}>{won}</Fact>
          {jointly}.
        </Trans>
      ) : (
        <>
          {' '}
          <Trans>
            A câștigat <Fact link={wonLink}>{won}</Fact>
            {jointly}.
          </Trans>
        </>
      )}
      {unread ? <> {unread}</> : null}
      {category && buyer ? (
        <>
          {' '}
          <Trans>
            Vinde direct mai ales <Fact link={categoryLink}>{category}</Fact>; cel mai mare client direct: <Fact link={buyerLink}>{buyer}</Fact>.
          </Trans>
        </>
      ) : category ? (
        <>
          {' '}
          <Trans>
            Vinde direct mai ales <Fact link={categoryLink}>{category}</Fact>.
          </Trans>
        </>
      ) : buyer ? (
        <>
          {' '}
          <Trans>
            Cel mai mare client direct: <Fact link={buyerLink}>{buyer}</Fact>.
          </Trans>
        </>
      ) : null}
    </>
  )
}

/** What the firm is, in the company profile's own sentence; nothing for a registry that could not be read. */
function firmSentence(profile: SupplierView): string | null {
  if (profile.company) return companySentence(profile.company)
  return profile.registryFailed ? null : t`Profilul de companie nu este disponibil pentru acest furnizor.`
}

export function ProtoHead({
  profile,
  choice,
  onChoice,
  aside = null,
}: {
  readonly profile: SupplierView
  readonly choice: PeriodChoice
  readonly onChoice: (choice: PeriodChoice) => void
  readonly aside?: ReactNode
}) {
  const { company } = profile
  return (
    <section className="relative border-b" aria-labelledby="supplier-proto-title">
      <TwoLayerLattice idPrefix="supplier-proto" />
      <RuledFrame className="py-10 sm:py-12">
        <CornerTicks />
        <TopRow county={profile.county} choice={choice} onChoice={onChoice} profile={profile} />
        <div className={cn('mt-4', aside && 'grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8')}>
          <div className={cn('min-w-0', aside ? 'lg:col-span-7' : 'max-w-4xl')}>
            <h1 id="supplier-proto-title" className={cn('font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em]', HEADING[nameLength(profile.name)])}>
              {profile.name}
            </h1>
            <p className="mt-4 max-w-[64ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
              {firmSentence(profile)} <SoldSentences profile={profile} />
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              {company ? <StatusChips model={company} explained /> : null}
              {company ? <IdentifierLine model={company} /> : <CopyCui cui={profile.cui} />}
            </div>
            {company ? <StatusNotice model={company} registryCaveats={false} className="mt-4 max-w-[60ch]" /> : null}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              {company || profile.registryFailed ? (
                <Link to="/companies/$cui" params={{ cui: profile.cui }} className={OUT_LINK}>
                  <Trans>Profilul firmei</Trans>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              ) : null}
              {/* Every list of the firm's records is the analysis filtered by the firm, every year. */}
              <AnalyticsLink search={analyticsLinkOf({ tip: 'directe', furnizor: profile.cui, period: 'all', dupa: 'inregistrari' })} hint={t`toate achizițiile directe de la firmă, în analiză`} kind="head-all-direct" className={OUT_LINK}>
                <Trans>Toate achizițiile directe</Trans>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </AnalyticsLink>
              <AnalyticsLink search={analyticsLinkOf({ tip: 'contracte', furnizor: profile.cui, period: 'all', dupa: 'inregistrari' })} hint={t`toate contractele câștigate de firmă, în analiză`} kind="head-all-contracts" className={OUT_LINK}>
                <Trans>Toate contractele</Trans>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </AnalyticsLink>
              <AnalyticsLink search={analyticsLinkOf({ tip: 'acorduri', furnizor: profile.cui, period: 'all', dupa: 'inregistrari' })} hint={t`acordurile-cadru ale firmei, în analiză`} kind="head-all-frameworks" className={OUT_LINK}>
                <Trans>Acordurile-cadru</Trans>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </AnalyticsLink>
            </div>
          </div>
          {aside ? <div className="min-w-0 lg:col-span-5 lg:border-l lg:pl-8">{aside}</div> : null}
        </div>
        {/* The crux on the head's bottom rule, where the section bar begins. */}
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}

/** The head before the profile arrives: the way back, the period, the shape of what comes. */
export function ProtoHeadPending({ cui, choice, onChoice, children }: { readonly cui: string; readonly choice: PeriodChoice; readonly onChoice: (choice: PeriodChoice) => void; readonly children?: ReactNode }) {
  return (
    <section className="relative border-b" aria-busy="true" aria-label={t`Se încarcă profilul de furnizor`}>
      <TwoLayerLattice idPrefix="supplier-proto" />
      <RuledFrame className="py-10 sm:py-12">
        <CornerTicks />
        <TopRow county={null} choice={choice} onChoice={onChoice} profile={null} />
        <div className="mt-4 h-12 w-2/3 animate-pulse bg-muted/70 sm:h-16" aria-hidden="true" />
        <HubPending className="mt-6 max-w-xl" rows={2} />
        <div className="mt-5">
          <CopyCui cui={cui} />
        </div>
        {children}
      </RuledFrame>
    </section>
  )
}
