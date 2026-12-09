import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { HUB_CAPTION_CLASS } from '@/features/statistics/components/hub/hub-chrome'
import { cn } from '@/lib/utils'
import type { ParliamentSpeech } from '@/schemas/parliament'
import { useParliamentLocale } from '../hooks/use-parliament-locale'
import { withParliamentSiteKeys } from '../lib/parliament-list-address'
import { longDay } from '../lib/stenograme-dates'
import { sourceLinkLabel, sourcePrecisionNote } from '../lib/stenogram-presentation'
import { AssemblyMark, STENOGRAME_LIST_CLASS, StenogrameSourceLink } from './stenograme-list-parts'

/**
 * The interventions under their sitting (design B, 9 Dec 2026): the day and the assembly are said once, in the
 * group's head, with the way into the whole sitting; each row is then a speaker and three lines of what was said.
 * The order is the one served. A row's parts that open different things are siblings, never a link in a link: the
 * speaker's page, the turn in its sitting, the official source.
 */

const MAIN_CLASS = 'group col-span-2 flex min-h-11 min-w-0 flex-1 px-1 pb-3 transition-colors hover:bg-muted/40 sm:py-2.5'

/** „Domnul X:" with nothing after the colon is no text (the card's rule today). */
function isSpeakerLineOnly(text: string): boolean {
  return (
    text
      .trim()
      .replace(/^(domnul|doamna|dl\.?|dna\.?)\b[^:]*:\s*/i, '')
      .trim().length === 0
  )
}

/** The row's text: the summary, else the title. The list reads no transcript (it came empty on every row sampled). */
function leadText(speech: ParliamentSpeech): string | null {
  const summary = speech.summary?.trim()
  if (summary && !isSpeakerLineOnly(summary)) return summary.replace(/\s+/g, ' ')
  const title = speech.title?.trim()
  return title ? title : null
}

/** A run of turns from one sitting (or, with no sitting key, one day in one chamber). */
function groupKeyOf(speech: ParliamentSpeech): string {
  return speech.sessionKey ?? `${speech.spokenAt ?? ''}|${speech.chamber ?? ''}`
}

function SpeechRow({ speech }: { readonly speech: ParliamentSpeech }) {
  const lead = leadText(speech)
  const name = speech.speaker?.fullName ?? speech.speakerName
  const text = <span className="line-clamp-3 text-sm leading-relaxed text-foreground/90">{lead ?? t`Text indisponibil în rezumat`}</span>
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] sm:flex sm:items-stretch sm:gap-4" data-steno-row>
      <div className="flex min-h-11 min-w-0 items-center gap-x-2 px-1 sm:w-56 sm:shrink-0 sm:flex-col sm:items-start sm:justify-center sm:gap-0 sm:py-2">
        {speech.speaker ? (
          <Link
            to="/parlament/membri/$memberId/interventii"
            params={{ memberId: speech.speaker.mandateKey }}
            search={withParliamentSiteKeys({})}
            className="inline-flex min-h-11 min-w-0 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-6"
          >
            <span className="truncate">{name}</span>
          </Link>
        ) : (
          <span className="truncate text-sm font-medium text-foreground">{name ?? t`Vorbitor nepublicat`}</span>
        )}
        {speech.speaker?.groupName ? <span className="shrink-0 truncate text-xs text-muted-foreground">{speech.speaker.groupName}</span> : null}
      </div>
      {speech.sourceUrl ? (
        <StenogrameSourceLink
          href={speech.sourceUrl}
          label={sourceLinkLabel(undefined, speech.sourceUrlKind, speech.sourceUrl)}
          note={sourcePrecisionNote(speech.sourceUrlKind)}
          className="sm:order-last"
        />
      ) : (
        <span className="sm:order-last sm:w-11" />
      )}
      {/* A turn with a proven place in its sitting opens there, in the full text; an older one opens its own page. */}
      {speech.isCanonical && speech.sessionKey ? (
        <Link
          to="/parlament/stenograme/sedinte/$sessionKey"
          params={{ sessionKey: speech.sessionKey }}
          search={withParliamentSiteKeys({ interventie: speech.speechKey })}
          className={MAIN_CLASS}
        >
          {text}
        </Link>
      ) : (
        <Link to="/parlament/stenograme/$speechKey" params={{ speechKey: speech.speechKey }} search={withParliamentSiteKeys({})} className={MAIN_CLASS}>
          {text}
        </Link>
      )}
    </li>
  )
}

export function StenogrameSpeechGroups({ speeches }: { readonly speeches: readonly ParliamentSpeech[] }) {
  const locale = useParliamentLocale()
  const groups: { key: string; items: ParliamentSpeech[] }[] = []
  for (const speech of speeches) {
    const key = groupKeyOf(speech)
    const last = groups[groups.length - 1]
    if (last && last.key === key) last.items.push(speech)
    else groups.push({ key, items: [speech] })
  }
  return (
    <div data-steno-speeches>
      {groups.map((group, index) => {
        const head = group.items[0]
        if (!head) return null
        return (
          <section key={`${group.key}-${String(index)}`}>
            <div className="flex items-center justify-between gap-3 pt-4">
              <h2 className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-2">
                <span className={HUB_CAPTION_CLASS}>{head.spokenAt ? longDay(head.spokenAt, locale) : t`Dată nepublicată`}</span>
                <AssemblyMark chamber={head.chamber} />
              </h2>
              {head.isCanonical && head.sessionKey ? (
                <Link
                  to="/parlament/stenograme/sedinte/$sessionKey"
                  params={{ sessionKey: head.sessionKey }}
                  search={withParliamentSiteKeys({})}
                  className="inline-flex min-h-11 shrink-0 items-center text-sm font-medium text-foreground underline-offset-4 hover:underline"
                >
                  <Trans>Toată ședința</Trans>
                  <span aria-hidden="true">&nbsp;→</span>
                </Link>
              ) : null}
            </div>
            <ol className={cn(STENOGRAME_LIST_CLASS)}>
              {group.items.map((speech) => (
                <SpeechRow key={speech.speechKey} speech={speech} />
              ))}
            </ol>
          </section>
        )
      })}
    </div>
  )
}
