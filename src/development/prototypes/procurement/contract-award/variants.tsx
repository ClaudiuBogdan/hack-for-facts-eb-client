import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { Files, Gavel, Handshake, Info, Landmark, ShoppingBasket } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ProcurementContractAwardPage } from '@/features/procurement/components/contract-award/procurement-contract-award-page'
import { HomeBand, HomeSectionNav } from '@/features/procurement/components/home/home-section-nav'
import { useContractAward } from '@/features/procurement/hooks/use-procurement-contract-award'
import { caRecordNotes, type ContractAward } from '@/features/procurement/lib/contract-award-model'
import { caAmountLabel, caAmountText, caVatText, seapNameText, winnersUnnamedText } from '@/features/procurement/lib/contract-award-text'
import { ordinalText } from '@/features/procurement/lib/direct-purchase-text'
import { frameworksCount } from '@/features/procurement/lib/buyer-text'
import { countText } from '@/features/procurement/lib/home-format'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import type { HomeSection } from '@/features/procurement/lib/home-links'
import { HubFiguresBand, type HubFact } from '@/features/statistics/components/hub/hub-figures'
import { HubLoadError, HubPending, HubSectionHead } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import { AwardHead, titleOfAward } from './head'
import { jump } from '../shared/jump'
import { PROTOTYPE_MARKER, SamplePicker, useSample } from '../shared/sample-picker'
import { isRankable } from './model'
import { canReadPairs, canReadYear, useCategoryPlace, useInstitutionYear, useNotice, usePairs, useProcedureOf } from './reads'
import { SAMPLES } from './samples'
import { BetweenThem, Bought, CategoryFact, EuFact, Fact, InstitutionYearView, NoticeFacts, NoticeFamily, OffersCompared, OffersFact, ProcedureFact, SourceLine, type AwardReads } from './sections'
import { changeText, placeText, yearSpan } from './text'

/** Reads the picked award and hands it, with what is read around it, to a variant's arrangement. */
function WithAward({ children }: { readonly children: (award: ContractAward, reads: AwardReads) => ReactNode }) {
  const key = useSample(SAMPLES)
  const query = useContractAward(SAMPLES[key].id)
  // A failed read wins over an answer kept from before it: a winner withdrawn since is never shown from an older read.
  const read = query.isError ? undefined : query.data
  const award = read?.kind === 'found' ? read.award : null
  return (
    <TooltipProvider>
      <div className="bg-background" data-dev-marker={PROTOTYPE_MARKER}>
        <SamplePicker title="Contractul" samples={SAMPLES} value={key} />
        {award ? (
          <WithReads key={award.recordId} award={award}>
            {children}
          </WithReads>
        ) : (
          <RuledFrame className="py-14">{query.isError ? <HubLoadError onRetry={() => void query.refetch()} /> : <HubPending rows={8} />}</RuledFrame>
        )}
      </div>
    </TooltipProvider>
  )
}

function WithReads({ award, children }: { readonly award: ContractAward; readonly children: (award: ContractAward, reads: AwardReads) => ReactNode }) {
  const reads: AwardReads = { year: useInstitutionYear(award), notice: useNotice(award), place: useCategoryPlace(award), procedure: useProcedureOf(award), pairs: usePairs(award) }
  return children(award, reads)
}

/** What a reader has to know about the value or the parties before using them; nothing when there is nothing to say. */
function Notes({ award, className }: { readonly award: ContractAward; readonly className?: string }) {
  const change = changeText(award)
  const notes = [
    ...(award.winnersUnnamed ? [winnersUnnamedText()] : []),
    // Under review for its identity or for its amount: the record says only that it is, and what follows from it.
    ...(award.underReview ? [t`Contractul e în verificare: valoarea lui nu intră în niciun total.`] : []),
    ...caRecordNotes({ ...award, underReview: false }),
    ...(change ? [change] : []),
    ...(award.buyer?.kind === 'company' && award.buyer.fromSeap ? [`${t`Instituția`}: ${seapNameText()}`] : []),
  ]
  if (notes.length === 0) return null
  return (
    <ul className={cn('max-w-[70ch] space-y-2 text-sm leading-relaxed text-muted-foreground', className)}>
      {notes.map((note) => (
        <li key={note} className="flex gap-2">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{note}</span>
        </li>
      ))}
    </ul>
  )
}

const valueSize = (text: string) => (text.length > 18 ? 'text-2xl sm:text-5xl' : text.length > 14 ? 'text-3xl sm:text-5xl' : 'text-4xl sm:text-6xl')

/** The amount to the ban, what it is, and whether the source says it holds VAT. */
function Value({ award }: { readonly award: ContractAward }) {
  const text = caAmountText(award, true)
  return (
    <div>
      <p className="text-sm text-muted-foreground">{caAmountLabel(award)}</p>
      <p className={cn('mt-2 font-semibold tabular-nums tracking-tight text-foreground', valueSize(text))}>{text}</p>
      {award.amountLei !== null ? <p className="mt-2 text-sm text-muted-foreground">{caVatText(award.vatBasis)}</p> : null}
    </div>
  )
}

