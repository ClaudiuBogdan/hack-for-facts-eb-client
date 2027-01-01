import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowRight, ArrowUpRight } from 'lucide-react'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { CaRecordsOffError } from '../../api/procurement-contract-award-api'
import { PROFILE_AWARDS_READ } from '../../api/procurement-profile-awards-api'
import { useBuyerContractAwards } from '../../hooks/use-procurement-contract-award'
import { awardYears, institutionLinkOf } from '../../lib/buyer-links'
import { isEmptyYear, type BuyerProfile, type SupplierRanking } from '../../lib/buyer-model'
import { awardsNote, changeText, concentrationLede, concentrationOf, directFromText, frameworksCount } from '../../lib/buyer-text'
import { caWindowOf, floorCut } from '../../lib/contract-award-model'
import { beforeFloorText } from '../../lib/contract-award-text'
import { countText, directPurchasesCount, moneyFigure, monthText, suppliersCount } from '../../lib/home-format'
import { DIRECT_COMPARABLE_FROM, type HomeGrain } from '../../lib/home-model'
import { periodLinkSearch, periodYear } from '../../lib/profile-period'
import { cutoffRuleText, periodBeforeText, periodLongText, periodText } from '../../lib/profile-period-text'
import { comparableYears } from '../../lib/supplier-links'
import { daSuppliersUnavailableText } from '../../lib/withheld-party'
import { AwardRow } from '../contract-award/award-list'
import { SupplierRankRows } from '../buyer/buyer-rows'
import { institutionColumnsOf } from '../../lib/buyer-years'
import { OldPortalNote } from '../profile/old-portal-note'
import { YearsChart } from '../profile/profile-time-charts'
import { AnalyticsLink, CAPTION_CLASS, CONTRACT_FILL, DIRECT_FILL, EMPTY_CLASS, QUIET_NOTE_CLASS, Stat } from '../supplier/supplier-parts'
import { CARD_CLASS, Card, Door, QUIET_DOOR_CLASS } from './entity-procurement-parts'

/**
 * The cards of the entity page's procurement view. Every figure, share, name
 * and sentence is the institution page's own (its model, text and leaf
 * parts); nothing is summed or divided here.
 */

/** Firms and contracts a summary lists: the whole lists are one click away. */
const SUPPLIERS_LISTED = 5
const AWARDS_LISTED = 5

/** The contract awards' first page for the period, newest first: the institution page's own read. */
function useNewestAwards(profile: BuyerProfile, enabled = true) {
  const window = caWindowOf(profile.period)
  const query = useBuyerContractAwards(enabled ? { cui: profile.identity.cui, from: window.from, to: window.to, sort: 'awardDayDesc', page: 1 } : null)
  const data = query.isError ? undefined : query.data
  return { query, data, before: data ? floorCut(window, data.floor) === 'before' : false }
}

/**
 * The contract awards' first published year, when the page's year is before 2018 (the only way a year before the
 * floor reaches the chart): from the awards read the period's card makes too, so no request is added. Null until
 * that read answers, and when the year is later: only the read's own floor marks a year unpublished.
 */
function useAwardsFloorYear(profile: BuyerProfile): number | null {
  const early = !profile.directPublished
  const { data } = useNewestAwards(profile, early)
  return early && data ? Number(data.floor.slice(0, 4)) : null
}

// ────────────────────────────────────────────────────────── figures ──

