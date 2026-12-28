import { useState, type ComponentProps } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowUpRight } from 'lucide-react'
import { IndicatorToggle } from '@/components/landing-skin/indicator-toggle'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import type { ProcurementBuyerGrain } from '@/schemas/procurement-buyer'
import { institutionLinkOf, sellerName } from '../../lib/buyer-links'
import { daSupplierName, perResident, type BuyerProfile, type BuyerRecords } from '../../lib/buyer-model'
import { allCategoriesText, balanceLede, buyerKind, concentrationLede, concentrationOf, countyName, directFromText, procedureLede, steadyLede } from '../../lib/buyer-text'
import { OTHER_CATEGORY, UNKNOWN_CATEGORY, categoryOfCode, type CategoryFigure } from '../../lib/home-categories'
import { contractsCount, countText, directPurchasesCount, moneyText, monthText, suppliersCount } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { OldPortalNote } from '../profile/old-portal-note'
import { periodYear } from '../../lib/profile-period'
import { cutoffRuleText, periodText } from '../../lib/profile-period-text'
import { exactPrefixOf } from '../../lib/supplier-links'
import { daSuppliersUnavailableText } from '../../lib/withheld-party'
import { RecordRows } from '../home/home-rows'
import { PartyYearsMatrix } from '../profile/party-years-matrix'
import { ProcedureRows } from '../profile/profile-rows'
import { CountByYear } from '../profile/profile-time-charts'
import { countYearsOf } from '../../lib/profile-model'
import { ShowMoreButton } from '../profile/show-more'
import {
  AnalyticsLink,
  Band,
  CAPTION_CLASS,
  CONTRACT_FILL,
  DIRECT_FILL,
  EMPTY_CLASS,
  FillRows,
  OUT_LINK_CLASS,
  QUIET_LINK_CLASS,
  QUIET_NOTE_CLASS,
  ShareStrip,
  Stat,
} from '../supplier/supplier-parts'
import { SupplierRankRows } from './buyer-rows'

/**
 * The institution page's bands after the years, the supplier page's with the
 * roles swapped: from whom it buys (how the money splits between the first
 * five suppliers and the rest, the two rankings, the firms per year, the
 * largest ones year by year), how it buys (the two routes side by side, the
 * awards by procedure), what it buys, its largest direct purchases, and the
 * institution last. Each keeps its caveats behind the one marker in its
 * title; every link into the analysis carries the institution.
 *
 * Every supplier is named by the API's own bucket (`supplierBucketName`,
 * `daSupplierName`): a reserved group by what it holds, and never linked.
 * No firm's county is shown or linked (owner, 18 November and 1 December 2026).
 */

/** Two columns of rows on a wide screen, the rows kept whole. */
const COLUMNS = 'lg:columns-2 lg:gap-12 [&>li]:break-inside-avoid'
const CATEGORIES_SHOWN = 8

export interface ReadState<T> {
  readonly data: T | undefined
  readonly isError: boolean
  readonly retry: () => void
}

/** The page's band: the supplier page's, with the title ids its own. */
export function InstitutionBand(props: Omit<ComponentProps<typeof Band>, 'idPrefix'>) {
  return <Band idPrefix="institution" {...props} />
}

/** Contract figures the API does not compute now: said as that, never „none". */
function contractsUnreadText(): string {
  return t`Cifrele contractelor nu sunt calculate încă; contractele atribuite sunt listate mai jos.`
}

// ─────────────────────────────────────────────────────── from whom ──

