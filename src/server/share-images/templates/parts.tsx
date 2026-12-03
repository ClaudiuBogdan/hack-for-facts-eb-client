// Building blocks for share images (1200×630) in the approved split theme. Only the CSS subset satori and takumi
// share: flexbox, inline styles, no className, no grid; fixed-size padded boxes say `boxSizing: 'border-box'`, so
// satori 0.29 and 0.63 lay them out alike.
// Platform rules: a headline at most 600px wide survives a centred square crop; the brand column's foot stays empty
// because X writes the domain over the image's bottom-left corner; nothing that must be read is under 21px.
import type { ReactElement, ReactNode } from 'react'
import type { ShareTheme } from './theme'

export type ShareImageLocale = 'ro' | 'en'
export const SHARE_IMAGE_WIDTH = 1200
export const SHARE_IMAGE_HEIGHT = 630
const BRAND_WIDTH = 250
/** Kept empty at the brand column's foot: X writes the domain over the image's bottom-left corner. */
const X_DOMAIN_FOOT = 92
const PANEL_PADDING = { top: 44, right: 60, bottom: 46, left: 52 } as const
/** The widest a headline may be and still sit inside the centred 630×630 square some chat apps crop to. */
export const SQUARE_SAFE_WIDTH = 600

type Style = Readonly<Record<string, string | number>>

export function Text({ children, style }: { readonly children: ReactNode; readonly style?: Style }): ReactElement {
  return <div style={{ display: 'flex', ...style }}>{children}</div>
}

/** Cut a text to a character budget, at a word boundary when there is one, with an ellipsis. */
export function clip(text: string, max: number): string {
  if (text.length <= max) return text
  const cut = text.slice(0, max - 1)
  const space = cut.lastIndexOf(' ')
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/** The panel's content width: what titles, charts and bars size themselves to. */
export function contentWidth(): number {
  return SHARE_IMAGE_WIDTH - BRAND_WIDTH - PANEL_PADDING.left - PANEL_PADDING.right
}

/** The largest size, up to `max`, at which `text` fits in `width`. */
export function fitSize(text: string, width: number, max: number, advance: number): number {
  return Math.max(36, Math.min(max, Math.floor(width / (text.length * advance))))
}

export type ShareChrome = {
  readonly theme: ShareTheme
  readonly section: string
  /** "2025", "nov. 2025 – oct. 2026". */
  readonly period: string
  /** "Ministerul Finanțelor", "ANAF", "MIPE, 15 oct. 2026". */
  readonly source: string
  readonly logo: string
}

/** The frame: the navy brand column (logo, wordmark, then section, period and source) beside the white panel. */
export function ShareCanvas({ chrome, children }: { readonly chrome: ShareChrome; readonly children: ReactNode }): ReactElement {
  const { theme } = chrome
  return (
    <div style={{ display: 'flex', boxSizing: 'border-box', width: SHARE_IMAGE_WIDTH, height: SHARE_IMAGE_HEIGHT, backgroundColor: theme.background, fontFamily: theme.type.text }}>
      <div style={{ display: 'flex', flexDirection: 'column', boxSizing: 'border-box', width: BRAND_WIDTH, height: SHARE_IMAGE_HEIGHT, padding: `46px 30px ${X_DOMAIN_FOOT}px 34px`, color: theme.brandInk }}>
        <img src={chrome.logo} width={56} height={56} style={{ borderRadius: 12 }} />
        <Text style={{ fontSize: 24, fontWeight: 700, marginTop: 18 }}>Transparenta.eu</Text>
        <div style={{ display: 'flex', flexGrow: 1 }} />
        <Text style={{ fontSize: 30, fontFamily: theme.type.display, fontWeight: Math.min(theme.type.displayWeight, 700), lineHeight: 1.15 }}>{chrome.section}</Text>
        <Text style={{ fontSize: chrome.period.length > 6 ? 36 : 50, fontFamily: theme.type.figure, fontWeight: theme.type.figureWeight, letterSpacing: -1.2, marginTop: 6, lineHeight: 1.1 }}>{chrome.period}</Text>
        <Text style={{ fontSize: 21, fontWeight: 500, color: theme.brandSoft, marginTop: 6, lineHeight: 1.25 }}>{chrome.source}</Text>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          boxSizing: 'border-box',
          width: SHARE_IMAGE_WIDTH - BRAND_WIDTH,
          height: SHARE_IMAGE_HEIGHT,
          overflow: 'hidden',
          backgroundColor: theme.surface,
          color: theme.ink,
          padding: `${PANEL_PADDING.top}px ${PANEL_PADDING.right}px ${PANEL_PADDING.bottom}px ${PANEL_PADDING.left}px`,
        }}
      >
        {children}
      </div>
    </div>
  )
}

