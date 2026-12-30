import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight, ExternalLink } from 'lucide-react'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { CaPartyName } from './contract-award-party'
import { SHOW_MORE_CLASS } from '../home/home-chrome'
import { OldPortalNote } from '../profile/old-portal-note'
import type { AwardYearRead } from '../../api/procurement-award-context-api'
import type { AwardContext } from '../../hooks/use-award-context'
import { caPartyLabel, type ContractAward } from '../../lib/contract-award-model'
import { fullDayText, lotEstimateText, offersHintText } from '../../lib/contract-award-text'
import { labelText, leiExact } from '../../lib/direct-purchase-text'
import { analyticsSearch } from '../../lib/home-links'
import { DIRECT_COMPARABLE_FROM } from '../../lib/home-model'
import { readerShown } from '../../lib/award-marks'
import {
  awardYearOf,
  buyerCodeOf,
  descriptionOf,
  euFunding,
  isFrameworkKind,
  isOnlyRecord,
  isRankable,
  onlyLot,
  readableWinners,
  WINNERS_NAMED,
} from '../../lib/contract-award-context'
import { categoryPlaceText, lotsCount, offersCount, onlyContractText, pairText, partText, placeText, singleOfferText, yearSpan } from '../../lib/contract-award-context-text'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { CpvLabel } from '../cpv-label'
import { MarkList } from '../awards/mark-list'
import { YearMarks } from '../awards/year-marks'
import { OfferMarks, OffersColumns, PairLegend, PairYears } from './award-charts'
import { Fact, LongText } from './award-parts'

// ─────────────────────────────────────────────────────────────── how it was chosen ──

export function OffersFact({ award }: { readonly award: ContractAward }) {
  if (award.offersReceived === null) return null
  // A framework's number covers many lots, and a call-off often repeats it: neither is drawn as this contract's offers.
  const drawn = award.contractKind === 'ordinary' && award.lots.length === 1
  return (
    <Fact term={<Trans>Oferte primite</Trans>} note={offersHintText(award)}>
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="tabular-nums">{offersCount(award.offersReceived)}</span>
        {drawn ? <OfferMarks offers={award.offersReceived} /> : null}
      </span>
    </Fact>
  )
}

export function OffersCompared({ award, read }: { readonly award: ContractAward; readonly read: AwardYearRead | undefined }) {
  const offers = read?.offers
  const year = awardYearOf(award)
  if (!offers || year === null) return null
  const span = yearSpan(year, award.awardsAsOf)
  const caption = t`Contractele instituției din ${span}, după numărul de oferte`
  return (
    <div>
      <h3 className={HUB_CAPTION_CLASS}>{caption}</h3>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{singleOfferText(offers)}</p>
      <OffersColumns offers={offers} current={award.offersReceived} label={caption} className="mt-4 max-w-md" />
    </div>
  )
}

/** Every winner, when the head names only the first ones. */
export function WinnersFact({ award }: { readonly award: ContractAward }) {
  const language = useLinkLanguage()
  const year = awardYearOf(award)
  if (award.winners.length <= WINNERS_NAMED) return null
  return (
    <Fact term={<Trans>Firmele câștigătoare</Trans>}>
      <ul className="mt-1 space-y-1">
        {award.winners.map((winner, index) => (
          <li key={`${winner.order ?? 'x'}-${index}`}>
            <CaPartyName shown={readerShown(winner.shown)} role="winner" disclosed={winner.disclosed} {...(year === null ? {} : { year })} language={language} />
          </li>
        ))}
      </ul>
    </Fact>
  )
}

// ─────────────────────────────────────────────────────────────── what was bought ──

export function EuFact({ award }: { readonly award: ContractAward }) {
  const eu = euFunding(award)
  if (!eu) return null
  return (
    <Fact term={<Trans>Bani europeni</Trans>}>
      {eu.kind === 'none' ? t`Nu, potrivit anunțului` : eu.kind === 'all' ? t`Da, potrivit anunțului` : t`Pentru ${eu.funded} din ${lotsCount(eu.lots)}`}
    </Fact>
  )
}

export function CategoryFact({ award }: { readonly award: ContractAward }) {
  if (!award.cpvCode) return null
  const name = labelText(award.cpvName)
  return (
    <Fact term={<Trans>Categoria</Trans>}>
      {name ?? t`Denumirea categoriei nu este disponibilă`} <span className="whitespace-nowrap font-mono text-xs font-normal text-muted-foreground">CPV {award.cpvCode}</span>
    </Fact>
  )
}

const LOTS_SHOWN = 6

