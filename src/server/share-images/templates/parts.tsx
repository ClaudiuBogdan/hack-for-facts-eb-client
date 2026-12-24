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

/** How many lines `text` takes wrapped at its words in `width`, measured by `measure` (a longer word takes its own lines). */
function linesAt(text: string, width: number, measure: (part: string) => number): number {
  let lines = 1
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (measure(next) <= width) {
      line = next
      continue
    }
    lines += line ? Math.max(1, Math.ceil(measure(word) / width)) : Math.max(0, Math.ceil(measure(word) / width) - 1)
    line = measure(word) <= width ? word : ''
  }
  return lines
}

/**
 * `text` whole when it wraps into `lines` lines of `width`, else its first words and an ellipsis that do. Measured with
 * Inter ExtraBold's advances, wider than the labels' Medium, so what fits here fits on the image.
 */
export function clipToLines(text: string, width: number, lines: number, size: number): string {
  const measure = (part: string) => extraBoldWidth(part, size)
  // No more characters than this stand on the lines, were they all as narrow as the space: the rest is not even measured.
  const most = Math.ceil((width * lines) / measure(' ')) + lines
  if (text.length <= most && linesAt(text, width, measure) <= lines) return text
  const words = text.slice(0, most).split(' ')
  for (let count = words.length - 1; count > 0; count -= 1) {
    const cut = `${words.slice(0, count).join(' ').replace(/[,;:]$/u, '')}…`
    if (linesAt(cut, width, measure) <= lines) return cut
  }
  return clip(text, Math.max(1, Math.floor((width * lines) / size)))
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

/**
 * Inter 18pt ExtraBold's advance widths, per 1,000 of the font size, read from the shipped font
 * (public/fonts/Inter/static/Inter_18pt-ExtraBold.ttf) for the characters titles use; any other glyph counts as wide as „W", so a title never runs past its lines.
 */
const EXTRABOLD_ADVANCE: Readonly<Record<string, number>> = { "0": 686, "1": 432, "2": 632, "3": 650, "4": 685, "5": 628, "6": 655, "7": 583, "8": 656, "9": 655, " ": 215, "!": 336, "\"": 567, "#": 651, "%": 1017, "&": 679, "'": 338, "(": 374, ")": 374, "*": 578, "+": 681, ",": 331, "-": 467, ".": 331, "/": 395, ":": 331, ";": 337, "?": 581, "@": 1033, "A": 763, "B": 661, "C": 740, "D": 719, "E": 612, "F": 587, "G": 749, "H": 743, "I": 282, "J": 586, "K": 731, "L": 565, "M": 936, "N": 758, "O": 767, "P": 649, "Q": 774, "R": 661, "S": 662, "T": 670, "U": 722, "V": 760, "W": 1049, "X": 751, "Y": 743, "Z": 671, "a": 583, "b": 631, "c": 589, "d": 631, "e": 594, "f": 407, "g": 633, "h": 628, "i": 278, "j": 278, "k": 587, "l": 278, "m": 921, "n": 628, "o": 613, "p": 631, "q": 631, "r": 414, "s": 566, "t": 384, "u": 628, "v": 605, "w": 859, "x": 584, "y": 607, "z": 572, "Ă": 763, "Â": 763, "Î": 282, "Ș": 662, "Ț": 670, "ă": 583, "â": 583, "î": 278, "ș": 566, "ț": 384, "Ş": 662, "Ţ": 670, "ş": 566, "ţ": 384, "–": 500, "—": 1000, "·": 331, "…": 993 }

/** A text's drawn width in Inter ExtraBold at `size`, with the title's letter spacing. */
const UNKNOWN_ADVANCE = 1050

const advanceOf = (char: string, size: number, letterSpacing: number): number => ((EXTRABOLD_ADVANCE[char] ?? UNKNOWN_ADVANCE) / 1000) * size + letterSpacing

export function extraBoldWidth(text: string, size: number, letterSpacing = 0): number {
  let width = 0
  for (const char of text) width += advanceOf(char, size, letterSpacing)
  return width
}

/** Cut a text, with an ellipsis, so it draws within `maxWidth`: at a word boundary when one is near, else anywhere. */
function clipToWidth(text: string, size: number, letterSpacing: number, maxWidth: number): string {
  if (extraBoldWidth(text, size, letterSpacing) <= maxWidth) return text
  const room = maxWidth - extraBoldWidth('…', size, letterSpacing)
  let end = 0
  let width = 0
  for (const char of text) {
    const next = advanceOf(char, size, letterSpacing)
    if (width + next > room) break
    width += next
    end += char.length
  }
  const cut = text.slice(0, end)
  const space = cut.lastIndexOf(' ')
  return `${(space > end * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/**
 * Where each line starts when the renderer wraps `text` in `width`: at spaces and after hyphens, and anywhere inside a
 * piece longer than a line.
 */
function lineStarts(text: string, size: number, letterSpacing: number, width: number): number[] {
  const starts = [0]
  const space = advanceOf(' ', size, letterSpacing)
  let lineWidth = 0
  // Pieces: runs that end before a space (dropped at a break) or just after a hyphen or en dash (kept on its line).
  for (const match of text.matchAll(/[^ \-‐–]*[-‐–]|[^ ]+/gu)) {
    const piece = match[0]
    const index = match.index ?? 0
    const pieceWidth = extraBoldWidth(piece, size, letterSpacing)
    const atLineStart = lineWidth === 0
    const gap = !atLineStart && text[index - 1] === ' ' ? space : 0
    if (!atLineStart && lineWidth + gap + pieceWidth <= width) {
      lineWidth += gap + pieceWidth
      continue
    }
    if (!atLineStart) starts.push(index)
    if (pieceWidth <= width) {
      lineWidth = pieceWidth
      continue
    }
    // A piece longer than a line breaks anywhere, from where it starts.
    lineWidth = 0
    let offset = index
    for (const char of piece) {
      const next = advanceOf(char, size, letterSpacing)
      if (lineWidth > 0 && lineWidth + next > width) {
        starts.push(offset)
        lineWidth = 0
      }
      lineWidth += next
      offset += char.length
    }
  }
  return starts
}

/** The title as it fits `lines` lines of `width`: whole when it does, else cut on its last line with an ellipsis. */
function fitLines(text: string, size: number, letterSpacing: number, width: number, lines: number): string {
  const starts = lineStarts(text, size, letterSpacing, width)
  if (starts.length <= lines) return text
  const last = starts[lines - 1]!
  return `${text.slice(0, last)}${clipToWidth(text.slice(last, starts[lines]!).trimEnd() + '…', size, letterSpacing, width)}`.replace(/……$/u, '…')
}

/** Title size and line budget: short names large on up to two lines; long official names on three 38px lines. */
function titleLayout(title: string): { readonly size: number; readonly lines: number } {
  if (title.length > 58) return { size: 38, lines: 3 }
  return { size: title.length <= 20 ? 68 : title.length <= 30 ? 60 : title.length <= 46 ? 50 : 42, lines: 2 }
}

export function Title({ theme, title, subtitle }: { readonly theme: ShareTheme; readonly title: string; readonly subtitle?: string }): ReactElement {
  const { size, lines } = titleLayout(title)
  // Cut where the lines really end (words wrapped as the renderer wraps them, with the font's advances and a little
  // slack), so the ellipsis is drawn rather than hidden by overflow; long tokens break anywhere.
  const letterSpacing = lines === 3 ? -0.6 : -1.2
  const shown = fitLines(title, size, letterSpacing, contentWidth() * 0.98, lines)
  return (
    <div style={{ display: 'flex', flexDirection: 'column' }}>
      <Text
        style={{
          fontSize: size,
          fontFamily: theme.type.display,
          fontWeight: theme.type.displayWeight,
          lineHeight: 1.08,
          letterSpacing,
          wordBreak: 'break-word',
          maxHeight: Math.ceil(size * 1.08 * lines) + 2,
          overflow: 'hidden',
        }}
      >
        {shown}
      </Text>
      {subtitle ? <Text style={{ fontSize: 27, fontWeight: 400, color: theme.soft, marginTop: 10 }}>{clip(subtitle, 60)}</Text> : null}
    </div>
  )
}

/** `wrap`: the label may take two lines (a label that names what it sums, such as the company's public money, is never cut). */
export type Figure = { readonly label: string; readonly value: string; readonly note?: string; readonly wrap?: boolean }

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
  const labelChars = Math.floor(column / (23 * 0.48))
  return (
    <div style={{ display: 'flex', borderTop: `2px solid ${theme.rule}`, paddingTop: 18 }}>
      {shown.map((figure, index) => (
        <div key={figure.label} style={{ display: 'flex', flexDirection: 'column', width: `${100 / shown.length}%`, paddingRight: 20, paddingLeft: index === 0 ? 0 : 4 }}>
          {figure.wrap ? (
            // Two lines at most, wrapped at its words: a longer label is cut with a visible ellipsis, never hidden by the
            // overflow alone.
            <Text style={{ fontSize: 23, fontWeight: 500, color: theme.quiet, lineHeight: 1.15, maxHeight: Math.ceil(23 * 1.15 * 2) + 1, overflow: 'hidden' }}>{clipToLines(figure.label, column, 2, 23)}</Text>
          ) : (
            <Text style={{ fontSize: 23, fontWeight: 500, color: theme.quiet, whiteSpace: 'nowrap' }}>{clip(figure.label, labelChars)}</Text>
          )}
          <Text style={{ fontSize: valueSize(figure.value), fontFamily: theme.type.figure, fontWeight: theme.type.valueWeight, marginTop: 4, letterSpacing: Math.round(valueSize(figure.value) * theme.type.figureTracking * 5) / 10, whiteSpace: 'nowrap' }}>
            {figure.value}
          </Text>
          {figure.note ? <Text style={{ fontSize: 22, fontWeight: 400, color: theme.quiet, marginTop: 2, lineHeight: 1.15, maxHeight: Math.ceil(22 * 1.15 * 2) + 1, overflow: 'hidden' }}>{figure.note}</Text> : null}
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

export type RankItem = { readonly label: string; readonly value: string; readonly share: number }

/**
 * A short ranked list beside the headline (the page's own top list): each row its name and value, over a bar scaled to
 * the first. A long name is cut to its row, its value never.
 */
export function Ranked({ theme, caption, items, width }: { readonly theme: ShareTheme; readonly caption: string; readonly items: readonly RankItem[]; readonly width: number }): ReactElement {
  const max = Math.max(...items.map((item) => item.share), 1e-9)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width, flexShrink: 0, marginLeft: 24 }}>
      <Text style={{ fontSize: 22, fontWeight: 500, color: theme.quiet, marginBottom: 10 }}>{caption}</Text>
      {items.map((item, index) => {
        // Inter SemiBold at 21px averages about 0.5 em a character on these names (measured on round 14's renders); the
        // value and its gap keep their room, and the name's cell hides anything the estimate lets through.
        const labelChars = Math.floor((width - (item.value.length * 21 * 0.6 + 12)) / (21 * 0.5))
        return (
          <div key={item.label} style={{ display: 'flex', flexDirection: 'column', marginTop: index === 0 ? 0 : 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 21, fontWeight: 600, color: theme.ink, whiteSpace: 'nowrap', flexShrink: 1, minWidth: 0, overflow: 'hidden' }}>{clip(item.label, labelChars)}</Text>
              <Text style={{ fontSize: 21, fontWeight: 700, color: theme.ink, whiteSpace: 'nowrap', marginLeft: 12 }}>{item.value}</Text>
            </div>
            <div style={{ display: 'flex', height: 14, marginTop: 5, backgroundColor: theme.rule }}>
              <div style={{ display: 'flex', width: Math.max(2, Math.round((item.share / max) * width)), backgroundColor: index === 0 ? theme.series[0] : theme.series[2] }} />
            </div>
          </div>
        )
      })}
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
