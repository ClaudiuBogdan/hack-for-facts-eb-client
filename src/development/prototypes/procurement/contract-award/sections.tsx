import { useId, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowUpRight, ExternalLink } from 'lucide-react'
import { HUB_CAPTION_CLASS, HubLoadError, HubPending } from '@/features/statistics/components/hub/hub-chrome'
import { CaPartyName } from '@/features/procurement/components/contract-award/contract-award-party'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { OldPortalNote } from '@/features/procurement/components/profile/old-portal-note'
import { useProcedureRouteLabel } from '@/features/procurement/hooks/use-procedure-route-label'
import { caPartyLabel, type ContractAward } from '@/features/procurement/lib/contract-award-model'
import { lotEstimateText, offersHintText } from '@/features/procurement/lib/contract-award-text'
import { labelText } from '@/features/procurement/lib/direct-purchase-text'
import { moneyText } from '@/features/procurement/lib/home-format'
import { analyticsSearch } from '@/features/procurement/lib/home-links'
import { DIRECT_COMPARABLE_FROM } from '@/features/procurement/lib/home-model'
import { cn } from '@/lib/utils'
import { isCeiling, readerShown, type AwardRow } from '../shared/award-rows'
import { MarkList } from '../shared/mark-list'
import { YearMarks } from '../shared/year-marks'
import { FrameworkBar, OfferMarks, OffersColumns, PairLegend, PairYears } from './charts'
import { euFunding, frameworkRoom, isOnlyRecord, isRankable, onlyLot, readableWinners, type NoticeRecords } from './model'
import { buyerCodeOf, type AwardYear, type useCategoryPlace, type useInstitutionYear, type useNotice, type usePairs, type useProcedureOf } from './reads'
import { categoryPlaceText, fullDayText, leiExact, lotsCount, noticeText, offersCount, onlyContractText, pairText, partText, placeText, procedureMeaning, singleOfferText, uncountedText, yearSpan } from './text'

/** The page's parts, each standing on its own read; the variants only arrange them. */

export interface AwardReads {
  readonly year: ReturnType<typeof useInstitutionYear>
  readonly notice: ReturnType<typeof useNotice>
  readonly place: ReturnType<typeof useCategoryPlace>
  readonly procedure: ReturnType<typeof useProcedureOf>
  readonly pairs: ReturnType<typeof usePairs>
}

export const awardYear = (award: ContractAward) => (award.awardDay ? Number(award.awardDay.slice(0, 4)) : null)

const OUT_LINK = 'inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0'

export function Fact({ term, children, note }: { readonly term: ReactNode; readonly children: ReactNode; readonly note?: ReactNode }) {
  return (
    <div className="border-t pt-3">
      <dt className="text-sm text-muted-foreground">{term}</dt>
      <dd className="mt-1 min-w-0 text-base font-medium text-foreground [overflow-wrap:anywhere]">
        {children}
        {note ? <span className="mt-1 block text-sm font-normal leading-relaxed text-muted-foreground">{note}</span> : null}
      </dd>
    </div>
  )
}

/**
 * A text of the notice, opened by the reader: whole in the page from the
 * start, cut on screen to its first lines — or to its `label` alone, for a
 * second text that mostly repeats the first.
 */
