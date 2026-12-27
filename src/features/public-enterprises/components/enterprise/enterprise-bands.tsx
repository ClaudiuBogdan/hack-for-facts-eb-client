import { daSuppliersUnavailableText } from '@/features/procurement/lib/withheld-party'
import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { ChevronDown } from 'lucide-react'

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { yearRanges } from '@/features/private-companies/lib/company-profile-format'
import { CompanyBusinessBand } from '@/features/private-companies/components/profile/company-business-band'
import { CompanyMoneyBand, type ProcurementState } from '@/features/private-companies/components/profile/company-money-band'
import { effectiveGrain, paymentGrainsOf, toCompanyProcurementRead } from '@/features/private-companies/lib/company-procurement-read'
import { useProcurementSupplierSlice } from '@/features/procurement/hooks/use-procurement-data'
import type { CompanyPaymentGrain } from '@/schemas/private-company'
import { ProfileBand } from '@/features/private-companies/components/profile/company-profile-band'
import type { CompanyProfileModel } from '@/features/private-companies/lib/company-profile-model'
import { HomeBand } from '@/features/procurement/components/home/home-chrome'
import { useProcurementBuyerDirectCategories } from '@/features/procurement/hooks/use-procurement-buyer'
import { CategoryRows, PartyRows } from '@/features/procurement/components/home/home-rows'
import { daRowName, hasAnyRecord, isEmptyYear, type BuyerProfile } from '@/features/procurement/lib/buyer-model'
import { periodYear } from '@/features/procurement/lib/profile-period'
import { cutoffRuleText, periodText } from '@/features/procurement/lib/profile-period-text'
import { HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { PublicEnterpriseRead } from '@/schemas/public-enterprise-profile'
import { boardPanel, type ControlGroup, type ControlRow, type IndicatorTables } from '../../lib/enterprise-model'
import { controlLede, spendingLede } from '../../lib/enterprise-text'
import { BandColumns, BandNote } from '../hub/hub-parts'
import { Caption, ControlList, IndicatorFacts, IndicatorTableView, OutLink, PeerList, StatusTable } from './enterprise-parts'

/**
 * The enterprise page's bands, one per question, in the order the owner
 * chose (2026-10-08): who controls it, the public money, what it reports to
 * AMEPIP, then each source's word on its status — context last, since the
 * head's chips already flag a disagreement.
 */

export type ReadState<T> = { readonly status: 'pending' } | { readonly status: 'failed'; readonly retry: () => void } | { readonly status: 'ready'; readonly value: T }

/** How many categories and firms the money band lists: the procurement page has the rest. */
const SHOWN = 5

// ────────────────────────────────────────────────────────── control ──

/**
 * „Cum merge afacerea": every year of the company's statements, the company
 * page's own band. While the company read is pending or failed, the band says
 * so in its place; with no company record there is no band (the head says it).
 */
export function BusinessBand({ company }: { readonly company: ReadState<CompanyProfileModel | null> }) {
  if (company.status === 'ready') return company.value ? <CompanyBusinessBand model={company.value} /> : null
  return (
    <ProfileBand id="afacerea" titleId="enterprise-business-title">
      <HubSectionHead titleId="enterprise-business-title" title={t`Cum merge afacerea`} />
      <div className="mt-8">{company.status === 'pending' ? <HubPending rows={5} /> : <HubLoadError onRetry={company.retry} />}</div>
    </ProfileBand>
  )
}

export function ControlBand({
  read,
  rows,
  groups,
  locale,
}: {
  readonly read: PublicEnterpriseRead
  readonly rows: readonly ControlRow[]
  readonly groups: readonly ControlGroup[]
  readonly locale: string
}) {
  return (
    <HomeBand id="control" labelledBy="enterprise-control-title">
      <BandColumns titleId="enterprise-control-title" title={t`Cine o controlează`} lede={controlLede(rows)}>
        <ul className="space-y-8">
          {groups.map((group) => (
            <li key={group.key}>
              <ControlList groups={[group]} read={read} locale={locale} />
              <PeerList row={group.rows[0]!} />
            </li>
          ))}
        </ul>
        {/* The portfolio pages still list each authority's enterprises (the link under it): only this page's live lists are missing. */}
        {read.authorities === null ? (
          <BandNote>{t`Fișele autorităților nu s-au putut citi acum: tipul lor și celelalte întreprinderi pe care le au lipsesc de aici.`}</BandNote>
        ) : null}
      </BandColumns>
    </HomeBand>
  )
}

// ──────────────────────────────────────────────────────────── money ──

/** What it bought in the last twelve months: categories and firms by value, as the procurement page ranks them. */
function Buying({ cui, profile }: { readonly cui: string; readonly profile: BuyerProfile }) {
  // The categories are their own read, in the browser: the profile neither waits for them nor fails with them.
  const directCategories = useProcurementBuyerDirectCategories(cui, profile.period, (profile.direct.count ?? 0) > 0)
  // A count not read is unknown: the lists would say „none" for it, so they are not drawn.
  if (profile.direct.count === null) {
    return (
      <OutLink page="buyer" cui={cui}>
        {t`Achizițiile, pe pagina de achiziții`}
      </OutLink>
    )
  }
  // No direct purchase: the lede says so, once; the lists would only say it again.
  if (profile.direct.count === 0) {
    if (!isEmptyYear(profile)) {
      return (
        <OutLink page="buyer" cui={cui}>
          {t`Achizițiile, pe pagina de achiziții`}
        </OutLink>
      )
    }
    return hasAnyRecord(profile) ? (
      <OutLink page="buyer" cui={cui}>
        {t`Anii dinainte, pe pagina de achiziții`}
      </OutLink>
    ) : null
  }
  // A failed read wins over rows kept from before it.
  const categories = directCategories.isError ? undefined : directCategories.data?.slice(0, SHOWN)
  // D6: each row carries its kind, so PartyRows names only a supplier the API serves as a company; none read while D6 refuses the ranking.
  const suppliers = profile.directSuppliers
    ? {
        rankedBy: profile.directSuppliers.rankedBy,
        rows: profile.directSuppliers.rows.map((row) => ({
          key: row.cui,
          label: daRowName(row),
          count: row.count,
          value: row.value,
          share: row.share,
          displayKind: row.displayKind ?? null,
          displayName: row.displayName ?? null,
        })),
      }
    : null
  const period = periodText(profile.period)
  return (
    <>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-2 lg:gap-12" data-reveal>
        <div className="min-w-0">
          <Caption className="block text-muted-foreground">{t`Ce cumpără direct, ${period}`}</Caption>
          {/* Direct purchases there are (the count is positive): an empty breakdown, or a failed read, is one not read, never „none". */}
          {categories === undefined && !directCategories.isError ? (
            <HubPending className="mt-3" rows={5} />
          ) : categories && categories.length > 0 ? (
            <CategoryRows className="mt-3" rows={categories} grain="direct" />
          ) : (
            <p className="mt-3 border-y py-4 text-sm text-muted-foreground">{t`Categoriile achizițiilor nu s-au putut citi acum.`}</p>
          )}
        </div>
        <div className="min-w-0">
          <Caption className="block text-muted-foreground">{t`De la cine cumpără direct, ${period}`}</Caption>
          {suppliers === null ? (
            <p className="mt-3 border-y py-4 text-sm text-muted-foreground">{daSuppliersUnavailableText()}</p>
          ) : suppliers.rows.length > 0 ? (
            <PartyRows className="mt-3" ranking={suppliers} grain="direct" kind="supplier" year={periodYear(profile.period)} limit={SHOWN} />
          ) : (
            <p className="mt-3 border-y py-4 text-sm text-muted-foreground">{t`Firmele de la care a cumpărat nu s-au putut citi acum.`}</p>
          )}
        </div>
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {t`Categoriile adună codurile CPV ale achizițiilor; valorile sunt fără TVA.`}
        {profile.namesUnread ? ` ${t`Numele firmelor nu s-au putut citi acum: firmele apar cu codul fiscal.`}` : ''}
      </p>
      <OutLink page="buyer" cui={cui} className="mt-2">
        {t`Toate achizițiile, pe pagina de achiziții`}
      </OutLink>
    </>
  )
}

/**
 * What it receives: the company page's own band (SEAP contracts and direct
 * purchases as a supplier, PNRR commitments, by year), its sums from the
 * profile the page renders on the server, who pays and the newest records
 * read after the page. The SEAP grain shown is this page's own state: the
 * enterprise page's address keeps no company page key.
 */
export function ReceivedBand({ cui, company }: { readonly cui: string; readonly company: ReadState<CompanyProfileModel | null> }) {
  if (company.status === 'ready') return company.value ? <Received cui={cui} model={company.value} /> : null
  return (
    <ProfileBand id="bani-publici" titleId="enterprise-received-title">
      <HubSectionHead titleId="enterprise-received-title" title={t`Contracte, achiziții și PNRR`} />
      <div className="mt-8">{company.status === 'pending' ? <HubPending rows={5} /> : <HubLoadError onRetry={company.retry} />}</div>
    </ProfileBand>
  )
}

function Received({ cui, model }: { readonly cui: string; readonly model: CompanyProfileModel }) {
  const slice = useProcurementSupplierSlice(cui)
  const [chosen, setChosen] = useState<CompanyPaymentGrain | undefined>(undefined)
  const read = slice.data ? toCompanyProcurementRead(slice.data) : null
  const grains = read ? paymentGrainsOf(read) : []
  const procurement: ProcurementState = read
    ? { status: 'ready', read, grains, grain: effectiveGrain(grains, chosen), retry: () => void slice.refetch() }
    : slice.isError
      ? { status: 'failed', retry: () => void slice.refetch() }
      : { status: 'pending' }
  return <CompanyMoneyBand model={model} procurement={procurement} onGrain={setChosen} />
}

/**
 * What it buys as a contracting authority, in the procurement institution
 * page's own read and words (the last twelve months, direct purchases by
 * value, without VAT).
 */
export function MoneyBand({ cui, buyer }: { readonly cui: string; readonly buyer: ReadState<BuyerProfile> }) {
  return (
    <HomeBand id="achizitii" labelledBy="enterprise-money-title">
      <HubSectionHead titleId="enterprise-money-title" title={t`Ce cumpără`} lede={buyer.status === 'ready' ? spendingLede(buyer.value) : null} />
      <div className="mt-8">
        {buyer.status === 'pending' ? <HubPending rows={5} /> : buyer.status === 'failed' ? <HubLoadError onRetry={buyer.retry} /> : <Buying cui={cui} profile={buyer.value} />}
      </div>
      {buyer.status === 'ready' && buyer.value.period.through ? <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{cutoffRuleText()}</p> : null}
    </HomeBand>
  )
}

// ─────────────────────────────────────────────────────────── AMEPIP ──

/**
 * What it reports to AMEPIP: the newest form's answers on the board and the
 * people first (else the newest ratios), as written; every value, year by
 * year, one click away.
 */
export function AmepipBand({ tables, down, locale }: { readonly tables: IndicatorTables | null; readonly down: boolean; readonly locale: string }) {
  const [open, setOpen] = useState(false)
  const panel = tables ? boardPanel(tables) : null
  const lede =
    tables === null
      ? t`Indicatorii AMEPIP nu s-au putut citi acum.`
      : !tables.calculated && !tables.form
        ? down
          ? t`Registrul AMEPIP nu e încărcat acum.`
          : tables.withheldFormYears.length > 0
            ? t`AMEPIP are pentru ea doar trei valori din formular, pe ${yearRanges(tables.withheldFormYears)} (dividende, investiții, cercetare); nu sunt arătate: un 0 de acolo poate fi o căsuță goală.`
            : t`AMEPIP nu are indicatori pentru această întreprindere.`
        : panel?.kind === 'form'
          ? t`Formularul pe ${panel.year}, cum l-a raportat întreprinderea: consiliul de administrație, oamenii, dividendele.`
          : panel && tables.form
            ? t`Indicatorii calculați din bilanț pe ${panel.year}; în formularul pe ${tables.form.years[tables.form.years.length - 1] ?? panel.year}, rândurile despre consiliu, oameni și dividende sunt goale.`
            : panel
              ? t`Indicatorii calculați din bilanț pe ${panel.year}; AMEPIP nu are formular pentru ea.`
              : tables.form
                ? t`În formularul pe ${tables.form.years[tables.form.years.length - 1] ?? ''}, rândurile despre consiliu, oameni și dividende sunt goale.`
                : null
  return (
    <HomeBand id="conducere" labelledBy="enterprise-amepip-title">
      <BandColumns titleId="enterprise-amepip-title" title={t`Ce raportează la AMEPIP`} lede={lede}>
        {panel ? <IndicatorFacts rows={panel.rows} year={panel.year} locale={locale} /> : null}
      </BandColumns>
      {tables && (tables.calculated || tables.form) ? (
        <Collapsible open={open} onOpenChange={setOpen} className="mt-8">
          <CollapsibleTrigger className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {open ? t`Ascunde valorile, pe ani` : t`Toate valorile AMEPIP, pe ani`}
            <ChevronDown className={cn('size-4 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            {tables.calculated ? (
              <div className="mt-6">
                <IndicatorTableView table={tables.calculated} title={t`Indicatori calculați din bilanț`} caption={t`Indicatorii calculați de AMEPIP, pe ani`} locale={locale} />
              </div>
            ) : null}
            {tables.form ? (
              <div className="mt-10">
                <IndicatorTableView table={tables.form} title={t`Formularul raportat de întreprindere`} caption={t`Formularul AMEPIP, pe ani`} locale={locale} grouped />
              </div>
            ) : null}
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </HomeBand>
  )
}

// ─────────────────────────────────────────────────────────── status ──

export function StatusBand({ read, company, locale }: { readonly read: PublicEnterpriseRead; readonly company: ReadState<CompanyProfileModel | null>; readonly locale: string }) {
  const model = company.status === 'ready' ? company.value : null
  const state = company.status === 'ready' ? (company.value ? 'ready' : 'none') : 'unread'
  // No lede: the head's chips name each status, and the table beside the title gives them with their dates.
  return (
    <HomeBand id="surse" labelledBy="enterprise-status-title">
      <BandColumns titleId="enterprise-status-title" title={t`Ce spune fiecare sursă`} lede={null}>
        {company.status === 'pending' ? <HubPending rows={4} /> : <StatusTable read={read} model={model} company={state} locale={locale} />}
        {model ? (
          <nav aria-label={t`Pe pagina firmei`} className="mt-8 flex flex-wrap gap-x-6 gap-y-2">
            <OutLink page="company" cui={read.cui} hash="activitati">
              {t`Activitățile firmei`}
            </OutLink>
            <OutLink page="company" cui={read.cui} hash="registru">
              {t`Datele din registru`}
            </OutLink>
          </nav>
        ) : null}
      </BandColumns>
    </HomeBand>
  )
}
