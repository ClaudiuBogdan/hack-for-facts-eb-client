import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useLingui } from '@lingui/react'
import { Trans } from '@lingui/react/macro'
import { Clock, FileQuestion } from 'lucide-react'
import { useInView } from 'react-intersection-observer'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { useWarmRouteCode } from '@/hooks/use-warm-route-code'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { useProcurementRecordAgentTools } from '../../agent/use-procurement-agent-tools'
import { DaReleaseOffError } from '../../api/procurement-da-release-api'
import { useProcurementDirectPurchase, useProcurementDirectPurchaseContext, useProcurementSupplierOwnPage } from '../../hooks/use-procurement-direct-purchase'
import { contextInputOf, dayOf, mayBeRedone, redoOf, type DirectPurchase, type DpContext } from '../../lib/direct-purchase-model'
import { procurementDirectPurchaseKeys } from '../../lib/direct-purchase-keys'
import { buildDirectPurchaseDocumentTitle } from '../../lib/procurement-page-titles'
import type { SupplierOwnPage } from '../../lib/supplier-own-page'
import { DirectPurchaseBlock } from './direct-purchase-block'
import { DirectPurchaseContextBand } from './direct-purchase-context'
import { DirectPurchaseHead, DirectPurchaseHeadPending, DirectPurchaseHeadShell } from './direct-purchase-head'

/**
 * One direct purchase (`/procurement/direct-acquisitions/$id`), as a record
 * sheet (`design.md` §16): the head (how it ended, what, from whom, for how
 * much, when), the purchase (the institution's words, the value beside its
 * facts, the lines, the steps, delivery and payment, the source), and after
 * it, in its own tinted band, the context — the other purchases between the
 * two, read for a reader who comes near it.
 */

export interface ProcurementDirectPurchaseInitialData {
  /** The disclosure publication a server render was read under (D6); null: unknown, kept nowhere. Absent: not a server render. */
  readonly disclosure?: string | null
  readonly id: string
  /** `null`: SEAP has no such record. Absent: not read on the server (a client-side navigation, or a failed read). */
  readonly purchase?: DirectPurchase | null
  /** `null`: the purchase has no context to read. Absent: the page asks for it. */
  readonly context?: DpContext | null
  /** Absent: the supplier is never linked, or its page was not read. */
  readonly supplierOwnPage?: SupplierOwnPage
  /** A release id while the API does not serve the release: not available yet. */
  readonly releaseOff?: true
}

export function ProcurementDirectPurchasePage({ id, initialData }: { readonly id: string; readonly initialData?: ProcurementDirectPurchaseInitialData }) {
  const query = useProcurementDirectPurchase(id, initialData?.id === id ? initialData.purchase : undefined)
  const purchase = query.data
  const { i18n } = useLingui()
  useClientDocumentTitle(buildDirectPurchaseDocumentTitle(i18n, { id, title: purchase?.title, authorityName: purchase?.authority.name }))
  // Where a purchase mostly leads: the institution's page, the firm's.
  useWarmRouteCode('/procurement/institutions/$cui')
  useWarmRouteCode('/procurement/suppliers/$cui')
  useReleaseUrl(id, purchase)
  // The release off is the API's current state: said as such, never „not found" and never a failed read. Asked only with
  // no purchase and no „not found" to show, as before the tools: a read purchase never looks the error class up.
  const notServed = purchase === undefined && (query.error instanceof DaReleaseOffError || Boolean(initialData?.id === id && initialData.releaseOff && query.isPending))
  // WebMCP (browser only): the reader says what this page says, in the same order.
  useProcurementRecordAgentTools({
    kind: 'direct-purchase',
    id,
    read: purchase
      ? { status: 'ready', purchase }
      : purchase === null
        ? { status: 'not-found' }
        : notServed
          ? { status: 'unavailable-now' }
          : query.isError
            ? { status: 'error' }
            : { status: 'loading' },
  })

  if (purchase) {
    const seed = initialData?.id === id ? initialData : undefined
    return (
      <DirectPurchaseSheet
        key={purchase.id}
        purchase={purchase}
        moving={movesTo(id, purchase) !== null}
        initialContext={seed?.context ?? undefined}
        initialSupplierOwnPage={seed?.supplierOwnPage}
      />
    )
  }
  if (purchase === null) return <DirectPurchaseMissing id={id} />
  if (notServed) return <DirectPurchaseNotServed />
  return (
    <div className="relative w-full overflow-x-clip bg-background">
      <DirectPurchaseHeadPending>
        {query.isError ? (
          <div className="mt-8">
            <HubLoadError onRetry={() => void query.refetch()} />
          </div>
        ) : null}
      </DirectPurchaseHeadPending>
      {query.isError ? null : (
        <RuledFrame className="py-14">
          <HubPending rows={8} />
        </RuledFrame>
      )}
    </div>
  )
}

