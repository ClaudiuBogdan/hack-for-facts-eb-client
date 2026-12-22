import { memo, type KeyboardEvent } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { MILLION, BILLION, type Chart } from '../flow-layout'
import { lineLink, listLink } from '../navigation'
import { endName, shownValue, type End } from './labels'
import type { Focus } from './use-weave'

type Props = {
  readonly entry: End
  readonly chart: Chart
  readonly focus?: Focus
  readonly onTrace: (next?: Focus) => void
  readonly onAim: (next?: Focus) => void
}

function nextLabel(event: KeyboardEvent<HTMLAnchorElement>) {
  const keys = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown']
  if (!keys.includes(event.key)) return
  const link = event.currentTarget
  const left = event.key === 'ArrowLeft' || (event.key !== 'ArrowRight' && link.dataset.side === 'left')
  const rows = Array.from(link.parentElement!.querySelectorAll<HTMLAnchorElement>(left ? '[data-side="left"]' : '[data-side="right"]'))
  if (!rows.length) return
  event.preventDefault()
  const pos = rows.indexOf(link)
  const target =
    pos === -1
      ? rows.reduce((best, row) => (Math.abs(row.offsetTop - link.offsetTop) < Math.abs(best.offsetTop - link.offsetTop) ? row : best))
      : rows[(pos + (event.key === 'ArrowUp' ? -1 : 1) + rows.length) % rows.length]
  target.focus()
}

export const Edge = memo(function Edge({ entry, chart, focus, onTrace, onAim }: Props) {
  const { first, row, compact, big, y, reach } = entry
  const name = endName(row, chart.w)
  const connected = focus
    ? 'parts' in focus
      ? row.parts.filter((p) => focus.parts.includes(p))
      : row.parts.filter((p) => focus === p)
    : []
  const partial = connected.reduce((sum, p) => sum + p.size, 0)
  const part = shownValue(partial, chart.scaleTotal)
  const total = shownValue(row.amount, chart.scaleTotal)
  const highlight = partial > 0 && partial !== row.amount
  const ink = row.ink === '#d06a00' ? '#934600' : row.ink
  const unit = chart.scaleTotal >= BILLION ? t`miliarde de lei` : chart.scaleTotal >= MILLION ? t`milioane de lei` : t`lei`
  const dest = row.line ? lineLink(row.id) : listLink(true, true)
  return (
    <Link
      {...dest}
      className="thread-end"
      data-key={row.id}
      data-side={first ? 'left' : 'right'}
      data-lit={connected.length ? '' : undefined}
      data-compact={compact ? '' : undefined}
      data-big={big ? '' : undefined}
      style={{ top: y, minHeight: reach }}
      aria-label={`${name} · ${total} ${unit}`}
      onFocus={() => {
        if (!chart.phone) onTrace(row)
      }}
      onBlur={() => {
        // Keep a strand that the mouse has traced in the meantime.
        if (focus === row) onTrace()
      }}
      onPointerEnter={(event) => {
        if (!chart.phone && event.pointerType !== 'touch') onAim(row)
      }}
      onPointerLeave={(event) => (event.pointerType === 'touch' ? onTrace() : onAim())}
      onKeyDown={nextLabel}
    >
      <span className="thread-caption">
        <span className="thread-name">{name}</span> <b style={{ color: ink }}>{total}</b>
      </span>
      {/* The longer wording is laid over the resting one, so the link never moves under the pointer. */}
      {connected.length > 0 && (
        <span key={part} className="thread-caption thread-lit">
          <span className="thread-name">{name}</span>{' '}
          <b style={{ color: ink }}>
            {highlight ? (
              <Trans context="part of an allocation">
                {part} din {total}
              </Trans>
            ) : (
              total
            )}
          </b>
        </span>
      )}
    </Link>
  )
})
