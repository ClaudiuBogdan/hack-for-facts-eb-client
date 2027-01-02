import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { ArrowLeft } from 'lucide-react'
import { RuledFrame } from '@/components/landing-skin/ruled-frame'
import { CornerTicks, CruxMarks, TwoLayerLattice } from '@/features/landing/components/hero-chrome'
import { CaPartyName } from './contract-award-party'
import { caPartyLabel, countryName, type ContractAward } from '../../lib/contract-award-model'
import { readerShown } from '../../lib/award-marks'
import { awardYearOf, buyerCodeOf, isFrameworkKind, splitTitle, WINNERS_NAMED } from '../../lib/contract-award-context'
import { kindMeaning, titleOfAward } from '../../lib/contract-award-context-text'
import { caAmountText, caKindText, fullDayText } from '../../lib/contract-award-text'
import { moneyText } from '../../lib/home-format'
import { linkedYearSearch } from '../../lib/profile-period'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'

/** The head: where the reader is, what the contract is for, and one sentence with who, to whom, how much and when. */

const sizeOf = (title: string) =>
  title.length <= 48
    ? 'text-3xl sm:text-5xl lg:text-6xl'
    : title.length <= 96
      ? 'text-2xl sm:text-4xl lg:text-5xl'
      : title.length <= 170
        ? 'text-xl sm:text-3xl lg:text-4xl'
        : 'text-lg sm:text-2xl lg:text-3xl'

/** „Achiziții publice / Municipiul Sibiu / Contract": each level a page; on a phone only the step back. */
function Trail({ award }: { readonly award: ContractAward }) {
  const language = useLinkLanguage()
  const cui = buyerCodeOf(award)
  const institution = award.buyer ? caPartyLabel(readerShown(award.buyer), 'buyer') : null
  return (
    <nav aria-label={t`Ești aici`} className="flex min-w-0 items-center text-sm text-muted-foreground">
      <Link to="/procurement" search={language} className={cn('-my-3 inline-flex shrink-0 items-center gap-1.5 py-3 hover:text-foreground', cui && 'max-sm:hidden')}>
        <Trans>Achiziții publice</Trans>
      </Link>
      {cui && institution ? (
        <>
          <span aria-hidden="true" className="mx-2 text-muted-foreground/50 max-sm:hidden">
            /
          </span>
          <Link
            to="/procurement/institutions/$cui"
            params={{ cui }}
            search={{ ...linkedYearSearch('institution', awardYearOf(award)), ...language }}
            className="-my-3 inline-flex min-w-0 items-center gap-1.5 py-3 hover:text-foreground"
          >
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

/** A foreign firm said as such in a sentence („MAKYOL (firmă din Turcia)"), an unnamed partner without its capital; anyone else as the page says them. */
function WinnerName({ winner, year }: { readonly winner: ContractAward['winners'][number]; readonly year: number | null }) {
  const language = useLinkLanguage()
  const shown = winner.shown
  if (shown.kind === 'foreign' && shown.name) {
    const country = shown.country ? countryName(shown.country) : null
    return (
      <>
        <span className="font-medium text-foreground">{shown.name}</span> {country ? <Trans>(firmă din {country})</Trans> : <Trans>(firmă străină)</Trans>}
      </>
    )
  }
  if (shown.kind === 'unidentified' && shown.partner) return <Trans>alt partener</Trans>
  return <CaPartyName shown={readerShown(shown)} role="winner" disclosed={winner.disclosed} {...(year === null ? {} : { year })} language={language} />
}

/** „A", „A și B", „A, B și încă 2 firme": the winners named, each as the API allows. */
function Winners({ award }: { readonly award: ContractAward }) {
  const year = awardYearOf(award)
  const named = award.winners.length > WINNERS_NAMED ? award.winners.slice(0, WINNERS_NAMED - 1) : award.winners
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

/** One sentence: who, to whom, for how much, when. An amount SEAP does not publish is said after it, never inside it. */
function Sentence({ award }: { readonly award: ContractAward }) {
  const language = useLinkLanguage()
  const year = awardYearOf(award)
  const buyer = award.buyer ? (
    <CaPartyName shown={readerShown(award.buyer)} role="buyer" {...(year === null ? {} : { year })} language={language} />
  ) : (
    <Trans>O instituție necunoscută</Trans>
  )
  const winners = award.winners.length === 0 ? <Trans>un câștigător nepublicat</Trans> : <Winners award={award} />
  const day = award.awardDay ? fullDayText(award.awardDay) : null
  const priced = award.amountLei !== null || award.nativeAmount !== null
  const money = <strong className="font-semibold text-foreground">{award.amountLei !== null ? moneyText(award.amountLei) : caAmountText(award, false)}</strong>
  const when = day ? <Trans>, pe {day}</Trans> : null
  if (isFrameworkKind(award.contractKind)) {
    const most = priced ? <Trans>, pentru cel mult {money}</Trans> : null
    return (
      <>
        <Trans>
          {buyer} a atribuit un acord-cadru către {winners}
          {most}
          {when}.
        </Trans>
        {priced ? null : ` ${t`Valoarea maximă nu e publicată.`}`}
      </>
    )
  }
  const together = award.winners.length > 1 ? <Trans>, în asociere</Trans> : null
  const price = priced ? <Trans>, pentru {money}</Trans> : null
  return (
    <>
      <Trans>
        {buyer} a atribuit contractul către {winners}
        {together}
        {price}
        {when}.
      </Trans>
      {priced ? null : ` ${t`Valoarea nu e publicată.`}`}
    </>
  )
}

export function AwardHead({ award, children }: { readonly award: ContractAward; readonly children?: ReactNode }) {
  const { main, rest } = splitTitle(titleOfAward(award))
  const meaning = kindMeaning(award.contractKind)
  return (
    <section className="relative border-b" aria-labelledby="award-title">
      <TwoLayerLattice idPrefix="contract-award" />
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