export function FiguresCard({ profile }: { readonly profile: BuyerProfile }) {
  const cui = profile.identity.cui
  const { period } = profile
  const label = periodLongText(period)
  const hasDirect = profile.direct.value !== null && (profile.direct.count ?? 0) > 0
  const hasAwards = profile.awards.count !== null && profile.awards.count > 0
  const change = profile.directPrev ? changeText(profile.direct.value, profile.directPrev.value) : null
  const frameworks = profile.frameworks ?? 0
  return (
    <Card
      id="cifre"
      title={<Trans>Achiziții publice, {label}</Trans>}
      note={
        <>
          <p>
            <Trans>
              Achizițiile directe sunt în lei, fără TVA: valoare atribuită firmelor, nu plătită. Nu se compară cu plățile din execuția bugetară, care includ TVA și plăți din
              contracte mai vechi.
            </Trans>
          </p>
          <p>
            <Trans>Valoarea contractelor este provizorie: acordurile-cadru sunt plafoane, nu cheltuieli. Contractele sunt numărate.</Trans>
          </p>
          {profile.cutoff.direct ? (
            <p>
              <Trans>Sursa: SEAP și e-licitatie. Ultima lună cu destule date: {monthText(profile.cutoff.direct)}.</Trans>
            </p>
          ) : null}
        </>
      }
      foot={
        <Door profile={profile}>
          <Trans>Pagina de achiziții a instituției</Trans>
        </Door>
      }
    >
      <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-3">
        {hasDirect && profile.direct.value !== null ? (
          <Stat
            value={moneyFigure(profile.direct.value)}
            unit="lei"
            ink={DIRECT_FILL}
            label={
              <AnalyticsLink
                search={institutionLinkOf(cui, { tip: 'directe', period, dupa: 'inregistrari' })}
                hint={t`achizițiile directe ale instituției din perioadă, în analiză`}
                kind="figure-direct"
                className="underline-offset-4 hover:underline"
              >
                <Trans>Achiziții directe</Trans>
              </AnalyticsLink>
            }
            notes={[profile.direct.count !== null ? directPurchasesCount(profile.direct.count) : null, change ? t`${change} față de ${periodBeforeText(period)}` : null]}
          />
        ) : !profile.directPublished ? (
          <Stat value="—" ink={DIRECT_FILL} label={<Trans>Achiziții directe</Trans>} notes={[directFromText()]} />
        ) : profile.direct.count === 0 ? (
          <Stat value="0" ink={DIRECT_FILL} label={<Trans>Achiziții directe</Trans>} notes={[t`niciuna în ${periodText(period)}`]} />
        ) : // Purchases with no value served, or no count: no figure, as on the institution page, never „none".
        null}
        {profile.awards.count === null ? (
          <Stat value="—" ink={CONTRACT_FILL} label={<Trans>Contracte atribuite</Trans>} notes={[t`nu pot fi citite acum`]} />
        ) : (
          <Stat
            value={countText(profile.awards.count)}
            ink={CONTRACT_FILL}
            label={
              hasAwards ? (
                <AnalyticsLink
                  search={institutionLinkOf(cui, { tip: 'contracte', period, dupa: 'inregistrari' })}
                  hint={t`contractele atribuite de instituție în perioadă, în analiză`}
                  kind="figure-contracts"
                  className="underline-offset-4 hover:underline"
                >
                  <Trans>Contracte atribuite</Trans>
                </AnalyticsLink>
              ) : (
                <Trans>Contracte atribuite</Trans>
              )
            }
            notes={hasAwards ? [awardsNote(profile), frameworks > 0 ? t`plus ${frameworksCount(frameworks)}` : null] : frameworks > 0 ? [frameworksCount(frameworks)] : []}
          />
        )}
        {profile.direct.suppliers !== null && profile.direct.suppliers > 0 ? (
          <Stat
            value={countText(profile.direct.suppliers)}
            label={
              <AnalyticsLink
                search={institutionLinkOf(cui, { tip: 'directe', period, dupa: 'firma' })}
                hint={t`firmele de la care instituția a cumpărat direct în perioadă, în analiză`}
                kind="figure-firms"
                className="underline-offset-4 hover:underline"
              >
                <Trans>Furnizori</Trans>
              </AnalyticsLink>
            }
            notes={[t`la achizițiile directe`]}
          />
        ) : null}
      </div>
      {hasDirect ? <OldPortalNote from={period.from} to={period.through ?? String(period.year)} className="mt-4" /> : null}
    </Card>
  )
}

/**
 * A period with no record: said once. A year before the contract awards' floor says when they are published from
 * (the awards read's own floor), never „none"; while that read is on its way, or off, nothing is said about them.
 */
export function EmptyPeriodCard({ profile }: { readonly profile: BuyerProfile }) {
  const period = periodText(profile.period)
  if (profile.directPublished) {
    return (
      <section className={CARD_CLASS} aria-labelledby="entity-procurement-empty-title" data-card="gol">
        <h2 id="entity-procurement-empty-title" className="text-lg font-semibold tracking-tight text-foreground">
          <Trans>Nicio achiziție în {period}</Trans>
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          <Trans>SEAP nu are achiziții directe sau contracte ale instituției în {period}. Alege un an din graficul de mai jos.</Trans>
        </p>
      </section>
    )
  }
  return <UnpublishedPeriodCard profile={profile} />
}

function UnpublishedPeriodCard({ profile }: { readonly profile: BuyerProfile }) {
  const period = periodText(profile.period)
  const label = periodLongText(profile.period)
  const { data, before } = useNewestAwards(profile)
  return (
    <section className={CARD_CLASS} aria-labelledby="entity-procurement-empty-title" data-card="gol">
      <h2 id="entity-procurement-empty-title" className="text-lg font-semibold tracking-tight text-foreground">
        <Trans>Achiziții publice, {label}</Trans>
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {data ? <>{before ? beforeFloorText(data.floor) : t`Niciun contract atribuit în ${period}.`} </> : null}
        {directFromText()} <Trans>Alege un an din graficul de mai jos.</Trans>
      </p>
    </section>
  )
}

