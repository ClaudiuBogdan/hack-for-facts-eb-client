import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Trans, useLingui } from '@lingui/react/macro'
import { ChevronDown } from 'lucide-react'
import { CaPartyName } from '@/features/procurement/components/contract-award/contract-award-party'
import { SHOW_MORE_CLASS } from '@/features/procurement/components/home/home-chrome'
import { frameworksCount } from '@/features/procurement/lib/buyer-text'
import { caPartyLabel } from '@/features/procurement/lib/contract-award-model'
import { caKindText } from '@/features/procurement/lib/contract-award-text'
import { categoryOfCode } from '@/features/procurement/lib/home-categories'
import { contractsCount, dayText, moneyText } from '@/features/procurement/lib/home-format'
import { tidyTitle } from '@/features/procurement/lib/home-model'
import { cn } from '@/lib/utils'
import { readerShown, type AwardRow } from '../shared/award-rows'
import type { NoticeGroup } from './notice-groups'
import type { ProfileSide } from './reads'

/** Awards as a list of notices: a notice with one contract opens it; one with several says how many, and opens in place. */

const dayWithYear = (day: string) => `${dayText(day)} ${day.slice(0, 4)}`

/** „23–30 dec. 2025", or the one day. */
function daysText(group: NoticeGroup): string | null {
  if (!group.firstDay || !group.lastDay) return null
  if (group.firstDay === group.lastDay) return dayWithYear(group.lastDay)
  const from = dayText(group.firstDay)
  const to = dayWithYear(group.lastDay)
  return t`${from} – ${to}`
}

/** Who stands on a row: the winners in an institution's list, the institution in a firm's. */
function otherSide(row: AwardRow, side: ProfileSide): string {
  if (side === 'firm') return row.buyer ? caPartyLabel(readerShown(row.buyer), 'buyer') : t`Cumpărător nepublicat`
  return row.winners.map((winner) => caPartyLabel(readerShown(winner.shown))).join(', ') || t`Niciun câștigător publicat`
}

/**
 * A notice's other side in one line: the first two parties by name, and how
 * many more there are. Only parties with a code of their own are counted; past
 * one without, the line says „și alții" and no number.
 */
function partiesText(rows: readonly AwardRow[], side: ProfileSide): string {
  const parties = new Map<string, string>()
  let uncertain = false
  for (const row of rows) {
    for (const shown of side === 'firm' ? [row.buyer] : row.winners.map((winner) => winner.shown)) {
      const code = shown && 'code' in shown ? shown.code : null
      if (shown && code) parties.set(code, caPartyLabel(readerShown(shown), side === 'firm' ? 'buyer' : 'winner'))
      else uncertain = true
    }
  }
  const names = [...parties.values()]
  const more = names.length - 2
  const named = names.slice(0, 2).join(', ')
  if (names.length === 0) return side === 'firm' ? t`Cumpărători nepublicați` : t`Câștigători fără cod românesc`
  if (uncertain) return t`${named} și alții`
  if (more <= 0) return named
  return `${named} ${side === 'firm' ? plural(more, { one: 'și încă o instituție', few: 'și încă # instituții', other: 'și încă # de instituții' }) : plural(more, { one: 'și încă o firmă', few: 'și încă # firme', other: 'și încă # de firme' })}`
}

/** The same, each party a link where its page may be opened; a firm's joint win says so. */
function OtherSide({ row, side, year }: { readonly row: AwardRow; readonly side: ProfileSide; readonly year: number | null }) {
  const own = year === null ? {} : { year }
  if (side === 'firm') {
    const others = row.winners.length - 1
    return (
      <>
        {row.buyer ? <CaPartyName shown={readerShown(row.buyer)} role="buyer" {...own} /> : t`Cumpărător nepublicat`}
        {others > 0 ? <span> · {plural(others, { one: 'în asociere cu încă o firmă', few: 'în asociere cu încă # firme', other: 'în asociere cu încă # de firme' })}</span> : null}
      </>
    )
  }
  return row.winners.map((winner, index) => (
    <span key={index}>
      {index > 0 ? ', ' : null}
      <CaPartyName shown={readerShown(winner.shown)} role="winner" disclosed={winner.disclosed} {...own} />
    </span>
  ))
}

/** One record's amount, said as what it is: a limit, the whole of a joint win, or an amount still under review. */
function rowMoney(row: AwardRow, side: ProfileSide): { readonly text: string; readonly note: string | null } {
  if (row.amount === null) return { text: '—', note: null }
  const amount = moneyText(row.amount)
  if (row.kind === 'framework_agreement') return { text: t`cel mult ${amount}`, note: null }
  if (!row.counted) return { text: amount, note: t`în verificare` }
  return { text: amount, note: side === 'firm' && row.winners.length > 1 ? t`toată asocierea` : null }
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

function groupCount(group: NoticeGroup): string {
  const contracts = group.rows.length - group.frameworks
  return [contracts > 0 ? contractsCount(contracts) : null, group.frameworks > 0 ? frameworksCount(group.frameworks) : null].filter(Boolean).join(', ')
}

function NoticeItem({ group, side, year }: { readonly group: NoticeGroup; readonly side: ProfileSide; readonly year: number | null }) {
  const { i18n } = useLingui()
  const [open, setOpen] = useState(false)
  const title = tidyTitle(group.title) ?? (group.cpvCode ? i18n._(categoryOfCode(group.cpvCode).label) : t`Contract atribuit`)
  const single = group.rows.length === 1 ? group.rows[0]! : null
  const parties = partiesText(group.rows, side)
  const money = single ? rowMoney(single, side) : { text: groupMoney(group), note: null }
  const listId = `notice-${group.key}`
  return (
    <li className="py-4">
      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0">
          {single ? (
            <Link to="/procurement/contract-awards/$id" params={{ id: single.id }} className="line-clamp-2 font-medium text-foreground underline decoration-border underline-offset-4 transition-colors hover:decoration-foreground">
              {title}
            </Link>
          ) : (
            <p className="line-clamp-2 font-medium text-foreground">{title}</p>
          )}
          <p className="mt-1 text-sm text-muted-foreground">
            {single
              ? <OtherSide row={single} side={side} year={year} />
              : parties}
          </p>
        </div>
        <div className="text-sm sm:text-right">
          <p className="font-semibold tabular-nums text-foreground">{money.text}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{[daysText(group), single ? (single.kind === 'ordinary' ? null : caKindText(single.kind)) : null, money.note].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {single ? null : (
        <>
          <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)} className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-foreground underline-offset-4 hover:underline sm:min-h-0">
            {groupCount(group)}
            <ChevronDown className={cn('size-4 transition-transform motion-reduce:transition-none', open && 'rotate-180')} aria-hidden="true" />
          </button>
          <ol id={listId} hidden={!open} className="mt-2 border-l-2 border-primary/30 pl-4">
            {group.rows.map((row) => (
              <li key={row.id}>
                <Link to="/procurement/contract-awards/$id" params={{ id: row.id }} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 py-1.5 text-sm hover:underline">
                  <span className="min-w-0 truncate text-foreground">{otherSide(row, side)}</span>
                  <span className="whitespace-nowrap tabular-nums text-foreground">
                    {rowMoney(row, side).text}
                    <span className="ml-2 text-xs text-muted-foreground max-sm:hidden">{[rowMoney(row, side).note, row.day ? dayText(row.day) : null].filter(Boolean).join(' · ')}</span>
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
          {all ? <Trans>Arată mai puține</Trans> : <Trans>Arată încă {groups.length - SHOWN} anunțuri</Trans>}
        </button>
      ) : null}
    </div>
  )
}