/** Inter ExtraBold's advance with the title's tracking, measured on real renders (about 0.6); a little margin over it. */
const TITLE_ADVANCE = 0.62

/** Title size and line budget: short names large on up to two lines; long official names on three 38px lines. */
function titleLayout(title: string): { readonly size: number; readonly lines: number } {
  if (title.length > 58) return { size: 38, lines: 3 }
  return { size: title.length <= 20 ? 68 : title.length <= 30 ? 60 : title.length <= 46 ? 50 : 42, lines: 2 }
}

export function Title({ theme, title, subtitle }: { readonly theme: ShareTheme; readonly title: string; readonly subtitle?: string }): ReactElement {
  const { size, lines } = titleLayout(title)
  // Cut to what the lines hold, so the ellipsis is drawn rather than hidden by overflow; long tokens break anywhere
  // instead of running out of the panel.
  const budget = Math.floor(contentWidth() / (size * TITLE_ADVANCE)) * lines
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <Text
        style={{
          fontSize: size,
          fontFamily: theme.type.display,
          fontWeight: theme.type.displayWeight,
          lineHeight: 1.08,
          letterSpacing: lines === 3 ? -0.6 : -1.2,
          wordBreak: 'break-word',
          maxHeight: Math.ceil(size * 1.08 * lines) + 2,
          overflow: 'hidden',
        }}
      >
        {clip(title, budget)}
      </Text>
      {subtitle ? <Text style={{ fontSize: 27, fontWeight: 400, color: theme.soft, marginTop: 10 }}>{clip(subtitle, 60)}</Text> : null}
    </div>
  )
}

export type Figure = { readonly label: string; readonly value: string; readonly note?: string }

/** The large figure, sized to fit `width`, with its meaning in words and an optional quiet note. */
export function Headline({ theme, figure, size, width }: { readonly theme: ShareTheme; readonly figure: Figure; readonly size: number; readonly width: number }): ReactElement {
  const fontSize = fitSize(figure.value, width, size, theme.type.figureAdvance)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flexShrink: 1, minWidth: 0 }}>
      <Text style={{ fontSize, fontFamily: theme.type.figure, fontWeight: theme.type.figureWeight, lineHeight: 1, letterSpacing: Math.round(fontSize * theme.type.figureTracking * 10) / 10, color: theme.figure, whiteSpace: 'nowrap' }}>
        {figure.value}
      </Text>
      <Text style={{ fontSize: 30, fontWeight: 600, color: theme.ink, marginTop: 12 }}>{figure.label}</Text>
      {figure.note ? <Text style={{ fontSize: 24, fontWeight: 400, color: theme.quiet, marginTop: 6 }}>{figure.note}</Text> : null}
    </div>
  )
}

/** Up to four figures in a row under a rule: label, value, an optional quiet note. */
export function Figures({ theme, figures }: { readonly theme: ShareTheme; readonly figures: readonly Figure[] }): ReactElement {
  const shown = figures.slice(0, 4)
  // Each column's room, less its gutter: a long value shrinks to it (down to 28px), a long label is cut to it.
  const column = contentWidth() / Math.max(shown.length, 1) - 24
  const valueSize = (value: string) => Math.max(28, Math.min(40, Math.floor(column / (value.length * theme.type.figureAdvance))))
  // Labels are the templates' own lowercase words: about 0.46 em each on real renders („Deficit bugetar (cash)" 234px).
  const labelChars = Math.floor(column / (23 * 0.5))
  return (
    <div style={{ display: 'flex', borderTop: `2px solid ${theme.rule}`, paddingTop: 18 }}>
      {shown.map((figure, index) => (
        <div key={figure.label} style={{ display: 'flex', flexDirection: 'column', width: `${100 / shown.length}%`, paddingRight: 20, paddingLeft: index === 0 ? 0 : 4 }}>
          <Text style={{ fontSize: 23, fontWeight: 500, color: theme.quiet, whiteSpace: 'nowrap' }}>{clip(figure.label, labelChars)}</Text>
          <Text style={{ fontSize: valueSize(figure.value), fontFamily: theme.type.figure, fontWeight: theme.type.valueWeight, marginTop: 4, letterSpacing: Math.round(valueSize(figure.value) * theme.type.figureTracking * 5) / 10, whiteSpace: 'nowrap' }}>
            {figure.value}
          </Text>
          {figure.note ? <Text style={{ fontSize: 22, fontWeight: 400, color: theme.quiet, marginTop: 2, whiteSpace: 'nowrap' }}>{clip(figure.note, Math.floor(column / (22 * 0.55)))}</Text> : null}
        </div>
      ))}
    </div>
  )
}