export function LongText({ text, label }: { readonly text: string; readonly label?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  // The notice's empty lines say nothing, and a cut text would end on one.
  const lines = text.split('\n').filter((line) => line.trim() !== '')
  const long = label !== undefined || text.length > 420 || lines.length > 5
  return (
    <div>
      <p id={id} className={cn('max-w-[75ch] whitespace-pre-line text-base leading-relaxed text-foreground [overflow-wrap:anywhere]', long && !open && (label === undefined ? 'line-clamp-5' : 'hidden'))}>
        {lines.join('\n')}
      </p>
      {long ? (
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className={SHOW_MORE_CLASS}>
          {open ? <Trans>Arată mai puțin</Trans> : (label ?? <Trans>Arată tot textul</Trans>)}
        </button>
      ) : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────── how it was chosen ──

export function ProcedureFact({ award, read }: { readonly award: ContractAward; readonly read: AwardReads['procedure'] }) {
  const label = useProcedureRouteLabel(read.data ?? null)
  // Nothing is said while it is read, or when no procedure holds the award: an unknown route is no fact.
  if (!label && !read.isPending) return null
  if (buyerCodeOf(award) === null) return null
  return (
    <Fact term={<Trans>Procedura</Trans>} note={label ? procedureMeaning(read.data ?? null) : null}>
      {label ?? <span className="inline-block h-4 w-40 animate-pulse rounded-sm bg-muted" aria-hidden="true" />}
    </Fact>
  )
}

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

export function OffersCompared({ award, year }: { readonly award: ContractAward; readonly year: AwardYear | undefined }) {
  const offers = year?.offers
  if (!offers || award.awardDay === null) return null
  const span = yearSpan(Number(award.awardDay.slice(0, 4)), award.awardsAsOf)
  const sentence = singleOfferText(offers)
  return (
    <div>
      <h3 className={HUB_CAPTION_CLASS}>
        <Trans>Contractele instituției din {span}, după numărul de oferte</Trans>
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{sentence}</p>
      <OffersColumns offers={offers} current={award.offersReceived} label={sentence} className="mt-4 max-w-md" />
    </div>
  )
}

// ─────────────────────────────────────────────────────────────── what was bought ──

export function EuFact({ award }: { readonly award: ContractAward }) {
  const eu = euFunding(award)
  if (!eu) return null
  return <Fact term={<Trans>Bani europeni</Trans>}>{eu.kind === 'none' ? t`Nu, potrivit anunțului` : eu.kind === 'all' ? t`Da, potrivit anunțului` : t`Pentru ${eu.funded} din ${lotsCount(eu.lots)}`}</Fact>
}

export function CategoryFact({ award }: { readonly award: ContractAward }) {
  if (!award.cpvCode) return null
  const name = labelText(award.cpvName)
  return (
    <Fact term={<Trans>Categoria</Trans>}>
      {name ?? t`Fără denumire publicată`} <span className="whitespace-nowrap font-mono text-xs font-normal text-muted-foreground">CPV {award.cpvCode}</span>
    </Fact>
  )
}

const LOTS_SHOWN = 6

/** What the notice says was bought: its description, the only lot's text, or the lots as a list. */
export function Bought({ award }: { readonly award: ContractAward }) {
  const [all, setAll] = useState(false)
  const only = onlyLot(award)
  const lots = all ? award.lots : award.lots.slice(0, LOTS_SHOWN)
  const left = award.lots.length - LOTS_SHOWN
  return (
    <div className="space-y-10">
      {award.description || only?.description ? (
        <div className="space-y-1">
          <LongText text={award.description ?? only!.description!} />
          {award.description && only?.description && only.description !== award.description ? <LongText text={only.description} label={t`Arată și detaliile lotului, din anunț`} /> : null}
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
                  <span className="min-w-0">
                    <span className="block text-base font-medium text-foreground [overflow-wrap:anywhere]">{lot.title ?? labelText(lot.cpvName) ?? t`Fără titlu în SEAP`}</span>
                    {lot.description && lot.description !== lot.title ? <span className="mt-0.5 line-clamp-2 text-sm text-muted-foreground [overflow-wrap:anywhere]">{lot.description}</span> : null}
                  </span>
                  {marks.length > 0 ? <span className="col-start-2 mt-1 text-sm tabular-nums text-muted-foreground sm:col-start-3 sm:mt-0 sm:text-right">{marks.join(' · ')}</span> : null}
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
export function InstitutionYearView({ award, reads }: { readonly award: ContractAward; readonly reads: AwardReads }) {
  if (reads.year.isError) return <HubLoadError onRetry={() => void reads.year.refetch()} />
  if (!reads.year.data) return <HubPending rows={7} />
  const year = reads.year.data.year
  if (!year) return null
  const span = yearSpan(year.year, award.awardsAsOf)
  const cui = buyerCodeOf(award)
  const framework = isCeiling(award.contractKind)
  const national = reads.place.data ? categoryPlaceText(reads.place.data, award.contractKind, span) : null
  const part = partText(year, award.contractKind)
  const title = framework ? t`Acordurile-cadru ale instituției din ${span}` : t`Contractele instituției din ${span}`
  return (
    <div className="grid gap-10 lg:grid-cols-12 lg:gap-12">
      <div className="min-w-0 lg:col-span-7">
        <h3 className={HUB_CAPTION_CLASS}>{title}</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {framework ? <Trans>Fiecare punct e un acord-cadru. Pe scara din stânga, fiecare treaptă e de zece ori mai mare.</Trans> : <Trans>Fiecare punct e un contract. Pe scara din stânga, fiecare treaptă e de zece ori mai mare.</Trans>}
        </p>
        <YearMarks marks={year.marks} from={`${year.year}-01`} currentId={award.recordId} label={placeText(year, { kind: award.contractKind, rankable: isRankable(award), span }) ?? title} className="mt-6" />
        {part ? <p className="mt-3 text-xs leading-relaxed text-muted-foreground">{part}</p> : null}
      </div>
      <div className="min-w-0 lg:col-span-5">
        <h3 className={HUB_CAPTION_CLASS}>
          <Trans>Cele mai mari</Trans>
        </h3>
        <MarkList marks={year.marks} currentId={award.recordId} className="mt-3" />
        {cui ? (
          <Link to="/procurement/analytics" search={analyticsSearch({ tip: framework ? 'acorduri' : 'contracte', cumparator: cui, perioada: year.year, dupa: 'inregistrari' })} className={cn(OUT_LINK, 'mt-3')}>
            {framework ? <Trans>Toate acordurile-cadru ale instituției din {year.year}</Trans> : <Trans>Toate contractele instituției din {year.year}</Trans>}
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : null}
        {national ? <p className="mt-6 border-l-2 border-primary/60 pl-4 text-sm leading-relaxed text-muted-foreground">{national}</p> : null}
      </div>
    </div>
  )
}

function NoticeRow({ row, currentId, note }: { readonly row: AwardRow; readonly currentId: string; readonly note?: string }) {
  const current = row.id === currentId
  const names = row.winners.map((winner) => caPartyLabel(readerShown(winner.shown))).join(', ')
  const grid = 'grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-2.5 text-sm sm:grid-cols-[10rem_minmax(0,1fr)_auto]'
  const body = (
    <>
      <span className="tabular-nums text-muted-foreground max-sm:col-span-2">{row.day ? fullDayText(row.day) : '—'}</span>
      <span className={cn('min-w-0 truncate text-foreground', current && 'font-semibold')}>
        {names}
        {note ? <span className="ml-2 font-normal text-muted-foreground">{note}</span> : null}
        {current ? <span className="ml-2 font-normal text-primary">{t`această pagină`}</span> : null}
      </span>
      <span className={cn('whitespace-nowrap text-right tabular-nums text-foreground', current && 'font-semibold')}>{row.amount !== null ? moneyText(row.amount) : '—'}</span>
    </>
  )
  return current ? (
    <div className={cn(grid, 'bg-primary/5')} aria-current="page">
      {body}
    </div>
  ) : (
    <Link to="/procurement/contract-awards/$id" params={{ id: row.id }} className={cn(grid, 'transition-colors hover:bg-muted/60')}>
      {body}
    </Link>
  )
}

const NOTICE_SHOWN = 8

/**
 * The notice's records: how many are shown, which of them are a sum, and the
 * framework's ceiling apart, drawn as the room its orders were made in.
 * Nothing when the award stands alone in its notice.
 */
export function NoticeFamily({ award, notice }: { readonly award: ContractAward; readonly notice: NoticeRecords | null | undefined }) {
  const [all, setAll] = useState(false)
  if (!notice) return null
  const sentence = noticeText(notice)
  const held = uncountedText(notice)
  const rows = [...notice.frameworks.map((row) => ({ row, note: notice.counted.length > 0 ? t`acord-cadru, plafon` : undefined })), ...[...notice.counted, ...notice.uncounted].map((row) => ({ row, note: undefined }))]
  const shown = all ? rows : rows.slice(0, NOTICE_SHOWN)
  return (
    <div>
      <h3 className={HUB_CAPTION_CLASS}>{frameworkRoom(notice) ? <Trans>Acordul-cadru și comenzile lui</Trans> : <Trans>Din același anunț</Trans>}</h3>
      <p className="mt-1 max-w-[75ch] text-sm leading-relaxed text-muted-foreground">
        {sentence}
        {held ? ` ${held}` : null}
      </p>
      <FrameworkBar notice={notice} currentId={award.recordId} label={sentence} className="mt-5" />
      <ol className="mt-5 divide-y divide-border/70 border-y border-border/70">
        {shown.map(({ row, note }) => (
          <li key={row.id}>
            <NoticeRow row={row} currentId={award.recordId} note={note} />
          </li>
        ))}
      </ol>
      {rows.length > NOTICE_SHOWN ? (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={SHOW_MORE_CLASS}>
          {all ? <Trans>Arată mai puține</Trans> : <Trans>Arată încă {rows.length - NOTICE_SHOWN}</Trans>}
        </button>
      ) : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────── between them ──

export function BetweenThem({ award, read }: { readonly award: ContractAward; readonly read: AwardReads['pairs'] }) {
  const winners = readableWinners(award)
  if (!read.data) return <HubPending rows={4} />
  const year = awardYear(award)
  // Only the winners the page still shows: an answer read for one named before is not used.
  const shown = read.data.flatMap((entry) => {
    const winner = winners.find(({ code }) => code === entry.code)?.winner
    return winner ? [{ ...entry, winner }] : []
  })
  const only = shown.filter(({ pair }) => isOnlyRecord(pair))
  const more = shown.filter(({ pair }) => !isOnlyRecord(pair))
  return (
    <div className="space-y-6">
      {more.length > 0 ? (
        <div className={cn('grid gap-10', more.length > 1 && 'md:grid-cols-2 lg:gap-12')}>
          {more.map(({ code, pair, winner }) => {
            const sentence = pairText(pair, DIRECT_COMPARABLE_FROM)
            return (
              <div key={code} className="min-w-0">
                <p className="text-base">
                  <CaPartyName shown={readerShown(winner.shown)} role="winner" disclosed={winner.disclosed} {...(year === null ? {} : { year })} />
                </p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{sentence}</p>
                {pair.direct > 0 ? <OldPortalNote from={String(DIRECT_COMPARABLE_FROM)} to={String(pair.years[pair.years.length - 1]!.year)} className="mt-1" /> : null}
                <PairYears pair={pair} current={year} label={sentence} className="mt-5 max-w-xl" />
              </div>
            )
          })}
        </div>
      ) : null}
      {more.length > 0 ? <PairLegend pairs={more.map((entry) => entry.pair)} /> : null}
      {only.length > 0 ? <p className="max-w-[62ch] text-base leading-relaxed text-muted-foreground">{onlyContractText(only.map(({ winner }) => caPartyLabel(readerShown(winner.shown))), DIRECT_COMPARABLE_FROM)}</p> : null}
    </div>
  )
}

// ─────────────────────────────────────────────────────────────── source ──

/** Where the record comes from: the notice, its page in SEAP, and what the dates mean. */
export function NoticeFacts({ award }: { readonly award: ContractAward }) {
  const only = onlyLot(award)
  const estimate = award.contractKind === 'ordinary' && only && only.estimatedValue !== null ? only : null
  return (
    <>
      <Fact term={<Trans>Data atribuirii</Trans>}>{award.awardDay ? fullDayText(award.awardDay) : t`nepublicată`}</Fact>
      {estimate ? (
        <Fact term={<Trans>Cât estimase instituția</Trans>}>{estimate.currency?.toUpperCase() === 'RON' ? leiExact(estimate.estimatedValue!) : lotEstimateText(estimate)}</Fact>
      ) : null}
      {award.noticeNo || award.sourceUrl ? (
        <Fact term={<Trans>Anunțul de atribuire</Trans>} note={award.publicationDay ? t`Ultima variantă publicată: ${fullDayText(award.publicationDay)}.` : null}>
          {award.sourceUrl ? (
            <a href={award.sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">
              {award.noticeNo ?? t`Vezi în SEAP`}
              <ExternalLink className="size-3.5" aria-hidden="true" />
              <span className="sr-only"> {t`(se deschide într-o filă nouă)`}</span>
            </a>
          ) : (
            award.noticeNo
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
      {day ? <Trans>Sursa: SEAP, e-licitatie.ro, date din {day}. Valorile sunt cele din contract, nu plăți.</Trans> : <Trans>Sursa: SEAP, e-licitatie.ro. Valorile sunt cele din contract, nu plăți.</Trans>}
    </p>
  )
}

