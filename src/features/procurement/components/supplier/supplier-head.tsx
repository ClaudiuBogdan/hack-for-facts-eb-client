import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { CopyCui, IdentifierLine, StatusChips, StatusNotice } from '@/features/private-companies/components/profile/company-profile-head'
import { companySentence, nameLength } from '@/features/private-companies/lib/company-profile-text'
import { ProfileTopRow } from '../profile/profile-top-row'
import { ProfileYearSelect } from '../profile/profile-year-select'
import { countyName } from '../../lib/buyer-text'
import { homeYear } from '../../lib/home-model'
import { choiceOf, type PeriodChoice } from '../../lib/profile-period'
import { recentOptionOf } from '../../lib/profile-period-text'
import { countedYearsOf, type SupplierView } from '../../lib/supplier-model'
import { awardsCount, headFacts, headLead, headSentence, type HeadFact } from '../../lib/supplier-text'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { analyticsLinkOf, exactPrefixOf, linkCodeOf } from '../../lib/supplier-links'
import { LinkedSentence, OUT_LINK, OutLink, type FactLink } from '../profile/profile-head-parts'
import { HEADING } from '../profile/profile-heading'

/**
 * The page's head, at parity with the company profile's: the way back in
 * plain text, the whole name in the hubs' type, what the firm is and what it
 * sold in the period — the figures of those sentences are links into the
 * analysis, as the company profile's lead into the companies analysis — its
 * status and identifiers, the ways out. The period sits at the right end of
 * the top row with the data's date. The years are the page's first band, not
 * a chart beside the name.
 */

