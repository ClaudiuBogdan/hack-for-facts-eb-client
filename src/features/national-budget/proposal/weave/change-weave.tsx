import type { CSSProperties } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { type BudgetLine, type Base, change } from '../api/proposal'
import { label } from '../names'
import { PATH, lineLink } from '../navigation'
import { amount, inBillions, percent, sign } from '../numbers'

type ChangeRows = {
  readonly rising: readonly BudgetLine[]
  readonly falling: readonly BudgetLine[]
  readonly base: Base
}

const volume = (lines: readonly BudgetLine[], base: Base) => lines.reduce((sum, row) => sum + change(row.valuesRon, base).delta, 0)

function Half({
  lines,
  base,
  peak,
  net,
}: {
  readonly lines: readonly BudgetLine[]
  readonly base: Base
  readonly peak: number
  readonly net: number
}) {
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
  if (remainder) chunks.push({ value: remainder, count: lines.length - chunks.length })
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
                sens: undefined,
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
  return (
    <figure className="change-weave">
      <Half lines={rising} base={base} peak={peak} net={net} />
      <Half lines={falling} base={base} peak={peak} net={net} />
      <figcaption>{t`Lățimea arată schimbarea în miliarde de lei. Sumele sunt rotunjite, fără ajustare pentru inflație.`}</figcaption>
    </figure>
  )
}
