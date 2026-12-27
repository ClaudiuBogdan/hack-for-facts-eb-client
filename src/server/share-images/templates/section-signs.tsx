import type { ReactElement } from 'react'
import type { ShareCardId } from '@/lib/share-cards'
import countyShapes from '@/features/statistics/data/county-shapes.json'
import { at } from './kit/kit'
import { ARTICLE_ONE, LEI } from './kit/metrics'

/**
 * The section cards' signs, one large flat drawing each, all by one rule: whole, in one tone, standing on the same line in
 * the same corner (`BOX`), few edges, details cut out of the shape down to the ground. None is a chart: a sign has no values.
 */

export type SectionId = Exclude<ShareCardId, 'general'>

/** Where a sign stands; its shapes are written in the box's own coordinates, 320 × 300 from the top left. */
export const BOX = { left: 846, top: 302, width: 320, height: 300 } as const
/** What is cut out shows the card's own ground (`Frame`'s gradient). */
const CUT = 'url(#ground)'

const p = (x: number, y: number) => at(BOX.left + x, BOX.top + y)
/** An upright block, its corners rounded by `r`. */
function block(x: number, y: number, w: number, h: number, r = 0): string {
  if (r === 0) return `M${p(x, y)}L${p(x + w, y)}L${p(x + w, y + h)}L${p(x, y + h)}Z`
  const turn = `A${r} ${r} 0 0 1 `
  return `M${p(x + r, y)}L${p(x + w - r, y)}${turn}${p(x + w, y + r)}L${p(x + w, y + h - r)}${turn}${p(x + w - r, y + h)}L${p(x + r, y + h)}${turn}${p(x, y + h - r)}L${p(x, y + r)}${turn}${p(x + r, y)}Z`
}
const disc = (x: number, y: number, r: number) => `M${p(x - r, y)}A${r} ${r} 0 1 1 ${p(x + r, y)}A${r} ${r} 0 1 1 ${p(x - r, y)}Z`
const poly = (...points: readonly (readonly [number, number])[]) => `M${points.map(([x, y]) => p(x, y)).join('L')}Z`
/** A doorway from the ground up, round at the top. */
const arch = (x: number, y: number, w: number, h: number) => `M${p(x, y + h)}L${p(x, y + w / 2)}A${w / 2} ${w / 2} 0 0 1 ${p(x + w, y + w / 2)}L${p(x + w, y + h)}Z`
const every = (count: number, shape: (index: number) => string) => Array.from({ length: count }, (_, index) => shape(index)).join('')

/** A word kept as an outline, `width` wide, its left top at (x, y). */
function word(outline: typeof ARTICLE_ONE | typeof LEI, x: number, y: number, width: number): string {
  const [left, top, right] = outline.box
  const k = width / (right - left)
  return outline.d.replace(/(-?\d+) (-?\d+)/g, (_, a: string, b: string) => `${p(x + (Number(a) - left) * k, y + (Number(b) - top) * k)} `)
}

/** A heart, `k` times 164 × 170, its left top at (x, y). */
const heart = (x: number, y: number, k: number) => {
  const q = (a: number, b: number) => p(x + a * k, y + b * k)
  return `M${q(82, 176)}C${q(54, 148)} ${q(0, 118)} ${q(0, 62)}C${q(0, 6)} ${q(64, -4)} ${q(82, 44)}C${q(100, -4)} ${q(164, 6)} ${q(164, 62)}C${q(164, 118)} ${q(110, 148)} ${q(82, 176)}Z`
}

/** The country by counties, `width` wide in card coordinates from (x, y); points nearer than `near` px are left out. */
export function romania({ x, y, width, near }: { readonly x: number; readonly y: number; readonly width: number; readonly near: number }): string {
  const k = width / countyShapes.width
  const ring = (path: string) => {
    let last = [Number.NEGATIVE_INFINITY, 0]
    const kept = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].flatMap((match) => {
      const point = [x + Number(match[1]) * k, y + Number(match[2]) * k]
      if (Math.hypot(point[0]! - last[0]!, point[1]! - last[1]!) < near) return []
      last = point
      return [at(point[0]!, point[1]!)]
    })
    return kept.length > 2 ? `M${kept.join('L')}Z` : ''
  }
  return countyShapes.counties.flatMap(({ d }) => d.split('M').slice(1).map(ring)).join('')
}

/** The whole country, white like any real place: at the right of the words, and higher where a bar stands under them. */
export const Country = ({ barred = false }: { readonly barred?: boolean }): ReactElement => (
  <path d={romania({ x: 920, y: barred ? 130 : 200, width: 244, near: 0.8 })} fill="#ffffff" stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" />
)

/**
 * A public office and its money: pediment and columns, a coin before them. With a clock tower it read as a school, the coin
 * alone, between two arrows, as an exchange office. By itself, so that the institution card takes this sign and not the country.
 */
export const institutionsSign = (tone: string): ReactElement => (
  <g>
    <path fill={tone} d={poly([134, 0], [268, 74], [0, 74]) + block(0, 84, 268, 26) + every(4, (i) => block(18 + i * 64, 122, 40, 122)) + block(0, 256, 268, 44)} />
    <path fill={tone} stroke={CUT} strokeWidth={16} d={disc(238, 222, 82)} />
    <path fill={CUT} d={word(LEI, 192, 190, 92)} />
  </g>
)