/** The way back, in plain text (the company profile's rule, not mono capitals). */
function Kicker({ county }: { readonly county: string | null }) {
  const language = useLinkLanguage()
  return (
    <nav aria-label={t`Unde se află pagina`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      <Link to="/procurement" search={language} className="group inline-flex items-center gap-1.5 hover:text-foreground">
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

function TopRow({
  county,
  choice,
  onChoice,
  profile,
}: {
  readonly county: string | null
  readonly choice: PeriodChoice
  readonly onChoice: (choice: PeriodChoice) => void
  readonly profile: SupplierView | null
}) {
  // The date shows once the read of the period asked has landed.
  const shown = profile && choiceOf(profile.period) === choice ? profile : null
  const countedYears = profile ? countedYearsOf(profile) : []
  return (
    <ProfileTopRow kicker={<Kicker county={county} />} read={shown}>
      <ProfileYearSelect
        points={profile ? { direct: profile.directYears, contracts: countedYears } : null}
        value={choice}
        latest={profile?.latest ?? homeYear()}
        recent={recentOptionOf(
          profile ? { period: profile.period, cutoff: profile.cutoff, directValue: profile.direct.value, contracts: profile.contracts.count } : null,
          awardsCount,
        )}
        contractsText={awardsCount}
        emptyLabel={profile?.contractsUnavailable ? t`fără achiziții directe` : t`fără vânzări`}
        uncovered={profile ? (year) => !countedYears.some((point) => point.year === year) : undefined}
        uncoveredLabel={t`fără achiziții directe`}
        onChoice={onChoice}
      />
    </ProfileTopRow>
  )
}

/**
 * What the firm sold in the period, then what it mostly sells and to whom. The money leads to the direct purchases
 * behind it, the institutions to their ranking, the contracts to their list, the main category to the firms that sell
 * the same (when the category is one CPV code the analysis can filter by; else it is plain words: no row of the page's
 * own band is named so), and the largest direct client to what that institution bought from the firm.
 */
function SoldSentences({ profile }: { readonly profile: SupplierView }) {
  const { i18n } = useLingui()
  const { period } = profile
  const furnizor = linkCodeOf(profile)
  const lead = headLead(profile, i18n)
  const prefix = lead?.category ? exactPrefixOf(lead.category.category) : null
  const linkOf = (fact: HeadFact): FactLink => {
    switch (fact.kind) {
      case 'direct':
        return {
          search: analyticsLinkOf({ tip: 'directe', furnizor, period, dupa: 'inregistrari' }),
          hint: t`achizițiile directe de la firmă din perioadă, în analiză`,
          kind: 'head-direct',
        }
      case 'buyers':
        return {
          search: analyticsLinkOf({ tip: 'directe', furnizor, period, dupa: 'institutie' }),
          hint: t`instituțiile care au cumpărat direct de la firmă, în analiză`,
          kind: 'head-buyers',
        }
      case 'contracts':
        return {
          search: analyticsLinkOf({ tip: 'contracte', furnizor, period, dupa: 'inregistrari' }),
          hint: t`contractele câștigate de firmă în perioadă, în analiză; acordurile-cadru sunt numărate separat acolo`,
          kind: 'head-contracts',
        }
      case 'category':
        return {
          search: prefix ? analyticsLinkOf({ tip: 'directe', cpv: prefix, period, dupa: 'firma' }) : null,
          hint: t`firmele care vând același lucru statului prin achiziții directe, în analiză`,
          kind: 'head-category',
        }
      case 'buyer':
        return {
          search: lead?.buyer ? analyticsLinkOf({ tip: 'directe', cumparator: lead.buyer, furnizor, period, dupa: 'inregistrari' }) : null,
          hint: t`ce a cumpărat instituția direct de la firmă, în analiză`,
          kind: 'head-buyer',
        }
    }
  }
  return (
    <>
      <LinkedSentence text={headSentence(profile)} facts={headFacts(profile)} linkOf={linkOf} />
      {lead ? (
        <>
          {' '}
          <LinkedSentence text={lead.text} facts={prefix ? lead.facts : lead.facts.filter((fact) => fact.kind !== 'category')} linkOf={linkOf} />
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

export function SupplierHead({
  profile,
  choice,
  onChoice,
}: {
  readonly profile: SupplierView
  /** The period asked for, which the dropdown shows at once. */
  readonly choice: PeriodChoice
  readonly onChoice: (choice: PeriodChoice) => void
}) {
  const language = useLinkLanguage()
  const { company } = profile
  const firm = firmSentence(profile)
  return (
    <section className="relative border-b" aria-labelledby="supplier-profile-title">
      <TwoLayerLattice idPrefix="supplier-profile" />
      <RuledFrame className="py-10 sm:py-12">
        <CornerTicks />
        <TopRow county={profile.county} choice={choice} onChoice={onChoice} profile={profile} />
        <div className="mt-4">
          <div className="min-w-0 max-w-4xl">
            <h1
              id="supplier-profile-title"
              className={cn('font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em]', HEADING[nameLength(profile.name)])}
            >
              {profile.name}
            </h1>
            <p className="mt-4 max-w-[64ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
              {firm ? <>{firm} </> : null}
              <SoldSentences profile={profile} />
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
              {company ? <StatusChips model={company} explained /> : null}
              {company ? <IdentifierLine model={company} /> : <CopyCui cui={profile.cui} />}
            </div>
            {company ? <StatusNotice model={company} registryCaveats={false} className="mt-4 max-w-[60ch]" /> : null}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
              {company || profile.registryFailed ? (
                <Link to="/companies/$cui" params={{ cui: profile.cui }} search={language} className={OUT_LINK}>
                  <Trans>Profilul firmei</Trans>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              ) : null}
              {/* Every list of the firm's records is the analysis filtered by the firm, every year; a link the analysis cannot answer is left out. */}
              <OutLink
                search={analyticsLinkOf({ tip: 'directe', furnizor: linkCodeOf(profile), period: 'all', dupa: 'inregistrari' })}
                hint={t`toate achizițiile directe de la firmă, în analiză`}
                kind="head-all-direct"
              >
                <Trans>Toate achizițiile directe</Trans>
              </OutLink>
              <OutLink
                search={analyticsLinkOf({ tip: 'contracte', furnizor: linkCodeOf(profile), period: 'all', dupa: 'inregistrari' })}
                hint={t`toate contractele câștigate de firmă, în analiză`}
                kind="head-all-contracts"
              >
                <Trans>Toate contractele</Trans>
              </OutLink>
              <OutLink
                search={analyticsLinkOf({ tip: 'acorduri', furnizor: linkCodeOf(profile), period: 'all', dupa: 'inregistrari' })}
                hint={t`acordurile-cadru ale firmei, în analiză`}
                kind="head-all-frameworks"
              >
                <Trans>Acordurile-cadru</Trans>
              </OutLink>
            </div>
          </div>
        </div>
        {/* The crux on the head's bottom rule, where the section bar begins. */}
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}

/**
 * The head before the profile arrives (a client-side navigation): the way
 * back, the year, the code and the shape of what comes. The firm is not
 * named from the registry meanwhile: only the profile says whether the API
 * withholds the code (D6), and a withheld code is never named.
 */
export function SupplierHeadPending({
  cui,
  choice,
  onChoice,
  children,
}: {
  readonly cui: string
  readonly choice: PeriodChoice
  readonly onChoice: (choice: PeriodChoice) => void
  readonly children?: ReactNode
}) {
  return (
    <section className="relative border-b" aria-busy="true" aria-label={t`Se încarcă profilul de furnizor`}>
      <TwoLayerLattice idPrefix="supplier-profile" />
      <RuledFrame className="py-10 sm:py-12">
        <CornerTicks />
        <TopRow county={null} choice={choice} onChoice={onChoice} profile={null} />
        <div className="mt-4 h-12 w-2/3 animate-pulse bg-muted/70 sm:h-16" aria-hidden="true" />
        <HubPending className="mt-6 max-w-xl" rows={2} />
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <CopyCui cui={cui} />
        </div>
        {children}
      </RuledFrame>
    </section>
  )
}
