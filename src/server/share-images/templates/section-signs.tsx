import type { ReactElement } from 'react'
import type { ShareCardId } from '@/lib/share-cards'
import countyShapes from '@/features/statistics/data/county-shapes.json'
import { at } from './kit/kit'
import { SECTION_SIGN } from './kit/metrics'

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
const every = (count: number, shape: (index: number) => string) => Array.from({ length: count }, (_, index) => shape(index)).join('')

/** The § of the law cards, its box `height` high with its left top at (x, y). */
function sectionSign(x: number, y: number, height: number): string {
  const [left, top, , bottom] = SECTION_SIGN.box
  const k = height / (bottom - top)
  return SECTION_SIGN.d.replace(/(-?\d+)[ ]?(-?\d+)/g, (_, a: string, b: string) => `${p(x + (Number(a) - left) * k, y + (Number(b) - top) * k)} `)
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

/** A person, 52 × 142: head, shoulders, two legs. */
const person = (x: number, y: number) => disc(x + 26, y + 16, 16) + block(x, y + 38, 52, 58, 16) + block(x + 8, y + 84, 16, 58, 5) + block(x + 28, y + 84, 16, 58, 5)

export const SIGNS: Readonly<Record<SectionId, (tone: string) => ReactElement>> = {
  // A parliament building: a low dome over a long colonnade.
  parliament: (tone) => (
    <path
      fill={tone}
      d={
        block(154, 0, 12, 50, 6) + `M${p(82, 122)}A78 78 0 0 1 ${p(238, 122)}Z` + block(70, 132, 180, 22) + block(0, 164, 320, 28) +
        every(6, (i) => block(16 + i * 51.6, 204, 30, 58)) + block(0, 274, 320, 26)
      }
    />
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
  // A law book.
  legislation: (tone) => (
    <g>
      <path fill={tone} d={block(44, 0, 232, 300, 18)} />
      <path fill={CUT} d={block(78, 262, 198, 16) + block(66, 0, 8, 248) + sectionSign(122, 44, 172)} />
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
  // A town hall: a clock tower over the roof, windows, a door. Unlike the Parliament's colonnade at a glance.
  institutions: (tone) => (
    <g>
      <path fill={tone} d={poly([160, 0], [212, 58], [108, 58]) + block(118, 66, 84, 78) + poly([0, 164], [28, 132], [292, 132], [320, 164]) + block(14, 174, 292, 126)} />
      <path fill={CUT} d={disc(160, 104, 24) + block(136, 226, 48, 74) + every(4, (i) => block([38, 82, 212, 256][i]!, 200, 26, 46))} />
      <path fill="none" stroke={tone} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" d={`M${p(160, 90)}L${p(160, 105)}L${p(170, 110)}`} />
    </g>
  ),
  // A hand that holds out a heart.
  ngos: (tone) => (
    <g>
      <path fill={tone} d={`M${p(178, 166)}C${p(150, 138)} ${p(96, 108)} ${p(96, 52)}C${p(96, -4)} ${p(160, -14)} ${p(178, 34)}C${p(196, -14)} ${p(260, -4)} ${p(260, 52)}C${p(260, 108)} ${p(206, 138)} ${p(178, 166)}Z` + block(0, 186, 46, 114, 6)} />
      <path fill={tone} d={`M${p(58, 200)}C${p(92, 180)} ${p(118, 188)} ${p(140, 200)}L${p(196, 200)}C${p(222, 200)} ${p(222, 232)} ${p(196, 232)}L${p(150, 232)}L${p(150, 240)}L${p(214, 240)}L${p(286, 196)}C${p(312, 184)} ${p(332, 212)} ${p(310, 230)}L${p(222, 288)}C${p(210, 296)} ${p(200, 298)} ${p(186, 298)}L${p(58, 298)}Z`} />
    </g>
  ),
  // A factory.
  'public-enterprises': (tone) => (
    <g>
      <path fill={tone} d={poly([18, 0], [66, 0], [78, 300], [6, 300]) + poly([90, 300], [90, 176], [166, 124], [166, 176], [242, 124], [242, 176], [320, 124], [320, 300])} />
      <path fill={CUT} d={every(3, (i) => block(116 + i * 66, 210, 40, 36))} />
    </g>
  ),
  // People, counted.
  ins: (tone) => <path fill={tone} d={every(5, (i) => person(i * 67, 0) + person(i * 67, 158))} />,
  // Romania by counties.
  map: (tone) => <path fill={tone} stroke={CUT} strokeWidth={3} strokeLinejoin="round" d={romania({ x: 794, y: 338, width: 374, near: 3 })} />,
}
