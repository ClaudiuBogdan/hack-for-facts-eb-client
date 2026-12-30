import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight, BookOpen, ChartColumn, FileText, Landmark, Package, ReceiptText } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { TooltipProvider } from '@/components/ui/tooltip'
import { supplierAwardsRequestOf } from '@/features/procurement/api/procurement-supplier-awards'
import { HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import { OldPortalNote } from '@/features/procurement/components/profile/old-portal-note'
import { PartyYearsMatrix } from '@/features/procurement/components/profile/party-years-matrix'
import { moneyFact } from '@/features/procurement/components/profile/profile-facts'
import { SupplierHead } from '@/features/procurement/components/supplier/supplier-head'
import { Band, CAPTION_CLASS, EMPTY_CLASS, OUT_LINK_CLASS, QUIET_NOTE_CLASS, ShareStrip } from '@/features/procurement/components/supplier/supplier-parts'
import { SalesFigure, SalesToggle } from '@/features/procurement/components/supplier/supplier-sales'
import { useProcurementSupplier, useProcurementSupplierAwards, useProcurementSupplierAwardTotals, useProcurementSupplierDirect, useProcurementSupplierProcedures } from '@/features/procurement/hooks/use-procurement-supplier'
import { isPersonCode } from '@/features/procurement/lib/buyer-links'
import { countyName } from '@/features/procurement/lib/buyer-text'
import { contractsCount, countText, directPurchasesCount, moneyText, percentText } from '@/features/procurement/lib/home-format'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import { periodYear, type PeriodChoice } from '@/features/procurement/lib/profile-period'
import { periodText } from '@/features/procurement/lib/profile-period-text'
import { analyticsLinkOf, linkCodeOf } from '@/features/procurement/lib/supplier-links'
import { clientName, supplierView, type SupplierView } from '@/features/procurement/lib/supplier-model'
import { clientsLede, firstSaleText, partnersLede, steadyLede } from '@/features/procurement/lib/supplier-text'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { PROTOTYPE_MARKER, SamplePicker, useSample } from '../shared/sample-picker'
import { jump } from '../shared/jump'
import { CategoryBand, LargestDirectBand, ReadingBand } from './bands'
import { CompactRank } from './compact-rank'
import { ContractsBand } from './contracts-band'
import { countedDirect, uncountedDirect } from './counted'

/** Firms that sell in different ways, each read live (`&c=<key>`). */
const FIRMS = {
  constructor: { cui: '16601724', label: 'Constructor: Porr Construct' },
  telecom: { cui: '8971726', label: 'Telecomunicații: Vodafone România' },
  distribuitor: { cui: '22609455', label: 'Distribuitor medical: Prime Healthcare' },
} as const

function figuresOf(view: SupplierView): readonly HubFact[] {
  const period = periodText(view.period)
  const facts: HubFact[] = []
  if (view.direct.value !== null) facts.push({ key: 'direct', ...moneyFact(view.direct.value), label: t`Vânzări directe`, note: `${directPurchasesCount(view.direct.count ?? 0)}, ${period}`, link: jump('vanzari') })
  if (!view.contractsUnavailable) facts.push({ key: 'awards', value: view.contracts.count, digits: 0, label: t`Contracte și acorduri-cadru`, note: view.contracts.complete && view.contracts.together > 0 ? t`din care ${countText(view.contracts.together)} în asociere` : period, link: jump('contracte') })
  if (view.direct.clients && !view.direct.clientsAtLeast) facts.push({ key: 'clients', value: view.direct.clients, digits: 0, label: t`Instituții cliente`, note: t`achiziții directe, ${period}`, link: jump('clienti') })
  const top = view.directClients.rows[0]
  if (view.directClients.rankedBy === 'value' && top?.share != null && view.directClients.rows.length > 1) facts.push({ key: 'top', value: Math.round(top.share * 100), digits: 0, unit: '%', label: t`De la primul client`, note: clientName(view, top.cui), link: jump('clienti') })
  return facts
}

function SalesBand({ view, onChoice }: { readonly view: SupplierView; readonly onChoice: (choice: PeriodChoice) => void }) {
  const [mode, setMode] = useState<'ani' | 'luni'>('ani')
  return (
    <Band id="vanzari" idPrefix="profile" title={<Trans>An de an</Trans>} aside={<SalesToggle value={mode} onChange={setMode} />}>
      <SalesFigure view={view} mode={mode} onChoice={onChoice} />
    </Band>
  )
}

const COUNTIES_SHOWN = 6

/** An institution by its name, a link to its page; one the site has no name for by its code, unlinked; a person's code never printed. */
function ClientName({ view, cui, year }: { readonly view: SupplierView; readonly cui: string; readonly year: number | null }) {
  if (isPersonCode(cui)) return t`Cumpărător nepublicat`
  if (!view.names.has(cui)) return clientName(view, cui)
  return (
    <Link to="/procurement/institutions/$cui" params={{ cui }} search={year === null ? {} : { year }} preload={false} className="underline-offset-4 hover:underline">
      {clientName(view, cui)}
    </Link>
  )
}

/** Who buys: the period's first institutions in one line each, the ones that come back, and the counties they are in. */
function ClientsBand({ view }: { readonly view: SupplierView }) {
  const year = periodYear(view.period)
  const rows = view.directClients.rows.slice(0, 10)
  const byValue = view.directClients.rankedBy === 'value'
  const measure = (row: (typeof rows)[number]) => (byValue ? row.value : row.count)
  const top = Math.max(1, ...rows.map((row) => measure(row) ?? 0))
  const matrix = view.clientYears.filter((row) => row.total > 0)
  const steady = steadyLede(view, matrix)
  const counties = view.countiesOf === 'direct' ? view.counties.filter((row) => (row.share ?? 0) > 0).slice(0, COUNTIES_SHOWN) : []
  const rest = Math.max(0, 1 - counties.reduce((sum, row) => sum + (row.share ?? 0), 0))
  return (
    <Band
      id="clienti"
      idPrefix="profile"
      title={<Trans>Cine cumpără direct de la firmă</Trans>}
      lede={clientsLede(view)}
      analysis={{ search: analyticsLinkOf({ tip: 'directe', furnizor: linkCodeOf(view), period: view.period, dupa: 'institutie' }), hint: t`instituțiile care au cumpărat direct de la firmă în perioadă, în analiză`, kind: 'band-clients' }}
    >
      <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-5">
          <h3 className={CAPTION_CLASS}>
            <Trans>Primii clienți, {periodText(view.period)}</Trans>
          </h3>
          {rows.length === 0 ? (
            <p className={`mt-3 ${EMPTY_CLASS}`}>{view.direct.count === 0 ? t`Nicio achiziție directă de la firmă în ${periodText(view.period)}.` : t`Instituțiile care au cumpărat direct nu pot fi citite acum.`}</p>
          ) : (
            <CompactRank
              className="mt-3"
              label={t`Instituțiile care au cumpărat direct, de la cea mai mare`}
              lines={rows.map((row) => ({
                key: row.cui,
                name: <ClientName view={view} cui={row.cui} year={year} />,
                note: row.share !== null ? percentText(row.share, row.share < 0.1 ? 1 : 0) : null,
                figure: byValue ? (row.value === null ? '—' : moneyText(row.value)) : countText(row.count),
                fraction: measure(row) === null ? null : measure(row)! / top,
              }))}
            />
          )}
        </div>
        {matrix.length > 1 ? (
          <div className="min-w-0 lg:col-span-7">
            <h3 className={CAPTION_CLASS}>
              <Trans>Cei mai mari din {DIRECT_COMPARABLE_FROM} încoace, an de an</Trans>
            </h3>
            {steady ? <p className={`mt-1 ${QUIET_NOTE_CLASS}`}>{steady}</p> : null}
            <PartyYearsMatrix className="mt-3" rows={matrix} year={year} kind="authority" nameOf={(cui) => clientName(view, cui)} caption={t`Achiziții directe de la firmă, lei fără TVA`} tips />
          </div>
        ) : null}
      </div>
      {counties.length > 1 && view.countiesRankedBy === 'value' ? (
        <div className="mt-12">
          <h3 className={CAPTION_CLASS}>
            <Trans>Din ce județe vin banii</Trans>
          </h3>
          <ShareStrip
            className="mt-3"
            label={t`Achizițiile directe, după județul instituției`}
            segments={[
              ...counties.map((row) => ({ key: row.code, label: countyName(row.code), fraction: row.share ?? 0, figure: percentText(row.share ?? 0, 0) })),
              ...(rest >= 0.005 ? [{ key: 'rest', label: t`Restul`, fraction: rest, figure: percentText(rest, 0), rest: true }] : []),
            ]}
          />
        </div>
      ) : null}
    </Band>
  )
}

const PARTNERS_SHOWN = 6

/** With whom it wins, in one line: the partners' names with how many contracts they share. */
function Partners({ view }: { readonly view: SupplierView }) {
  if (view.contracts.together === 0) return null
  const year = periodYear(view.period)
  return (
    <div>
      <h3 className={CAPTION_CLASS}>
        <Trans>Cu cine câștigă în asociere</Trans>
      </h3>
      <p className="mt-1 max-w-[75ch] text-sm leading-relaxed text-muted-foreground">{partnersLede(view)}</p>
      <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-sm">
        {view.contracts.partners.slice(0, PARTNERS_SHOWN).map((partner) => (
          <li key={partner.key}>
            {partner.link?.to === 'supplier' ? (
              <Link to="/procurement/suppliers/$cui" params={{ cui: partner.link.code }} search={year === null ? {} : { year }} className="font-medium underline decoration-border underline-offset-4 hover:decoration-foreground">
                {partner.label}
              </Link>
            ) : (
              <span className="font-medium">{partner.label}</span>
            )}{' '}
            <span className="text-xs text-muted-foreground">{contractsCount(partner.contracts)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FirmContracts({ view }: { readonly view: SupplierView }) {
  const window = view.awards?.window
  const totals = useProcurementSupplierAwardTotals(window && window.to !== null ? { cui: view.cui, from: window.from, to: window.to } : null)
  const mix = useProcurementSupplierProcedures(view.withheld || !view.awards ? null : { cui: view.cui, period: view.period })
  // A code whose awards are not listed has no contracts band here: the page itself says the awards' state in its own tested words.
  if (view.awardsState !== 'ready' || !view.awards) return null
  return (
    <ContractsBand
      side="firm"
      cui={view.cui}
      period={view.period}
      money={totals.isPending ? 'pending' : totals.isError || totals.data.kind === 'withheld' ? 'none' : totals.data.figures}
      procedures={mix.data?.served ? mix.data : null}
      all={analyticsLinkOf({ tip: 'contracte', furnizor: linkCodeOf(view), period: view.period, dupa: 'inregistrari' })}
    >
      <Partners view={view} />
    </ContractsBand>
  )
}

function factsOf(view: SupplierView) {
  const latest = view.company?.latest ?? null
  return [
    view.firstYear !== null ? { term: t`Prima vânzare în SEAP`, value: firstSaleText(view.firstYear, view.contractYearsCovered) } : null,
    latest?.turnover != null ? { term: t`Cifra de afaceri, ${latest.fiscalYear}`, value: moneyText(latest.turnover) } : null,
    latest?.employees != null ? { term: t`Angajați, ${latest.fiscalYear}`, value: countText(latest.employees) } : null,
    view.company
      ? {
          term: t`Firma`,
          value: (
            <Link to="/companies/$cui" params={{ cui: view.cui }} className={OUT_LINK_CLASS}>
              <Trans>Profilul firmei</Trans>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          ),
        }
      : null,
  ].filter((fact): fact is NonNullable<typeof fact> => fact !== null)
}

export function FirmPage() {
  const key = useSample(FIRMS)
  return (
    <TooltipProvider delayDuration={0} disableHoverableContent>
      <div className="bg-background" data-dev-marker={PROTOTYPE_MARKER}>
        <SamplePicker title="Firma" samples={FIRMS} value={key} />
        <FirmBody key={key} cui={FIRMS[key].cui} />
      </div>
    </TooltipProvider>
  )
}

/** The page's reads without its registry pin (`CompanyRegistryScopeProvider`): the page itself keeps it. */
function FirmBody({ cui }: { readonly cui: string }) {
  const { i18n } = useLingui()
  const [choice, setChoice] = useState<PeriodChoice>(2025)
  const query = useProcurementSupplier(cui, choice)
  const direct = useProcurementSupplierDirect(cui, choice)
  const awards = useProcurementSupplierAwards(query.data && !query.isPlaceholderData ? supplierAwardsRequestOf(query.data) : null)
  if (!query.data) return <RuledFrame className="py-14">{query.isError ? <HubLoadError onRetry={() => void query.refetch()} /> : <HubPending rows={10} />}</RuledFrame>
  const view = supplierView(countedDirect(query.data), awards.isError ? { status: 'failed' } : awards.data === undefined ? { status: 'pending' } : awards.data.kind === 'missing' ? { status: 'missing' } : { status: 'ready', awards: awards.data.awards })
  const hasDirect = (view.direct.count ?? 0) > 0
  const furnizor = linkCodeOf(view)
  const sections: HomeSection[] = [
    { id: 'vanzari', label: t`An de an`, icon: ChartColumn },
    { id: 'clienti', label: t`Cine cumpără`, icon: Landmark },
    ...(hasDirect ? [{ id: 'ce', label: t`Ce vinde`, icon: Package }] : []),
    ...(view.awardsState === 'ready' ? [{ id: 'contracte', label: t`Contracte`, icon: FileText }] : []),
    ...(hasDirect ? [{ id: 'cele-mai-mari', label: t`Vânzări directe`, icon: ReceiptText }] : []),
    { id: 'despre', label: t`Cum citești`, icon: BookOpen },
  ]
  return (
    <>
      <SupplierHead profile={view} choice={choice} onChoice={setChoice} />
      <HomeSectionNav title={view.name} sections={sections} />
      <section className="border-b" aria-label={t`Cifre-cheie`}>
        <RuledFrame>
          <HubFiguresBand facts={figuresOf(view)} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" />
          {hasDirect ? <OldPortalNote from={view.period.from} to={view.period.through ?? String(view.period.year)} className="pt-2 pb-6" /> : null}
        </RuledFrame>
      </section>
      <SalesBand view={view} onChoice={setChoice} />
      <ClientsBand view={view} />
      {hasDirect ? <CategoryBand side="firm" cui={cui} period={view.period} analysis={{ search: analyticsLinkOf({ tip: 'directe', furnizor, period: view.period, dupa: 'categorie' }), hint: t`achizițiile directe de la firmă pe diviziuni CPV, în analiză`, kind: 'band-what' }} /> : null}
      <FirmContracts view={view} />
      {hasDirect ? (
        <LargestDirectBand
          firmCui={cui}
          read={{ data: query.isPlaceholderData ? undefined : direct.data, isError: direct.isError, retry: () => void direct.refetch() }}
          analysis={{ search: analyticsLinkOf({ tip: 'directe', furnizor, period: view.period, dupa: 'inregistrari' }), hint: t`toate achizițiile directe de la firmă din perioadă, în analiză`, kind: 'largest-direct' }}
        />
      ) : null}
      <ReadingBand facts={factsOf(view)} uncounted={uncountedDirect(query.data.direct)} through={view.cutoff.direct} />
    </>
  )
}
