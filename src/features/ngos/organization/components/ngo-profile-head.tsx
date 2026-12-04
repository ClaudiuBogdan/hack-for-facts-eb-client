import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { formatNgoDate } from '@/features/ngos/hub/ngo-format'
import { registrySearch } from '@/features/ngos/hub/registry-figures'
import { CopyCui } from '@/features/private-companies/components/profile/company-profile-head'
import { nameLength } from '@/features/private-companies/lib/company-profile-text'
import { cn } from '@/lib/utils'
import type { NgoOrganization } from '../api'
import { countyOf, placeOf } from '../model'
import { categoryLabel, organizationName } from '../words'
import { ProfileChips } from './profile-parts'

/**
 * The NGO profile's head, in the company profile's (`CompanyProfileHead`): the
 * way back, the name in the landing's headline set, what it is in a sentence,
 * its status and identifiers. No chart (the company head has none since 25
 * November 2026): the money band draws every year, the figures under the head
 * the newest. A profile with no CUI says, once, why ANAF and the statements
 * are not on it.
 */

const HEADING: Record<ReturnType<typeof nameLength>, string> = {
  short: 'text-4xl sm:text-6xl lg:text-7xl',
  medium: 'text-3xl sm:text-5xl lg:text-6xl',
  long: 'text-2xl sm:text-4xl lg:text-5xl',
}

const FACT_CLASS = 'font-normal text-foreground underline decoration-primary/50 decoration-2 underline-offset-[0.3em]'

export function NgoProfileHead({ organization }: { readonly organization: NgoOrganization }) {
  const name = organizationName(organization)
  const linked = organization.cui !== null
  return (
    <section className="relative border-b" aria-labelledby="ngo-profile-title">
      <TwoLayerLattice idPrefix="ngo-profile" />
      <RuledFrame className="py-10 sm:py-12 lg:py-12">
        <CornerTicks />
        <div className="min-w-0 max-w-4xl">
          <NgoKicker organization={organization} />
          <h1
            id="ngo-profile-title"
            className={cn('mt-4 font-extrabold leading-[0.96] tracking-[-0.04em] text-foreground [word-spacing:0.06em]', HEADING[nameLength(name)])}
          >
            {name}
          </h1>
          {/* The registry's observations disagree on the name: the one shown is one of them, not an agreed name. */}
          {organization.name === null && organization.conflicts.includes('name') ? (
            <p className="mt-3 text-sm text-muted-foreground">
              <Trans>Registrul o trece sub mai multe nume; toate sunt în „Datele din registru".</Trans>
            </p>
          ) : null}
          <NgoSentence organization={organization} className="mt-4 max-w-[64ch] text-base leading-relaxed text-muted-foreground sm:text-lg" />
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
            <ProfileChips organization={organization} />
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              {organization.cui ? <CopyCui cui={organization.cui} code="CIF" /> : null}
              <span className="font-mono text-xs tabular-nums text-foreground">
                <span className="text-muted-foreground">
                  <Trans>Nr. registru</Trans>
                </span>{' '}
                {organization.registryNumber}
              </span>
            </div>
          </div>
          {!linked ? (
            <p className="mt-4 max-w-[60ch] border-l-2 border-amber-500 py-0.5 pl-3 text-sm leading-relaxed text-foreground">
              <Trans>
                Niciun CIF legat de această organizație. Datele ANAF, situațiile financiare și banii publici se citesc după CIF, așa că nu sunt pe această
                pagină; lipsa lor nu spune nimic despre organizație.
              </Trans>
            </p>
          ) : null}
        </div>
        {/* The crux on the head's bottom rule, where the pinned bar begins; above the bar, which would cover its top half. */}
        <span className="absolute inset-x-0 top-full z-30 mt-px" aria-hidden="true">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}

/** The way back, in plain text as the company head's: the NGO hub, then the organisations of its county in the registry. */
function NgoKicker({ organization }: { readonly organization: NgoOrganization }) {
  const county = countyOf(organization.county)
  return (
    <nav aria-label={t`Unde se află organizația`} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      <Link to="/ngos" className="group inline-flex min-h-6 items-center gap-1.5 hover:text-foreground">
        <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
        <span>
          <Trans>ONG-uri</Trans>
        </span>
      </Link>
      {county && organization.county ? (
        <>
          <span aria-hidden="true">/</span>
          {/* The registry's own spelling of the county: its filter matches it exactly. */}
          <Link to="/ngos/registry" search={registrySearch({ county: organization.county })} className="hover:text-foreground" title={t`Organizațiile din ${county.name}, în registru`}>
            {county.name}
          </Link>
        </>
      ) : null}
      <span aria-hidden="true">/</span>
      <span>{categoryLabel(organization.category)}</span>
    </nav>
  )
}

/** What it is and where, and since when ANAF knows it: the place underlined, as the company sentence's facts. */
function NgoSentence({ organization, className }: { readonly organization: NgoOrganization; readonly className?: string }) {
  const category = categoryLabel(organization.category)
  const place = placeOf(organization)
  const registered = organization.anafRegistration.data?.registrationDate ? formatNgoDate(organization.anafRegistration.data.registrationDate) : null
  const where = place ? <strong className={FACT_CLASS}>{place}</strong> : null
  return (
    <p className={className}>
      {where ? (
        <Trans>
          {category} din {where}.
        </Trans>
      ) : (
        <Trans>{category}.</Trans>
      )}
      {registered ? (
        <>
          {' '}
          <Trans>
            Înregistrată la ANAF din <strong className={FACT_CLASS}>{registered}</strong>.
          </Trans>
        </>
      ) : null}
    </p>
  )
}
