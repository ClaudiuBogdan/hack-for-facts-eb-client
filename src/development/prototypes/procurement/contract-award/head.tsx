import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { CaPartyName } from '@/features/procurement/components/contract-award/contract-award-party'
import { caPartyLabel, countryName, type ContractAward } from '@/features/procurement/lib/contract-award-model'
import { caAmountText, caKindText } from '@/features/procurement/lib/contract-award-text'
import { labelText } from '@/features/procurement/lib/direct-purchase-text'
import { moneyText } from '@/features/procurement/lib/home-format'
import { tidyTitle } from '@/features/procurement/lib/home-model'
import { cn } from '@/lib/utils'
import { splitTitle } from './model'
import { buyerCodeOf } from './reads'
import { isCeiling, readerShown } from '../shared/award-rows'
import { awardYear } from './sections'
import { fullDayText, kindMeaning } from './text'

/** The head: where the reader is, what the contract is for, and one sentence with who, to whom, how much and when. */

export function titleOfAward(award: ContractAward): string {
  return tidyTitle(award.title) ?? labelText(award.cpvName) ?? t`Contract atribuit`
}

const sizeOf = (title: string) =>
  title.length <= 48 ? 'text-3xl sm:text-5xl lg:text-6xl' : title.length <= 96 ? 'text-2xl sm:text-4xl lg:text-5xl' : title.length <= 170 ? 'text-xl sm:text-3xl lg:text-4xl' : 'text-lg sm:text-2xl lg:text-3xl'

/** „Achiziții publice / Municipiul Sibiu / Contract": each level a page; on a phone only the step back. */
function Trail({ award }: { readonly award: ContractAward }) {
  const cui = buyerCodeOf(award)
  const year = awardYear(award)
  const institution = award.buyer ? caPartyLabel(readerShown(award.buyer), 'buyer') : null
  return (
    <nav aria-label={t`Ești aici`} className="flex min-w-0 items-center text-sm text-muted-foreground">
      <Link to="/procurement" className={cn('-my-3 inline-flex shrink-0 items-center gap-1.5 py-3 hover:text-foreground', cui && 'max-sm:hidden')}>
        <Trans>Achiziții publice</Trans>
      </Link>
      {cui && institution ? (
        <>
          <span aria-hidden="true" className="mx-2 text-muted-foreground/50 max-sm:hidden">
            /
          </span>
          <Link to="/procurement/institutions/$cui" params={{ cui }} search={year === null ? {} : { year }} className="-my-3 inline-flex min-w-0 items-center gap-1.5 py-3 hover:text-foreground">
            <ArrowLeft className="size-3.5 shrink-0 sm:hidden" aria-hidden="true" />
            <span className="truncate">{institution}</span>
          </Link>
        </>
      ) : null}
      <span aria-hidden="true" className="mx-2 text-muted-foreground/50 max-sm:hidden">
        /
      </span>
      <span className="shrink-0 text-foreground max-sm:hidden">{caKindText(award.contractKind)}</span>
    </nav>
  )
}

/** A foreign firm said as such in a sentence („MAKYOL (firmă din Turcia)"); anyone else as the page says them. */
function WinnerName({ winner, year }: { readonly winner: ContractAward['winners'][number]; readonly year: number | null }) {
  const shown = winner.shown
  if (shown.kind === 'foreign' && shown.name) {
    const country = shown.country ? countryName(shown.country) : null
    return (
      <>
        <span className="font-medium text-foreground">{shown.name}</span> {country ? <Trans>(firmă din {country})</Trans> : <Trans>(firmă străină)</Trans>}
      </>
    )
  }
  return <CaPartyName shown={readerShown(shown)} role="winner" disclosed={winner.disclosed} {...(year === null ? {} : { year })} />
}

/** „A", „A și B", „A, B și încă 2 firme": the winners named, each as the API allows. */
function Winners({ award }: { readonly award: ContractAward }) {
  const year = awardYear(award)
  const named = award.winners.length > 3 ? award.winners.slice(0, 2) : award.winners
  const more = award.winners.length - named.length
  return (
    <>
      {named.map((winner, index) => (
        <span key={`${winner.order ?? 'x'}-${index}`}>
          {index === 0 ? null : index === named.length - 1 && more === 0 ? t` și ` : ', '}
          <WinnerName winner={winner} year={year} />
        </span>
      ))}
      {more > 0 ? <Trans> și încă {more} firme</Trans> : null}
    </>
  )
}

function Sentence({ award }: { readonly award: ContractAward }) {
  const year = awardYear(award)
  const buyer = award.buyer ? <CaPartyName shown={readerShown(award.buyer)} role="buyer" {...(year === null ? {} : { year })} /> : <Trans>O instituție necunoscută</Trans>
  const winners = award.winners.length === 0 ? <Trans>un câștigător nepublicat</Trans> : <Winners award={award} />
  const money = <strong className="font-semibold text-foreground">{award.amountLei !== null ? moneyText(award.amountLei) : caAmountText(award, false)}</strong>
  const day = award.awardDay ? fullDayText(award.awardDay) : null
  const together = award.winners.length > 1 ? <Trans>, în asociere</Trans> : null
  const when = day ? <Trans>, pe {day}</Trans> : null
  const framed = day ? <Trans> din {day}</Trans> : null
  if (isCeiling(award.contractKind)) {
    return (
      <Trans>
        {buyer} poate cumpăra de la {winners}
        {together} cel mult {money}, printr-un acord-cadru{framed}.
      </Trans>
    )
  }
  return (
    <Trans>
      {buyer} a atribuit contractul către {winners}
      {together}, pentru {money}
      {when}.
    </Trans>
  )
}

export function AwardHead({ award, children }: { readonly award: ContractAward; readonly children?: ReactNode }) {
  const { main, rest } = splitTitle(titleOfAward(award))
  const meaning = kindMeaning(award.contractKind)
  return (
    <section className="relative border-b" aria-labelledby="award-title">
      <TwoLayerLattice idPrefix="award" />
      <RuledFrame className="py-10 sm:py-12 lg:py-14">
        <CornerTicks />
        <Trail award={award} />
        <h1 id="award-title" className={cn('mt-6 max-w-5xl font-extrabold leading-[1.02] tracking-tight text-balance text-foreground [overflow-wrap:anywhere]', sizeOf(main))}>
          {main}
          {rest ? <span className="mt-2 block text-base font-semibold leading-snug tracking-normal text-muted-foreground sm:text-xl">{rest}</span> : null}
        </h1>
        <p className="mt-5 max-w-[62ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
          <Sentence award={award} />
        </p>
        {meaning ? <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-muted-foreground">{meaning}</p> : null}
        {children}
        <span className="absolute inset-x-0 top-full z-30 mt-px">
          <CruxMarks />
        </span>
      </RuledFrame>
    </section>
  )
}