/** The institution's year has a part on the page: readable, and the analysis answers for it. */
const hasYear = (award: ContractAward, reads: AwardReads) => canReadYear(award) && reads.year.data?.year !== null

/** The dealings have a part on the page: readable, and not read to nothing. The part is then absent, the same way whatever the reason. */
const hasPairs = (award: ContractAward, reads: AwardReads) => canReadPairs(award) && !reads.pairs.isError && reads.pairs.data?.length !== 0
const hasBought = (award: ContractAward) => Boolean(award.description) || award.lots.length > 0

/** The award's place in the institution's year, as the band's opening sentence. */
const placeOf = (award: ContractAward, reads: AwardReads) => {
  const year = reads.year.data?.year
  return year ? placeText(year, { kind: award.contractKind, rankable: isRankable(award), span: yearSpan(year.year, award.awardsAsOf) }) : null
}

// ─────────────────────────────────────────────────────────────── the variants ──

/**
 * `fisa`: the direct purchase's sheet for a contract, the shape the owner
 * picked in September. The value, one grid of facts, what was bought; the
 * context after it in a tinted band.
 */
export function AwardFisa() {
  return (
    <WithAward>
      {(award, reads) => (
        <>
          <AwardHead award={award} />
          <RuledFrame className="space-y-14 py-12 sm:py-16">
            <div>
              <Value award={award} />
              <Notes award={award} className="mt-5" />
              <dl className="mt-10 grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
                <ProcedureFact award={award} read={reads.procedure} />
                <OffersFact award={award} />
                <CategoryFact award={award} />
                <NoticeFacts award={award} />
                <EuFact award={award} />
              </dl>
            </div>
            {hasBought(award) ? (
              <section aria-labelledby="award-bought">
                <HubSectionHead titleId="award-bought" title={<Trans>Ce s-a cumpărat</Trans>} />
                <div className="mt-6">
                  <Bought award={award} />
                </div>
              </section>
            ) : null}
            <NoticeFamily award={award} notice={reads.notice.data} />
          </RuledFrame>
          <section className={cn('border-y bg-muted/50', !hasYear(award, reads) && !hasPairs(award, reads) && 'hidden')} aria-label={t`Context`}>
            <RuledFrame className="space-y-16 py-12 sm:py-16">
              {hasYear(award, reads) ? (
                <div>
                  <HubSectionHead title={<Trans>Între contractele instituției</Trans>} lede={placeOf(award, reads)} />
                  <div className="mt-8">
                    <InstitutionYearView award={award} reads={reads} />
                  </div>
                </div>
              ) : null}
              <OffersCompared award={award} year={reads.year.data} />
              {hasPairs(award, reads) ? (
                <div>
                  <HubSectionHead title={award.winners.length > 1 ? <Trans>Instituția și firmele, din {DIRECT_COMPARABLE_FROM}</Trans> : <Trans>Instituția și firma, din {DIRECT_COMPARABLE_FROM}</Trans>} />
                  <div className="mt-6">
                    <BetweenThem award={award} read={reads.pairs} />
                  </div>
                </div>
              ) : null}
            </RuledFrame>
          </section>
          <RuledFrame className="py-8">
            <SourceLine award={award} />
          </RuledFrame>
        </>
      )}
    </WithAward>
  )
}

/** The four figures of the contract, each leading to the band that explains it. */
function figuresOf(award: ContractAward, reads: AwardReads): readonly HubFact[] {
  const facts: HubFact[] = []
  if (award.amountLei !== null) {
    const [scale, digits, unit] = award.amountLei >= 1e9 ? [1e9, 1, t`mld. lei`] : award.amountLei >= 1e6 ? [1e6, 1, t`mil. lei`] : [1, 0, t`lei`]
    facts.push({ key: 'value', value: award.amountLei / scale, digits, unit, label: caAmountLabel(award), note: caAmountText(award, true), link: jump('anuntul') })
  }
  if (award.offersReceived !== null) facts.push({ key: 'offers', value: award.offersReceived, digits: 0, label: t`Oferte primite`, note: award.offersOftenFrameworks ? t`adesea numărul acordului-cadru` : null, link: jump('alegerea') })
  const year = reads.year.data?.year
  if (year?.rank) facts.push({ key: 'rank', value: year.rank, digits: 0, label: year.rank === 1 ? t`Cel mai mare al instituției` : t`Locul după valoare la instituție`, note: t`${ordinalText(year.rank)} din ${countText(year.total)}, în ${year.year}`, link: jump('locul') })
  // A joint win has several firms: one firm's history is not theirs.
  const pair = award.winners.length === 1 ? reads.pairs.data?.[0]?.pair : null
  if (pair) facts.push({ key: 'pair', value: pair.contracts, digits: 0, label: t`Contracte între ei`, note: pair.frameworks > 0 ? t`din ${DIRECT_COMPARABLE_FROM}, plus ${frameworksCount(pair.frameworks)}` : t`din ${DIRECT_COMPARABLE_FROM} încoace`, link: jump('intre-ei') })
  else if (award.winners.length > 1) facts.push({ key: 'firms', value: award.winners.length, digits: 0, label: t`Firme în asociere`, note: t`valoarea e a tuturor`, link: jump(hasPairs(award, reads) ? 'intre-ei' : 'alegerea') })
  return facts
}

