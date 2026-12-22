import type { I18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import type { ElectionEvent } from '@/schemas/elections-catalog'
import type { useAnalyticsFormat } from '../../analytics/lib/analytics-format'
import { turnoutOf } from '../../catalog/contest-figures'
import { eventName, officeLabel } from '../../catalog/elections-catalog-text'
import type { ResultFigure } from '../components/result-frame'
import { firstOf, isIncompleteRoster, type Contender, type First } from './contenders'
import { isMayoralties, isPartialElection, leaderOf, type View, type ViewSource } from './election-views'

/** What an election's page says of its result: computed from the figures served, „most votes" and never „winner" or „elected". */

type Format = ReturnType<typeof useAnalyticsFormat>

/** The election's name for a heading: the ballot days have their own line. `local`: one place's referendum. */
export function electionTitle(i18n: I18n, event: ElectionEvent, isLocalReferendum = false): string {
  if (event.family === 'referendum') return isLocalReferendum ? t`Referendum local ${event.year}` : t`Referendum ${event.year}`
  if (event.family === 'local' && isPartialElection(event)) return t`Alegeri locale parțiale ${event.year}`
  if (event.family === 'parliamentary' && isPartialElection(event)) return t`Alegeri parlamentare parțiale ${event.year}`
  return eventName(i18n, event)
}

/** A result as a tab or a column names it. */
export function sourceLabel(i18n: I18n, source: ViewSource): string {
  if (source.kind === 'mayoralties' || isMayoralties(source)) return t`Primăriile`
  if (source.round !== null) return t`Turul ${source.round}`
  if (source.question !== null || source.office.startsWith('referendum')) return t`Întrebarea ${source.key.replace('q', '')}`
  if (source.office === 'chamber') return t`Camera Deputaților`
  if (source.office === 'senate') return t`Senatul`
  if (source.office === 'county_council') return t`Consiliile județene`
  if (source.office === 'local_council') return t`Consiliile locale`
  if (source.office === 'county_council_president') return t`Președinții consiliilor județene`
  if (source.office === 'mayor') return t`Voturile pentru primari`
  return officeLabel(i18n, source.office)
}

const sharesOf = (first: Contender, format: Format) => (first.share === null ? (first.votes === null ? null : format.n(first.votes)) : format.pct(first.share, 2))

/** The order counted before the round was annulled: said as that, never as a result. */
function countedBefore(view: View): First | null {
  return view.source.kind === 'result' ? firstOf({ status: 'held', office: view.source.office }, view.result) : null
}

function parliamentAnswer(view: View, views: readonly View[], format: Format): string | null {
  const led = views.flatMap((item) => {
    const leader = item.measure === 'votes' ? leaderOf(item) : null
    const much = leader?.kind === 'first' ? sharesOf(leader.first, format) : null
    return leader?.kind === 'first' && much !== null ? [{ office: item.source.office, name: leader.first.name, much }] : []
  })
  const chamber = led.find((item) => item.office === 'chamber')
  const senate = led.find((item) => item.office === 'senate')
  if (chamber && senate) {
    return chamber.name === senate.name
      ? t`${chamber.name} a primit cele mai multe voturi la Cameră (${chamber.much}) și la Senat (${senate.much}).`
      : t`${chamber.name} a primit cele mai multe voturi la Cameră (${chamber.much}), iar ${senate.name} la Senat (${senate.much}).`
  }
  const one = led.find((item) => item.office === view.source.office)
  if (one) return one.office === 'senate' ? t`${one.name} a primit cele mai multe voturi la Senat: ${one.much}.` : t`${one.name} a primit cele mai multe voturi la Cameră: ${one.much}.`
  const leader = leaderOf(view)
  if (leader?.kind === 'tie') return view.measure === 'votes' ? t`Egalitate la voturi între primii doi.` : t`Egalitate la mandate între primii doi.`
  if (view.measure !== 'seats' || leader?.kind !== 'first' || leader.first.seats === null) return null
  const seats = format.n(leader.first.seats)
  return view.source.office === 'senate'
    ? t`${leader.first.name} a primit cele mai multe mandate la Senat: ${seats}. Voturile pe partide nu sunt în date.`
    : t`${leader.first.name} a primit cele mai multe mandate la Cameră: ${seats}. Voturile pe partide nu sunt în date.`
}

/** Seven digits in a phone's third of a line. */
export const millionsText = (millions: string) => t({ message: `${millions} mil.`, context: 'a short figure on a phone, e.g. 13.08M' })

/** The sentence under the title; `null` where the figures do not settle one. `views` are the results already read. */
export function electionAnswer(asked: Asked): string | null {
  const answer = answerOf(asked)
  // A vote in a few places: said before any figure of theirs is taken for the country's.
  return isPartialElection(asked.event) ? [t`S-a votat doar în câteva locuri, nu în toată țara.`, answer].filter(Boolean).join(' ') : answer
}

interface Asked {
  readonly event: ElectionEvent
  readonly view: View
  readonly views: readonly View[]
  readonly format: Format
}

function answerOf({ event, view, views, format }: Asked): string | null {
  const { source } = view
  if (event.family === 'referendum') return views.length > 1 ? t`${views.length} întrebări în aceeași zi.` : null
  if (source.day.status === 'annulled') {
    const before = countedBefore(view)
    const much = before?.kind === 'first' ? sharesOf(before.first, format) : null
    return before?.kind === 'first' && much !== null
      ? t`Turul 1 a fost anulat. La numărătoarea de dinaintea anulării, ${before.first.name} avea cele mai multe voturi: ${much}.`
      : t`Alegerile au fost anulate.`
  }
  if (event.family === 'parliamentary') return parliamentAnswer(view, views, format)
  const leader = leaderOf(view)
  if (leader === null) return null
  if (leader.kind === 'tie') return view.measure === 'votes' ? t`Egalitate la voturi între primii doi.` : t`Egalitate la mandate între primii doi.`
  const { first } = leader
  if (isMayoralties(source)) return t`${first.name} a câștigat cele mai multe primării.`
  const much = view.measure === 'votes' ? sharesOf(first, format) : null
  // The runoff's two sides are drawn with their shares: the sentence need not repeat them.
  if (event.family === 'presidential' && source.kind === 'result' && source.round === 2) return t`${first.name} a primit cele mai multe voturi în turul 2.`
  if (much === null) return first.seats === null ? null : t`${first.name} a primit cele mai multe mandate: ${format.n(first.seats)}.`
  if (event.family === 'presidential') return t`${first.name} a primit cele mai multe voturi din primul tur: ${much}.`
  if (source.office === 'county_council') return t`${first.name} a primit cele mai multe voturi pentru consiliile județene: ${much}.`
  if (source.office === 'local_council') return t`${first.name} a primit cele mai multe voturi pentru consiliile locale: ${much}.`
  if (source.office === 'county_council_president') return t`${first.name} a primit cele mai multe voturi pentru președinții consiliilor județene: ${much}.`
  return t`${first.name} a primit cele mai multe voturi: ${much}.`
}

const seatsIn = (view: View) => view.rows.reduce((sum, row) => sum + (row.seats ?? 0), 0)

/** Up to three figures beside the sentence; only counts the data serves. */
export function electionFigures({ event, view, views, format }: Asked): readonly ResultFigure[] {
  const twoDecimals = new Intl.NumberFormat(format.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  // Seven digits do not fit a phone's third; the whole number stands in the ballots' counts.
  const short = (value: number) => (value >= 1_000_000 ? millionsText(twoDecimals.format(value / 1_000_000)) : format.n(value))
  const votedIn = (item: View | undefined, key: string, label: string): readonly ResultFigure[] => {
    const voted = item?.result && turnoutOf(item.result, 'voted')
    return voted ? [{ key, value: short(Number(voted.value)), label, suspect: voted.status === 'SUSPECT' }] : []
  }
  if (event.family === 'presidential') {
    const first = views.find((item) => item.source.kind === 'result' && item.source.round === 1)
    const second = views.find((item) => item.source.kind === 'result' && item.source.round === 2)
    // How many ran is known only from a whole list.
    const ran = first?.result && !isIncompleteRoster(first.result) ? [{ key: 'ran', value: format.n(first.rows.length), label: second ? t`candidați în turul 1` : t`candidați` }] : []
    return second ? [...votedIn(first, 'voted-1', t`au votat în turul 1`), ...votedIn(second, 'voted-2', t`au votat în turul 2`), ...ran] : [...votedIn(first, 'voted-1', t`au votat`), ...ran]
  }
  if (event.family === 'local') {
    const mayors = isMayoralties(view.source)
    const councils = views.find((item) => item.source.office === 'county_council' && item.measure === 'votes')
    return [...(mayors ? [{ key: 'mayors', value: format.n(seatsIn(view)), label: t`primării cu rezultat` }] : votedIn(view, 'voted', t`au votat`)), ...(mayors ? votedIn(councils, 'councils', t`au votat la consiliile județene`) : [])]
  }
  const voted = votedIn(view, 'voted', t`au votat`)
  if (event.family === 'referendum') {
    // Each question has its own count of participants: with several, „Prezența" gives them under the question's name.
    if (views.length > 1) return []
    const registered = view.result && turnoutOf(view.result, 'registered')
    return [...voted, ...(registered ? [{ key: 'registered', value: short(Number(registered.value)), label: t`înscriși pe liste`, suspect: registered.status === 'SUSPECT' }] : [])]
  }
  const seats = views.filter((item) => seatsIn(item) > 0).map((item) => ({
    key: item.source.key,
    value: format.n(seatsIn(item)),
    label: item.source.office === 'chamber' ? t`mandate la Cameră` : item.source.office === 'senate' ? t`mandate la Senat` : t({ message: 'mandate', context: 'seats won in an election' }),
  }))
  const lists = seats.length < 2 && view.measure === 'votes' && view.result && !isIncompleteRoster(view.result) ? [{ key: 'lists', value: format.n(view.rows.length), label: t`liste și candidați` }] : []
  return [...voted, ...seats, ...lists]
}