export type BarPoint = { readonly label: string; readonly value: number | null }

/** True when a series has enough real values to draw: three or more points that are not missing. */
export function drawable(points: readonly BarPoint[]): boolean {
  return points.filter((point) => point.value !== null).length >= 3
}

/** A small column chart: the last column in the accent, the rest a neutral step; gaps stay gaps. */
export function Bars({ theme, points, width, height, caption }: { readonly theme: ShareTheme; readonly points: readonly BarPoint[]; readonly width: number; readonly height: number; readonly caption: string }): ReactElement {
  const max = Math.max(...points.map((point) => point.value ?? 0), 1)
  const gap = points.length > 14 ? 5 : 8
  const barWidth = Math.floor((width - gap * (points.length - 1)) / points.length)
  const plot = height - 58
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width, flexShrink: 0, marginLeft: 24 }}>
      <Text style={{ fontSize: 22, fontWeight: 500, color: theme.quiet, marginBottom: 8 }}>{caption}</Text>
      <div style={{ display: 'flex', alignItems: 'flex-end', height: plot, borderBottom: `2px solid ${theme.rule}` }}>
        {points.map((point, index) => {
          const last = index === points.length - 1
          const barHeight = point.value == null ? 0 : Math.max(3, Math.round((point.value / max) * (plot - 30)))
          return (
            <div key={point.label} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', width: barWidth, marginLeft: index === 0 ? 0 : gap, height: plot }}>
              <div style={{ display: 'flex', width: barWidth, height: barHeight, backgroundColor: last ? theme.series[0] : theme.series[3] }} />
            </div>
          )
        })}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontSize: 21, color: theme.quiet }}>{points[0]?.label ?? ''}</Text>
        <Text style={{ fontSize: 21, fontWeight: 600, color: theme.ink }}>{points[points.length - 1]?.label ?? ''}</Text>
      </div>
    </div>
  )
}

export type StackSegment = { readonly label: string; readonly share: number; readonly hollow?: boolean }

/**
 * "Out of every 100 lei": one bar of whole shares that add up to 100. A segment shows "share label" inside when it
 * fits, else its share alone; a legend under the bar names every segment whose label did not fit.
 */
export function Stack100({ theme, title, segments, width }: { readonly theme: ShareTheme; readonly title: string; readonly segments: readonly StackSegment[]; readonly width: number }): ReactElement {
  const gap = 3
  let colour = 0
  const drawn = segments.map((segment, index) => {
    const px = Math.round((segment.share / 100) * (width - gap * (segments.length - 1)))
    const fill = segment.hollow ? 'transparent' : theme.series[Math.min(colour, theme.series.length - 1)]
    const ink = segment.hollow ? theme.ink : theme.onSeries[Math.min(colour, theme.onSeries.length - 1)]
    if (!segment.hollow) colour += 1
    const full = `${segment.share} ${segment.label}`
    const fits = full.length * 11.6 + 20 <= px
    return { segment, index, px, fill, ink, text: fits ? full : px >= 30 ? String(segment.share) : '', inLegend: !fits }
  })
  const legend = drawn.filter((item) => item.inLegend)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width }}>
      <Text style={{ fontSize: 23, fontWeight: 500, color: theme.quiet, marginBottom: 8 }}>{title}</Text>
      <div style={{ display: 'flex', height: 58 }}>
        {drawn.map((item) => (
          <div
            key={item.segment.label}
            style={{ display: 'flex', alignItems: 'center', width: item.px, marginRight: item.index === drawn.length - 1 ? 0 : gap, backgroundColor: item.fill, border: item.segment.hollow ? `2px dashed ${theme.ink}` : 'none', paddingLeft: 9, overflow: 'hidden' }}
          >
            <Text style={{ fontSize: 21, fontWeight: 700, color: item.ink, whiteSpace: 'nowrap' }}>{item.text}</Text>
          </div>
        ))}
      </div>
      {legend.length > 0 ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', marginTop: 8 }}>
          {legend.map((item) => (
            <div key={item.segment.label} style={{ display: 'flex', alignItems: 'center', marginRight: 20, marginBottom: 2 }}>
              <div style={{ display: 'flex', width: 13, height: 13, backgroundColor: item.fill, border: item.segment.hollow ? `2px dashed ${theme.ink}` : 'none', marginRight: 7 }} />
              <Text style={{ fontSize: 21, fontWeight: 500, color: theme.soft, whiteSpace: 'nowrap' }}>{`${item.segment.share} ${item.segment.label}`}</Text>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export const Spacer = ({ size }: { readonly size?: number }): ReactElement => <div style={size ? { display: 'flex', height: size } : { display: 'flex', flexGrow: 1 }} />
