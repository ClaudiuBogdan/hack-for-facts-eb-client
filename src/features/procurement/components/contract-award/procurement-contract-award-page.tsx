import { useEffect, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ArrowLeft, Clock, FileQuestion, Files, Gavel, Handshake, Info, Landmark, ShoppingBasket } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { useClientDocumentTitle } from '@/hooks/use-client-document-title'
import { useWarmRouteCode } from '@/hooks/use-warm-route-code'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { useProcurementRecordAgentTools } from '../../agent/use-procurement-agent-tools'
import { CaRecordsOffError, type ContractAwardRead } from '../../api/procurement-contract-award-api'
import { useAwardContext, type AwardContext } from '../../hooks/use-award-context'
import { useContractAward } from '../../hooks/use-procurement-contract-award'
import { drawableMarks } from '../../lib/award-marks'
import { frameworksCount } from '../../lib/buyer-text'
import { canReadPairs, canReadYear, hasBoughtText, isFrameworkKind, isRankable, WINNERS_NAMED } from '../../lib/contract-award-context'
import { changeText, placeText, titleOfAward, yearSpan } from '../../lib/contract-award-context-text'
import { procurementContractAwardKeys } from '../../lib/contract-award-keys'
import { authorityNameOf, caRecordNotes, type ContractAward } from '../../lib/contract-award-model'
import { beforeFloorText, caAmountLabel, caAmountText, caVatText, floorDayText, seapNameText, winnersUnnamedText } from '../../lib/contract-award-text'
import { ordinalText } from '../../lib/direct-purchase-text'
import { countText } from '../../lib/home-format'
import type { HomeSection } from '../../lib/home-links'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { buildContractAwardDocumentTitle } from '../../lib/procurement-page-titles'
import { HomeBand, HomeSectionNav } from '../home/home-section-nav'
import { moneyFact } from '../profile/profile-facts'
import { toBand } from '../profile/to-band'
import { BetweenThem, Bought, CategoryFact, EuFact, InstitutionYearView, NoticeFacts, OffersCompared, OffersFact, SourceLine, WinnersFact } from './award-bands'
import { AwardHead } from './award-head'
import { Fact, SplitBand } from './award-parts'

/**
 * One contract award served from procurement v3
 * (`/procurement/contract-awards/$id`, PROC-KB0Z step 1): what was awarded,
 * by whom, to whom, for how much and when, its lots, what stands around it, and
 * the portal's notice.
 *
 * The id is build-scoped: an earlier build's id still resolves, and the page
 * moves to the current one. An award from before the API's floor exists and is not
 * published yet; an id the API has no award for is not found; the API's
 * switch off is „not available now" — three answers kept apart.
 */

export interface ProcurementContractAwardInitialData {
  /** The direct acquisitions' publication a server render was read under; null: unknown. Absent: not a server render. */
  readonly disclosure?: string | null
  readonly disclosureReadAt?: number
  readonly id: string
  /** Absent: not read on the server (a client-side navigation, or a failed read). */
  readonly read?: ContractAwardRead
  /** The API serves no contract awards now. */
  readonly off?: true
}

