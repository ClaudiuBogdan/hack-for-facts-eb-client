import { useState } from 'react'
import type { MouseEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { findClaim, useStudy } from '@/features/studies/components/use-study'
import { formatStudyClaim, formatStudyCount } from '@/features/studies/lib/study-format'
import type { StudyClaim, StudySource } from '@/features/studies/registry/study-types'
import { CARTE_FOCUS, CARTE_NOTE_LINK, CARTE_POPOVER_STILL, useCarteType } from './study-page.carte.theme'

/** A plain primary click or a keyboard activation: the one case the page answers itself instead of the browser. */
export function isPlainActivation(event: MouseEvent): boolean {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey
}

function sourcesOf(sources: readonly StudySource[], ids: readonly string[]): readonly StudySource[] {
  return ids.flatMap((id) => sources.filter((source) => source.id === id))
}

/** The card a number opens: everything the ledger says about it, and the way to its row of the methodology page. */
function ClaimCard({ claim, slug, sources }: { readonly claim: StudyClaim; readonly slug: string; readonly sources: readonly StudySource[] }) {
  return (
    <div className="flex flex-col gap-3 text-sm leading-5">
      <div>
        <p className="flex items-baseline justify-between gap-3">
          <data value={String(claim.value)} className="text-2xl leading-8 font-semibold tracking-tight tabular-nums">
            {formatStudyClaim(claim, 'ro')}
          </data>
          <span className="text-xs text-muted-foreground tabular-nums">{claim.id}</span>
        </p>
        <p className="first-letter:uppercase">
          {claim.measure.ro}, {claim.reference.ro}
        </p>
        {claim.numerator !== undefined && claim.denominator !== undefined ? (
          <p className="text-xs leading-5 text-muted-foreground tabular-nums">
            {formatStudyCount(claim.numerator, 'ro')} din {formatStudyCount(claim.denominator, 'ro')}
          </p>
        ) : null}
      </div>
      <dl className="flex flex-col gap-2 border-t pt-3 text-xs leading-5">
        <div>
          <dt className="text-muted-foreground">Unde</dt>
          <dd className="first-letter:uppercase">{claim.geography.ro}</dd>
        </div>
        {claim.limitations ? (
          <div>
            <dt className="text-muted-foreground">Ce nu spune cifra</dt>
            <dd>{claim.limitations.ro}</dd>
          </div>
        ) : null}
        <div>
          <dt className="text-muted-foreground">Surse</dt>
          <dd>
            <ul className="flex flex-col gap-1">
              {sourcesOf(sources, claim.sourceIds).map((source) => (
                <li key={source.id}>
                  <a href={source.url} target="_blank" rel="noopener" className={CARTE_NOTE_LINK}>
                    {source.publisher}, {source.title.ro}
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
        <Link
          to="/studii/$slug/metodologie"
          params={{ slug }}
          hash={`cifra-${claim.id}`}
          className={`inline-flex min-h-9 w-fit items-center gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline ${CARTE_FOCUS}`}
        >
          Vezi cifra în metodologie <span aria-hidden="true">→</span>
        </Link>
      </p>
    </div>
  )
}

/**
 * A number from the claim ledger. On the server it is what the production page
 * prints: a link to the number's own row of the methodology page, so a reader
 * without script, a crawler and a modified click (new tab) all get there. With
 * script, a plain click or Enter opens a small card instead (the shadcn
 * popover): the measure, the period, the count behind the share, what the
 * number does not say, its sources, and the same link. The reader checks a
 * number without losing their place.
 *
 * `tone="prose"` is a number in a sentence; `tone="cell"` a number in the
 * figure's table, where the column already says what it is.
 */
export function CarteClaim({ id, tone = 'prose' }: { readonly id: string; readonly tone?: 'prose' | 'cell' | 'total' }) {
  const { study, claims, sources } = useStudy()
  const type = useCarteType()
  const [open, setOpen] = useState(false)
  const claim = findClaim(claims, id)
  const value = formatStudyClaim(claim, 'ro')
  const weight = tone === 'prose' ? type.claim : tone === 'total' ? 'font-semibold tabular-nums' : 'tabular-nums'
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
          to="/studii/$slug/metodologie"
          params={{ slug: study.slug }}
          hash={`cifra-${claim.id}`}
          onClick={(event) => {
            if (!isPlainActivation(event)) return
            event.preventDefault()
            setOpen((current) => !current)
          }}
          className={`whitespace-nowrap text-foreground underline decoration-muted-foreground/70 decoration-dotted decoration-1 underline-offset-4 hover:text-primary hover:decoration-primary hover:decoration-solid aria-expanded:text-primary aria-expanded:decoration-primary aria-expanded:decoration-solid ${weight} ${CARTE_FOCUS}`}
        >
          <data value={String(claim.value)} data-claim-id={claim.id}>
            {value}
          </data>
        </Link>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        collisionPadding={12}
        aria-label={`${value}: sursă, perioadă și limite`}
        className={`max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[var(--radix-popover-content-available-width)] overflow-y-auto ${CARTE_POPOVER_STILL}`}
      >
        <ClaimCard claim={claim} slug={study.slug} sources={sources} />
      </PopoverContent>
    </Popover>
  )
}

/**
 * The provenance of a paragraph's numbers, generated from the ledger and never
 * written by hand: what was counted, when, and from which sources. Beside the
 * paragraph, in the margin, on a wide page; under it, behind a hairline, on a
 * narrow one. Limits are not repeated here: the prose states them and the
 * number's card carries them.
 */
export function CarteNote({ claimIds }: { readonly claimIds: readonly string[] }) {
  const { study, claims, sources } = useStudy()
  const cited = claimIds.map((id) => findClaim(claims, id))
  const measures = [...new Set(cited.map((claim) => `${claim.measure.ro}, ${claim.reference.ro}`))]
  const sourceIds = [...new Set(cited.flatMap((claim) => claim.sourceIds))]
  return (
    <div
      role="note"
      className="mt-2 max-w-[40rem] border-l pl-3 text-xs leading-[1.125rem] text-muted-foreground @5xl/carte:mt-0 @5xl/carte:border-l-0 @5xl/carte:pt-2 @5xl/carte:pl-0"
    >
      {measures.map((measure) => (
        <p key={measure} className="text-pretty text-foreground first-letter:uppercase">
          {measure}.
        </p>
      ))}
      <p className="text-pretty">
        {sourceIds.length === 1 ? 'Sursa: ' : 'Surse: '}
        {sourcesOf(sources, sourceIds).map((source, index) => (
          <span key={source.id}>
            {index > 0 ? '; ' : null}
            <Link
              to="/studii/$slug/metodologie"
              params={{ slug: study.slug }}
              hash={`sursa-${source.id}`}
              className={`underline decoration-border decoration-1 underline-offset-2 hover:text-foreground hover:decoration-foreground ${CARTE_FOCUS}`}
            >
              {source.title.ro}
            </Link>
          </span>
        ))}
        .
      </p>
    </div>
  )
}