// ──────────────────────────────────────────────────────────── years ──

export function YearsCard({ profile, onYear }: { readonly profile: BuyerProfile; readonly onYear: (year: number) => void }) {
  // A year before the contract awards' floor has unpublished contracts, never none.
  const floorYear = useAwardsFloorYear(profile)
  const columns = institutionColumnsOf(profile).map((column) => (floorYear !== null && column.year < floorYear ? { ...column, contracts: null } : column))
  const hasDirect = columns.some((column) => (column.value ?? 0) > 0 || (column.count ?? 0) > 0)
  const unknownText =
    floorYear !== null && columns.some((column) => column.year < floorYear) ? t`contracte atribuite nepublicate (înainte de ${floorYear})` : t`contractele nu pot fi citite acum`
  return (
    <Card
      id="ani"
      title={<Trans>An de an</Trans>}
      note={
        <p>
          <Trans>
            Achizițiile directe sunt publicate din {DIRECT_COMPARABLE_FROM}: un an dinainte e necunoscut, nu gol. Anul incomplet merge până la ultima lună cu destule date în SEAP.
            Sumele sunt în lei ai fiecărui an, fără inflație.
          </Trans>{' '}
          {profile.cutoff.direct ? cutoffRuleText() : null}
        </p>
      }
      foot={
        hasDirect ? (
          <>
            <Door profile={profile} hash="ani" search={{ timp: 'luni' }}>
              <Trans>Lună de lună</Trans>
            </Door>
            <AnalyticsLink
              search={institutionLinkOf(profile.identity.cui, { tip: 'directe', period: comparableYears(profile.cutoff.direct), dupa: 'an' })}
              hint={t`achizițiile directe ale instituției din ${DIRECT_COMPARABLE_FROM} încoace, în analiză`}
              kind="years"
              className={QUIET_DOOR_CLASS}
            >
              <Trans>Vezi în analiză</Trans>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </AnalyticsLink>
          </>
        ) : undefined
      }
    >
      <YearsChart
        columns={columns}
        picked={periodYear(profile.period)}
        hasDirect={hasDirect}
        partYear={profile.partYear}
        through={profile.cutoff.direct}
        // The institution's year in progress, as on its page: sums of its months.
        partComputed
        text={{
          contractsLegend: t`Contracte atribuite, număr`,
          contractsHead: t`Contracte atribuite`,
          unknownText,
          unknownShort: unknownText,
          partiesHead: t`Furnizori, achiziții directe`,
          partiesTip: (count) => t`a cumpărat direct de la ${suppliersCount(count)}`,
          caption: t`Achizițiile instituției, pe ani`,
        }}
        onChoice={onYear}
      />
    </Card>
  )
}

// ──────────────────────────────────────────────────────── suppliers ──

/** What the list ranks and by what: the basis the API answered with (a ranking asked by value may come back by count). */
function rankingCaption(grain: HomeGrain, rankedBy: SupplierRanking['rankedBy'] | null, period: string): string {
  if (grain === 'direct') {
    return rankedBy === 'value' ? t`Furnizorii achizițiilor directe, după valoare, ${period}` : t`Furnizorii achizițiilor directe, după număr, ${period}`
  }
  return rankedBy === 'value' ? t`Câștigătorii contractelor atribuite, după valoare, ${period}` : t`Câștigătorii contractelor atribuite, după număr, ${period}`
}

