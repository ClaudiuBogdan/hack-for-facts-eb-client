// Share image for /ins/seturi/$cod: layout C, which the owner chose on 6 Dec 2026 ("Option c, full chart") from the
// round-2 drafts on real data. The line across the panel is the page's chart; the figures below are its tiles. The
// data is `insShareView` (the page's own view of the address), worded before it reaches the worker.
import type { ReactElement } from 'react'
import type { InsShareView } from '@/features/statistics/lib/ins-share-view'
import type { ShareImageAssets, ShareImageLocale } from '../types'
import { clip, contentWidth, drawable, Figures, Headline, ShareCanvas, Spacer, Text, Title, type Figure } from './parts'
import { SHARE_THEMES } from './theme'

export type InsDatasetShareData = {
  readonly view: InsShareView
  /** The image address named the set's current source update (`v`); an older one is drawn but not kept. */
  readonly current: boolean
}

const theme = SHARE_THEMES.split

const TEXT = {
  ro: { section: 'Statistici INS', source: 'INS Tempo', latest: 'Ultima valoare', max: 'Maxim', maxWord: 'maxim', code: 'Set de date', at: (period: string) => `în ${period}`, digits: 'ro-RO' },
  en: { section: 'INS statistics', source: 'INS Tempo', latest: 'Latest value', max: 'Highest', maxWord: 'highest', code: 'Dataset', at: (period: string) => `in ${period}`, digits: 'en-GB' },
} as const

/** `2026-07` → „iul. 2026"; `2026-Q2` → „T2 2026"; a year stays a year. Worded here: the worker has no active locale. */
function shortPeriod(iso: string, locale: ShareImageLocale): string {
  const month = /^(\d{4})-(\d{2})$/.exec(iso)
  if (month) return new Intl.DateTimeFormat(TEXT[locale].digits, { month: 'short', year: 'numeric' }).format(new Date(Number(month[1]), Number(month[2]) - 1, 1))
  const quarter = /^(\d{4})-Q([1-4])$/.exec(iso)
  if (quarter) return `${locale === 'en' ? 'Q' : 'T'}${quarter[2]} ${quarter[1]}`
  return iso
}

function sourceLine(updated: string | null, locale: ShareImageLocale): string {
  if (!updated) return TEXT[locale].source
  const [year, month, day] = updated.split('-').map(Number)
  const date = new Intl.DateTimeFormat(TEXT[locale].digits, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(year!, month! - 1, day!))
  return `${TEXT[locale].source}, ${date}`
}

/** A percentage reads as one token („0,6%"); any other unit goes into the figure's note. */
function withUnit(text: string, unitWord: string): string {
  return unitWord === '%' && text !== '—' ? `${text}%` : text
}

function subtitleOf(view: InsShareView): string {
  return [view.place, ...view.filters].join(' · ')
}

type Point = { readonly period: string; readonly value: number | null }

/** The page's chart pads its window to whole years; the image's line starts and ends at a value, gaps inside kept. */
function valueSpan(points: readonly Point[]): readonly Point[] {
  const first = points.findIndex((point) => point.value !== null)
  if (first < 0) return []
  let last = points.length - 1
  while (points[last]!.value === null) last -= 1
  return points.slice(first, last + 1)
}

