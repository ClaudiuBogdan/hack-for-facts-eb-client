import { useEffect, useRef } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { EntityAnalyticsFilter } from '@/components/filters/EntityAnalyticsFilter'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useIsMobile } from '@/hooks/use-mobile'
import { keepLanguage } from '@/lib/keep-language'
import { cn } from '@/lib/utils'
import { PublicInstitutionsAgentTools } from '../agent/public-institutions-agent-tools'
import { usePublicInstitutionsPage, type PublicInstitutionsState } from '../hooks/use-public-institutions-page'
import { figuresQueryOptions } from '../api/public-institutions-queries'
import { figuresRead, type Preferences } from '../lib/public-institutions-selection'
import { addsEveryInstitution, coverageText, perInhabitantBaseText, transfersTwiceText } from '../lib/public-institutions-text'
import { PublicInstitutionsBreakdown } from './public-institutions-breakdown'
import { PublicInstitutionsBar, PublicInstitutionsFigures } from './public-institutions-figures'
import { PublicInstitutionsHead } from './public-institutions-head'
import { BREAKDOWN_ID, FILTERS_BUTTON_ID, jumpTo } from '../lib/public-institutions-anchors'
import { PublicInstitutionsRanking } from './public-institutions-ranking'

/**
 * `/public-institutions`: every public institution's expenses or income in a
 * year, ranked, with what they are made of under the ranking (owner, 25
 * November 2026; promoted from the prototype `entities/analytics`, variant
 * `coloana`; design: docs/design/entities/features/public-institutions.md).
 *
 * The head says the selection as its headline and offers the choices most
 * readers make; every other filter is the old page's panel, in a sheet. The
 * address keeps the old page's keys, so its links carry over.
 */

/**
 * What the figures cover, in words beside them and in the server's answer (a pop-up is drawn only in a browser).
 * A total of every institution can count twice the money one public budget passes to another: said in two sentences
 * under that total, the second naming where spending without transfers is, for the same year. Only when the total is
 * there: not while its read is on its way, after it failed, or when it holds no amount for the year (the figures' own
 * read, which the server makes for the HTML). The two totals are never set against each other: the page behind the
 * link says where its own figure comes from. An amount per inhabitant names the population it is divided by, with or
 * without a total, as long as the ranking has rows. Any other selection gets no line.
 */
function FiguresNote({ page }: { readonly page: PublicInstitutionsState }) {
  const { selection } = page
  const series = useQuery(figuresQueryOptions(selection))
  const year = selection.year
  const total =
    year == null || figuresRead(selection) == null || series.isError
      ? null
      : series.data?.find((one) => one.seriesId === 'total')?.data.find((point) => Number(point.x) === year)?.y
  const rows = !page.ranking.isError && (page.ranking.data?.nodes.length ?? 0) > 0
  const said = page.perCapita ? rows : total != null && addsEveryInstitution(selection.filter)
  if (!said) return null
  return (
    <RuledFrame className="border-b py-3">
      <p role="note" className="text-xs leading-5 text-muted-foreground">
        {page.perCapita ? (
          perInhabitantBaseText()
        ) : (
          <>
            {transfersTwiceText()}{' '}
            <Trans>
              Cheltuielile publice fără aceste transferuri sunt pe pagina{' '}
              <Link
                to="/national-budget"
                // The same year as the total above: the national budget's bare page opens on its last whole year.
                search={((previous: Record<string, unknown>) => ({ ...keepLanguage(previous), an: year ?? undefined })) as never}
                className="font-medium text-foreground underline underline-offset-4"
              >
                Bugetul național
              </Link>
              .
            </Trans>
          </>
        )}
      </p>
    </RuledFrame>
  )
}

