import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { CopyCui } from '@/features/private-companies/components/profile/company-profile-head'
import { nameLength } from '@/features/private-companies/lib/company-profile-text'
import { HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { awardYears, institutionLinkOf } from '../../lib/buyer-links'
import { hasAnyRecord, type BuyerProfile } from '../../lib/buyer-model'
import { buyerKind, countyName, headSentence } from '../../lib/buyer-text'
import { seapNameText } from '../../lib/contract-award-text'
import { contractsCount, directPurchasesCount, moneyText } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM, homeYear } from '../../lib/home-model'
import { choiceOf, type PeriodChoice } from '../../lib/profile-period'
import { recentOptionOf } from '../../lib/profile-period-text'
import { comparableYears } from '../../lib/supplier-links'
import { LinkedSentence, OUT_LINK, OutLink, type FactLink, type SentenceFact } from '../profile/profile-head-parts'
import { HEADING } from '../profile/profile-heading'
import { ProfileTopRow } from '../profile/profile-top-row'
import { ProfileYearSelect } from '../profile/profile-year-select'

/**
 * The institution page's head, in the supplier page's shape (owner's entity
 * header decision: the whole name, large): the way back in plain text, the
 * period at the right end of the top row with the data's date, the name, one
 * sentence — what the institution is and what it bought in the period, in the
 * page's own tested words (`headSentence`), its figures links into the
 * analysis — then the code and the ways out. The years are the page's first
 * band, not a chart beside the name.
 */

function Kicker({ profile }: { readonly profile: BuyerProfile | null }) {
  const language = useLinkLanguage()
  return (
    <nav aria-label={t`Unde se află pagina`} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      <Link to="/procurement" search={language} className="group inline-flex items-center gap-1.5 hover:text-foreground">
        <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        <span>
          <Trans>Achiziții publice</Trans>
        </span>
      </Link>
      {profile ? (
        <span className="hidden items-center gap-2 sm:flex">
          <span aria-hidden="true">/</span>
          <span>{hasAnyRecord(profile) || profile.identity.entityType ? buyerKind(profile.identity) : t`Fără achiziții publice`}</span>
          {profile.county ? (
            <>
              <span aria-hidden="true">/</span>
              <span>{countyName(profile.county)}</span>
            </>
          ) : null}
        </span>
      ) : null}
    </nav>
  )
}

/** The head's top row: the way back, the period — the last twelve months first — and how recent its data is. */
function TopRow({ profile, choice, onChoice }: { readonly profile: BuyerProfile | null; readonly choice: PeriodChoice; readonly onChoice: (choice: PeriodChoice) => void }) {
  // The date shows once the read of the period asked has landed.
  const shown = profile && choiceOf(profile.period) === choice ? profile : null
  return (
    <ProfileTopRow kicker={<Kicker profile={profile} />} read={shown}>
      <ProfileYearSelect
        points={profile ? { direct: profile.directYears, contracts: profile.awardYears } : null}
        value={choice}
        latest={profile?.latest ?? homeYear()}
        recent={recentOptionOf(profile ? { period: profile.period, cutoff: profile.cutoff, directValue: profile.direct.value, contracts: profile.awards.count ?? 0 } : null)}
        emptyLabel={t`fără achiziții`}
        first={profile?.firstYear}
        // A year before 2018 holds contract awards only: one with none has no contract, not „no purchases".
        uncovered={(year) => year < DIRECT_COMPARABLE_FROM}
        uncoveredLabel={t`fără contracte atribuite`}
        onChoice={onChoice}
      />
    </ProfileTopRow>
  )
}

type HeadFact = SentenceFact & { readonly link: FactLink }