/** What the notice says was bought: its description, the only lot's text, or the lots as a list. */
export function Bought({ award }: { readonly award: ContractAward }) {
  const [all, setAll] = useState(false)
  const only = onlyLot(award)
  const description = descriptionOf(award)
  const lots = all ? award.lots : award.lots.slice(0, LOTS_SHOWN)
  const left = award.lots.length - LOTS_SHOWN
  return (
    <div className="space-y-10">
      {description || only?.description ? (
        <div className="space-y-1">
          <LongText text={description ?? only!.description!} />
          {description && only?.description && only.description !== description ? <LongText text={only.description} label={t`Arată și detaliile lotului, din anunț`} /> : null}
        </div>
      ) : null}
      {only || award.lots.length === 0 ? null : (
        <div>
          <h3 className={HUB_CAPTION_CLASS}>{award.lots.length === 1 ? <Trans>Lotul câștigat</Trans> : t`Cele ${lotsCount(award.lots.length)} câștigate`}</h3>
          <ol className="mt-3 divide-y divide-border/70 border-y border-border/70">
            {lots.map((lot) => {
              const marks = [lotEstimateText(lot), lot.euFunded ? t`fonduri europene` : null, lot.cancelled ? t`anulat` : null].filter((mark): mark is string => mark !== null)
              return (
                <li key={lot.order} className="grid grid-cols-[3.5rem_minmax(0,1fr)] gap-x-3 py-3 sm:grid-cols-[3.5rem_minmax(0,1fr)_auto]">
                  <span className="pt-0.5 text-sm tabular-nums text-muted-foreground">{lot.number ? t`Lot ${lot.number}` : null}</span>
                  <div className="min-w-0">
                    <span className="block text-base font-medium text-foreground [overflow-wrap:anywhere]">
                      {lot.title ?? <CpvLabel code={lot.cpvCode} name={lot.cpvName} variant="compact" />}
                    </span>
                    {lot.description && lot.description !== lot.title ? <LongText text={lot.description} size="lot" /> : null}
                  </div>
                  {marks.length > 0 ? (
                    <span className="col-start-2 mt-1 text-sm tabular-nums text-muted-foreground sm:col-start-3 sm:mt-0 sm:text-right">{marks.join(' · ')}</span>
                  ) : null}
                </li>
              )
            })}
          </ol>
          {left > 0 ? (
            <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={SHOW_MORE_CLASS}>
              {all ? <Trans>Arată mai puține</Trans> : <Trans>Arată încă {left}</Trans>}
            </button>
          ) : null}
        </div>
      )}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────── where it stands ──

/** The institution's year around the award: the marks, their ranking, and the award among its kind in the country. */
export function InstitutionYearView({ award, around }: { readonly award: ContractAward; readonly around: AwardContext }) {
  const language = useLinkLanguage()
  if (around.year.isError) return <HubLoadError onRetry={() => void around.year.refetch()} />
  if (!around.year.data) return <HubPending rows={7} />
  const year = around.year.data.year
  if (!year) return null
  const span = yearSpan(year.year, award.awardsAsOf)
  const cui = buyerCodeOf(award)
  const framework = isFrameworkKind(award.contractKind)
  const national = around.category.data ? categoryPlaceText(around.category.data, award.contractKind, span) : null
  const part = partText(year, award.contractKind)
  const title = framework ? t`Acordurile-cadru ale instituției din ${span}` : t`Contractele instituției din ${span}`
  const own = framework ? t`acest acord-cadru` : t`acest contract`
  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
      <div className="min-w-0 lg:col-span-7">
        <h3 className={HUB_CAPTION_CLASS}>{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {framework ? (
            <Trans>Fiecare punct e un acord-cadru. Pe scara din stânga, fiecare treaptă e de zece ori mai mare.</Trans>
          ) : (
            <Trans>Fiecare punct e un contract. Pe scara din stânga, fiecare treaptă e de zece ori mai mare.</Trans>
          )}
        </p>
        <YearMarks
          marks={year.marks}
          from={`${year.year}-01`}
          currentId={award.recordId}
          currentLabel={own}
          label={placeText(year, { kind: award.contractKind, rankable: isRankable(award), span }) ?? title}
          className="mt-6"
        />
        {part ? <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{part}</p> : null}
      </div>
      <div className="min-w-0 lg:col-span-5">
        <h3 className={HUB_CAPTION_CLASS}>
          <Trans>Cele mai mari</Trans>
        </h3>
        <MarkList marks={year.marks} currentId={award.recordId} currentLabel={own} className="mt-3" />
        {cui ? (
          <Link
            to="/procurement/analytics"
            search={{ ...analyticsSearch({ tip: framework ? 'acorduri' : 'contracte', cumparator: cui, perioada: year.year, dupa: 'inregistrari' }), ...language }}
            className={cn(SHOW_MORE_CLASS, 'gap-1')}
          >
            {framework ? <Trans>Toate acordurile-cadru ale instituției din {year.year}</Trans> : <Trans>Toate contractele instituției din {year.year}</Trans>}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
        {national ? <p className="mt-6 border-l-2 border-primary/60 pl-4 text-sm leading-relaxed text-muted-foreground">{national}</p> : null}
      </div>
    </div>
  )
}

// ─────────────────────────────────────────────────────────────── between them ──

export function BetweenThem({ award, read }: { readonly award: ContractAward; readonly read: AwardContext['pairs'] }) {
  const language = useLinkLanguage()
  const winners = readableWinners(award)
  if (read.isError) return <HubLoadError onRetry={() => void read.refetch()} />
  if (!read.data) return <HubPending rows={4} />
  const year = awardYearOf(award)
  // Only the winners the page still shows: an answer read for one named before is not used.
  const shown = read.data.flatMap((entry) => {
    const winner = winners.find(({ code }) => code === entry.code)?.winner
    return winner ? [{ ...entry, winner }] : []
  })
  const only = shown.filter(({ pair }) => isOnlyRecord(pair))
  const more = shown.filter(({ pair }) => !isOnlyRecord(pair))
  // One scale for every firm's lei: the legend says its size once.
  const leiMax = Math.max(0, ...more.flatMap(({ pair }) => pair.years.map((entry) => entry.directLei ?? 0)))
  return (
    <div className="space-y-6">
      {more.length > 0 ? (
        <div className={cn('grid gap-10', more.length > 1 && 'md:grid-cols-2 lg:gap-12')}>
          {more.map(({ code, pair, winner }) => {
            const first = pair.years.find((entry) => entry.year === DIRECT_COMPARABLE_FROM)
            return (
              <div key={code} className="min-w-0">
                <p className="text-base">
                  <CaPartyName shown={readerShown(winner.shown)} role="winner" disclosed={winner.disclosed} {...(year === null ? {} : { year })} language={language} />
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{pairText(pair, DIRECT_COMPARABLE_FROM)}</p>
                {first?.direct ? <OldPortalNote from={String(first.year)} className="mt-1" /> : null}
                <PairYears pair={pair} current={year} leiMax={leiMax} className="mt-5 max-w-xl" />
              </div>
            )
          })}
        </div>
      ) : null}
      {more.length > 0 ? (
        <div className="space-y-2">
          <PairLegend pairs={more.map((entry) => entry.pair)} leiMax={leiMax} />
          {award.winners.length > 1 ? (
            <p className="text-sm text-muted-foreground">
              <Trans>Un contract câștigat în asociere e numărat la fiecare firmă.</Trans>
            </p>
          ) : null}
        </div>
      ) : null}
      {only.length > 0 ? (
        <p className="max-w-[62ch] text-base leading-relaxed text-muted-foreground">
          {onlyContractText(
            only.map(({ winner }) => caPartyLabel(readerShown(winner.shown))),
            DIRECT_COMPARABLE_FROM,
            award.contractKind,
          )}
        </p>
      ) : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────── source ──

/** Where the record comes from: the notice, its page in SEAP, and what the dates mean. */
export function NoticeFacts({ award }: { readonly award: ContractAward }) {
  const only = onlyLot(award)
  const estimate = only && only.estimatedValue !== null ? only : null
  return (
    <>
      <Fact term={<Trans>Data atribuirii</Trans>}>{award.awardDay ? fullDayText(award.awardDay) : t`nepublicată`}</Fact>
      {estimate ? (
        <Fact term={award.contractKind === 'call_off' ? <Trans>Estimarea lotului, în anunț</Trans> : <Trans>Cât estimase instituția</Trans>}>
          {estimate.currency?.toUpperCase() === 'RON' ? leiExact(estimate.estimatedValue!) : lotEstimateText(estimate)}
        </Fact>
      ) : null}
      {award.noticeNo || award.sourceUrl || award.publicationDay ? (
        <Fact term={<Trans>Anunțul de atribuire</Trans>} note={award.publicationDay ? t`Ultima variantă publicată: ${fullDayText(award.publicationDay)}.` : null}>
          {award.sourceUrl ? (
            <a href={award.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
              {award.noticeNo ?? t`Vezi în SEAP`}
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only"> {t`(se deschide într-o filă nouă)`}</span>
            </a>
          ) : (
            (award.noticeNo ?? t`fără număr publicat`)
          )}
        </Fact>
      ) : null}
    </>
  )
}

export function SourceLine({ award }: { readonly award: ContractAward }) {
  const day = award.awardsAsOf ? fullDayText(award.awardsAsOf) : null
  return (
    <p className="max-w-[80ch] text-sm leading-relaxed text-muted-foreground">
      {award.amountLei === null && award.nativeAmount === null ? (
        day ? (
          <Trans>Sursa: SEAP, e-licitatie.ro, date din {day}.</Trans>
        ) : (
          <Trans>Sursa: SEAP, e-licitatie.ro.</Trans>
        )
      ) : isFrameworkKind(award.contractKind) ? (
        day ? (
          <Trans>Sursa: SEAP, e-licitatie.ro, date din {day}. Valoarea e limita acordului-cadru, nu bani cheltuiți.</Trans>
        ) : (
          <Trans>Sursa: SEAP, e-licitatie.ro. Valoarea e limita acordului-cadru, nu bani cheltuiți.</Trans>
        )
      ) : day ? (
        <Trans>Sursa: SEAP, e-licitatie.ro, date din {day}. Valorile sunt cele din contract, nu plăți.</Trans>
      ) : (
        <Trans>Sursa: SEAP, e-licitatie.ro. Valorile sunt cele din contract, nu plăți.</Trans>
      )}
    </p>
  )
}