/** A band with its title and sentence at the left, as the procurement home sets its own, and what it shows at the right. */
function SplitBand({ id, title, aside, children }: { readonly id: string; readonly title: ReactNode; readonly aside?: ReactNode; readonly children: ReactNode }) {
  return (
    <HomeBand id={id} labelledBy={`${id}-title`}>
      <div className="grid gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="min-w-0 lg:col-span-4">
          <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight text-balance text-foreground sm:text-3xl">
            {title}
          </h2>
          {aside ? <div className="mt-6">{aside}</div> : null}
        </div>
        <div className="min-w-0 space-y-10 lg:col-span-8">{children}</div>
      </div>
    </HomeBand>
  )
}

/**
 * `benzi`: the shape of the institution's and the firm's pages. A pinned bar,
 * four figures that lead to their band, then a band for each question.
 */
export function AwardBenzi() {
  const { i18n } = useLingui()
  const locale = i18n.locale === 'en' ? 'en' : 'ro'
  return (
    <WithAward>
      {(award, reads) => {
        const sections: HomeSection[] = [
          { id: 'alegerea', label: t`Cum s-a ales`, icon: Gavel },
          { id: 'cumparat', label: t`Ce s-a cumpărat`, icon: ShoppingBasket },
          ...(hasYear(award, reads) ? [{ id: 'locul', label: t`La instituție`, icon: Landmark }] : []),
          ...(hasPairs(award, reads) ? [{ id: 'intre-ei', label: t`Instituția și firma`, icon: Handshake }] : []),
          { id: 'anuntul', label: t`Anunțul`, icon: Files },
        ]
        const compared = Boolean(reads.year.data?.offers)
        return (
          <>
            <AwardHead award={award}>
              <Notes award={award} className="mt-5" />
            </AwardHead>
            <HomeSectionNav title={titleOfAward(award)} sections={sections} />
            <section className="border-b" aria-label={t`Cifre-cheie`}>
              <RuledFrame>
                <HubFiguresBand facts={figuresOf(award, reads)} locale={locale} plain arrow="down" />
              </RuledFrame>
            </section>
            <SplitBand id="alegerea" title={<Trans>Cum s-a ales firma</Trans>}>
              <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
                <ProcedureFact award={award} read={reads.procedure} />
                <OffersFact award={award} />
              </dl>
              {compared ? <OffersCompared award={award} year={reads.year.data} /> : null}
            </SplitBand>
            <SplitBand
              id="cumparat"
              title={<Trans>Ce s-a cumpărat</Trans>}
              aside={
                <dl className="grid gap-6">
                  <CategoryFact award={award} />
                  <EuFact award={award} />
                </dl>
              }
            >
              {hasBought(award) ? <Bought award={award} /> : null}
              <NoticeFamily award={award} notice={reads.notice.data} />
            </SplitBand>
            {hasYear(award, reads) ? (
              <HomeBand id="locul" labelledBy="locul-title">
                <HubSectionHead titleId="locul-title" title={<Trans>Între contractele instituției</Trans>} lede={placeOf(award, reads)} />
                <div className="mt-8">
                  <InstitutionYearView award={award} reads={reads} />
                </div>
              </HomeBand>
            ) : null}
            {hasPairs(award, reads) ? (
              <HomeBand id="intre-ei" labelledBy="intre-ei-title">
                <HubSectionHead titleId="intre-ei-title" title={award.winners.length > 1 ? <Trans>Instituția și firmele, din {DIRECT_COMPARABLE_FROM}</Trans> : <Trans>Instituția și firma, din {DIRECT_COMPARABLE_FROM}</Trans>} />
                <div className="mt-8">
                  <BetweenThem award={award} read={reads.pairs} />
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
          </>
        )
      }}
    </WithAward>
  )
}

/** Today's page on the same contract. */
export function AwardAzi() {
  const key = useSample(SAMPLES)
  return (
    <div className="bg-background" data-dev-marker={PROTOTYPE_MARKER}>
      <SamplePicker title="Contractul" samples={SAMPLES} value={key} />
      <ProcurementContractAwardPage id={SAMPLES[key].id} />
    </div>
  )
}
