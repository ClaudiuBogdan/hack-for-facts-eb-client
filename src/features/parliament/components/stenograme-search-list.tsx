import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { cn } from '@/lib/utils'
import type { ParliamentFoundSpeech, ParliamentSpeechExcerpt, ParliamentStenogramSession } from '@/schemas/parliament'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import { excerptParts } from '../lib/stenogram-excerpt'
import { fullDay, longDay } from '../lib/stenograme-dates'
import { sessionTimeSpan, sourceLinkLabel, sourcePrecisionNote, yieldsReading } from '../lib/stenogram-presentation'
import { OtherCaptures, SittingFacts } from './stenograme-journal'
import { AssemblyMark, STENOGRAME_LIST_CLASS, StenogrameSourceLink } from './stenograme-list-parts'

/**
 * The lists under a text search (owner, 22 Dec 2026): flat, best match first as served. A sitting's row has its full
 * date and the speech that matches best; a speech's row has its speaker and its day. Either way the excerpt opens the
 * reader at that turn. The journal by day stays the list without a search: here the days jump, so a month's heading
 * would stand over almost every row.
 */

const EXCERPT_CLASS = 'block min-h-11 px-1 pb-3 pt-1 text-sm leading-relaxed text-foreground/90 transition-colors hover:bg-muted/40'

/** A piece of what was said. Dots stand where it starts or ends inside a sentence; the server mostly cuts between them. */
function Excerpt({ excerpt }: { readonly excerpt: ParliamentSpeechExcerpt }) {
  return (
    <span data-steno-excerpt>
      {/^\s*\p{Ll}/u.test(excerpt.text) ? '… ' : null}
      {excerptParts(excerpt).map((part, index) =>
        part.marked ? (
          <mark key={index} className="bg-transparent font-semibold text-foreground underline decoration-foreground/40 underline-offset-4">
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
      {/[.!?…”"')]\s*$/u.test(excerpt.text) ? null : ' …'}
    </span>
  )
}

function FoundSitting({ session }: { readonly session: ParliamentStenogramSession }) {
  const locale = useParliamentLocale()
  const span = sessionTimeSpan(session)
  const day = session.sessionDate ? fullDay(session.sessionDate, locale) : t`Fără dată publicată`
  const best = session.bestSpeech
  return (
    <li className="py-1.5" data-steno-row data-session-key={session.sessionKey}>
      <div className="flex items-start">
        <div className="min-w-0 flex-1 px-1">
          <div className="flex flex-wrap items-center gap-x-3">
            <h2 className="text-sm font-medium text-foreground">
              {yieldsReading(session.availability) ? (
                <Link
                  to="/parlament/stenograme/sedinte/$sessionKey"
                  params={{ sessionKey: session.sessionKey }}
                  search={withParliamentSiteKeys({})}
                  className="inline-flex min-h-11 items-center underline-offset-4 hover:underline sm:min-h-9"
                >
                  {day}
                </Link>
              ) : (
                <span className="inline-flex min-h-11 items-center sm:min-h-9">{day}</span>
              )}
            </h2>
            <AssemblyMark chamber={session.chamber} />
            {span ? <span className="text-xs tabular-nums text-muted-foreground">{span}</span> : null}
          </div>
          <SittingFacts session={session} />
        </div>
        <StenogrameSourceLink href={session.sourceUrl} label={sourceLinkLabel(session.sourceSystem, session.sourceUrlKind)} note={sourcePrecisionNote(session.sourceUrlKind)} />
      </div>
      {best ? (
        <Link
          to="/parlament/stenograme/sedinte/$sessionKey"
          params={{ sessionKey: session.sessionKey }}
          search={withParliamentSiteKeys({ interventie: best.speechKey })}
          className={EXCERPT_CLASS}
        >
          <span className="font-medium text-foreground">{best.speakerName ?? t`Vorbitor nepublicat`}</span>
          <span aria-hidden="true"> · </span>
          {best.excerpt ? <Excerpt excerpt={best.excerpt} /> : <Trans>Citește intervenția în stenogramă</Trans>}
        </Link>
      ) : null}
      <OtherCaptures keys={session.alternateCaptureKeys ?? []} />
    </li>
  )
}

export function StenogrameSearchList({ sessions }: { readonly sessions: readonly ParliamentStenogramSession[] }) {
  return (
    <ol aria-label={t`Ședințele găsite, cele mai potrivite primele`} className={cn('mt-2', STENOGRAME_LIST_CLASS)} data-steno-search-list>
      {sessions.map((session) => (
        <FoundSitting key={session.sessionKey} session={session} />
      ))}
    </ol>
  )
}

function FoundSpeech({ speech }: { readonly speech: ParliamentFoundSpeech }) {
  const locale = useParliamentLocale()
  const name = speech.speakerName ?? t`Vorbitor nepublicat`
  return (
    <li className="py-1.5" data-steno-row>
      <div className="flex items-start">
        <div className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-3 px-1">
          <h2 className="text-sm font-medium text-foreground">
            {speech.mandateKey ? (
              <Link
                to="/parlament/membri/$memberId/interventii"
                params={{ memberId: speech.mandateKey }}
                search={withParliamentSiteKeys({})}
                className="inline-flex min-h-11 items-center underline-offset-4 hover:underline sm:min-h-9"
              >
                {name}
              </Link>
            ) : (
              name
            )}
          </h2>
          <span className="text-sm text-muted-foreground">{speech.sessionDate ? longDay(speech.sessionDate, locale) : t`Dată nepublicată`}</span>
          <AssemblyMark chamber={speech.chamber} />
        </div>
        <StenogrameSourceLink href={speech.sourceUrl} label={sourceLinkLabel(undefined, speech.sourceUrlKind, speech.sourceUrl)} note={sourcePrecisionNote(speech.sourceUrlKind)} />
      </div>
      <Link
        to="/parlament/stenograme/sedinte/$sessionKey"
        params={{ sessionKey: speech.sessionKey }}
        search={withParliamentSiteKeys({ interventie: speech.speechKey })}
        className={EXCERPT_CLASS}
      >
        {speech.excerpt ? <Excerpt excerpt={speech.excerpt} /> : <Trans>Citește intervenția în stenogramă</Trans>}
      </Link>
    </li>
  )
}

export function StenogrameFoundSpeeches({ speeches }: { readonly speeches: readonly ParliamentFoundSpeech[] }) {
  return (
    <ol aria-label={t`Intervențiile găsite, cele mai potrivite primele`} className={cn('mt-2', STENOGRAME_LIST_CLASS)} data-steno-search-list>
      {speeches.map((speech) => (
        <FoundSpeech key={speech.speechKey} speech={speech} />
      ))}
    </ol>
  )
}