/** The sentence's figures in its own order: the direct purchases (their list), their money (the firms it went to), the contract awards (their list). */
function headFactsOf(profile: BuyerProfile): readonly HeadFact[] {
  const { period } = profile
  const cui = profile.identity.cui
  const direct = profile.direct.count ?? 0
  const awards = profile.awards.count ?? 0
  const facts: HeadFact[] = []
  if (direct > 0) {
    facts.push({
      kind: 'head-direct',
      text: directPurchasesCount(direct),
      link: { search: institutionLinkOf(cui, { tip: 'directe', period, dupa: 'inregistrari' }), hint: t`achizițiile directe ale instituției din perioadă, în analiză`, kind: 'head-direct' },
    })
  }
  if (direct > 0 && profile.direct.value !== null) {
    facts.push({
      kind: 'head-firms',
      text: moneyText(profile.direct.value),
      link: { search: institutionLinkOf(cui, { tip: 'directe', period, dupa: 'firma' }), hint: t`firmele de la care instituția a cumpărat direct în perioadă, în analiză`, kind: 'head-firms' },
    })
  }
  if (awards > 0) {
    facts.push({
      kind: 'head-contracts',
      text: contractsCount(awards),
      link: {
        search: institutionLinkOf(cui, { tip: 'contracte', period, dupa: 'inregistrari' }),
        hint: t`contractele atribuite de instituție în perioadă, în analiză; acordurile-cadru sunt numărate separat acolo`,
        kind: 'head-contracts',
      },
    })
  }
  return facts
}

export function BuyerHead({ profile, choice, onChoice }: { readonly profile: BuyerProfile; readonly choice: PeriodChoice; readonly onChoice: (choice: PeriodChoice) => void }) {
  const language = useLinkLanguage()
  const { identity } = profile
  const cui = identity.cui
  const records = hasAnyRecord(profile)
  // Every year the contract awards are published for, through the year in progress: the profile's, so the server and the browser agree.
  const allAwards = awardYears(profile.firstYear, profile.latest + 1)
  return (
    <section className="relative border-b" aria-labelledby="institution-profile-title">
      <TwoLayerLattice idPrefix="institution-profile" />
      <RuledFrame className="py-10 sm:py-12">
        <CornerTicks />
        <TopRow profile={profile} choice={choice} onChoice={onChoice} />
        <div className="mt-4 min-w-0 max-w-4xl">
          <h1 id="institution-profile-title" className={cn('font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em]', HEADING[nameLength(identity.name)])}>
            {identity.name}
          </h1>
          {identity.nameFromSeap ? <p className="mt-3 text-sm text-muted-foreground">{seapNameText()}</p> : null}
          <p className="mt-4 max-w-[64ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
            <LinkedSentence text={headSentence(profile)} facts={headFactsOf(profile)} linkOf={(fact) => fact.link} />
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <CopyCui cui={cui} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
            {identity.hasBudget ? (
              <Link to="/entities/$cui" params={{ cui }} search={language} className={OUT_LINK}>
                <Trans>Bugetul instituției</Trans>
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}
            {/* Every list of the institution's records is the analysis filtered by it, every year; a link the analysis cannot answer is left out, and so are all three for a code with no record. */}
            {records ? (
              <>
                <OutLink
                  search={institutionLinkOf(cui, { tip: 'directe', period: comparableYears(profile.cutoff.direct), dupa: 'inregistrari' })}
                  hint={t`toate achizițiile directe ale instituției, în analiză`}
                  kind="head-all-direct"
                >
                  <Trans>Toate achizițiile directe</Trans>
                </OutLink>
                <OutLink search={institutionLinkOf(cui, { tip: 'contracte', period: allAwards, dupa: 'inregistrari' })} hint={t`toate contractele atribuite de instituție, în analiză`} kind="head-all-contracts">
                  <Trans>Toate contractele</Trans>
                </OutLink>
                <OutLink search={institutionLinkOf(cui, { tip: 'acorduri', period: allAwards, dupa: 'inregistrari' })} hint={t`acordurile-cadru semnate de instituție, în analiză`} kind="head-all-frameworks">
                  <Trans>Acordurile-cadru</Trans>
                </OutLink>
              </>
            ) : null}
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

/** The head before the profile arrives (a client-side navigation): the way back, the period, the code, and the shape of what comes. */
export function BuyerHeadPending({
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
    <section className="relative border-b" aria-busy="true" aria-label={t`Se încarcă profilul instituției`}>
      <TwoLayerLattice idPrefix="institution-profile" />
      <RuledFrame className="py-10 sm:py-12">
        <CornerTicks />
        <TopRow profile={null} choice={choice} onChoice={onChoice} />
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