/** Where the figures come from, once, at the foot. */
function SourceLine({ page }: { readonly page: PublicInstitutionsState }) {
  const { coverage } = page
  const reports =
    page.reports === 'detailed'
      ? t`raportul fiecărei instituții`
      : page.reports === 'secondary'
        ? t`rapoartele ordonatorilor secundari de credite, cu instituțiile din subordine la un loc`
        : t`rapoartele ordonatorilor principali de credite, cu instituțiile din subordine la un loc`
  const reach = coverage && (coverage.status === 'complete' || coverage.status === 'partial') ? coverageText({ year: coverage.year, complete: coverage.status === 'complete', lastMonth: coverage.status === 'partial' ? coverage.lastMonth : null }, page.locale) : null
  return (
    <RuledFrame className="border-t py-8">
      <p className="text-xs leading-5 text-muted-foreground">
        {t`Sursa: execuțiile bugetare lunare publicate de ANAF (extranet)`}; {reports}
        {reach ? `; ${reach}` : ''}.{page.perCapita ? ` ${t`Populația: INS.`}` : ''}
      </p>
    </RuledFrame>
  )
}

/** Every filter, for the few who need them: a side panel on a wide screen, a sheet from the bottom on a phone. */
function FiltersSheet({ page }: { readonly page: PublicInstitutionsState }) {
  const phone = useIsMobile()
  return (
    <Sheet open={page.filtersOpen} onOpenChange={page.setFiltersOpen}>
      <SheetContent
        side={phone ? 'bottom' : 'right'}
        className={cn('flex flex-col gap-0 p-0', phone ? 'h-[88dvh]' : 'w-full max-w-md sm:max-w-md')}
        // Opened from a plain button, not a trigger: the focus goes back to it by hand.
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          document.getElementById(FILTERS_BUTTON_ID)?.focus()
        }}
      >
        <SheetHeader className="border-b px-4 py-3 text-left">
          <SheetTitle className="text-base">{t`Toate filtrele`}</SheetTitle>
          <SheetDescription className="sr-only">{t`Restrânge instituțiile și sumele după loc, clasificație, sector și altele.`}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <EntityAnalyticsFilter currency={page.currency} normalization={page.selection.filter.normalization} showViewSwitch={false} entitiesFirst />
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** The page from its state: the route's, or the design harness's. */
export function PublicInstitutionsView({ page }: { readonly page: PublicInstitutionsState }) {
  // A link that asked for the old page's line items opens at the breakdown, once.
  // A selection with no institution says so once, in the ranking's place: its figures and its breakdown would each say it again
  // (owner, 7 December 2026). Only a read that answered: after a failed one, the ranking shows the error and the rest stays.
  const empty = !page.ranking.isError && page.ranking.data?.pageInfo.totalCount === 0
  const askedForLines = page.view === 'line-items'
  const jumped = useRef(false)
  useEffect(() => {
    const settled = page.ranking.data != null || page.ranking.isError
    // Not while the breakdown is not drawn: the jump waits for it (a switch to the detailed reports draws it).
    if (!askedForLines || jumped.current || !settled || empty) return
    jumped.current = true
    jumpTo(BREAKDOWN_ID)
  }, [askedForLines, page.ranking.data, page.ranking.isError, empty])
  return (
    // Round commas, „ș" and „ț" (`ss03`), as on the landing and /national-budget.
    <div className="relative w-full overflow-x-clip bg-background [font-feature-settings:'ss03']">
      <PublicInstitutionsHead page={page} onFilters={() => page.setFiltersOpen(true)} />
      <PublicInstitutionsBar page={page} sections={!empty} />
      {empty ? null : <PublicInstitutionsFigures page={page} />}
      {empty ? null : <FiguresNote page={page} />}
      <RuledFrame className="py-6 sm:py-8">
        <PublicInstitutionsRanking page={page} />
      </RuledFrame>
      {empty ? null : (
        <div className="border-t">
          <RuledFrame className="py-8 sm:py-10">
            <PublicInstitutionsBreakdown page={page} readNow={askedForLines} />
          </RuledFrame>
        </div>
      )}
      <SourceLine page={page} />
      <FiltersSheet page={page} />
    </div>
  )
}

/**
 * `agentTools`: the page's WebMCP tools, on its own address only (the route); a harness that hosts the page
 * elsewhere registers none, so a tool never navigates away from it.
 */
export function PublicInstitutionsPage({ preferences, agentTools = false }: { readonly preferences: Preferences; readonly agentTools?: boolean }) {
  const page = usePublicInstitutionsPage(preferences)
  return (
    <>
      {agentTools ? <PublicInstitutionsAgentTools page={page} /> : null}
      <PublicInstitutionsView page={page} />
    </>
  )
}