export function ProcurementContractAwardPage({ id, initialData }: { readonly id: string; readonly initialData?: ProcurementContractAwardInitialData }) {
  const own = initialData?.id === id ? initialData : undefined
  const query = useContractAward(id, own?.read)
  // A failed read wins over an answer kept from before it: a winner withdrawn since, or the switch turned off, is never
  // shown from an older read.
  const read = query.isError ? undefined : query.data
  const { i18n } = useLingui()
  const award = read?.kind === 'found' ? read.award : null
  useClientDocumentTitle(buildContractAwardDocumentTitle(i18n, { title: award?.title ?? null, authorityName: authorityNameOf(award), awardDay: award?.awardDay ?? null }))
  useWarmRouteCode('/procurement/institutions/$cui')
  useCurrentId(id, read)
  const off = query.error instanceof CaRecordsOffError || (own?.off === true && query.isPending)
  // WebMCP (browser only): the reader says what this page says, in the same order.
  useProcurementRecordAgentTools({
    kind: 'contract-award',
    id,
    read: award
      ? { status: 'ready', award }
      : read?.kind === 'missing'
        ? { status: 'not-found' }
        : read?.kind === 'outside'
          ? { status: 'not-published-yet', floor: read.floor }
          : off
            ? { status: 'unavailable-now' }
            : query.isError
              ? { status: 'error' }
              : { status: 'loading' },
  })

  if (award) return <AwardSheet award={award} />
  if (read?.kind === 'missing')
    return (
      <AwardNotice
        icon={<FileQuestion className="size-6 text-muted-foreground" aria-hidden="true" />}
        title={t`Contractul nu a fost găsit`}
        text={t`Nu există un contract atribuit cu identificatorul ${id} în datele publicate.`}
      />
    )
  if (read?.kind === 'outside')
    return <AwardNotice icon={<Clock className="size-6 text-muted-foreground" aria-hidden="true" />} title={t`Contractul nu este încă publicat`} text={outsideText(read.floor)} />
  if (off) {
    return (
      <AwardNotice
        icon={<Clock className="size-6 text-muted-foreground" aria-hidden="true" />}
        title={t`Contractul nu este disponibil acum`}
        text={t`Platforma nu servește acum contractele atribuite. Revino mai târziu.`}
      />
    )
  }
  return (
    <AwardFrame>
      <div className="mt-8 h-12 w-2/3 animate-pulse bg-muted/70 sm:h-16" aria-hidden="true" />
      {query.isError ? (
        <div className="mt-8">
          <HubLoadError onRetry={() => void query.refetch()} />
        </div>
      ) : (
        <HubPending className="mt-6 max-w-xl" rows={4} />
      )}
    </AwardFrame>
  )
}

/**
 * An id from an earlier build that the API resolved to the current one: the
 * URL becomes the current id, the history entry replaced, and the old key
 * keeps nothing.
 */
function useCurrentId(id: string, read: ContractAwardRead | undefined) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const target = read?.kind === 'found' && read.award.recordId !== id ? read.award.recordId : null
  const lang = useLinkLanguage()?.lang
  useEffect(() => {
    if (!target) return
    void navigate({ to: '/procurement/contract-awards/$id', params: { id: target }, search: lang ? { lang } : undefined, replace: true }).then(() =>
      queryClient.removeQueries({ queryKey: procurementContractAwardKeys.award(id), exact: true }),
    )
  }, [target, id, lang, navigate, queryClient])
}

/** The page's frame while there is no award to show. */
function AwardFrame({ children }: { readonly children: ReactNode }) {
  const language = useLinkLanguage()
  return (
    <div className="relative w-full overflow-x-clip bg-background">
      <section className="relative border-b">
        <TwoLayerLattice idPrefix="contract-award" />
        <RuledFrame className="relative py-10 sm:py-14">
          <Link to="/procurement" search={language} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground sm:min-h-0">
            <ArrowLeft className="size-4" aria-hidden="true" />
            <Trans>Achiziții publice</Trans>
          </Link>
          {children}
        </RuledFrame>
      </section>
    </div>
  )
}

function AwardNotice({ icon, title, text }: { readonly icon: ReactNode; readonly title: string; readonly text: string }) {
  return (
    <AwardFrame>
      <div role="status" className="mt-8 max-w-[60ch]">
        {icon}
        <p className="mt-3 text-lg font-semibold text-foreground">{title}</p>
        <p className="mt-1 text-sm text-muted-foreground">{text}</p>
      </div>
    </AwardFrame>
  )
}

/** What a reader has to know about the value or the parties before using them; nothing when there is nothing to say. */
function Notes({ award }: { readonly award: ContractAward }) {
  const change = changeText(award)
  const notes = [
    ...(award.winnersUnnamed ? [winnersUnnamedText()] : []),
    ...caRecordNotes(award),
    ...(change ? [change] : []),
    ...(award.buyer?.kind === 'company' && award.buyer.fromSeap ? [`${t`Instituția`}: ${seapNameText()}`] : []),
  ]
  if (notes.length === 0) return null
  return (
    <ul className="mt-5 max-w-[70ch] space-y-2 text-sm leading-relaxed text-muted-foreground">
      {notes.map((note) => (
        <li key={note} className="flex gap-2">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{note}</span>
        </li>
      ))}
    </ul>
  )
}

