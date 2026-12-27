import { useEffect, useRef, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react/macro'
import { RevealStyles, useRevealOnView } from '@/components/landing-skin/reveal'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { SmearFilters, countUpWithin, stopCounting } from '@/features/landing/components/count-up'
import { HubFiguresBand } from '@/features/statistics/components/hub/hub-figures'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import type { CompanyPaymentGrain, PrivateCompanyProfile, PrivateCompanySearchState } from '@/schemas/private-company'
import { useCompanyRegistryScope } from '../../hooks/use-company-registry-scope'
import { useCompanyLitigationShown } from '../../hooks/use-company-litigation-shown'
import { useDocumentBootstrap } from '../../hooks/use-document-bootstrap'
import { useCompanyPublicMoney, useCompanySupplierSlice } from '../../hooks/use-private-company-profile'
import { useProfileRegistryScope } from '../../hooks/use-profile-registry-scope'
import { effectiveGrain, paymentGrainsOf, toCompanyProcurementRead } from '../../lib/company-procurement-read'
import { buildCompanyProfileModel, withAnafWithdrawnSeen, type CompanyMoneyRead } from '../../lib/company-profile-model'
import { registrationDiffSaysSomething, registrationDiffText } from '../../lib/company-registry-text'
import { displayCompanyName } from '../../lib/company-name-display'
import { isCompanyProfileOpen } from '../../seo/company-profile-access'
import { buildCompanyWebMcpTools, type CompanyToolsProcurement } from '../../agent/company-webmcp-tools'
import { useWebMcpTools } from '@/lib/webmcp/use-webmcp-tools'
import { buildPrivateCompanyDocumentTitle, buildPrivateCompanyNeutralTitle } from '../../seo/private-company-seo'
import { CompanyRegistryScopeProvider } from '../registry/company-registry-scope-provider'
import { useAnafEvidence } from '../../hooks/use-anaf-evidence'
import { AnafBranchNote, AnafSecondaryBand } from './anaf-secondary'
import { CompanyActivitiesBand } from './company-activities-band'
import { CompanyBusinessBand } from './company-business-band'
import { companyFigures } from './company-figures'
import { CompanyLitigationBand } from './company-litigation-band'
import { CompanyMoneyBand, type ProcurementState } from './company-money-band'
import { CompanyPnrrContracts } from './company-pnrr-contracts'
import { CompanyProfileHead } from './company-profile-head'
import { CompanyProfileError, CompanyProfileRegistryMoved, CompanyProfileSkeleton } from './company-profile-states'
import { CompanyRegistryBand } from './company-registry-band'
import { PROFILE_SECTIONS, type ProfileSectionId } from './company-profile-sections'
import { ProfileSectionBar } from './company-section-bar'
import { CompanyYearsBand } from './company-years-band'

/**
 * `/companies/$cui` — one company in the `/companies` hub's rhythm: a compact
 * head that says who it is, its status and identifiers; the figures band with
 * the newest values, in plain text; then one band per question, unnumbered
 * (owner, 25 November 2026) — how the business goes,
 * what it received from the state, what it does, its court cases (only when
 * published name-to-CUI links count one), every statement year by year, the
 * registry record. A bar pins under the head
 * with the name and the bands.
 *
 * Every figure and sentence is computed from the record, so the page holds
 * for any company: a national champion, a road builder in insolvency, a
 * retailer struck off, a two-person firm with a decade of losses, a company
 * that never filed, one whose registry observations disagree. The profile
 * renders on the server in full, and the browser hydrating that document
 * keeps it until its first registry read answers; otherwise it is shown only
 * under the ONRC scope the page pins (`useProfileRegistryScope`) — a profile
 * cached from an earlier visit included. The public money is read apart
 * from the profile, in the browser, and shown when it comes (owner, 11
 * December 2026: it took seconds for a company paid hundreds of thousands of
 * times, and the head must not wait for it); the SEAP names behind it arrive
 * after it, each with its own pending state.
 */

function startArrivalEffects(block: Element, delay: number) {
  countUpWithin(block, delay)
}

type CompanyProfilePageProps = {
  /**
   * The newest answer the route holds: the browser's own read, or the server's
   * answer for the document until that read settles. The one this page is
   * hydrated with is the server's own (`useDocumentBootstrap`).
   */
  readonly profile: PrivateCompanyProfile
  /** The route's CUI, normalised: the key every read of this company goes by. */
  readonly cui: string
  readonly search: PrivateCompanySearchState
}

/** The public-money band's section: where the SEAP choice is made. */
const MONEY_SECTION = 'bani-publici' satisfies ProfileSectionId

/** One registry pin per profile page: every registry read under it shares the same scope. */
export function CompanyProfilePage(props: CompanyProfilePageProps) {
  return (
    <CompanyRegistryScopeProvider>
      <CompanyProfileBody {...props} />
    </CompanyRegistryScopeProvider>
  )
}

function CompanyProfileBody({ profile: answer, cui, search }: CompanyProfilePageProps) {
  const { i18n } = useLingui()
  const navigate = useNavigate({ from: '/companies/$cui' })
  const language = useLinkLanguage()
  const rootRef = useRef<HTMLDivElement>(null)
  // The SEAP read and the public money, each taking the read its loader started at the click (`readsAgainOnMount`).
  const slice = useCompanySupplierSlice(cui)
  const moneyRead = useCompanyPublicMoney(cui)
  const scope = useCompanyRegistryScope()
  // Only an instance hydrating the server's document holds one: the answer it was rendered with.
  const documentAnswer = useDocumentBootstrap(answer)
  const { verdict, diff, reportGone } = useProfileRegistryScope(answer, documentAnswer, cui, scope)
  const shown = verdict.status === 'show' ? verdict.profile : null
  // A failed money read shows no sums, not those an earlier read left in the cache; read again, it is pending: pending or
  // failed is never "none".
  const money: CompanyMoneyRead = moneyRead.isSuccess
    ? { status: 'ready', data: moneyRead.data }
    : moneyRead.isError && !moneyRead.isFetching
      ? { status: 'failed' }
      : { status: 'pending' }
  // The route's head names the company on the server path only; the tab is named while the company is shown, and
  // says the CUI alone otherwise — a name the page no longer shows (withdrawn, moved, unreadable) leaves the tab too.
  useClientDocumentTitle(
    shown ? buildPrivateCompanyDocumentTitle({ cui, name: displayCompanyName(shown.legalName), open: isCompanyProfileOpen(shown) }, i18n) : buildPrivateCompanyNeutralTitle(cui),
  )
  // Read-only tools for agents in the browser (WebMCP), from what the page shows now; none for a closed company (PRIV-GC4D).
  const toolsProcurement: CompanyToolsProcurement = slice.data ? { status: 'ready', read: toCompanyProcurementRead(slice.data) } : slice.isError ? { status: 'failed' } : { status: 'pending' }
  useWebMcpTools(
    buildCompanyWebMcpTools({
      cui,
      locale: i18n.locale === 'en' ? 'en' : 'ro',
      siteUrl: typeof window === 'undefined' ? '' : window.location.origin,
      shown,
      money,
      procurement: toolsProcurement,
      search,
      // The tool's own navigation: the payments view, at its band (client-companies' `choose` below serves the toggle).
      choose: (patch) => void navigate({ search: (previous) => ({ ...previous, ...patch }), hash: MONEY_SECTION, replace: true, resetScroll: false }),
    }),
  )
  // The SEAP detail and the public money mount once their reads settle; re-scanning then gives them the same arrival as the rest.
  useRevealOnView(rootRef, startArrivalEffects, !slice.isPending && money.status !== 'pending')
  // The count-up driver is module state: an unmount mid-flight would leave it ticking.
  useEffect(() => () => stopCounting(), [])
  const litigation = useCompanyLitigationShown(cui)
  const anaf = useAnafEvidence(cui, { enabled: shown !== null, lookBack: false })
  const evidence = anaf.isSuccess && anaf.data && anaf.data !== 'failed' ? anaf.data : null
  // ANAF's source reported withdrawn by the activities band's history: the head drops the presumed activity at once too.
  const [anafWithdrawnUnder, setAnafWithdrawnUnder] = useState<string | null>(null)

  // Nothing of the company — name, registry, finances — unless the verdict shows it.
  if (verdict.status === 'moved') return <CompanyProfileRegistryMoved onAccept={verdict.accept} />
  if (verdict.status === 'unreadable') return <CompanyProfileError onRetry={verdict.retry} />
  if (shown === null) return <CompanyProfileSkeleton />
  const profile = shown
  const model = withAnafWithdrawnSeen(buildCompanyProfileModel(profile, { money }), anafWithdrawnUnder)
  // A failed comparison read shows no comparison, not the one an earlier read left in the cache.
  // Only a comparison that says something about the company: not „unchanged", not „no earlier edition".
  const diffText = diff.data && !diff.isError && registrationDiffSaysSomething(diff.data) ? registrationDiffText(diff.data) : null

  // A choice is made in the public-money band: the address keeps that band's fragment, drops another band's (a shared
  // link opens where the choice is), and leaves the reader where they are, with no scroll to it.
  const choose = (patch: Partial<PrivateCompanySearchState>, replace = true) =>
    void navigate({
      search: (previous) => ({ ...previous, ...patch }),
      hash: (previous) => (previous === MONEY_SECTION ? previous : ''),
      hashScrollIntoView: false,
      replace,
      resetScroll: false,
    })

  const read = slice.data ? toCompanyProcurementRead(slice.data) : null
  const grains = read ? paymentGrainsOf(read) : []
  const procurement: ProcurementState = read
    ? { status: 'ready', read, grains, grain: effectiveGrain(grains, search.plati), retry: () => void slice.refetch() }
    : slice.isError
      ? { status: 'failed', retry: () => void slice.refetch() }
      : { status: 'pending' }
  // The company's own first grain stays out of the URL, like any default. The grain shown already is no navigation.
  const onGrain = (grain: CompanyPaymentGrain) => {
    if (procurement.status === 'ready' && grain === procurement.grain) return
    choose({ plati: grain === grains[0] ? undefined : grain })
  }

  const years = model.qualification.statements.length > 0
  const sections = PROFILE_SECTIONS.filter((section) =>
    (section.id !== 'litigii' || litigation) &&
    (section.id !== 'an-cu-an' || years) &&
    (section.id !== 'sedii-secundare' || evidence?.page.branches.length),
  )
  const figures = companyFigures(model, { business: 'afacerea', money: MONEY_SECTION })

  return (
    <div ref={rootRef} className="relative w-full overflow-x-clip bg-background">
      <RevealStyles />
      <SmearFilters />

      <CompanyProfileHead model={model} />
      {evidence?.page.parents.length ? <AnafBranchNote evidence={evidence} /> : null}

      <ProfileSectionBar name={model.displayName} sections={sections} />

      {figures.length > 0 ? (
        <section className="border-b bg-muted/20" aria-label={t`Cifre-cheie`}>
          <RuledFrame>
            <HubFiguresBand facts={figures} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow />
          </RuledFrame>
        </section>
      ) : null}

      <CompanyBusinessBand model={model} />
      <CompanyActivitiesBand model={model} onCompanyGone={reportGone} onAnafWithdrawn={setAnafWithdrawnUnder} />
      {years ? <CompanyYearsBand model={model} cui={cui} /> : null}
      {/* The money band numbers its head by `index`, which the page no longer sets: an empty caption draws none. */}
      <CompanyMoneyBand model={model} index="" procurement={procurement} onGrain={onGrain} onRetryMoney={() => void moneyRead.refetch()} language={language} contracts={<CompanyPnrrContracts cui={cui} enabled={isCompanyProfileOpen(shown)} />} />
      {litigation ? <CompanyLitigationBand cui={cui} litigation={litigation} /> : null}
      {evidence?.page.branches.length ? <AnafSecondaryBand cui={cui} evidence={evidence} date={search.listaAnaf} /> : null}
      <CompanyRegistryBand model={model} procurement={read} diffText={diffText} courts={litigation !== null} last />
    </div>
  )
}
