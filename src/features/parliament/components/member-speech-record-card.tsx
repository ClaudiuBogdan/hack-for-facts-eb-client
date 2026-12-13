import { BookOpen, ExternalLink } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { ParliamentMemberSpeech } from '@/schemas/parliament'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { parliamentSiteKeys, withParliamentSiteKeys } from '../lib/parliament-list-address'
import { formatVoteDayLong } from '../lib/formatting'

type Props = {
  readonly speech: ParliamentMemberSpeech
  /**
   * Speaker line (global stenograme list) — links to the member's interventii
   * tab. Omitted on the member tab, where the speaker is the page subject.
   */
  readonly speaker?: {
    readonly name: string
    readonly memberId?: string
    readonly groupName?: string
  }
  /**
   * Fallback detail target for a LEGACY row (`$speechKey`). A canonical row
   * ignores it and links into its sitting instead — that page shows the same
   * words with the surrounding debate, which is strictly more useful.
   */
  readonly detailTo?: string
  /**
   * Suppress the date line. Set when the card sits under a sitting heading
   * that already carries the date — repeating it on every card is noise.
   */
  readonly showDate?: boolean
}

/** Longest summary snippet shown on the card before the transcript expander. */
const SNIPPET_MAX = 500

/** Human label for the sitting badge — own chamber vs a joint sitting. */
function sittingBadge(chamber: string | undefined): {
  readonly label: string
  readonly joint: boolean
} {
  if (chamber === 'comun') return { label: i18n._(msg`Ședință comună`), joint: true }
  if (chamber === 'senat') return { label: i18n._(msg`Cameră proprie · Senat`), joint: false }
  if (chamber === 'camera_deputatilor')
    return { label: i18n._(msg`Cameră proprie · Camera Deputaților`), joint: false }
  return { label: i18n._(msg`În plen`), joint: false }
}

/**
 * A speaker-line-only string ("Domnul X:" / "Doamna Y:" with nothing after the
 * colon) carries no substance — it must not become the card's lead text.
 */
function isSpeakerLineOnly(text: string): boolean {
  const remainder = text
    .trim()
    .replace(/^(domnul|doamna|dl\.?|dna\.?)\b[^:]*:\s*/i, '')
  return remainder.trim().length === 0
}

/** First substantive (non-empty, non-speaker-line) line of a transcript. */
function firstSubstantiveLine(text: string | undefined): string | undefined {
  if (!text) return undefined
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || isSpeakerLineOnly(line)) continue
    return line
  }
  return undefined
}

/**
 * Pick the card's lead text. Cards LEAD WITH THE SUMMARY (title is NULL for
 * ~80% of rows and, on Senate, an ugly sitting header) — but a speaker-line-only
 * summary ("Domnul X:") is treated as empty; fall back in order to the first
 * substantive transcript line, then the title, then an honest placeholder.
 */
function leadText(speech: ParliamentMemberSpeech): string {
  const summary = speech.summary?.trim()
  if (summary && !isSpeakerLineOnly(summary)) return summary
  const fromTranscript = firstSubstantiveLine(speech.fullText)
  if (fromTranscript) return fromTranscript
  const title = speech.title?.trim()
  if (title) return title
  return i18n._(msg`(conținut indisponibil în rezumat)`)
}

function snippet(text: string): string {
  if (text.length <= SNIPPET_MAX) return text
  return `${text.slice(0, SNIPPET_MAX).trimEnd()}…`
}

/**
 * The sitting-reader target for a CANONICAL turn: the full transcript, scrolled
 * to and highlighting this contribution. Only minted when the row is canonical
 * AND names its sitting — see `canonicalPointers`.
 */
function sittingTarget(
  speech: ParliamentMemberSpeech,
): { sessionKey: string; interventie: string } | undefined {
  if (!speech.isCanonical || !speech.sessionKey) return undefined
  return { sessionKey: speech.sessionKey, interventie: speech.speechKey }
}

/** One speech TURN in the interventii list: date + sitting badge + summary +
 * an expandable verbatim transcript + a source-honest stenogram link. */
