import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { CaPartyName } from '../contract-award/contract-award-party'
import { SHOW_MORE_CLASS } from '../home/home-chrome'
import { frameworksCount } from '../../lib/buyer-text'
import { caPartyLabel } from '../../lib/contract-award-model'
import { caKindText } from '../../lib/contract-award-text'
import { categoryOfCode } from '../../lib/home-categories'
import { contractsCount, dayText, moneyText } from '../../lib/home-format'
import { tidyTitle } from '../../lib/home-model'
import { useLinkLanguage } from '@/lib/hooks/use-link-language'
import { cn } from '@/lib/utils'
import { readerShown } from '../../lib/award-marks'
import { isShared, type NoticeGroup, type NoticeRow, type ProfileSide } from '../../lib/notice-groups'

/** Awards as a list of notices: a notice with one contract opens it; one with several says how many, and opens in place. */

const dayWithYear = (day: string) => `${dayText(day)} ${day.slice(0, 4)}`

/** The notice's days fall in two years: each day then says its own. */
const spansYears = (group: NoticeGroup) => group.firstDay?.slice(0, 4) !== group.lastDay?.slice(0, 4)

/** „23 dec. – 30 dec. 2025", „31 dec. 2025 – 30 sept. 2026", or the one day. */
function daysText(group: NoticeGroup): string | null {
  if (!group.firstDay || !group.lastDay) return null
  if (group.firstDay === group.lastDay) return dayWithYear(group.lastDay)
  const from = spansYears(group) ? dayWithYear(group.firstDay) : dayText(group.firstDay)
  const to = dayWithYear(group.lastDay)
  return t`${from} – ${to}`
}

/** Who stands on a row: the winners in an institution's list, the institution in a firm's. */
function otherSide(row: NoticeRow, side: ProfileSide): string {
  if (side === 'firm') return row.buyer ? caPartyLabel(readerShown(row.buyer), 'buyer') : t`Cumpărător nepublicat`
  return row.winners.map((winner) => caPartyLabel(readerShown(winner.shown))).join(', ') || t`Niciun câștigător publicat`
}

/**
 * A notice's other side in one line: the first two parties by name, and how
 * many more there are. A party the API does not name is not counted; past one,
 * the line says „și alții" and no number.
 */
function partiesText(rows: readonly NoticeRow[], side: ProfileSide): string {
  const parties = new Map<string, string>()
  let unnamed: 'none' | 'withheld' | 'unidentified' = 'none'
  for (const row of rows) {
    for (const shown of side === 'firm' ? [row.buyer] : row.winners.map((winner) => winner.shown)) {
      if (shown && shown.kind !== 'withheld' && shown.kind !== 'unidentified') {
        const label = caPartyLabel(readerShown(shown), side === 'firm' ? 'buyer' : 'winner')
        // A foreign winner has a name and no Romanian code: told apart by the name.
        parties.set(('code' in shown && shown.code) || label, label)
      } else if (unnamed !== 'withheld') unnamed = shown?.kind === 'unidentified' ? 'unidentified' : 'withheld'
    }
  }
  const names = [...parties.values()]
  const more = names.length - 2
  const named = names.slice(0, 2).join(', ')
  if (names.length === 0) {
    if (side === 'firm') return t`Cumpărători nepublicați`
    return unnamed === 'unidentified' ? t`Câștigători fără cod românesc` : t`Câștigători nepublicați`
  }
  if (unnamed !== 'none') return t`${named} și alții`
  if (more <= 0) return named
  return `${named} ${
    side === 'firm'
      ? plural(more, { one: 'și încă o instituție', few: 'și încă # instituții', other: 'și încă # de instituții' })
      : plural(more, { one: 'și încă o firmă', few: 'și încă # firme', other: 'și încă # de firme' })
  }`
}

/** The same, each party a link where its page may be opened; a firm's joint win says so. */
function OtherSide({ row, side, year }: { readonly row: NoticeRow; readonly side: ProfileSide; readonly year: number | null }) {
  const language = useLinkLanguage()
  const own = year === null ? {} : { year }
  if (side === 'firm') {
    const others = row.winnerCount - 1
    return (
      <>
        {row.buyer ? <CaPartyName shown={readerShown(row.buyer)} role="buyer" {...own} language={language} /> : t`Cumpărător nepublicat`}
        {others > 0 ? <span> · {plural(others, { one: 'în asociere cu încă o firmă', few: 'în asociere cu încă # firme', other: 'în asociere cu încă # de firme' })}</span> : null}
      </>
    )
  }
  return row.winners.map((winner, index) => (
    <span key={index}>
      {index > 0 ? ', ' : null}
      <CaPartyName shown={readerShown(winner.shown)} role="winner" disclosed={winner.disclosed} {...own} language={language} />
    </span>
  ))
}

/** One record's amount, said as what it is: a limit, the whole of a joint win, an amount still under review. */
function rowMoney(row: NoticeRow, side: ProfileSide): { readonly text: string; readonly note: string | null } {
  const note = [row.underReview ? t`în verificare` : null, isShared(row, side) ? t`toată asocierea` : null].filter(Boolean).join(', ') || null
  if (row.amountLei === null) return { text: '—', note }
  const amount = moneyText(row.amountLei)
  return { text: row.ceiling ? t`cel mult ${amount}` : amount, note }
}