function DirectPurchaseSheet({
  purchase,
  moving,
  initialContext,
  initialSupplierOwnPage,
}: {
  readonly purchase: DirectPurchase
  /** The address is being replaced by the purchase's own: that page reads the context. */
  readonly moving: boolean
  readonly initialContext?: DpContext
  readonly initialSupplierOwnPage?: SupplierOwnPage
}) {
  // Only while the purchase still has a context to read: a supplier withheld since must not keep its sales from a cached read (D6).
  const readable = contextInputOf(purchase) !== null
  // The head names an offer's redo, found among the purchases around it (a legacy record's are never read): asked with
  // the page. Any other purchase's context waits for a reader within a screen of its band; the place is there until the
  // answer lands.
  const seeksRedo = readable && purchase.money !== null && mayBeRedone(purchase)
  const { ref: contextPlace, inView } = useInView({ rootMargin: '100% 0px', fallbackInView: true })
  const contextQuery = useProcurementDirectPurchaseContext(purchase, !moving && (seeksRedo || inView), initialContext)
  const supplierOwnPage = useProcurementSupplierOwnPage(purchase, initialSupplierOwnPage)
  const context = readable ? (contextQuery.data ?? null) : null
  const day = dayOf(purchase)
  return (
    <div className="relative w-full overflow-x-clip bg-background">
      <DirectPurchaseHead purchase={purchase} redo={redoOf(purchase, context) ?? (seeksRedo ? null : undefined)} />
      <RuledFrame className="py-10 sm:py-14">
        <DirectPurchaseBlock purchase={purchase} year={context?.year ?? (day ? Number(day.slice(0, 4)) : null)} />
      </RuledFrame>
      <DirectPurchaseContextBand
        purchase={purchase}
        context={{ data: readable ? contextQuery.data : null, isError: readable && contextQuery.isError, retry: () => void contextQuery.refetch() }}
        supplierOwnPage={supplierOwnPage}
        place={contextPlace}
      />
    </div>
  )
}

/** The release's purchase a legacy address led to; null when the page stands at its own address. */
function movesTo(id: string, purchase: DirectPurchase): DirectPurchase | null {
  return purchase.money && purchase.id !== id ? purchase : null
}

/**
 * A legacy link whose read led to the release's purchase (direct acquisitions
 * release 1): the URL becomes the release's, in the page's language, the
 * history entry replaced. The purchase is not carried over: the release's
 * page reads its own (D6, root 19 November 2026 — a cache entry written here
 * would outlive the page, kept with the default lifetime the release's query
 * cannot shorten).
 */
function useReleaseUrl(id: string, purchase: DirectPurchase | null | undefined) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // The language itself, not the hook's object: a new object each render would run the effect again.
  const lang = useLinkLanguage()?.lang
  const target = purchase ? movesTo(id, purchase) : null
  useEffect(() => {
    if (!target) return
    const search = lang ? { lang } : undefined
    void navigate({ to: '/procurement/direct-acquisitions/$id', params: { id: target.id }, search, replace: true }).then(() =>
      // The release purchase lives under its own id only: the legacy key never holds it.
      queryClient.removeQueries({ queryKey: procurementDirectPurchaseKeys.purchase(id), exact: true }),
    )
  }, [target, id, lang, navigate, queryClient])
}

/** A release id while the API does not serve the release: not available yet, which says nothing about whether it exists. */
function DirectPurchaseNotServed() {
  return (
    <div className="relative w-full overflow-x-clip bg-background">
      <DirectPurchaseHeadShell>
        <div role="status" className="mt-8 max-w-[60ch]">
          <Clock className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-lg font-semibold text-foreground">
            <Trans>Achiziția nu este disponibilă încă</Trans>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            <Trans>Linkul duce la noua publicare a achizițiilor directe, pe care platforma nu o servește încă. Revino mai târziu.</Trans>
          </p>
        </div>
      </DirectPurchaseHeadShell>
    </div>
  )
}

/** The API answered and has no such record — distinct from a failed read, which says nothing about the record. */
function DirectPurchaseMissing({ id }: { readonly id: string }) {
  return (
    <div className="relative w-full overflow-x-clip bg-background">
      <DirectPurchaseHeadShell>
        <div role="status" className="mt-8 max-w-[60ch]">
          <FileQuestion className="size-6 text-muted-foreground" aria-hidden="true" />
          <p className="mt-3 text-lg font-semibold text-foreground">
            <Trans>Achiziția nu a fost găsită</Trans>
          </p>
          <p className="mt-1 text-sm text-muted-foreground">{t`SEAP nu are o achiziție directă cu identificatorul ${id} în datele publicate.`}</p>
        </div>
      </DirectPurchaseHeadShell>
    </div>
  )
}

