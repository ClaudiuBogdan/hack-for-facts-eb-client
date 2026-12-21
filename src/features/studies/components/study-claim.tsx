import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Trans, useLingui } from '@lingui/react/macro'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { formatStudyClaim, formatStudyCount } from '../lib/study-format'
import type { StudyClaim as StudyClaimRecord, StudyLocale, StudySource } from '../registry/study-types'
import { localized } from '../registry/study-types'
import { isPlainActivation, keepStudyLanguage } from './study-links'
import { STUDY_LINK, STUDY_POPOVER_STILL } from './study-theme'
import { findClaim, useStudy } from './use-study'

/** A link inside the card: underlined, so it never depends on colour. */
const CARD_LINK = `text-foreground underline decoration-border decoration-1 underline-offset-2 hover:decoration-foreground ${STUDY_LINK.focus}`

function sourcesOf(sources: readonly StudySource[], ids: readonly string[]): readonly StudySource[] {
  return ids.flatMap((id) => sources.filter((source) => source.id === id))
}

/** The card a number opens: everything the ledger says about it, and the way to its row of the methodology page. */
function ClaimCard({ claim, locale }: { readonly claim: StudyClaimRecord; readonly locale: StudyLocale }) {
  const { study, sources } = useStudy()
  return (
    <div className="flex flex-col gap-3 text-sm leading-5">
      <div>
        <p className="flex items-baseline justify-between gap-3">
          <data value={String(claim.value)} className="text-2xl leading-8 font-semibold tracking-tight tabular-nums">
            {formatStudyClaim(claim, locale)}
          </data>
          <span className="text-xs text-muted-foreground tabular-nums">{claim.id}</span>
        </p>
        <p className="first-letter:uppercase">
          {localized(claim.measure, locale)}, {localized(claim.reference, locale)}
        </p>
        {claim.numerator !== undefined && claim.denominator !== undefined ? (
          <p className="text-xs leading-5 text-muted-foreground tabular-nums">
            {claim.unit === 'ratio' || (claim.unit === 'percent' && claim.value > 100) ? (
              <>{formatStudyCount(claim.numerator, locale)} / {formatStudyCount(claim.denominator, locale)}</>
            ) : (
              <Trans>
                {formatStudyCount(claim.numerator, locale)} din {formatStudyCount(claim.denominator, locale)}
              </Trans>
            )}
          </p>
        ) : null}
      </div>
      <dl className="flex flex-col gap-2 border-t pt-3 text-xs leading-5">
        <div>
          <dt className="text-muted-foreground">
            <Trans>Unde</Trans>
          </dt>
          <dd className="first-letter:uppercase">{localized(claim.geography, locale)}</dd>
        </div>
        {claim.limitations ? (
          <div>
            <dt className="text-muted-foreground">
              <Trans>Ce nu spune cifra</Trans>
            </dt>
            <dd>{localized(claim.limitations, locale)}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-muted-foreground">
            <Trans>Surse</Trans>
          </dt>
          <dd>
            <ul className="flex flex-col gap-1">
              {sourcesOf(sources, claim.sourceIds).map((source) => (
                <li key={source.id}>
                  <a href={source.url} target="_blank" rel="noopener" className={CARD_LINK}>
                    {source.publisher}, {localized(source.title, locale)}
                  </a>{' '}
                  <span className="text-muted-foreground">({source.edition})</span>
                </li>
              ))}
            </ul>
          </dd>
        </div>
      </dl>
      {/* Pinned to the card's lower edge: on a short screen the card scrolls inside itself, and the way to the row must stay in sight. */}
      <p className="sticky -bottom-4 -mx-4 -mb-4 border-t bg-popover px-4 py-1.5">
        <Link search={keepStudyLanguage} to="/studii/$slug/metodologie" params={{ slug: study.slug }} hash={`cifra-${claim.id}`} className={`w-fit ${STUDY_LINK.action} ${STUDY_LINK.focus}`}>
          <Trans>Vezi cifra în metodologie</Trans> <span aria-hidden="true">→</span>
        </Link>
      </p>
    </div>
  )
}

const WEIGHT = {
  /** A number in a sentence of the prose. */
  prose: 'font-semibold',
  /** A number whose words around it already carry the weight (a statement set large). */
  plain: '',
} as const

/**
 * A number from the claim ledger, so the text and the figures can never
 * disagree: `<Claim id="M01.residents" />` prints `68,40%`.
 *
 * On the server it is a link to the number's own row of the methodology page
 * (`#cifra-<id>`), so a reader without script, a crawler and a modified click
 * (a new tab) all get there. With script, a plain click or Enter opens a small
 * card instead (the shadcn popover): the measure, the period, the count behind
 * a share, what the number does not say, its sources, and the same link. The
 * reader checks a number without losing their place. A dotted underline marks
 * it as checkable without turning a paragraph of numbers into one of links.
 */
export function StudyClaim({ id, weight = 'prose' }: { readonly id: string; readonly weight?: keyof typeof WEIGHT }) {
  const { study, claims, locale } = useStudy()
  const { t } = useLingui()
  const [open, setOpen] = useState(false)
  const claim = findClaim(claims, id)
  const value = formatStudyClaim(claim, locale)
  const number = (
    <data value={String(claim.value)} data-claim-id={claim.id}>
      {value}
    </data>
  )
  if (!study.pages.methodology) return <span className={`whitespace-nowrap tabular-nums ${WEIGHT[weight]}`}>{number}</span>
  return (
    // Opening is this component's own (the click below); the popover may only ask to close (Escape, a press outside).
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next) setOpen(false)
      }}
    >
      <PopoverTrigger asChild>
        <Link
          search={keepStudyLanguage}
          to="/studii/$slug/metodologie"
          params={{ slug: study.slug }}
          hash={`cifra-${claim.id}`}
          onClick={(event) => {
            if (!isPlainActivation(event)) return
            event.preventDefault()
            setOpen((current) => !current)
          }}
          className={`whitespace-nowrap text-foreground tabular-nums underline decoration-muted-foreground/70 decoration-dotted decoration-1 underline-offset-4 hover:text-primary hover:decoration-primary hover:decoration-solid aria-expanded:text-primary aria-expanded:decoration-primary aria-expanded:decoration-solid ${WEIGHT[weight]} ${STUDY_LINK.focus}`}
        >
          {number}
        </Link>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={12}
        aria-label={t`${value}: sursă, perioadă și limite`}
        className={`max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[var(--radix-popover-content-available-width)] overflow-y-auto ${STUDY_POPOVER_STILL}`}
      >
        <ClaimCard claim={claim} locale={locale} />
      </PopoverContent>
    </Popover>
  )
}
