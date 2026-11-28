import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { MonoLabel } from '@/components/landing-skin/mono-label'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import type { ProcurementSupplierGrain } from '@/schemas/procurement-supplier'
import { allCategoriesText } from '../../lib/buyer-text'
import { categoryOfCode } from '../../lib/home-categories'
import { countText, moneyText, monthText } from '../../lib/home-format'
import { supplierCountySearch, supplierRecordsSearch } from '../../lib/home-links'
import { DIRECT_COMPARABLE_FROM, type RecentRecord } from '../../lib/home-model'
import { PROCUREMENT_CONTRACT_AWARD_FIRST_YEAR } from '@/schemas/procurement-contract-award-winner'
import { getUserLocale } from '@/lib/utils'
import { useProcurementSupplierAwardTotals } from '../../hooks/use-procurement-supplier'
import type { CaServedText } from '../../lib/contract-award-model'
import { caTotalText } from '../../lib/contract-award-text'
import { clientName, contractClients, type SupplierView } from '../../lib/supplier-model'
import { clientsLede, contractsClippedText, contractsStateText, howLede, partnersLede, steadyLede, whatLede, whereLede } from '../../lib/supplier-text'
import { HomeBand, ProvisionalMark } from '../home/home-chrome'
import { CategoryRows } from '../home/home-rows'
import { PartyYearsMatrix } from '../profile/party-years-matrix'
import { CountyRows } from '../profile/profile-rows'
import { AwardRecordList, ClientRows, PartnerRows, RecordList } from './supplier-rows'
import { periodText } from '../../lib/profile-period-text'
import { periodYear } from '../../lib/profile-period'
import { takesFilter } from '../../lib/analytics-model'

/**
 * A firm's page's bands, one per question: who buys from it (and what it is
 * to them), what it sells, where its buyers are, how it wins, with whom, the
 * largest records, and the firm last. Each opens with a sentence computed from
 * the read, or none when the data has nothing worth saying.
 */

const HALF = 'lg:col-span-5'
const OTHER_HALF = 'min-w-0 lg:col-span-6 lg:col-start-7'
/** Two columns of rows on a wide screen, the rows kept whole. */
const COLUMNS = 'lg:columns-2 lg:gap-12 [&>li]:break-inside-avoid'
const CATEGORIES_SHOWN = 8
const OUT_LINK = 'inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0'
const EMPTY = 'border-y py-4 text-sm text-muted-foreground'

function grainOf(choice: ProcurementSupplierGrain): 'direct' | 'contract' {
  return choice === 'directe' ? 'direct' : 'contract'
}

function GrainToggle({ value, onChange }: { readonly value: ProcurementSupplierGrain; readonly onChange: (value: ProcurementSupplierGrain) => void }) {
  return (
    <IndicatorToggle
      label={t`Arată`}
      options={[
        { key: 'directe', label: t`Achiziții directe` },
        { key: 'contracte', label: t`Contracte` },
      ]}
      value={value}
      onChange={onChange}
    />
  )
}

// ─────────────────────────────────────────────────────── who buys ──

/**
 * A list with no row: no sale at all, or — with the contract awards not read — no direct purchase, the awards said as
 * they stand; or, for a period with direct purchases, that the list's rows are not named (PROC-001: never absence).
 */
function noRowsText(profile: SupplierView, list: 'clients' | 'counties'): string {
  const period = periodText(profile.period)
  if ((profile.direct.count ?? 0) > 0) {
    return list === 'clients' ? t`Instituțiile care au cumpărat direct în ${period} nu sunt listate.` : t`Județul instituțiilor nu este publicat pentru achizițiile directe din ${period}.`
  }
  // Awards read whose buyer (or its county) the API does not give: never „no sale".
  if (profile.contracts.count > 0) {
    return list === 'clients' ? t`Instituțiile contractelor citite nu sunt publicate.` : t`Județul instituțiilor nu este publicat pentru contractele citite.`
  }
  // Awards unread, or counted only from the floor: never „no sale".
  const awards = contractsStateText(profile) ?? contractsClippedText(profile)
  return awards !== null ? `${t`Nicio achiziție directă în ${period}.`} ${awards}` : t`Nicio vânzare în ${period}.`
}