/** The bands that depend on the award, or on what is read around it: one with nothing to show is not on the page, nor in its menu. */
interface Shown {
  readonly chosen: boolean
  readonly bought: boolean
  readonly year: boolean
  readonly pairs: boolean
}

/** Up to four figures of the contract, each leading to the band that explains it. */
function figuresOf(award: ContractAward, around: AwardContext, shown: Shown): readonly HubFact[] {
  const facts: HubFact[] = []
  if (award.amountLei !== null) facts.push({ key: 'value', ...moneyFact(award.amountLei), label: caAmountLabel(award), note: caAmountText(award, true), link: toBand('anuntul') })
  if (award.offersReceived !== null)
    facts.push({
      key: 'offers',
      value: award.offersReceived,
      digits: 0,
      label: t`Oferte primite`,
      note: award.offersOftenFrameworks ? t`adesea numărul acordului-cadru` : award.lots.length > 1 ? t`pentru toate loturile` : null,
      link: toBand('alegerea'),
    })
  const year = around.year.data?.year
  // The only contract of a year has no place among others.
  if (year?.rank && year.total > 1)
    facts.push({
      key: 'rank',
      value: year.rank,
      digits: 0,
      label: year.rank === 1 ? t`Cel mai mare al instituției` : t`Locul după valoare la instituție`,
      note: t`${ordinalText(year.rank)} din ${countText(year.total)}, în ${year.year}`,
      link: toBand('locul'),
    })
  // A joint win has several firms: one firm's history is not theirs.
  const pair = award.winners.length === 1 ? around.pairs.data?.[0]?.pair : null
  if (pair && pair.contracts === 0 && pair.frameworks > 0) {
    facts.push({ key: 'pair', value: pair.frameworks, digits: 0, label: t`Acorduri-cadru între ei`, note: t`din ${DIRECT_COMPARABLE_FROM} încoace`, link: toBand('intre-ei') })
  } else if (pair) {
    facts.push({
      key: 'pair',
      value: pair.contracts,
      digits: 0,
      label: t`Contracte între ei`,
      note: pair.frameworks > 0 ? t`din ${DIRECT_COMPARABLE_FROM}, plus ${frameworksCount(pair.frameworks)}` : t`din ${DIRECT_COMPARABLE_FROM} încoace`,
      link: toBand('intre-ei'),
    })
  } else if (award.winners.length > 1) {
    const band = shown.pairs ? 'intre-ei' : shown.chosen ? 'alegerea' : 'anuntul'
    facts.push({ key: 'firms', value: award.winners.length, digits: 0, label: t`Firme câștigătoare`, note: t`valoarea e a tuturor`, link: toBand(band) })
  }
  return facts
}

/**
 * The award's page: who, to whom, for how much and when, in the head; then a
 * band per question, each in the pinned bar (owner, 29 December 2026;
 * docs/design/procurement/features/contract-award-page.md).
 */
