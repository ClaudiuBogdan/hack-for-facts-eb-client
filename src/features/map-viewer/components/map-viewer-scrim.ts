/**
 * The editorial title's scrim, sized from the text block it sits behind: 96 px wider and 64 px taller than the block
 * (it starts 12 px above and left of it, on the frame's corner), and never under 360 × 120.
 *
 * Its shape (Live fix 5): the page's ground at 95 %, flat over the whole text block, then fading to nothing in the
 * margins to the right of the text and under it, reaching 0 exactly at the scrim's right and bottom edges. The fade is
 * two masks multiplied (`mask-composite: intersect`), one across and one down, each along an eased curve, so there is no
 * visible edge and the corner rounds off. Its top and left edges lie on the frame's own corner.
 *
 * Not a radial gradient: an ellipse anchored at the top left that reaches 0 on the right and bottom edges puts the
 * text block's far corner outside it (√((412/496)² + (116/168)²) ≈ 1.08 for a 400 × 104 block), so the end of the
 * description would sit on a bare map; holding 85 % there would need an ellipse about three times the text's size.
 */

/** From the scrim's corner to the text block: the block's `-top-3 -left-3` offset. */
export const SCRIM_INSET = 12
const EXTRA_WIDTH = 96
const EXTRA_HEIGHT = 64
const MIN_WIDTH = 360
const MIN_HEIGHT = 120
/** The page's ground over the text. */
export const SCRIM_OPACITY = 0.95

/** Along a fade, from its start (the text's edge plus the inset) to the scrim's edge: share of the way, mask alpha. */
const EASE: readonly (readonly [number, number])[] = [
  [0, 1],
  [0.3, 0.72],
  [0.6, 0.36],
  [0.85, 0.1],
  [1, 0],
]

export interface ScrimBlock {
  readonly width: number
  readonly height: number
}

export function editorialScrimSize({ width, height }: ScrimBlock): { readonly width: number; readonly height: number } {
  return { width: Math.max(MIN_WIDTH, Math.ceil(width + EXTRA_WIDTH)), height: Math.max(MIN_HEIGHT, Math.ceil(height + EXTRA_HEIGHT)) }
}

/** Before the block is measured (the server's render): a one-line title and its description, about 384 × 96. */
export const EDITORIAL_SCRIM_GUESS_BLOCK: ScrimBlock = { width: 384, height: 96 }

/** Where each fade starts and ends, in px from the scrim's corner. */
function fades(block: ScrimBlock) {
  const size = editorialScrimSize(block)
  return {
    size,
    across: { from: Math.ceil(SCRIM_INSET + block.width), to: size.width },
    down: { from: Math.ceil(SCRIM_INSET + block.height), to: size.height },
  }
}

function alongFade(at: number, fade: { readonly from: number; readonly to: number }): number {
  if (at <= fade.from) return 1
  if (at >= fade.to) return 0
  const share = (at - fade.from) / (fade.to - fade.from)
  for (let index = 1; index < EASE.length; index += 1) {
    const [shareAfter, alphaAfter] = EASE[index] ?? [1, 0]
    const [shareBefore, alphaBefore] = EASE[index - 1] ?? [0, 1]
    if (share <= shareAfter) return alphaBefore + ((alphaAfter - alphaBefore) * (share - shareBefore)) / (shareAfter - shareBefore)
  }
  return 0
}

/** The scrim's opacity at a point, in px from its corner: what the masks and the ground give together. */
export function editorialScrimOpacity({ block, x, y }: { readonly block: ScrimBlock; readonly x: number; readonly y: number }): number {
  const { across, down } = fades(block)
  return SCRIM_OPACITY * alongFade(x, across) * alongFade(y, down)
}

const maskOf = (direction: 'right' | 'bottom', fade: { readonly from: number; readonly to: number }) =>
  `linear-gradient(to ${direction}, ${EASE.map(([share, alpha]) => `rgb(0 0 0 / ${alpha}) ${Math.round(fade.from + share * (fade.to - fade.from))}px`).join(', ')})`

/** The scrim's size and its two masks, for its inline style. */
export function editorialScrim(block: ScrimBlock): { readonly width: number; readonly height: number; readonly maskImage: string } {
  const { size, across, down } = fades(block)
  return { ...size, maskImage: `${maskOf('right', across)}, ${maskOf('bottom', down)}` }
}