export function SupplierClientsBand({ profile, index }: { readonly profile: SupplierView; readonly index: string }) {
  const contracts = contractClients(profile)
  const hasDirect = profile.directClients.rows.length > 0
  const hasContracts = contracts.rows.length > 0
  const matrix = profile.clientYears.filter((row) => row.total > 0)
  return (
    <HomeBand id="clienti" labelledBy="supplier-clients-title">
      <HubSectionHead titleId="supplier-clients-title" index={index} title={<Trans>Cine cumpără de la firmă</Trans>} lede={clientsLede(profile)} />
      <div className={hasDirect && hasContracts ? 'mt-8 grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12' : 'mt-8 max-w-3xl'} data-reveal>
        {hasDirect ? (
          <div className="min-w-0">
            <MonoLabel className="block text-muted-foreground">
              <Trans>Achiziții directe, după valoare, {periodText(profile.period)}</Trans>
            </MonoLabel>
            <ClientRows className="mt-3" profile={profile} ranking={profile.directClients} grain="direct" />
          </div>
        ) : null}
        {hasContracts ? (
          <div className="min-w-0">
            <MonoLabel className="block text-muted-foreground">
              {profile.contracts.complete ? (
                <Trans>Contracte câștigate, după număr, {periodText(profile.period)}</Trans>
              ) : (
                <Trans>Cele mai mari {profile.contracts.scanned} contracte câștigate, după număr, {periodText(profile.period)}</Trans>
              )}
            </MonoLabel>
            <ClientRows className="mt-3" profile={profile} ranking={contracts} grain="contract" />
          </div>
        ) : null}
        {!hasDirect && !hasContracts ? <p className={EMPTY}>{noRowsText(profile, 'clients')}</p> : null}
      </div>
      {matrix.length > 1 ? (
        <div className="mt-12" data-reveal>
          <h3 className="text-lg font-semibold tracking-tight text-foreground">
            <Trans>An de an</Trans>
          </h3>
          <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
            {steadyLede(profile, matrix) ?? <Trans>Instituțiile care au cumpărat cel mai mult direct de la firmă din {DIRECT_COMPARABLE_FROM} încoace, pe ani.</Trans>}
          </p>
          <PartyYearsMatrix
            className="mt-4"
            rows={matrix}
            year={periodYear(profile.period)}
            kind="authority"
            nameOf={(cui) => clientName(profile, cui)}
            caption={t`Achiziții directe de la firmă, pe instituții și ani, lei`}
          />
        </div>
      ) : null}
      {profile.weights.size > 0 ? (
        <p className="mt-6 max-w-[70ch] text-xs leading-relaxed text-muted-foreground">
          <Trans>
            „Din achizițiile ei directe”: valoarea achizițiilor directe ale instituției de la firmă, împărțită la valoarea tuturor achizițiilor
            directe ale instituției în același an, calculat de Transparenta.eu.
          </Trans>
        </p>
      ) : null}
    </HomeBand>
  )
}

// ───────────────────────────────────────────────────── what it sells ──