function AwardSheet({ award }: { readonly award: ContractAward }) {
  const { i18n } = useLingui()
  const around = useAwardContext(award)
  // The first band says how the firm was chosen; with no winners left to list it holds the offers alone.
  const listsWinners = award.winners.length > WINNERS_NAMED
  const shown: Shown = {
    chosen: award.offersReceived !== null || listsWinners,
    bought: hasBoughtText(award) || award.cpvCode !== null,
    // Readable, and once read, with something to draw: a failed read says so in the band.
    year: canReadYear(award) && (around.year.data === undefined || drawableMarks(around.year.data.year?.marks ?? []).length > 0),
    // The same: an answer with no figures leaves no band, whatever the reason.
    pairs: canReadPairs(award) && around.pairs.data?.length !== 0,
  }
  const sections: HomeSection[] = [
    ...(shown.chosen ? [{ id: 'alegerea', label: listsWinners ? t`Cum s-a ales` : t`Oferte`, icon: Gavel }] : []),
    ...(shown.bought ? [{ id: 'cumparat', label: t`Ce s-a cumpărat`, icon: ShoppingBasket }] : []),
    ...(shown.year ? [{ id: 'locul', label: t`La instituție`, icon: Landmark }] : []),
    ...(shown.pairs ? [{ id: 'intre-ei', label: t`Instituția și firma`, icon: Handshake }] : []),
    { id: 'anuntul', label: t`Anunțul`, icon: Files },
  ]
  const year = around.year.data?.year
  const facts = figuresOf(award, around, shown)
  const boughtFacts = (
    <dl className="grid gap-6">
      <CategoryFact award={award} />
      <EuFact award={award} />
    </dl>
  )
  return (
    // The pinned bar covers the top of the screen: a control reached backwards stops below it.
    <div className="relative w-full overflow-x-clip bg-background [&_:is(a,button)]:scroll-mt-16">
      <AwardHead award={award}>
        <Notes award={award} />
      </AwardHead>
      <HomeSectionNav title={titleOfAward(award)} sections={sections} />
      {facts.length > 0 ? (
        <section className="border-b" aria-label={t`Cifre-cheie`}>
          <RuledFrame>
            <HubFiguresBand facts={facts} locale={i18n.locale === 'en' ? 'en' : 'ro'} plain arrow="down" />
          </RuledFrame>
        </section>
      ) : null}
      {shown.chosen ? (
        <SplitBand id="alegerea" title={listsWinners ? <Trans>Cum s-a ales firma</Trans> : <Trans>Câte oferte au fost</Trans>}>
          <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
            <OffersFact award={award} />
            <WinnersFact award={award} />
          </dl>
          <OffersCompared award={award} read={around.year.data} />
        </SplitBand>
      ) : null}
      {shown.bought ? (
        // The notice's own words at the right, their facts under the title; the facts alone take the words' place.
        <SplitBand id="cumparat" title={<Trans>Ce s-a cumpărat</Trans>} aside={hasBoughtText(award) ? boughtFacts : undefined}>
          {hasBoughtText(award) ? <Bought award={award} /> : boughtFacts}
        </SplitBand>
      ) : null}
      {shown.year ? (
        <HomeBand id="locul" labelledBy="locul-title">
          <HubSectionHead
            titleId="locul-title"
            title={isFrameworkKind(award.contractKind) ? <Trans>Între acordurile-cadru ale instituției</Trans> : <Trans>Între contractele instituției</Trans>}
            lede={year ? placeText(year, { kind: award.contractKind, rankable: isRankable(award), span: yearSpan(year.year, award.awardsAsOf) }) : null}
          />
          <div className="mt-8">
            <InstitutionYearView award={award} around={around} />
          </div>
        </HomeBand>
      ) : null}
      {shown.pairs ? (
        <HomeBand id="intre-ei" labelledBy="intre-ei-title">
          <HubSectionHead
            titleId="intre-ei-title"
            title={award.winners.length > 1 ? <Trans>Instituția și firmele, din {DIRECT_COMPARABLE_FROM}</Trans> : <Trans>Instituția și firma, din {DIRECT_COMPARABLE_FROM}</Trans>}
          />
          <div className="mt-8">
            <BetweenThem award={award} read={around.pairs} />
          </div>
        </HomeBand>
      ) : null}
      <SplitBand id="anuntul" title={<Trans>Anunțul</Trans>}>
        <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
          <Fact term={caAmountLabel(award)} note={award.amountLei !== null ? caVatText(award.vatBasis) : null}>
            <span className="tabular-nums">{caAmountText(award, true)}</span>
          </Fact>
          <NoticeFacts award={award} />
        </dl>
        <SourceLine award={award} />
      </SplitBand>
    </div>
  )
}

/** An award before the floor: the floor's day when the API names it, else the published period, never a year written here. */
function outsideText(floor: string | null): string {
  if (floor === null) return t`Contractul a fost atribuit înaintea perioadei publicate acum. Contractele mai vechi nu sunt încă publicate.`
  const day = floorDayText(floor)
  return `${t`Contractul a fost atribuit înainte de ${day}.`} ${beforeFloorText(floor)}`
}