export function WhoCard({ profile }: { readonly profile: BuyerProfile }) {
  const cui = profile.identity.cui
  const period = periodText(profile.period)
  const direct = profile.directPublished && (profile.direct.count ?? 0) > 0
  const awards = profile.awardSuppliers.rows.length > 0
  if (!direct && !awards) return null
  // The institution page's own sentence, from the API's shares: nothing about „the first" when a reserved group leads.
  const lede = direct ? concentrationLede(profile, concentrationOf(profile)) : null
  // Direct purchases ranked by money; without any, the contract awards' winners by number.
  const grain: HomeGrain = direct ? 'direct' : 'contract'
  const ranking = direct ? profile.directSuppliers : profile.awardSuppliers
  // The page lists a period's first contracts and agreements: „all the winners" is said only where it holds them all.
  const listsAll = profile.awards.count !== null && profile.frameworks !== null && profile.awards.count + profile.frameworks <= PROFILE_AWARDS_READ
  return (
    <Card
      id="de-la-cine"
      title={<Trans>De la cine cumpără</Trans>}
      note={
        <>
          {/* The shares' basis is the ranking's: a ranking asked by value may come back by count. */}
          <p>
            {direct && ranking?.rankedBy === 'value' ? (
              <Trans>Părțile sunt din valoarea achizițiilor directe, fără TVA, atribuită firmelor, nu plătită. Contractele sunt numărate, nu adunate în lei.</Trans>
            ) : direct ? (
              <Trans>Părțile sunt din numărul achizițiilor directe, nu din valoarea lor. Contractele sunt numărate, nu adunate în lei.</Trans>
            ) : ranking?.rankedBy === 'value' ? (
              <Trans>Părțile sunt din valoarea contractelor atribuite, provizorie: a unui acord-cadru este un plafon.</Trans>
            ) : (
              <Trans>Părțile sunt din numărul contractelor atribuite, nu din valoarea lor.</Trans>
            )}
          </p>
          <p>
            <Trans>Furnizorii apar așa cum îi publică sursa: persoanele fizice sunt un singur grup, fără nume.</Trans>
          </p>
        </>
      }
      foot={
        <>
          {/* The page's „De la cine" lists the direct purchases' firms; the contracts' winners stand with the contracts. */}
          <Door profile={profile} hash={direct ? 'de-la-cine' : 'contracte'}>
            {direct ? <Trans>Primii furnizori la achizițiile directe</Trans> : listsAll ? <Trans>Toți câștigătorii contractelor</Trans> : <Trans>Contractele, pe anunțuri</Trans>}
          </Door>
          <AnalyticsLink
            search={institutionLinkOf(cui, { tip: direct ? 'directe' : 'contracte', period: profile.period, dupa: 'firma' })}
            hint={direct ? t`firmele de la care instituția a cumpărat direct în perioadă, în analiză` : t`firmele care au câștigat contractele instituției în perioadă, în analiză`}
            kind="suppliers"
            className={QUIET_DOOR_CLASS}
          >
            <Trans>Vezi în analiză</Trans>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </AnalyticsLink>
        </>
      }
    >
      {lede ? <p className="mb-4 text-sm leading-relaxed text-muted-foreground">{lede}</p> : null}
      <span className={CAPTION_CLASS}>{rankingCaption(grain, ranking?.rankedBy ?? null, period)}</span>
      {!ranking ? (
        <p className={cn('mt-3', EMPTY_CLASS)}>{daSuppliersUnavailableText()}</p>
      ) : ranking.rows.length === 0 ? (
        <p className={cn('mt-3', EMPTY_CLASS)}>
          <Trans>Niciun furnizor în {period}.</Trans>
        </p>
      ) : (
        <SupplierRankRows className="mt-3" profile={profile} ranking={ranking} grain={grain} limit={SUPPLIERS_LISTED} />
      )}
      {profile.namesUnread ? (
        <p className={cn('mt-3', QUIET_NOTE_CLASS)}>
          <Trans>Numele firmelor nu s-au putut citi acum: firmele apar cu codul fiscal.</Trans>
        </p>
      ) : null}
    </Card>
  )
}

// ─────────────────────────────────────────────────── contract awards ──

export function AwardsCard({ profile }: { readonly profile: BuyerProfile }) {
  const { query, data, before } = useNewestAwards(profile)
  const period = periodText(profile.period)
  const year = periodYear(profile.period) ?? undefined
  const total = data ? countText(data.total) : ''
  return (
    <Card
      id="contracte"
      title={<Trans>Cele mai noi contracte</Trans>}
      note={
        <p>
          <Trans>Contracte atribuite și acorduri-cadru, după ziua atribuirii. Valoarea este cea atribuită, nu cea plătită; a unui acord-cadru este un plafon.</Trans>
        </p>
      }
      foot={
        data && !before && data.total > 0 ? (
          <>
            <Door profile={profile} hash="contracte">
              {/* The page lists a period's first contracts; „all of them" is said only where it holds them all. */}
              {data.total > PROFILE_AWARDS_READ ? (
                <Trans>Contractele, pe anunțuri</Trans>
              ) : data.total > AWARDS_LISTED ? (
                <Trans>
                  Toate cele {total} din {period}
                </Trans>
              ) : (
                <Trans>Lista contractelor, cu totaluri</Trans>
              )}
            </Door>
            <Door profile={profile} hash="contracte" search={{ ordine: 'valoare' }} quiet>
              <Trans>Cele mai mari</Trans>
            </Door>
          </>
        ) : undefined
      }
    >
      {query.error instanceof CaRecordsOffError ? (
        <p className={EMPTY_CLASS}>
          <Trans>Contractele atribuite nu sunt disponibile acum.</Trans>
        </p>
      ) : query.isError ? (
        <HubLoadError onRetry={() => void query.refetch()} />
      ) : !data ? (
        <HubPending rows={5} />
      ) : before ? (
        <p className={EMPTY_CLASS}>{beforeFloorText(data.floor)}</p>
      ) : data.rows.length === 0 ? (
        <p className={EMPTY_CLASS}>
          <Trans>Niciun contract atribuit în {period}.</Trans>
        </p>
      ) : (
        <ol className="divide-y divide-border/70 border-y border-border/70">
          {data.rows.slice(0, AWARDS_LISTED).map((row) => (
            <AwardRow key={row.recordId} row={row} year={year} compact />
          ))}
        </ol>
      )}
    </Card>
  )
}