export function MemberSpeechRecordCard({
  speech,
  speaker,
  detailTo,
  showDate = true,
}: Props) {
  const locale = useParliamentLocale()
  const badge = sittingBadge(speech.chamber)
  const lead = snippet(leadText(speech))
  const hasSource = Boolean(speech.sourceUrl)
  const isExact = speech.sourceUrlKind === 'exact'
  const sitting = sittingTarget(speech)
  const dateLabel = speech.spokenAt
    ? formatVoteDayLong(speech.spokenAt, locale)
    : t`Dată indisponibilă`

  const dateLinkClassName =
    'text-sm font-semibold text-parliament-link underline underline-offset-4 hover:text-parliament-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus'

  return (
    <article className="border-2 border-parliament-border bg-parliament-card p-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {showDate ? (
          sitting ? (
            <Link
              to="/parlament/stenograme/sedinte/$sessionKey"
              params={{ sessionKey: sitting.sessionKey }}
              search={withParliamentSiteKeys({ interventie: sitting.interventie }) as never}
              className={dateLinkClassName}
            >
              {dateLabel}
            </Link>
          ) : detailTo ? (
            <Link
              to="/parlament/stenograme/$speechKey"
              search={parliamentSiteKeys as never}
              params={{ speechKey: detailTo }}
              className={dateLinkClassName}
            >
              {dateLabel}
            </Link>
          ) : (
            <span className="text-sm font-semibold text-parliament-fg">
              {dateLabel}
            </span>
          )
        ) : null}
        <span
          className="inline-flex items-center border border-parliament-border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide text-parliament-muted"
        >
          {badge.label}
        </span>
      </div>

      {speaker ? (
        <p className="mt-1.5 text-sm text-parliament-muted">
          {speaker.memberId ? (
            <Link
              to="/parlament/membri/$memberId/interventii"
              search={parliamentSiteKeys as never}
              params={{ memberId: speaker.memberId }}
              className="font-semibold text-parliament-fg underline underline-offset-4 hover:text-parliament-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus"
            >
              {speaker.name}
            </Link>
          ) : (
            <span className="font-semibold text-parliament-fg">
              {speaker.name}
            </span>
          )}
          {speaker.groupName ? ` · ${speaker.groupName}` : null}
        </p>
      ) : null}

      <p className="mt-2 whitespace-pre-line text-base leading-7 text-parliament-fg">
        {lead}
      </p>

      <details className="group mt-3">
        <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 text-sm font-semibold text-parliament-link underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus">
          <span className="group-open:hidden">{t`Transcriere completă`}</span>
          <span className="hidden group-open:inline">{t`Ascunde transcrierea`}</span>
        </summary>
        {speech.fullText ? (
          <p className="mt-2 whitespace-pre-wrap border-l-2 border-parliament-border pl-4 text-sm leading-7 text-parliament-fg">
            {speech.fullText}
          </p>
        ) : (
          <p className="mt-2 text-sm leading-7 text-parliament-muted">
            {t`Transcrierea completă nu este încă disponibilă.`}
          </p>
        )}
      </details>

      {sitting ? (
        <div className="mt-3">
          <Link
            to="/parlament/stenograme/sedinte/$sessionKey"
            params={{ sessionKey: sitting.sessionKey }}
            search={withParliamentSiteKeys({ interventie: sitting.interventie }) as never}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-parliament-link underline underline-offset-4 hover:text-parliament-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden />
            <Trans>Vezi în stenograma completă a ședinței</Trans>
          </Link>
        </div>
      ) : null}

      {hasSource ? (
        <div className="mt-3">
          {isExact ? (
            <a
              href={speech.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-parliament-link underline underline-offset-4 hover:text-parliament-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus"
            >
              {t`Vezi în stenogramă (cdep.ro)`}
              <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : (
            <div className="space-y-1">
              <a
                href={speech.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-parliament-link underline underline-offset-4 hover:text-parliament-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-parliament-focus"
              >
                {t`Stenogramele Senatului (senat.ro)`}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
              <p className="text-xs text-parliament-muted">
                {t`Linkul deschide lista stenogramelor; pagina exactă a acestei intervenții trebuie găsită după dată.`}
              </p>
            </div>
          )}
        </div>
      ) : null}
    </article>
  )
}
