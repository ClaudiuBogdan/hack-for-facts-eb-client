/**
 * Where the map fits Romania when cards float on it: `fitBounds` padding from the cards' boxes. Each card is kept out
 * of the fitted area by a band along one of the two frame edges nearest it (a top-left card: a top band or a left
 * band); of all the choices, the one that leaves the fitted shape largest wins. A card's band reaches its far edge plus
 * a gap. The padding always leaves the map at least 40 % of each axis.
 */

export interface FitRect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

export interface FitPadding {
  readonly top: number
  readonly right: number
  readonly bottom: number
  readonly left: number
}

/** The frame's edge to a fitted shape with no card near it (the map's own `FIT_PADDING`). */
export const FIT_BASE = 16
/** Between a card and the fitted shape. */
const FIT_GAP = 12
/** The share of each axis the fitted area keeps, however large the cards. */
const MIN_SHARE = 0.4
/** Romania's box on a Web Mercator map, width over height (about 9.5° by 6.8° of projected latitude). */
export const ROMANIA_FIT_ASPECT = 1.4
/** More cards than this are not weighed one by one (2^n choices); the rest take their cheaper side alone. */
const MAX_WEIGHED = 8

type Side = keyof FitPadding
type Band = readonly [Side, number]

function bandsOf(card: FitRect, frame: { readonly width: number; readonly height: number }): readonly [Band, Band] {
  const horizontal: [Side, number] = (card.left + card.right) / 2 < frame.width / 2 ? ['left', card.right + FIT_GAP] : ['right', frame.width - card.left + FIT_GAP]
  const vertical: [Side, number] = (card.top + card.bottom) / 2 < frame.height / 2 ? ['top', card.bottom + FIT_GAP] : ['bottom', frame.height - card.top + FIT_GAP]
  return [vertical, horizontal]
}

function fittedSize(padding: FitPadding, frame: { readonly width: number; readonly height: number }, aspect: number): number {
  const width = frame.width - padding.left - padding.right
  const height = frame.height - padding.top - padding.bottom
  return Math.min(width / aspect, height)
}

function clampAxis(near: number, far: number, length: number): [number, number] {
  const most = (1 - MIN_SHARE) * length
  if (near + far <= most) return [near, far]
  const scale = most / (near + far)
  return [Math.floor(near * scale), Math.floor(far * scale)]
}

export function fitPaddingFromCards({
  frame,
  cards,
  aspect = ROMANIA_FIT_ASPECT,
}: {
  /** The map frame's size; the cards' boxes are relative to its top-left corner. */
  readonly frame: { readonly width: number; readonly height: number }
  readonly cards: readonly FitRect[]
  /** The fitted shape's width over its height. */
  readonly aspect?: number
}): FitPadding {
  const shown = cards.filter(
    (card) => card.right > card.left && card.bottom > card.top && card.right > 0 && card.bottom > 0 && card.left < frame.width && card.top < frame.height,
  )
  const options = shown.map((card) => bandsOf(card, frame))
  const weighed = options.slice(0, MAX_WEIGHED)
  const rest = options.slice(MAX_WEIGHED)

  let best: FitPadding = { top: FIT_BASE, right: FIT_BASE, bottom: FIT_BASE, left: FIT_BASE }
  let bestSize = -Infinity
  for (let choice = 0; choice < 2 ** weighed.length; choice += 1) {
    const padding = { top: FIT_BASE, right: FIT_BASE, bottom: FIT_BASE, left: FIT_BASE }
    weighed.forEach((bands, index) => {
      const [side, amount] = (choice >> index) & 1 ? bands[1] : bands[0]
      padding[side] = Math.max(padding[side], Math.ceil(amount))
    })
    for (const bands of rest) {
      const cheaper = bands
        .map(([side, amount]) => ({ side, amount, size: fittedSize({ ...padding, [side]: Math.max(padding[side], Math.ceil(amount)) }, frame, aspect) }))
        .sort((a, b) => b.size - a.size)[0]
      if (cheaper) padding[cheaper.side] = Math.max(padding[cheaper.side], Math.ceil(cheaper.amount))
    }
    const size = fittedSize(padding, frame, aspect)
    if (size > bestSize) {
      best = padding
      bestSize = size
    }
  }

  const [left, right] = clampAxis(best.left, best.right, frame.width)
  const [top, bottom] = clampAxis(best.top, best.bottom, frame.height)
  return { top, right, bottom, left }
}

