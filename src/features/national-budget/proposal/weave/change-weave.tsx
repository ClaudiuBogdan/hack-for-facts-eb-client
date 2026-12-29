import type { CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { type BudgetLine, type Base, change } from '../api/proposal'
import { label } from '../names'
import { PATH, lineLink } from '../navigation'
import { amount, inBillions, percent, sign, tone } from '../numbers'

type ChangeRows = {
  readonly rising: readonly BudgetLine[]
  readonly falling: readonly BudgetLine[]
  readonly base: Base
}

const volume = (lines: readonly BudgetLine[], base: Base) => lines.reduce((sum, row) => sum + change(row.valuesRon, base).delta, 0)

function partition(lines: readonly BudgetLine[], base: Base, peak: number) {
  const sum = volume(lines, base)
  const up = sum > 0
  const byInstitution = lines[0].kind === 'institution'
  // Small entries share a labelled strip. Compute the width from unrounded lei,
  // and leave the net difference empty on the shorter of the two sides.
  const chunks: Array<{ line?: BudgetLine; value: number; count: number }> = []
  let remainder = sum
  for (const [i, line] of lines.entries()) {
    const value = change(line.valuesRon, base).delta
    if (i > 0 && (Math.abs(value) < peak * 0.113 || Math.abs(remainder - value) < peak * 0.111)) break
    chunks.push({ line, value, count: 1 })
    remainder -= value
  }
  const rest = lines.slice(chunks.length)
  if (remainder) chunks.push({ value: remainder, count: lines.length - chunks.length })
  return { lines, up, byInstitution, sum, chunks, rest, base, peak }
}

type Partition = ReturnType<typeof partition>

function MoreChanges({ group }: { readonly group: Partition }) {
  const { rest, up, base } = group
  if (!rest.length) return null
  return (
    <div>
      <h4 className="mb-1 font-semibold">{up ? t`Alte creșteri` : t`Alte scăderi`}</h4>
      {rest.slice(0, 4).map((row) => {
        const { delta } = change(row.valuesRon, base)
        return (
          <Link
            key={row.id}
            {...lineLink(row.id)}
            className="flex items-baseline justify-between gap-4 border-t border-current/15 py-2 hover:underline"
          >
            {label(row)}
            <span className={`shrink-0 font-semibold tabular-nums ${tone(delta)}`}>
              {sign(delta)}
              {amount(Math.abs(delta))}
            </span>
          </Link>
        )
      })}
    </div>
  )
}

function Half({ group, net }: { readonly group: Partition; readonly net: number }) {
  const { lines, up, byInstitution, sum, chunks, base, peak } = group
  return (
    <div className="change-half" data-up={up ? '' : undefined}>
      <div className="change-caption">
        <h3>
          {up ? t`Creșteri` : t`Scăderi`} · {byInstitution ? t`${lines.length} instituții` : t`${lines.length} domenii`}
        </h3>
        <b>
          {sign(sum)}
          {amount(Math.abs(sum))}
        </b>
      </div>
      <div className="change-strips">
        {chunks.map(({ line, value, count }) => {
          const name = line ? label(line) : byInstitution ? t`Alte ${count} instituții` : t`Alte ${count} domenii`
          const style = { width: `${(100 * Math.abs(value)) / peak}%` } as CSSProperties
          const body = (
            <>
              <span>{name}</span>
              <b>
                {sign(value)}
                {inBillions(Math.abs(value))}
              </b>
              {line && <small>{percent(change(line.valuesRon, base).percent)}</small>}
            </>
          )
          return line ? (
            <Link key={line.id} {...lineLink(line.id)} className="change-strip" style={style}>
              {body}
            </Link>
          ) : (
            <Link
              key="rest"
              to={PATH}
              preload={false}
              hash="tabel"
              search={(old) => ({
                ...old,
                lista: byInstitution ? 'institutii' : 'domenii',
                ordine: 'diferenta',
                sens: up ? 'crestere' : 'scadere',
                q: undefined,
              })}
              className="change-strip"
              style={style}
            >
              {body}
            </Link>
          )
        })}
        {Math.abs(sum) < peak && (
          <div className="change-space">
            <span>{t`Diferența`}</span>
            <b>
              {sign(net)}
              {inBillions(Math.abs(net))}
            </b>
            <small>{t`mld. lei`}</small>
          </div>
        )}
      </div>
    </div>
  )
}

export function ChangeWeave({ rising, falling, base }: ChangeRows) {
  const increase = volume(rising, base)
  const decrease = volume(falling, base)
  const peak = Math.max(increase, -decrease)
  const net = increase + decrease
  const up = partition(rising, base, peak)
  const down = partition(falling, base, peak)
  return (
    <figure className="change-weave">
      <Half group={up} net={net} />
      <Half group={down} net={net} />
      <div className="mt-6 grid grid-cols-2 gap-14 text-[15px]">
        <MoreChanges group={up} />
        <MoreChanges group={down} />
      </div>
      <figcaption>{t`Lățimea arată schimbarea în miliarde de lei. Sumele sunt rotunjite, fără ajustare pentru inflație.`}</figcaption>
    </figure>
  )
}