/** The page's chart drawn small: an area line over its points, the highest ringed and named, the newest dotted and its value at the end. */
function LineArea({ points, width, height, endLabel, peak, locale }: { readonly points: readonly Point[]; readonly width: number; readonly height: number; readonly endLabel: string | null; readonly peak: { readonly period: string; readonly label: string } | null; readonly locale: ShareImageLocale }): ReactElement {
  const values = points.flatMap((point) => (point.value === null ? [] : [point.value]))
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const span = hi - lo || Math.abs(hi) || 1
  const top = 38
  const bottom = 36
  const right = endLabel ? Math.min(170, 26 + endLabel.length * 16) : 14
  const plotW = width - right
  const plotH = height - top - bottom
  const x = (index: number) => (points.length === 1 ? plotW / 2 : (index / (points.length - 1)) * plotW)
  const y = (value: number) => top + plotH - ((value - lo) / span) * plotH
  // A gap stays a gap: each run of values is its own stroke.
  const runs: { readonly index: number; readonly value: number }[][] = []
  points.forEach((point, index) => {
    if (point.value === null) runs.push([])
    else (runs[runs.length - 1] ?? (runs.push([]), runs[0]!)).push({ index, value: point.value })
  })
  const strokes = runs.filter((run) => run.length > 0)
  const line = (run: readonly { readonly index: number; readonly value: number }[]) => run.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.index).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = (run: readonly { readonly index: number; readonly value: number }[]) =>
    `${line(run)} L${x(run[run.length - 1]!.index).toFixed(1)},${top + plotH} L${x(run[0]!.index).toFixed(1)},${top + plotH} Z`
  let last = -1
  points.forEach((point, index) => {
    if (point.value !== null) last = index
  })
  // The window's highest value is named only on the point that holds it: past the page's 200-point cap it is not on
  // the line, and naming another point's ring with it would misdate it (review finding 5). The figure below keeps it.
  const peakIndex = peak ? points.findIndex((point) => point.period === peak.period && point.value !== null) : -1
  const showPeak = peak !== null && peakIndex >= 0 && peakIndex !== last
  return (
    <div style={{ display: 'flex', position: 'relative', width, height, flexShrink: 0 }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <line x1={0} y1={top + plotH} x2={plotW} y2={top + plotH} stroke={theme.rule} strokeWidth={2} />
        {strokes.map((run) => <path key={`a${run[0]!.index}`} d={area(run)} fill="rgba(18, 65, 161, 0.10)" />)}
        {strokes.map((run) => <path key={`l${run[0]!.index}`} d={line(run)} fill="none" stroke={theme.series[0]} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round" />)}
        {showPeak ? <circle cx={x(peakIndex)} cy={y(points[peakIndex]!.value!)} r={7} fill="#ffffff" stroke={theme.series[0]} strokeWidth={3} /> : null}
        <circle cx={x(last)} cy={y(points[last]!.value!)} r={9} fill={theme.series[0]} />
      </svg>
      {showPeak ? (
        <div style={{ display: 'flex', position: 'absolute', left: Math.max(0, Math.min(x(peakIndex) - 60, plotW - 240)), top: Math.max(0, y(points[peakIndex]!.value!) - 36), fontSize: 22, color: theme.soft, fontWeight: 500 }}>{peak!.label}</div>
      ) : null}
      {endLabel ? (
        <div style={{ display: 'flex', position: 'absolute', left: plotW + 14, top: Math.max(0, y(points[last]!.value!) - 16), fontSize: 26, fontWeight: 800, color: theme.series[0] }}>{endLabel}</div>
      ) : null}
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: top + plotH + 6, width: plotW, justifyContent: 'space-between', fontSize: 22, color: theme.quiet }}>
        <div style={{ display: 'flex' }}>{shortPeriod(points[0]!.period, locale)}</div>
        <div style={{ display: 'flex', fontWeight: 600, color: theme.ink }}>{shortPeriod(points[points.length - 1]!.period, locale)}</div>
      </div>
    </div>
  )
}

export function renderInsDatasetShare({ data, locale, assets }: { readonly data: InsDatasetShareData; readonly locale: ShareImageLocale; readonly assets: ShareImageAssets }): ReactElement {
  const { view } = data
  const words = TEXT[locale]
  const state = view.state
  const period = state.kind === 'series' ? shortPeriod(state.latest.period, locale) : view.code
  const chrome = { theme, logo: assets.logo, section: words.section, period, source: sourceLine(view.updated, locale) }
  if (state.kind === 'card') {
    return (
      <ShareCanvas chrome={chrome}>
        <Title theme={theme} title={view.title} subtitle={subtitleOf(view)} />
        <Spacer />
        <Text style={{ fontSize: 28, color: theme.soft, lineHeight: 1.3 }}>{clip(state.reason, 120)}</Text>
      </ShareCanvas>
    )
  }

  const { latest, peak } = state
  const unitNote = view.unitWord && view.unitWord !== '%' ? `${view.unitWord}, ` : ''
  const latestNote = `${unitNote}${words.at(shortPeriod(latest.period, locale))}${latest.status ? ` · ${latest.status}` : ''}`
  const latestText = withUnit(latest.text, view.unitWord)
  const figures: Figure[] = [
    { label: words.latest, value: latestText, note: latestNote, wrap: true },
    ...(peak ? [{ label: words.max, value: withUnit(peak.text, view.unitWord), note: words.at(shortPeriod(peak.period, locale)) }] : []),
    { label: words.code, value: view.code },
  ]
  const width = contentWidth()
  const drawn = valueSpan(state.points)
  const chart = drawable(drawn.map((point) => ({ label: point.period, value: point.value })))
  return (
    <ShareCanvas chrome={chrome}>
      <Title theme={theme} title={view.title} subtitle={subtitleOf(view)} />
      <Spacer size={18} />
      <Spacer />
      {chart ? (
        <LineArea
          points={drawn}
          width={width}
          height={232}
          locale={locale}
          endLabel={latest.absent ? null : latestText}
          peak={peak ? { period: peak.period, label: `${words.maxWord} ${withUnit(peak.text, view.unitWord)}` } : null}
        />
      ) : (
        <Headline theme={theme} size={110} width={width} figure={{ label: latestNote, value: latestText }} />
      )}
      <Spacer size={14} />
      <Figures theme={theme} figures={chart ? figures : figures.slice(1)} />
    </ShareCanvas>
  )
}