/** A padding's identity, for knowing whether the map already has it; none is the map's own base margin. */
export function fitPaddingKey(padding: FitPadding | undefined): string {
  return padding ? `${padding.top},${padding.right},${padding.bottom},${padding.left}` : ''
}

/**
 * Whether to fit the start view again to new padding: only a fitted view (Romania, or a box of UATs; a saved centre and
 * zoom stays where it was saved), only for padding it does not have yet, and never once the reader has moved the map.
 */
export function shouldRefitToPadding({
  userMoved,
  cameraKind,
  appliedKey,
  nextKey,
}: {
  readonly userMoved: boolean
  readonly cameraKind: 'camera' | 'bounds'
  readonly appliedKey: string
  readonly nextKey: string
}): boolean {
  return !userMoved && cameraKind === 'bounds' && appliedKey !== nextKey
}

/** What `refitFittedView` asks of the map: MapLibre's `Map`, or a test's stand-in. */
export interface RefitTarget<Box, Bounds = Box> {
  setMaxBounds(bounds: Bounds | null): unknown
  fitBounds(bounds: Box, options: { readonly padding: number | FitPadding; readonly animate: false }): unknown
  getBounds(): { extend(other: Box): Bounds }
}

/**
 * Fits a fitted start view again (Romania, or a box of UATs) into the frame as it is now, with the cards' padding:
 * on the map's load and on every resize of its frame (the window, a rotation, the sidebar, the frame settling at its
 * final height), so the first fit the reader sees is the one for the sizes that settled. Never once the reader has moved
 * the map, and never a saved centre and zoom. The map's max bounds are lifted for the fit and set again around the new
 * view (a view larger than them makes MapLibre zoom in past it). Returns whether it fitted.
 */
export function refitFittedView<Box, Bounds = Box>({
  map,
  camera,
  padding,
  userMoved,
  outer,
}: {
  readonly map: RefitTarget<Box, Bounds>
  readonly camera: { readonly kind: 'camera' } | { readonly kind: 'bounds'; readonly bounds: Box }
  readonly padding: number | FitPadding
  readonly userMoved: boolean
  /** The box the max bounds always hold (the padded Romania box). */
  readonly outer: Box
}): boolean {
  if (userMoved || camera.kind !== 'bounds') return false
  map.setMaxBounds(null)
  map.fitBounds(camera.bounds, { padding, animate: false })
  map.setMaxBounds(map.getBounds().extend(outer))
  return true
}

/** A phone's map frame: Romania's height at the frame's width (with its margins), and the cards above and below it. */
const PHONE_MAP_SHARE = 0.75
/** The chip's top margin, the gap under it, the gap over the legend and the legend's bottom margin. */
const PHONE_MARGINS = 8 + FIT_GAP + FIT_GAP + 8
const PHONE_MIN_HEIGHT = 360

/**
 * The most a phone's frame needs: three quarters of its width for Romania, plus the title chip and the legend that sit
 * above and below it. The frame takes the smaller of this and the window's room, never less than 360 px; with a taller
 * frame Romania (fitted to the width) leaves an empty band of map.
 */
export function phoneFrameMaxHeight({ width, headHeight, legendHeight }: { readonly width: number; readonly headHeight: number; readonly legendHeight: number }): number {
  return Math.max(PHONE_MIN_HEIGHT, Math.ceil(width * PHONE_MAP_SHARE + headHeight + legendHeight + PHONE_MARGINS))
}