// ───────────────────────────────────────────────────────────── doors ──

const DOOR_ITEM_CLASS = 'flex min-h-11 items-center justify-between gap-3 border-b border-border/60 py-2 text-sm font-medium text-foreground underline-offset-4 hover:underline'

/** What the summary leaves out, each as a door: the institution page's other sections, then the analysis on the institution. */
export function DoorsCard({ profile }: { readonly profile: BuyerProfile }) {
  const language = useLinkLanguage()
  const cui = profile.identity.cui
  const lastYear = profile.partYear ?? profile.latest
  const hasDirect = profile.directYears.some((point) => (point.count ?? 0) > 0)
  const hasAwards = profile.awardYears.some((point) => (point.count ?? 0) > 0)
  const empty = isEmptyYear(profile)
  // The page's bands of direct purchases, there only for a period that has some.
  const directBands = profile.directPublished && (profile.direct.count ?? 0) > 0
  const here = (hash: string, label: ReactNode) => (
    <li>
      <Link to="/procurement/institutions/$cui" params={{ cui }} search={{ ...periodLinkSearch(profile.period), ...language }} hash={hash} data-door={hash} className={DOOR_ITEM_CLASS}>
        {label}
        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </Link>
    </li>
  )
  const analysis = (kind: string, search: ReturnType<typeof institutionLinkOf>, hint: string, label: ReactNode) =>
    search ? (
      <li>
        <AnalyticsLink search={search} hint={hint} kind={kind} className={DOOR_ITEM_CLASS}>
          {label}
          <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        </AnalyticsLink>
      </li>
    ) : null
  return (
    <Card id="mai-mult" title={<Trans>Mai mult despre achizițiile instituției</Trans>}>
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
        <div>
          <span className={QUIET_NOTE_CLASS}>
            <Trans>Pe pagina de achiziții</Trans>
          </span>
          <ul className="mt-1">
            {directBands ? here('ce', <Trans>Ce cumpără, pe categorii</Trans>) : null}
            {empty ? null : here('contracte', <Trans>Contractele, pe anunțuri</Trans>)}
            {directBands ? here('cele-mai-mari', <Trans>Cele mai mari achiziții directe</Trans>) : null}
            {here('despre', <Trans>Instituția și sursa datelor</Trans>)}
          </ul>
        </div>
        <div>
          <span className={QUIET_NOTE_CLASS}>
            <Trans>În analiză, pentru toți anii</Trans>
          </span>
          <ul className="mt-1">
            {hasDirect
              ? analysis(
                  'all-direct',
                  institutionLinkOf(cui, { tip: 'directe', period: comparableYears(profile.cutoff.direct), dupa: 'inregistrari' }),
                  t`toate achizițiile directe ale instituției din ${DIRECT_COMPARABLE_FROM} încoace, în analiză`,
                  <Trans>Toate achizițiile directe</Trans>,
                )
              : null}
            {hasAwards
              ? analysis(
                  'all-contracts',
                  institutionLinkOf(cui, { tip: 'contracte', period: awardYears(profile.firstYear, lastYear), dupa: 'inregistrari' }),
                  t`toate contractele atribuite de instituție, în analiză`,
                  <Trans>Toate contractele atribuite</Trans>,
                )
              : null}
            {hasAwards || (profile.frameworks ?? 0) > 0
              ? analysis(
                  'all-frameworks',
                  institutionLinkOf(cui, { tip: 'acorduri', period: awardYears(profile.firstYear, lastYear), dupa: 'inregistrari' }),
                  t`acordurile-cadru semnate de instituție, în analiză`,
                  <Trans>Acordurile-cadru</Trans>,
                )
              : null}
          </ul>
        </div>
      </div>
    </Card>
  )
}