/** The group's money: the sum of what counts; a framework's ceiling as a limit, several as a range; nothing where neither can be said. */
function groupMoney(group: NoticeGroup): string {
  if (group.counted > 0) return moneyText(group.countedLei)
  if (!group.ceilings) return '—'
  const to = moneyText(group.ceilings.to)
  if (group.ceilings.from === group.ceilings.to) return t`cel mult ${to}`
  const from = moneyText(group.ceilings.from)
  return t`plafoane ${from} – ${to}`
}

/** The group's contracts and orders, its framework agreements apart. */
const contractsOf = (group: NoticeGroup) => group.rows.length - group.frameworks

/** How many of the group's contracts its sum holds, when not all: the others are under review, have no amount or, on a firm's page, were won jointly. */
function partSummedText(group: NoticeGroup): string | null {
  const { counted } = group
  if (counted === 0 || counted === contractsOf(group)) return null
  const all = contractsCount(contractsOf(group))
  return counted === 1 ? t`valoarea unuia din ${all}` : t`suma a ${counted} din ${all}`
}

function groupCount(group: NoticeGroup): string {
  const contracts = contractsOf(group)
  return [contracts > 0 ? contractsCount(contracts) : null, group.frameworks > 0 ? frameworksCount(group.frameworks) : null].filter(Boolean).join(', ')
}

function NoticeItem({ group, side, year }: { readonly group: NoticeGroup; readonly side: ProfileSide; readonly year: number | null }) {
  const language = useLinkLanguage()
  const { i18n } = useLingui()
  const [open, setOpen] = useState(false)
  const title = tidyTitle(group.title) ?? (group.cpvCode ? i18n._(categoryOfCode(group.cpvCode).label) : t`Contract atribuit`)
  const single = group.rows.length === 1 ? group.rows[0]! : null
  const parties = partiesText(group.rows, side)
  const money = single ? rowMoney(single, side) : { text: groupMoney(group), note: partSummedText(group) }
  const listId = `notice-${group.key}`
  return (
    <li className="py-4">
      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          {single ? (
            <Link
              to="/procurement/contract-awards/$id"
              params={{ id: single.recordId }}
              search={language}
              className="line-clamp-2 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground"
            >
              {title}
            </Link>
          ) : (
            <p className="line-clamp-2 font-medium text-foreground">{title}</p>
          )}
          <p className="mt-1 text-sm text-muted-foreground">{single ? <OtherSide row={single} side={side} year={year} /> : parties}</p>
        </div>
        <div className="text-sm sm:text-right">
          <p className="font-semibold tabular-nums text-foreground">{money.text}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[daysText(group), single ? (single.contractKind === 'ordinary' ? null : caKindText(single.contractKind)) : null, money.note].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
      {single ? null : (
        <>
          <button
            type="button"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen(!open)}
            className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0"
          >
            {groupCount(group)}
            <ChevronDown className={cn('size-4 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
          </button>
          <ol id={listId} hidden={!open} className="mt-2 border-l-2 border-primary/30 pl-4">
            {group.rows.map((row) => (
              <li key={row.recordId}>
                <Link
                  to="/procurement/contract-awards/$id"
                  params={{ id: row.recordId }}
                  search={language}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-1.5 text-sm hover:underline"
                >
                  <span className="min-w-0 truncate text-foreground">{otherSide(row, side)}</span>
                  <span className="text-right tabular-nums text-foreground">
                    <span className="whitespace-nowrap">{rowMoney(row, side).text}</span>
                    {/* What the amount is stands at every width; the day only where there is room for it. */}
                    <span className="ml-2 text-xs text-muted-foreground max-sm:ml-0 max-sm:block">{rowMoney(row, side).note}</span>
                    <span className="ml-2 text-xs text-muted-foreground max-sm:hidden">
                      {row.awardDay ? (spansYears(group) ? dayWithYear(row.awardDay) : dayText(row.awardDay)) : null}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      )}
    </li>
  )
}

const SHOWN = 8

function moreNoticesText(count: number): string {
  return plural(count, { one: 'Arată încă un anunț', few: 'Arată încă # anunțuri', other: 'Arată încă # de anunțuri' })
}

export function AwardGroups({ groups, side, year }: { readonly groups: readonly NoticeGroup[]; readonly side: ProfileSide; readonly year: number | null }) {
  const [all, setAll] = useState(false)
  const shown = all ? groups : groups.slice(0, SHOWN)
  return (
    <div>
      <ol className="divide-y divide-border/70 border-y border-border/70">
        {shown.map((group) => (
          <NoticeItem key={group.key} group={group} side={side} year={year} />
        ))}
      </ol>
      {groups.length > SHOWN ? (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className={SHOW_MORE_CLASS}>
          {all ? <Trans>Arată mai puține</Trans> : moreNoticesText(groups.length - SHOWN)}
        </button>
      ) : null}
    </div>
  )
}