export const SIGNS: Readonly<Record<SectionId, (tone: string) => ReactElement>> = {
  // The Palace of the Parliament in Bucharest: wide, in steps, arches at its foot. No dome, which would be another country's.
  parliament: (tone) => (
    <g>
      <path fill={tone} d={block(96, 70, 128, 60) + block(44, 122, 232, 72) + block(0, 186, 320, 114)} />
      <path fill={CUT} d={every(5, (i) => block(114 + i * 20, 88, 11, 26)) + every(9, (i) => block(62 + i * 23, 146, 11, 26)) + every(3, (i) => arch(98 + i * 45, 212, 34, 88)) + every(3, (i) => block(16 + i * 25, 212, 12, 28) + block(242 + i * 25, 212, 12, 28) + block(16 + i * 25, 256, 12, 28) + block(242 + i * 25, 256, 12, 28))} />
    </g>
  ),
  // A ballot going into its box.
  elections: (tone) => (
    <g>
      <path fill={tone} d={block(92, 0, 136, 132) + block(0, 144, 320, 34, 8) + block(22, 188, 276, 112, 10)} />
      <path fill="none" stroke={CUT} strokeWidth={18} strokeLinecap="round" strokeLinejoin="round" d={`M${p(126, 66)}L${p(150, 90)}L${p(196, 40)}`} />
    </g>
  ),
  // A signed contract.
  procurement: (tone) => (
    <g>
      <path fill={tone} d={poly([30, 0], [186, 0], [246, 60], [246, 300], [30, 300])} />
      <path fill={CUT} d={block(62, 78, 110, 14) + block(62, 112, 152, 14) + block(62, 146, 152, 14)} />
      <path fill="none" stroke={CUT} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" d={`M${p(62, 250)}C${p(80, 190)} ${p(100, 210)} ${p(92, 250)}C${p(110, 220)} ${p(124, 220)} ${p(122, 250)}L${p(160, 250)}`} />
      <path fill={tone} stroke={CUT} strokeWidth={14} d={poly([176, 262], [188, 214], [284, 106], [320, 138], [224, 246])} />
    </g>
  ),
  // A pair of scales.
  justice: (tone) => (
    <g>
      <path fill={tone} d={disc(160, 18, 18) + block(150, 30, 20, 240) + block(82, 268, 156, 32, 8) + block(40, 48, 240, 20, 10) + `M${p(0, 180)}L${p(124, 180)}A62 56 0 0 1 ${p(0, 180)}Z` + `M${p(196, 180)}L${p(320, 180)}A62 56 0 0 1 ${p(196, 180)}Z`} />
      <path fill="none" stroke={tone} strokeWidth={9} strokeLinejoin="round" d={`M${p(14, 180)}L${p(62, 62)}L${p(110, 180)}M${p(210, 180)}L${p(258, 62)}L${p(306, 180)}`} />
    </g>
  ),
  // A law book, open at how our laws begin. A § says nothing to most readers here.
  legislation: (tone) => (
    <g>
      <path fill={tone} d={block(44, 0, 232, 300, 18)} />
      <path fill={CUT} d={block(78, 262, 198, 16) + block(66, 0, 8, 248) + word(ARTICLE_ONE, 92, 66, 164) + block(92, 140, 164, 14) + block(92, 174, 164, 14) + block(92, 208, 104, 14)} />
    </g>
  ),
  // A briefcase.
  companies: (tone) => (
    <g>
      <path fill="none" stroke={tone} strokeWidth={24} strokeLinejoin="round" d={`M${p(106, 86)}L${p(106, 32)}L${p(214, 32)}L${p(214, 86)}`} />
      <path fill={tone} d={block(0, 72, 320, 228, 22)} />
      <path fill={CUT} d={block(0, 176, 136, 12) + block(184, 176, 136, 12) + block(148, 160, 24, 44, 4)} />
    </g>
  ),
  institutions: institutionsSign,
  // People with one cause. A hand that holds a heart asks for a donation.
  ngos: (tone) => (
    <g>
      <path fill={tone} d={heart(111, 0, 0.6) + every(2, (i) => disc(56 + i * 208, 168, 28) + `M${p(i * 208, 300)}L${p(i * 208, 262)}A56 56 0 0 1 ${p(112 + i * 208, 262)}L${p(112 + i * 208, 300)}Z`)} />
      <path fill={tone} stroke={CUT} strokeWidth={14} d={disc(160, 158, 40) + `M${p(84, 307)}L${p(84, 286)}A76 76 0 0 1 ${p(236, 286)}L${p(236, 307)}Z`} />
    </g>
  ),
  // What such companies bring: water, power, a city bus. A factory read as old heavy industry, a bus alone as a timetable.
  'public-enterprises': (tone) => (
    <g>
      <path fill={tone} d={`M${p(92, 0)}C${p(112, 34)} ${p(130, 56)} ${p(130, 80)}A38 38 0 0 1 ${p(54, 80)}C${p(54, 56)} ${p(72, 34)} ${p(92, 0)}Z` + poly([236, 0], [186, 66], [218, 66], [204, 118], [262, 48], [228, 48])} />
      <path fill={tone} d={block(0, 140, 320, 128, 20)} />
      <path fill={CUT} d={every(4, (i) => block(20 + i * 74, 160, 58, 44, 6)) + block(0, 220, 320, 8)} />
      <path fill={tone} stroke={CUT} strokeWidth={12} d={disc(78, 266, 32) + disc(242, 266, 32)} />
      <path fill={CUT} d={disc(78, 266, 11) + disc(242, 266, 11)} />
    </g>
  ),
  // Bars of no order: figures, and no claim that something rises. A row of people read as population alone.
  ins: (tone) => <path fill={tone} d={[132, 226, 176, 300].map((height, i) => block(i * 84, 300 - height, 68, height, 10)).join('')} />,
  // Romania by counties.
  map: (tone) => <path fill={tone} stroke={CUT} strokeWidth={3} strokeLinejoin="round" d={romania({ x: 794, y: 338, width: 374, near: 3 })} />,
}
