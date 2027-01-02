import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Button } from '@/components/ui/button'
import { CornerTicks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HubLoadError, HubPending, HubSectionHead, HubWayHome } from '@/features/statistics/components/hub/hub-chrome'
import { metricList } from '../explorer/labels'
import { CatalogSearch } from '../explorer/search/catalog'
import { IndicatorLinks } from './indicator-links'
import { shortcuts, topics } from './starting-points'

/** `absent`: only the catalogue is published, which is an answer and no failure. */
export type ComparisonsState = 'ready' | 'pending' | 'failed' | 'absent'

interface Props {
  /** The release the address pins, which every link here keeps. */
  readonly pin?: string
  readonly comparisons: ComparisonsState
  readonly onRetry: () => void
}

/**
 * `/eurostat`, in the visual language of `/ins`: what there is and the way to it. The search stays at hand down the whole
 * page, and its results take the place of the suggestions. Everything opens at `/eurostat/$code`, where the charts and
 * the maps are; nothing here reads a dataset. The comparisons need a release, in the context above; the search does not.
 */
export function EurostatHub({ pin, comparisons, onRetry }: Props) {
  return (
    // `ss03` is Inter's round commas and quotes, as on the other hubs.
    <div className="relative w-full overflow-x-clip bg-background pb-28 [font-feature-settings:'ss03']">
      <section className="relative">
        <TwoLayerLattice idPrefix="eurostat-hub" />
        <RuledFrame marker="hero" className="px-4 pt-8 pb-7 sm:px-6 sm:pt-12 sm:pb-10">
          <CornerTicks />
          <HubWayHome here={t`Date Eurostat`} />
          <h1 className="mt-4 max-w-[18ch] text-4xl font-extrabold leading-none tracking-[-0.04em] text-balance text-foreground sm:text-6xl">
            <Trans>România și Europa, în date</Trans>
          </h1>
          <p className="mt-4 max-w-[52ch] text-base leading-relaxed text-pretty text-muted-foreground sm:text-lg">
            <Trans>Caută în catalogul Eurostat, în română, în engleză sau după cod.</Trans>
          </p>
        </RuledFrame>
      </section>

      <RuledFrame className="px-0 sm:px-0">
        <CatalogSearch
          open
          page={{
            pin,
            renderSuggestions: (search) => (
              <>
                <Comparisons state={comparisons} onRetry={onRetry} />
                <Shortcuts pin={pin} />
                <Topics onPick={search} />
              </>
            ),
          }}
        />
      </RuledFrame>
    </div>
  )
}

function Band({
  id,
  title,
  lede,
  children,
}: {
  readonly id: string
  readonly title: ReactNode
  readonly lede?: ReactNode
  readonly children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="border-b border-border px-4 py-10 sm:px-6 sm:py-14">
      <HubSectionHead titleId={id} title={title} lede={lede} />
      <div className="mt-6">{children}</div>
    </section>
  )
}

function Comparisons({ state, onRetry }: { readonly state: ComparisonsState; readonly onRetry: () => void }) {
  return (
    <Band
      id="eurostat-comparisons"
      title={<Trans>România față de Uniunea Europeană</Trans>}
      lede={
        state === 'absent' ? (
          <Trans>
            Comparațiile pregătite nu sunt publicate acum. Poți deschide însă pagina fiecărui set de date din catalog.
          </Trans>
        ) : (
          <Trans>Ultimul an cu valori pentru amândouă. Deschide un indicator pentru grafic, hartă și alte țări.</Trans>
        )
      }
    >
      {state === 'ready' ? <IndicatorLinks metrics={metricList()} /> : null}
      {state === 'pending' ? (
        <>
          <p role="status" className="sr-only">
            <Trans>Se încarcă datele Eurostat…</Trans>
          </p>
          <HubPending rows={8} />
        </>
      ) : null}
      {state === 'failed' ? <HubLoadError onRetry={onRetry} /> : null}
    </Band>
  )
}

function Shortcuts({ pin }: { readonly pin?: string }) {
  return (
    <Band id="eurostat-shortcuts" title={<Trans>De aici poți începe</Trans>}>
      <ul className="grid gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
        {shortcuts().map(({ code, title, note }) => (
          // With an odd count, the last one fills the row of two.
          <li key={code} className="bg-background sm:max-lg:last:odd:col-span-2">
            <Link
              to="/eurostat/$code"
              // A page of values is read only when it is opened.
              preload={false}
              params={{ code }}
              search={{ publication: pin }}
              data-result="shortcut"
              className="group block h-full scroll-mt-32 p-4 hover:bg-muted/40 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:p-5"
            >
              <span className="block text-base font-semibold tracking-tight group-hover:text-primary">{title}</span>
              <span className="mt-1 block text-sm text-muted-foreground">{note}</span>
              <span className="mt-2 block font-mono text-xs text-muted-foreground">{code}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Band>
  )
}

function Topics({ onPick }: { readonly onPick: (query: string) => void }) {
  return (
    <Band id="eurostat-topics" title={<Trans>Caută pe domenii</Trans>}>
      <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
        {topics().map(({ label, subjects }) => (
          <div key={label} className="border-t border-border pt-3">
            <dt className="text-sm font-semibold">{label}</dt>
            <dd className="mt-2 flex flex-wrap gap-2">
              {subjects.map((subject) => (
                <Button
                  key={subject}
                  type="button"
                  variant="outline"
                  className="h-11 px-3 font-normal shadow-none md:h-8"
                  onClick={() => onPick(subject)}
                >
                  {subject}
                </Button>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Band>
  )
}