export function WhoBand({ profile }: { readonly profile: BuyerProfile }) {
  const language = useLinkLanguage()
  const cui = profile.identity.cui
  const period = periodText(profile.period)
  const concentration = concentrationOf(profile)
  const matrix = profile.supplierYears
  // The series names only the years with a purchase: a year between them had none, and is drawn as none.
  const firms = countYearsOf(profile.firmsByYear, profile.partYear ?? profile.latest)
  const steady = matrix.length > 0 ? steadyLede(profile, matrix, profile.latest) : null
  const awardRest = profile.awardSuppliers.rest
  const { partYear } = profile
  const through = profile.cutoff.direct
  return (
    <InstitutionBand
      id="de-la-cine"
      title={<Trans>De la cine cumpără</Trans>}
      lede={concentrationLede(profile, concentration)}
      analysis={
        profile.directPublished && (profile.direct.count ?? 0) > 0
          ? { search: institutionLinkOf(cui, { tip: 'directe', period: profile.period, dupa: 'firma' }), hint: t`firmele de la care instituția a cumpărat direct în perioadă, în analiză`, kind: 'band-suppliers' }
          : (profile.awards.count ?? 0) > 0
            ? { search: institutionLinkOf(cui, { tip: 'contracte', period: profile.period, dupa: 'firma' }), hint: t`firmele care au câștigat contractele instituției în perioadă, în analiză`, kind: 'band-suppliers' }
            : undefined
      }
      note={
        <>
          <p>
            <Trans>Părțile sunt din valoarea achizițiilor directe, fără TVA, atribuită firmelor, nu plătită. Contractele sunt numărate, nu adunate în lei.</Trans>
          </p>
          <p>
            <Trans>
              Furnizorii apar așa cum îi publică sursa: persoanele fizice sunt un singur grup, fără nume. O firmă înregistrată cu două coduri fiscale apare de două ori, așa că partea celor
              mai mari poate fi mai mare decât arată lista.
            </Trans>
          </p>
          <p>
            <Trans>SEAP numără un contract câștigat de o asociere de firme o dată pentru fiecare firmă.</Trans>
          </p>
        </>
      }
    >
      {concentration ? (
        <div className="mb-10 max-w-4xl">
          <span className={CAPTION_CLASS}>
            <Trans>Cum se împart banii achizițiilor directe între firme, {period}</Trans>
          </span>
          <ShareStrip className="mt-3" segments={concentration.segments} label={t`Împărțirea valorii achizițiilor directe între firme`} track />
        </div>
      ) : null}
      {/* A year before 2018 has contract awards only: their ranking alone, and one line saying why. */}
      {!profile.directPublished ? <p className={cn('mb-6', QUIET_NOTE_CLASS)}>{directFromText()}</p> : null}
      <div className={profile.directPublished ? 'grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12' : 'max-w-3xl'}>
        {profile.directPublished ? (
          <div className="min-w-0">
            <span className={CAPTION_CLASS}>
              <Trans>Achiziții directe, după valoare</Trans>
            </span>
            {!profile.directSuppliers ? (
              // The API serves no supplier figures now (D6 enforced, the release off): said, never an empty list.
              <p className={cn('mt-3', EMPTY_CLASS)}>{daSuppliersUnavailableText()}</p>
            ) : profile.directSuppliers.rows.length === 0 ? (
              <p className={cn('mt-3', EMPTY_CLASS)}>
                <Trans>Nicio achiziție directă în {period}.</Trans>
              </p>
            ) : (
              <SupplierRankRows className="mt-3" profile={profile} ranking={profile.directSuppliers} grain="direct" language={language} />
            )}
          </div>
        ) : null}
        <div className="min-w-0">
          <span className={CAPTION_CLASS}>
            <Trans>Contracte atribuite, după număr</Trans>
          </span>
          {profile.awardSuppliers.rows.length > 0 ? (
            <>
              <SupplierRankRows className="mt-3" profile={profile} ranking={profile.awardSuppliers} grain="contract" language={language} />
              {/* The firms past the listed ones, together: the list's shares add up with them. */}
              {awardRest ? <p className={cn('mt-2', QUIET_NOTE_CLASS)}>{t`Alte firme, împreună: ${contractsCount(awardRest.count)}.`}</p> : null}
            </>
          ) : profile.awards.count === 0 ? (
            <p className={cn('mt-3', EMPTY_CLASS)}>
              <Trans>Niciun contract atribuit în {period}.</Trans>
            </p>
          ) : profile.awards.count === null ? (
            <p className={cn('mt-3', EMPTY_CLASS)}>{contractsUnreadText()}</p>
          ) : (
            // Awards counted, their suppliers not ranked (the API abstains): never said as none.
            <p className={cn('mt-3', EMPTY_CLASS)}>
              <Trans>Firmele care au câștigat contractele atribuite nu sunt disponibile încă.</Trans>
            </p>
          )}
        </div>
      </div>
      {matrix.length > 1 || firms.length > 1 ? (
        <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
          {firms.length > 1 ? (
            <div className="min-w-0 lg:col-span-4">
              <CountByYear
                points={firms}
                partYear={partYear}
                partLabel={partYear === null ? '' : through ? t`${partYear}: an incomplet, până în ${monthText(through)}` : t`${partYear}: an incomplet`}
                picked={periodYear(profile.period)}
                caption={<Trans>Furnizori de la care a cumpărat direct, pe an</Trans>}
                label={t`Furnizori pe an, achiziții directe`}
                countOf={suppliersCount}
              />
            </div>
          ) : null}
          {matrix.length > 1 ? (
            <div className={cn('min-w-0', firms.length > 1 ? 'lg:col-span-8' : 'lg:col-span-12')}>
              <span className={CAPTION_CLASS}>
                <Trans>Firmele care i-au vândut cel mai mult direct din {DIRECT_COMPARABLE_FROM} încoace, an de an</Trans>
              </span>
              {steady ? <p className={cn('mt-1', QUIET_NOTE_CLASS)}>{steady}</p> : null}
              <PartyYearsMatrix
                className="mt-3"
                rows={matrix}
                year={periodYear(profile.period)}
                kind="supplier"
                nameOf={(code) => sellerName(code, (cui) => daSupplierName(profile, cui))}
                linked={(code) => profile.daLinked.has(code)}
                language={language}
                caption={t`Achiziții directe de la fiecare firmă, pe ani, lei fără TVA`}
                tips
              />
            </div>
          ) : null}
        </div>
      ) : null}
      {profile.namesUnread ? (
        <p className={cn('mt-6', QUIET_NOTE_CLASS)}>
          <Trans>Numele firmelor și anii lor nu s-au putut citi acum: firmele apar cu codul fiscal.</Trans>
        </p>
      ) : null}
    </InstitutionBand>
  )
}

