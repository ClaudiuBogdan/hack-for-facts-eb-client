/**
 * The editorial title's scrim, sized from the text block it sits behind (it starts 12 px above and left of it, on the
 * frame's corner) and fading out within 40 px right of the text and 28 px under it (owner, „lighter fade": it was 84 and
 * 52, with a 360 × 120 minimum, and washed out too much of the map).
 *
 * Its shape (Live fix 5): the page's ground at 75 %, flat over the whole text block, then fading to nothing in the
 * margins to the right of the text and under it, reaching 0 exactly at the scrim's right and bottom edges. Where the
 * lighter ground lets the map's lines through, the text's own halo (`EDITORIAL_TEXT_HALO`) keeps it legible. The fade is
 * two masks multiplied (`mask-composite: intersect`), one across and one down, each along an eased curve, so there is no
 * visible edge and the corner rounds off. Its top and left edges lie on the frame's own corner.
 *
 * Not a radial gradient: an ellipse anchored at the top left that reaches 0 on the right and bottom edges puts the
 * text block's far corner outside it (√((412/496)² + (116/168)²) ≈ 1.08 for a 400 × 104 block), so the end of the
 * description would sit on a bare map; holding 85 % there would need an ellipse about three times the text's size.
 */

/** From the scrim's corner to the text block: the block's `-top-3 -left-3` offset. */
export const SCRIM_INSET = 12
/** The fades' lengths past the text block. */
export const SCRIM_FADE = { across: 40, down: 28 } as const
const EXTRA_WIDTH = SCRIM_INSET + SCRIM_FADE.across
const EXTRA_HEIGHT = SCRIM_INSET + SCRIM_FADE.down
/** The page's ground over the text (the scrim's `bg-background/75`). */
export const SCRIM_OPACITY = 0.75

/**
 * A soft halo in the page's colour around the title and the description, as map labels have: legible where the lighter
 * scrim lets the map through. From `md` (the phone's strip has its own card ground).
 */
export const EDITORIAL_TEXT_HALO =
  'md:[text-shadow:0_0_2px_hsl(var(--background)),0_0_6px_hsl(var(--background)),0_0_12px_hsl(var(--background))]'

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
  return { width: Math.ceil(width + EXTRA_WIDTH), height: Math.ceil(height + EXTRA_HEIGHT) }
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
