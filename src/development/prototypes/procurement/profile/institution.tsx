import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { BookOpen, Building2, ChartColumn, FileText, Package, ReceiptText } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { TooltipProvider } from '@/components/ui/tooltip'
import { BuyerHead } from '@/features/procurement/components/buyer/buyer-head'
import { BuyerTimeFigure } from '@/features/procurement/components/buyer/buyer-time'
import { HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import { OldPortalNote } from '@/features/procurement/components/profile/old-portal-note'
import { PartyYearsMatrix } from '@/features/procurement/components/profile/party-years-matrix'
import { moneyFact } from '@/features/procurement/components/profile/profile-facts'
import { TimeToggle } from '@/features/procurement/components/profile/profile-time-charts'
import { Band, CAPTION_CLASS, EMPTY_CLASS, QUIET_NOTE_CLASS } from '@/features/procurement/components/supplier/supplier-parts'
import { useBuyerContractAwardTotals } from '@/features/procurement/hooks/use-procurement-contract-award'
import { useProcurementBuyer, useProcurementBuyerRecords } from '@/features/procurement/hooks/use-procurement-buyer'
import { institutionLinkOf, linkedSupplierCode, sellerName, supplierRowName } from '@/features/procurement/lib/buyer-links'
import { daSupplierName, perResident, type BuyerProfile } from '@/features/procurement/lib/buyer-model'
import { buyerKind, concentrationLede, concentrationOf, countyName, decemberLede, frameworksCount, procedureLede, steadyLede, yearsLede } from '@/features/procurement/lib/buyer-text'
import { caWindowOf } from '@/features/procurement/lib/contract-award-model'
import { countText, directPurchasesCount, moneyText, percentText } from '@/features/procurement/lib/home-format'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import { periodYear, type PeriodChoice } from '@/features/procurement/lib/profile-period'
import { periodText } from '@/features/procurement/lib/profile-period-text'
import { daSuppliersUnavailableText } from '@/features/procurement/lib/withheld-party'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { PROTOTYPE_MARKER, SamplePicker, useSample } from '../shared/sample-picker'
import { jump } from '../shared/jump'
import { CategoryBand, LargestDirectBand, ReadingBand } from './bands'
import { CompactRank } from './compact-rank'
import { ContractsBand } from './contracts-band'
import { countedDirect, uncountedDirect } from './counted'

/** Institutions of different sizes, each read live (`&c=<key>`). */
const INSTITUTIONS = {
  spital: { cui: '4204003', label: 'Spital mare: Institutul Clinic Fundeni' },
  oras: { cui: '4270740', label: 'Primărie de municipiu: Sibiu' },
  companie: { cui: '16054368', label: 'Companie de stat: CNAIR' },
  minister: { cui: '4265841', label: 'Minister: Justiția' },
} as const

/** Four figures, each leading to the band that explains it. */
function figuresOf(profile: BuyerProfile): readonly HubFact[] {
  const period = periodText(profile.period)
  const facts: HubFact[] = []
  if (profile.direct.value !== null) facts.push({ key: 'direct', ...moneyFact(profile.direct.value), label: t`Achiziții directe`, note: `${directPurchasesCount(profile.direct.count ?? 0)}, ${period}`, link: jump('ani') })
  if (profile.awards.count !== null) {
    const frameworks = profile.frameworks ?? 0
    facts.push({ key: 'awards', value: profile.awards.count, digits: 0, label: t`Contracte atribuite`, note: frameworks > 0 ? t`plus ${frameworksCount(frameworks)}` : period, link: jump('contracte') })
  }
  if (profile.direct.suppliers !== null) facts.push({ key: 'firms', value: profile.direct.suppliers, digits: 0, label: t`Furnizori, achiziții directe`, note: period, link: jump('de-la-cine') })
  const rate = perResident(profile)
  const first = concentrationOf(profile)?.first ?? null
  if (rate !== null) facts.push({ key: 'resident', value: Math.round(rate), digits: 0, unit: 'lei', label: t`Achiziții directe pe locuitor`, note: period, link: jump('despre') })
  else if (first !== null) facts.push({ key: 'top', value: Math.round(first * 100), digits: 0, unit: '%', label: t`La primul furnizor`, note: t`din cele cu furnizor cunoscut`, link: jump('de-la-cine') })
  return facts
}

function TimeBand({ profile, onChoice }: { readonly profile: BuyerProfile; readonly onChoice: (choice: PeriodChoice) => void }) {
  const [mode, setMode] = useState<'ani' | 'luni'>('ani')
  return (
    <Band id="ani" idPrefix="profile" title={<Trans>An de an</Trans>} lede={[yearsLede(profile), decemberLede(profile)].filter(Boolean).join(' ') || null} aside={<TimeToggle value={mode} onChange={setMode} />}>
      <BuyerTimeFigure profile={profile} mode={mode} onChoice={onChoice} />
    </Band>
  )
}

/** From whom: the period's first firms in one line each, beside the ones that sell to it year after year. */
function WhoBand({ profile }: { readonly profile: BuyerProfile }) {
  const cui = profile.identity.cui
  const year = periodYear(profile.period)
  const rows = profile.directSuppliers?.rows.slice(0, 10) ?? []
  const top = Math.max(1, ...rows.map((row) => row.value ?? 0))
  const matrix = profile.supplierYears
  const steady = matrix.length > 0 ? steadyLede(profile, matrix, profile.latest) : null
  return (
    <Band
      id="de-la-cine"
      idPrefix="profile"
      title={<Trans>De la cine cumpără direct</Trans>}
      lede={concentrationLede(profile, concentrationOf(profile))}
      analysis={{ search: institutionLinkOf(cui, { tip: 'directe', period: profile.period, dupa: 'firma' }), hint: t`firmele de la care instituția a cumpărat direct în perioadă, în analiză`, kind: 'band-suppliers' }}
    >
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-5">
          <h3 className={CAPTION_CLASS}>
            <Trans>Primii furnizori, {periodText(profile.period)}</Trans>
          </h3>
          {rows.length === 0 ? (
            <p className={`mt-3 ${EMPTY_CLASS}`}>
              {/* „None" only when none counts: a ranking the API does not give now is said as that. */}
              {profile.direct.count === 0 ? <Trans>Nicio achiziție directă în {periodText(profile.period)}.</Trans> : daSuppliersUnavailableText()}
            </p>
          ) : (
            <CompactRank
              className="mt-3"
              label={t`Primii furnizori ai achizițiilor directe, de la cel mai mare`}
              lines={rows.map((row) => {
                const bucket = { key: row.cui, displayKind: row.displayKind ?? null, displayName: row.displayName ?? null }
                const code = linkedSupplierCode('direct', bucket)
                const name = supplierRowName('direct', bucket)
                return {
                  key: row.cui,
                  name: code ? (
                    <Link to="/procurement/suppliers/$cui" params={{ cui: code }} search={year === null ? {} : { year }} preload={false} className="underline-offset-4 hover:underline">
                      {name}
                    </Link>
                  ) : (
                    name
                  ),
                  note: row.share !== null ? percentText(row.share, row.share < 0.1 ? 1 : 0) : null,
                  figure: row.value === null ? '—' : moneyText(row.value),
                  fraction: row.value === null ? null : row.value / top,
                }
              })}
            />
          )}
        </div>
        {matrix.length > 1 ? (
          <div className="min-w-0 lg:col-span-7">
            <h3 className={CAPTION_CLASS}>
              <Trans>Cei mai mari din {DIRECT_COMPARABLE_FROM} încoace, an de an</Trans>
            </h3>
            {steady ? <p className={`mt-1 ${QUIET_NOTE_CLASS}`}>{steady}</p> : null}
            <PartyYearsMatrix
              className="mt-3"
              rows={matrix}
              year={year}
              kind="supplier"
              nameOf={(code) => sellerName(code, (own) => daSupplierName(profile, own))}
              linked={(code) => profile.daLinked.has(code)}
              caption={t`Achiziții directe de la fiecare firmă, pe ani, lei fără TVA`}
              tips
            />
          </div>
        ) : null}
      </div>
    </Band>
  )
}

function InstitutionContracts({ profile }: { readonly profile: BuyerProfile }) {
  const cui = profile.identity.cui
  const totals = useBuyerContractAwardTotals({ cui, ...caWindowOf(profile.period) })
  return (
    <ContractsBand
      side="institution"
      cui={cui}
      period={profile.period}
      lede={procedureLede(profile)}
      money={totals.isPending ? 'pending' : totals.isError ? 'none' : totals.data.figures}
      procedures={{ rows: profile.procedures, unlisted: profile.proceduresUnlisted }}
      all={institutionLinkOf(cui, { tip: 'contracte', period: profile.period, dupa: 'inregistrari' })}
    />
  )
}

function factsOf(profile: BuyerProfile) {
  const { identity } = profile
  return [
    identity.entityType ? { term: t`Ce este`, value: buyerKind(identity) } : null,
    profile.county ? { term: t`Județ`, value: countyName(profile.county) } : null,
    identity.address ? { term: t`Sediu`, value: identity.address } : null,
    identity.isTownHall && identity.population ? { term: t`Locuitori (${identity.population.year})`, value: countText(identity.population.value) } : null,
  ].filter((fact): fact is NonNullable<typeof fact> => fact !== null)
}

export function InstitutionPage() {
  const key = useSample(INSTITUTIONS)
  return (
    <TooltipProvider delayDuration={0} disableHoverableContent>
      <div className="bg-background" data-dev-marker={PROTOTYPE_MARKER}>
        <SamplePicker title="Instituția" samples={INSTITUTIONS} value={key} />
        <InstitutionBody key={key} cui={INSTITUTIONS[key].cui} />
      </div>
    </TooltipProvider>
  )
}

function InstitutionBody({ cui }: { readonly cui: string }) {
  const { i18n } = useLingui()
  const [choice, setChoice] = useState<PeriodChoice>(2025)
  const query = useProcurementBuyer(cui, choice)
  const records = useProcurementBuyerRecords(cui, choice)
  if (!query.data) return <RuledFrame className="py-14">{query.isError ? <HubLoadError onRetry={() => void query.refetch()} /> : <HubPending rows={10} />}</RuledFrame>
  const profile = countedDirect(query.data)
  const hasDirect = profile.directPublished && (profile.direct.count ?? 0) > 0
  const sections: HomeSection[] = [
    { id: 'ani', label: t`An de an`, icon: ChartColumn },
    { id: 'de-la-cine', label: t`De la cine`, icon: Building2 },
    ...(hasDirect ? [{ id: 'ce', label: t`Ce cumpără`, icon: Package }] : []),
    { id: 'contracte', label: t`Contracte`, icon: FileText },
    ...(hasDirect ? [{ id: 'cele-mai-mari', label: t`Achiziții directe`, icon: ReceiptText }] : []),
    { id: 'despre', label: t`Cum citești`, icon: BookOpen },
  ]
  return (
    <>
      <BuyerHead profile={profile} choice={choice} onChoice={setChoice} />
      <HomeSectionNav title={profile.identity.name} sections={sections} />
      <section className="border-b" aria-label={t`Cifre-cheie`}>
        <RuledFrame>
          <HubFiguresBand facts={figuresOf(profile)} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" />
          {hasDirect ? <OldPortalNote from={profile.period.from} to={profile.period.through ?? String(profile.period.year)} className="pt-2 pb-6" /> : null}
        </RuledFrame>
      </section>
      <TimeBand profile={profile} onChoice={setChoice} />
      <WhoBand profile={profile} />
      {hasDirect ? (
        <CategoryBand side="institution" cui={cui} period={profile.period} analysis={{ search: institutionLinkOf(cui, { tip: 'directe', period: profile.period, dupa: 'categorie' }), hint: t`achizițiile directe ale instituției pe diviziuni CPV, în analiză`, kind: 'band-what' }} />
      ) : null}
      <InstitutionContracts profile={profile} />
      {hasDirect ? (
        <LargestDirectBand
          read={{ data: query.isPlaceholderData ? undefined : records.data?.direct, isError: records.isError, retry: () => void records.refetch() }}
          analysis={{ search: institutionLinkOf(cui, { tip: 'directe', period: profile.period, dupa: 'inregistrari' }), hint: t`toate achizițiile directe ale instituției din perioadă, în analiză`, kind: 'largest-direct-all' }}
        />
      ) : null}
      <ReadingBand facts={factsOf(profile)} uncounted={uncountedDirect(query.data.direct)} through={profile.cutoff.direct} />
    </>
  )
}