// ───────────────────────────────────────────────────────── how it buys ──

/** The contracts' money with how many of them it covers, as the page says it: provisional, and never read as the sum of all. */
function awardsMoneyNote(profile: BuyerProfile): string | null {
  const { count, valued, value } = profile.awards
  if (value === null || value <= 0 || !valued) return null
  return valued < (count ?? 0) ? t`${moneyText(value)} la ${contractsCount(valued)}, provizoriu` : t`${moneyText(value)}, provizoriu`
}

export function HowBand({ profile }: { readonly profile: BuyerProfile }) {
  const cui = profile.identity.cui
  const period = periodText(profile.period)
  const hasDirect = (profile.direct.count ?? 0) > 0
  const awards = profile.awards.count
  const frameworks = profile.frameworks ?? 0
  const lede = [balanceLede(profile), procedureLede(profile)].filter(Boolean).join(' ')
  return (
    <InstitutionBand
      id="cum"
      title={<Trans>Cum cumpără</Trans>}
      lede={lede || null}
      note={
        <>
          <p>
            <Trans>Achiziție directă: instituția alege firma și cumpără fără licitație, pentru sume sub pragurile legii. Valorile sunt fără TVA.</Trans>
          </p>
          <p>
            <Trans>
              Contract prin procedură: instituția anunță ce cumpără și alege dintre oferte. Negocierea fără anunț prealabil e excepția. Cele două numere nu se adună: o achiziție directă și un
              contract nu sunt același lucru.
            </Trans>
          </p>
          <p>
            <Trans>Valoarea contractelor e atribuită, nu plătită, și e provizorie; acordurile-cadru sunt numărate separat.</Trans>
          </p>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:col-span-5 lg:grid-cols-1">
          <Stat
            ink={DIRECT_FILL}
            value={!profile.directPublished || profile.direct.count === null ? '—' : countText(profile.direct.count)}
            label={<Trans>achiziții directe, {period}</Trans>}
            notes={[
              !profile.directPublished ? directFromText() : null,
              hasDirect && profile.direct.value !== null ? t`${moneyText(profile.direct.value)}, fără TVA` : null,
              profile.directPublished ? t`fără licitație` : null,
              // The mean over the purchases with a published value: how large a routine purchase is.
              hasDirect && profile.direct.value !== null && (profile.direct.valued ?? 0) > 0 ? t`în medie ${moneyText(profile.direct.value / (profile.direct.valued ?? 1))} pe achiziție` : null,
              hasDirect ? (
                <AnalyticsLink
                  key="link"
                  search={institutionLinkOf(cui, { tip: 'directe', period: profile.period, dupa: 'inregistrari' })}
                  hint={t`achizițiile directe ale instituției din perioadă, în analiză`}
                  kind="how-direct"
                  className={QUIET_LINK_CLASS}
                >
                  <Trans>Vezi achizițiile directe</Trans>
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                </AnalyticsLink>
              ) : null,
              hasDirect ? <OldPortalNote key="old-portal" from={profile.period.from} to={profile.period.through ?? String(profile.period.year)} /> : null,
            ]}
          />
          <Stat
            ink={CONTRACT_FILL}
            value={awards === null ? '—' : countText(awards)}
            label={<Trans>contracte atribuite prin procedură, {period}</Trans>}
            notes={[
              awards === null ? contractsUnreadText() : null,
              awardsMoneyNote(profile),
              frameworks > 0 ? (frameworks === 1 ? t`și un acord-cadru semnat` : t`și ${countText(frameworks)} acorduri-cadru semnate`) : null,
              (awards ?? 0) > 0 ? (
                <AnalyticsLink
                  key="link"
                  search={institutionLinkOf(cui, { tip: 'contracte', period: profile.period, dupa: 'inregistrari' })}
                  hint={t`contractele atribuite de instituție în perioadă, în analiză`}
                  kind="how-contracts"
                  className={QUIET_LINK_CLASS}
                >
                  <Trans>Vezi contractele</Trans>
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                </AnalyticsLink>
              ) : null,
            ]}
          />
        </div>
        <div className="min-w-0 lg:col-span-6 lg:col-start-7">
          <h3 className={CAPTION_CLASS}>
            <Trans>Contracte atribuite, după procedură</Trans>
          </h3>
          {awards === null && profile.procedures.length === 0 ? (
            <p className={cn('mt-3', EMPTY_CLASS)}>{contractsUnreadText()}</p>
          ) : (
            // Not links: the contracts' analysis refuses the procedure filter (PROC-003).
            <ProcedureRows className="mt-3" procedures={profile.procedures} unlisted={profile.proceduresUnlisted} empty={t`Niciun contract atribuit în ${period}.`} />
          )}
        </div>
      </div>
    </InstitutionBand>
  )
}

// ──────────────────────────────────────────────────────── what it buys ──

function GrainToggle({ value, onChange }: { readonly value: ProcurementBuyerGrain; readonly onChange: (value: ProcurementBuyerGrain) => void }) {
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

export function WhatBand({
  profile,
  direct,
  choice,
  both,
  onChoice,
}: {
  readonly profile: BuyerProfile
  readonly direct: ReadState<readonly CategoryFigure[]>
  readonly choice: ProcurementBuyerGrain
  /** Both populations have records in the period: the toggle is offered. */
  readonly both: boolean
  readonly onChoice: (choice: ProcurementBuyerGrain) => void
}) {
  const { i18n } = useLingui()
  const [all, setAll] = useState(false)
  const cui = profile.identity.cui
  const grain = choice === 'directe' ? 'direct' : 'contract'
  const period = periodText(profile.period)
  // A failed read wins over rows kept from before it: a refresh that failed never shows an older answer, nor „none".
  const rows: readonly CategoryFigure[] | undefined = grain === 'contract' ? profile.categories.contract : direct.isError ? undefined : direct.data
  const tip = grain === 'contract' ? 'contracte' : 'directe'
  // Direct purchases by their money (the clean one); contract awards by their number (owner): their money is provisional.
  // No share is said: a reader's category gathers CPV codes across levels, so no bucket the API serves is one category,
  // and a share would be the page's own sum (root: no shares the API does not serve).
  // The awards' rows in the order of what they show (their number); „Altele" and no CPV stay last, as the rows are served.
  const named = (row: CategoryFigure) => row.category.key !== OTHER_CATEGORY.key && row.category.key !== UNKNOWN_CATEGORY.key
  const byCount = (list: readonly CategoryFigure[]) => [...list.filter(named).sort((a, b) => b.count - a.count), ...list.filter((row) => !named(row))]
  const sorted = rows ? (grain === 'contract' ? byCount(rows) : rows) : []
  const ordered = all ? sorted : sorted.slice(0, CATEGORIES_SHOWN)
  const topRow = Math.max(1, ...(rows ?? []).map((row) => (grain === 'contract' ? row.count : (row.value ?? 0))))
  return (
    <InstitutionBand
      id="ce"
      title={<Trans>Ce cumpără</Trans>}
      aside={both ? <GrainToggle value={choice} onChange={onChoice} /> : null}
      analysis={
        rows && rows.length > 0
          ? {
              search: institutionLinkOf(cui, { tip, period: profile.period, dupa: 'categorie' }),
              hint: grain === 'contract' ? t`contractele instituției pe diviziuni CPV, în analiză` : t`achizițiile directe ale instituției pe diviziuni CPV, în analiză`,
              kind: 'band-what',
            }
          : undefined
      }
      note={
        grain === 'direct' ? (
          <p>
            <Trans>Categoriile adună codurile CPV ale achizițiilor directe; valorile sunt fără TVA.</Trans>
          </p>
        ) : (
          <p>
            <Trans>Categoriile numără contractele atribuite după codul lor CPV. Valorile contractelor sunt provizorii și nu se adună aici.</Trans>
          </p>
        )
      }
    >
      {grain === 'direct' && !profile.directPublished ? (
        <p className={EMPTY_CLASS}>{directFromText()}</p>
      ) : !rows ? (
        direct.isError ? (
          <HubLoadError onRetry={direct.retry} />
        ) : (
          <HubPending rows={4} />
        )
      ) : rows.length === 0 && grain === 'contract' && profile.awards.count === null ? (
        <p className={EMPTY_CLASS}>{contractsUnreadText()}</p>
      ) : rows.length === 0 && grain === 'direct' && (profile.direct.count ?? 0) > 0 ? (
        // Purchases there are (the profile counts them): an empty breakdown is one not read, never „none".
        <p className={EMPTY_CLASS}>{t`Categoriile achizițiilor nu s-au putut citi acum.`}</p>
      ) : rows.length === 0 ? (
        <p className={EMPTY_CLASS}>{grain === 'direct' ? <Trans>Nicio achiziție directă în {period}.</Trans> : <Trans>Niciun contract atribuit în {period}.</Trans>}</p>
      ) : (
        <>
          <FillRows
            className={COLUMNS}
            label={t`Categoriile, de la cea mai mare`}
            rows={ordered.map((row) => {
              const counted = grain === 'contract' ? contractsCount(row.count) : directPurchasesCount(row.count)
              // Only a category that is one CPV code can be asked of the analysis; the others stay without a link.
              const prefix = exactPrefixOf(row.category)
              const own = prefix ? institutionLinkOf(cui, { tip, cpv: prefix, period: profile.period, dupa: 'inregistrari' }) : null
              const firms = prefix ? institutionLinkOf(cui, { tip, cpv: prefix, period: profile.period, dupa: 'firma' }) : null
              return {
                key: row.category.key,
                label: i18n._(row.category.label),
                fraction: grain === 'contract' ? row.count / topRow : row.value === null ? null : row.value / topRow,
                // No published money is unknown, never 0 lei.
                figure: grain === 'contract' ? counted : row.value !== null ? moneyText(row.value) : '—',
                meta: (
                  <>
                    {grain === 'contract' ? null : counted}
                    {own || firms ? (
                      <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                        {own ? (
                          <AnalyticsLink search={own} hint={t`ce a cumpărat instituția în această categorie, în analiză`} kind="category-own" className={QUIET_LINK_CLASS}>
                            <Trans>ce a cumpărat</Trans>
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                          </AnalyticsLink>
                        ) : null}
                        {firms ? (
                          <AnalyticsLink search={firms} hint={t`firmele de la care instituția a cumpărat în această categorie, în analiză`} kind="category-firms" className={QUIET_LINK_CLASS}>
                            <Trans>de la cine</Trans>
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                          </AnalyticsLink>
                        ) : null}
                      </span>
                    ) : null}
                  </>
                ),
              }
            })}
          />
          {rows.length > CATEGORIES_SHOWN ? <ShowMoreButton expanded={all} onToggle={() => setAll((value) => !value)} more={allCategoriesText(rows.length)} /> : null}
        </>
      )}
    </InstitutionBand>
  )
}

// ─────────────────────────────────────────── the largest direct purchases ──

/** Shown only for a period whose direct purchases are published (2019 on). */
export function LargestDirectBand({ profile, records }: { readonly profile: BuyerProfile; readonly records: ReadState<BuyerRecords> }) {
  const { i18n } = useLingui()
  const language = useLinkLanguage()
  const period = periodText(profile.period)
  const list = records.data?.direct
  const fallbackTitle = (record: { readonly cpvCode: string | null }) => (record.cpvCode ? i18n._(categoryOfCode(record.cpvCode).label) : null)
  return (
    <InstitutionBand
      id="cele-mai-mari"
      title={<Trans>Cele mai mari achiziții directe din {period}</Trans>}
      note={
        <p>
          <Trans>Achizițiile directe cu cea mai mare valoare, fără TVA; furnizorul apare așa cum îl publică sursa. Cele mai mari contracte sunt mai sus, în lista contractelor, ordonată după valoare.</Trans>
        </p>
      }
    >
      {records.isError && !records.data ? (
        <HubLoadError onRetry={records.retry} />
      ) : list ? (
        list.length > 0 ? (
          <RecordRows records={list} lead="title" fallbackTitle={fallbackTitle} showBuyer={false} plain language={language} className={COLUMNS} />
        ) : (
          <p className={EMPTY_CLASS}>
            <Trans>Nicio achiziție directă în {period} cu valoare publicată.</Trans>
          </p>
        )
      ) : (
        <HubPending rows={6} />
      )}
      {list && list.length > 0 ? (
        <div className="mt-3 flex justify-end">
          <AnalyticsLink
            search={institutionLinkOf(profile.identity.cui, { tip: 'directe', period: profile.period, dupa: 'inregistrari' })}
            hint={t`toate achizițiile directe ale instituției din perioadă, în analiză`}
            kind="largest-direct-all"
            className={OUT_LINK_CLASS}
          >
            <Trans>Toate achizițiile directe din {period}</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </AnalyticsLink>
        </div>
      ) : null}
    </InstitutionBand>
  )
}

// ──────────────────────────────────────────────────────── the institution ──

/** What the institution is and where it stands, then the source, said once. */
export function AboutBand({ profile }: { readonly profile: BuyerProfile }) {
  const { identity } = profile
  const rate = perResident(profile)
  const cutoff = profile.cutoff.direct
  const facts = [
    identity.entityType ? { term: t`Ce este`, value: buyerKind(identity) } : null,
    profile.county ? { term: t`Județ`, value: countyName(profile.county) } : null,
    identity.address ? { term: t`Sediu`, value: identity.address } : null,
    identity.isTownHall && identity.population ? { term: t`Locuitori (${identity.population.year})`, value: countText(identity.population.value) } : null,
    rate !== null ? { term: t`Achiziții directe pe locuitor`, value: t`${countText(Math.round(rate))} lei` } : null,
  ].filter((item): item is NonNullable<typeof item> => item !== null)
  return (
    <InstitutionBand id="despre" title={<Trans>Instituția</Trans>} last>
      {facts.length > 0 ? (
        <dl className="grid max-w-4xl grid-cols-1 gap-x-10 gap-y-4 text-sm sm:grid-cols-2">
          {facts.map((fact) => (
            <div key={fact.term} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{fact.term}</dt>
              <dd className="mt-0.5 text-foreground">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p className={cn('mt-6 max-w-[80ch]', QUIET_NOTE_CLASS)}>
        <Trans>
          Sursa: SEAP și e-licitatie.ro. Achizițiile directe sunt fără TVA și se compară între ani din {DIRECT_COMPARABLE_FROM}; valorile contractelor sunt atribuite, nu plăți.
        </Trans>{' '}
        {cutoff ? (
          <>
            <Trans>Datele merg până în {monthText(cutoff)}.</Trans> {cutoffRuleText()}
          </>
        ) : null}
        {rate !== null ? (
          <>
            {' '}
            <Trans>Pe locuitor: achizițiile directe împărțite la populația unității administrativ-teritoriale (INS), calculat de Transparenta.eu.</Trans>
          </>
        ) : null}
      </p>
    </InstitutionBand>
  )
}