export function SupplierWhatBand({
  profile,
  index,
  choice,
  onChoice,
}: {
  readonly profile: SupplierView
  readonly index: string
  readonly choice: ProcurementSupplierGrain
  readonly onChoice: (choice: ProcurementSupplierGrain) => void
}) {
  const { i18n } = useLingui()
  const [all, setAll] = useState(false)
  const grain = grainOf(choice)
  // The contract awards' own CPV codes, by count: every award's when all were read, else the largest ones'.
  const rows = grain === 'contract' ? profile.categories.contract : profile.categories.direct
  const shown = all ? rows : rows.slice(0, CATEGORIES_SHOWN)
  const lede = whatLede(rows, grain, periodText(profile.period), i18n)
  const both = (profile.direct.count ?? 0) > 0 && profile.contracts.count > 0
  return (
    <HomeBand id="ce" labelledBy="supplier-what-title">
      <HubSectionHead
        titleId="supplier-what-title"
        index={index}
        title={<Trans>Ce vinde</Trans>}
        lede={
          lede && grain === 'contract' ? (
            <>
              {lede} <ProvisionalMark />
            </>
          ) : (
            lede
          )
        }
        aside={both ? <GrainToggle value={choice} onChange={onChoice} /> : null}
      />
      <div className="mt-8" data-reveal>
        {rows.length === 0 ? (
          <p className={EMPTY}>
            {grain === 'direct' ? (
              <Trans>Nicio achiziție directă în {periodText(profile.period)}.</Trans>
            ) : (
              (contractsStateText(profile) ?? contractsClippedText(profile) ?? <Trans>Niciun contract în {periodText(profile.period)}.</Trans>)
            )}
          </p>
        ) : (
          <CategoryRows rows={shown} grain={grain} byCount={grain === 'contract'} total={grain === 'contract' ? profile.contracts.scanned : undefined} className={COLUMNS} />
        )}
        {rows.length > CATEGORIES_SHOWN ? (
          <button
            type="button"
            onClick={() => setAll((value) => !value)}
            aria-expanded={all}
            className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-foreground underline underline-offset-4 sm:min-h-0"
          >
            {all ? <Trans>Arată mai puține</Trans> : allCategoriesText(rows.length)}
          </button>
        ) : null}
        <p className="mt-3 max-w-[70ch] text-xs leading-relaxed text-muted-foreground">
          {grain === 'direct' ? (
            <Trans>Categoriile adună codurile CPV ale achizițiilor; valorile sunt fără TVA.</Trans>
          ) : (
            <>
              {profile.contracts.complete ? (
                <Trans>Categoriile numără contractele după codul lor CPV, și pe cele câștigate în asociere.</Trans>
              ) : (
                <Trans>Categoriile numără cele mai mari {profile.contracts.scanned} contracte ale perioadei după codul lor CPV, și pe cele câștigate în asociere.</Trans>
              )}
            </>
          )}
        </p>
      </div>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────── where they are ──

export function SupplierWhereBand({ profile, index }: { readonly profile: SupplierView; readonly index: string }) {
  const direct = profile.countiesOf === 'direct'
  // A row opens the explorer on what it counts: the firm's direct purchases, or its contracts, from that county.
  // None while the contract tabs cannot take a county (PROC-003): a link without it would answer a wider question.
  const searchOf = direct || takesFilter('contracte', 'loc') ? (code: string) => supplierCountySearch(profile.cui, code, profile.period, direct ? 'direct' : 'contract') : undefined
  return (
    <HomeBand id="unde" labelledBy="supplier-where-title">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className={HALF}>
          <HubSectionHead titleId="supplier-where-title" index={index} title={<Trans>Unde sunt clienții</Trans>} lede={whereLede(profile)} />
        </div>
        <div className={OTHER_HALF} data-reveal>
          <MonoLabel className="block text-muted-foreground">
            {!direct ? (
              profile.contracts.complete ? (
                <Trans>Contractele, după județul instituției, {periodText(profile.period)}</Trans>
              ) : (
                <Trans>Cele mai mari {profile.contracts.scanned} contracte, după județul instituției, {periodText(profile.period)}</Trans>
              )
            ) : profile.countiesRankedBy === 'value' ? (
              <Trans>Banii achizițiilor directe, după județul instituției, {periodText(profile.period)}</Trans>
            ) : (
              <Trans>Achizițiile directe, după județul instituției, {periodText(profile.period)}</Trans>
            )}
          </MonoLabel>
          <CountyRows
            className="mt-3"
            rows={profile.counties}
            rankedBy={profile.countiesRankedBy}
            home={profile.county}
            homeLabel={t`județul firmei`}
            searchOf={searchOf}
            empty={noRowsText(profile, 'counties')}
          />
        </div>
      </div>
    </HomeBand>
  )
}

// ─────────────────────────────────────────────────────── how it wins ──

export function SupplierHowBand({ profile, index }: { readonly profile: SupplierView; readonly index: string }) {
  return (
    <HomeBand id="cum" labelledBy="supplier-how-title">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className={HALF}>
          <HubSectionHead titleId="supplier-how-title" index={index} title={<Trans>Cum câștigă</Trans>} lede={howLede(profile)} />
        </div>
        <div className={OTHER_HALF} data-reveal>
          <dl className="space-y-4 text-sm leading-relaxed">
            <div>
              <dt className="font-semibold text-foreground">
                <Trans>Achiziție directă</Trans>
              </dt>
              <dd className="text-muted-foreground">
                <Trans>Instituția alege firma și cumpără fără licitație. E permisă pentru sume mici, sub pragurile legii.</Trans>
              </dd>
            </div>
            <div>
              <dt className="font-semibold text-foreground">
                <Trans>Contract prin procedură</Trans>
              </dt>
              <dd className="text-muted-foreground">
                <Trans>
                  Instituția anunță ce cumpără și alege dintre ofertele primite. Negocierea fără anunț public e excepția: instituția discută direct cu firmele
                  alese de ea.
                </Trans>
              </dd>
            </div>
          </dl>
          {/* Procurement v3 does not serve an award's procedure yet: no breakdown is guessed. */}
          <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
            <Trans>Procedura prin care a fost atribuit fiecare contract nu este servită încă.</Trans>
          </p>
        </div>
      </div>
    </HomeBand>
  )
}

// ───────────────────────────────────────────────────────── with whom ──

export function SupplierPartnersBand({ profile, index }: { readonly profile: SupplierView; readonly index: string }) {
  const { contracts } = profile
  return (
    <HomeBand id="cu-cine" labelledBy="supplier-partners-title">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className={HALF}>
          <HubSectionHead titleId="supplier-partners-title" index={index} title={<Trans>Cu cine câștigă</Trans>} lede={partnersLede(profile)} />
          <dl className="mt-6 flex flex-wrap gap-x-10 gap-y-4 text-sm" data-reveal>
            <div>
              <dt className="text-muted-foreground">
                <Trans>Contracte în asociere</Trans>
              </dt>
              <dd className="text-2xl font-semibold tabular-nums text-foreground">{countText(contracts.together)}</dd>
            </div>
          </dl>
          <p className="mt-4 max-w-[55ch] text-xs leading-relaxed text-muted-foreground" data-reveal>
            <Trans>
              Într-o asociere, câțiva câștigători semnează împreună un singur contract. SEAP publică valoarea întregului contract, nu partea fiecăruia, așa
              că totalurile în lei ale firmei lasă aceste contracte deoparte.
            </Trans>
          </p>
        </div>
        <div className={OTHER_HALF} data-reveal>
          <MonoLabel className="block text-muted-foreground">
            <Trans>Partenerii de asociere, {periodText(profile.period)}</Trans>
          </MonoLabel>
          <PartnerRows className="mt-3" partners={contracts.partners} period={profile.period} />
        </div>
      </div>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────────── the largest ──

export function SupplierLargestBand({
  profile,
  index,
  direct,
  choice,
  onChoice,
}: {
  readonly profile: SupplierView
  readonly index: string
  readonly direct: { readonly data: readonly RecentRecord[] | undefined; readonly isError: boolean; readonly retry: () => void }
  readonly choice: ProcurementSupplierGrain
  readonly onChoice: (choice: ProcurementSupplierGrain) => void
}) {
  const { i18n } = useLingui()
  const grain = grainOf(choice)
  const both = profile.contracts.count > 0 && (profile.direct.count ?? 0) > 0
  const fallbackTitle = (record: { readonly cpvCode: string | null }) => (record.cpvCode ? i18n._(categoryOfCode(record.cpvCode).label) : null)
  return (
    <HomeBand id="cele-mai-mari" labelledBy="supplier-largest-title">
      <HubSectionHead
        titleId="supplier-largest-title"
        index={index}
        title={<Trans>Cele mai mari din {periodText(profile.period)}</Trans>}
        lede={
          grain === 'contract' ? (
            <Trans>Contractele cu cea mai mare valoare, fiecare cu toți câștigătorii lui, așa cum îi arată sursa.</Trans>
          ) : (
            <Trans>Achizițiile directe cu cea mai mare valoare, fără TVA.</Trans>
          )
        }
        aside={both ? <GrainToggle value={choice} onChange={onChoice} /> : null}
      />
      <div className="mt-8" data-reveal>
        {grain === 'contract' ? (
          <LargestAwards profile={profile} fallbackTitle={fallbackTitle} />
        ) : direct.isError && !direct.data ? (
          <HubLoadError onRetry={direct.retry} />
        ) : direct.data ? (
          direct.data.length > 0 ? (
            <RecordList records={direct.data} cui={profile.cui} fallbackTitle={fallbackTitle} className={COLUMNS} />
          ) : (
            <p className={EMPTY}>
              <Trans>Nicio achiziție directă cu valoare publicată în {periodText(profile.period)}.</Trans>
            </p>
          )
        ) : (
          <HubPending rows={6} />
        )}
        {grain === 'direct' ? (
          <div className="mt-3 flex justify-end">
            <Link to="/procurement/analytics" search={supplierRecordsSearch(profile.cui, profile.period, 'direct')} className={OUT_LINK}>
              <Trans>Toate achizițiile directe din {periodText(profile.period)}</Trans>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : null}
      </div>
    </HomeBand>
  )
}

/**
 * The contract awards' money (the money build's, per value kind) and the
 * largest awards read, with the way to every award of the firm on its
 * contract-award list (PROC-KB0Z step 1).
 */
function LargestAwards({ profile, fallbackTitle }: { readonly profile: SupplierView; readonly fallbackTitle: (record: { readonly cpvCode: string | null }) => string | null }) {
  const unread = contractsStateText(profile)
  const awards = profile.awards
  if (profile.awardsState === 'pending') return <HubPending rows={6} />
  if (unread !== null || !awards) return <p className={EMPTY}>{unread}</p>
  const year = periodYear(profile.period)
  // The list takes a calendar year from the first published one (the API's floor; its route takes none before
  // PROCUREMENT_CONTRACT_AWARD_FIRST_YEAR yet: the CA floor fix); the last twelve months open every year.
  const floorYear = Number(awards.window.floor.slice(0, 4))
  const listYear = profile.period.kind === 'year' && year !== null && year >= floorYear && year >= PROCUREMENT_CONTRACT_AWARD_FIRST_YEAR ? year : undefined
  return (
    <>
      <SupplierAwardTotals cui={profile.cui} window={awards.window} listed={profile.contracts.largest.length > 0 ? 'rows' : profile.contracts.count > 0 ? 'link' : 'none'} />
      {profile.contracts.largest.length > 0 ? (
        <AwardRecordList records={profile.contracts.largest} fallbackTitle={fallbackTitle} className={COLUMNS} />
      ) : (
        <p className={EMPTY}>
          {profile.contracts.count > 0 ? (
            <Trans>Niciun contract cu valoare publicată în {periodText(profile.period)}.</Trans>
          ) : awards.clipped ? (
            <Trans>Niciun contract atribuit publicat în {periodText(profile.period)}.</Trans>
          ) : (
            <Trans>Niciun contract în {periodText(profile.period)}.</Trans>
          )}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p className="max-w-[70ch] text-xs leading-relaxed text-muted-foreground">
          {[
            contractsClippedText(profile),
            profile.contracts.undated > 0 ? t`${countText(profile.contracts.undated)} dintre contractele firmei nu au dată de atribuire și nu apar în nicio perioadă.` : null,
            t`Valoarea e a întregului contract, atribuită, nu plătită; la un acord-cadru, cea maximă.`,
          ]
            .filter(Boolean)
            .join(' ')}
        </p>
        {profile.contracts.count > 0 ? (
          <Link to="/procurement/contract-awards/winners/$cui" params={{ cui: profile.cui }} search={listYear !== undefined ? { year: listYear } : {}} className={OUT_LINK}>
            {listYear !== undefined ? <Trans>Toate contractele din {listYear}</Trans> : <Trans>Toate contractele câștigate</Trans>}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </>
  )
}

/**
 * The firm's contract-award money in the awards' window (owner, 28 November
 * 2026: totals as on the buyer's page): awarded, price changes and framework
 * ceilings, each with the API's own label, side by side and never added up.
 * Withheld for a firm the money build gives no id: said as the totals only —
 * its awards are listed below. A failure leaves the counts and the list.
 */
function SupplierAwardTotals({ cui, window, listed }: { readonly cui: string; readonly window: { readonly from: string; readonly to: string | null }; readonly listed: 'rows' | 'link' | 'none' }) {
  const query = useProcurementSupplierAwardTotals(window.to !== null ? { cui, from: window.from, to: window.to } : null)
  const served = (text: CaServedText) => (getUserLocale() === 'en' ? text.en : text.ro)
  if (window.to === null) return null
  if (query.isPending) return <HubPending rows={1} className="mb-6" />
  if (query.isError || (query.data.kind === 'figures' && query.data.figures.length === 0)) {
    return (
      <p className="mb-6 text-sm text-muted-foreground">
        <Trans>Sumele în lei nu sunt disponibile acum.</Trans>
      </p>
    )
  }
  if (query.data.kind === 'withheld') {
    return (
      <p className="mb-6 border-y py-4 text-sm text-muted-foreground" data-testid="supplier-award-totals-withheld">
        {listed === 'rows' ? (
          <Trans>Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor. Contractele lui sunt listate mai jos.</Trans>
        ) : listed === 'link' ? (
          // No award with a value to list here: the way to them is the full list's link.
          <Trans>Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor. Contractele lui sunt în lista completă, la legătura de mai jos.</Trans>
        ) : (
          <Trans>Totalurile în lei nu sunt publicate deocamdată pentru acest furnizor.</Trans>
        )}
      </p>
    )
  }
  // No record of any kind in the window: the money has nothing to say beside the list.
  if (query.data.figures.every((figure) => figure.recordCount === 0 && figure.sumLei === 0)) return null
  return (
    <div className="mb-6">
      <dl className="grid grid-cols-1 gap-4 border-y py-4 sm:grid-cols-3">
        {query.data.figures.map((figure) => (
          <div key={figure.valueKind}>
            <dt className="text-xs text-muted-foreground">{served(figure.label)}</dt>
            <dd className="mt-1 font-semibold tabular-nums text-foreground">{caTotalText(figure.sumLei, figure.valueKind === 'modification_change')}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 max-w-[70ch] text-xs leading-relaxed text-muted-foreground">
        <Trans>Cele trei valori nu se adună între ele: plafonul unui acord-cadru este o valoare maximă, nu o sumă atribuită.</Trans> {served(query.data.explanation)}
      </p>
    </div>
  )
}

// ──────────────────────────────────────────────────────────── the firm ──

/**
 * The firm's size and its history in SEAP, late; what it is and its status
 * are the head's. Its turnover sits beside its public sales, never divided by
 * them: an award spans years and a framework counts its ceiling. The source,
 * said once for the page.
 */
export function SupplierFirmBand({ profile, index }: { readonly profile: SupplierView; readonly index: string | null }) {
  const cutoff = profile.cutoff.direct
  const source = (
    <p className="max-w-[80ch] text-xs leading-relaxed text-muted-foreground">
      <Trans>
        Sursa: SEAP și e-licitatie.ro; registrul firmelor (ONRC, ANAF). Achizițiile directe sunt fără TVA și se compară între ani din {DIRECT_COMPARABLE_FROM};
        valorile contractelor sunt atribuite, nu plăți.
      </Trans>{' '}
      {cutoff ? <Trans>Datele SEAP merg până în {monthText(cutoff)}.</Trans> : null}
    </p>
  )
  const { company } = profile
  if (!index || !company) {
    return (
      <section className="border-b" aria-label={t`Sursa datelor`}>
        <RuledFrame className="py-8">{source}</RuledFrame>
      </section>
    )
  }
  const { latest } = company
  const facts = [
    profile.firstYear !== null
      ? { term: t`Prima vânzare în SEAP`, value: profile.firstYear === DIRECT_COMPARABLE_FROM ? t`${DIRECT_COMPARABLE_FROM} sau mai devreme` : String(profile.firstYear) }
      : null,
    latest?.turnover != null ? { term: t`Cifra de afaceri, ${latest.fiscalYear}`, value: moneyText(latest.turnover) } : null,
    latest?.employees != null ? { term: t`Angajați, ${latest.fiscalYear}`, value: countText(latest.employees) } : null,
  ].filter((fact): fact is NonNullable<typeof fact> => fact !== null)
  return (
    <HomeBand id="firma" labelledBy="supplier-firm-title">
      <HubSectionHead
        titleId="supplier-firm-title"
        index={index}
        title={<Trans>Firma</Trans>}
        lede={
          latest?.turnover != null ? (
            <Trans>
              Cifra de afaceri e aici doar ca măsură a mărimii firmei. Nu o împărțim la vânzările către stat: un contract se întinde pe mai mulți ani, iar
              valoarea lui nu e o plată.
            </Trans>
          ) : null
        }
        aside={
          <Link to="/companies/$cui" params={{ cui: profile.cui }} className={OUT_LINK}>
            <Trans>Profilul firmei</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        }
      />
      {facts.length > 0 ? (
        <dl className="mt-8 grid grid-cols-1 gap-x-12 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3" data-reveal>
          {facts.map((fact) => (
            <div key={fact.term} className="border-t pt-3">
              <dt className="text-muted-foreground">{fact.term}</dt>
              <dd className="mt-1 text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="mt-8">{source}</div>
    </HomeBand>
  )
}
