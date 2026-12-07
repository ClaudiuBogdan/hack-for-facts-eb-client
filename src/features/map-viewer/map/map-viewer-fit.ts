/**
 * Where the map fits Romania on the full-bleed page (owner, Live fix 5: "center the map on the screen").
 *
 * - From `md`: Romania fitted to the whole frame with the same margin on every side (24 px, 32 px past 1440 px of frame
 *   width), centred. The cards float over the empty corners around it; their sizes never move the map.
 * - Below `md`: the frame is sized from Romania with the title chip above it and the legend below (`phoneFrameMaxHeight`);
 *   the fit keeps a band above for the chip and one below for the legend, and the same margin left and right, so Romania
 *   sits centred across. The bands leave the map at least 40 % of the height.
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

/** The frame's edge to a fitted shape with no card near it (the map's own `FIT_PADDING`; a phone's sides). */
export const FIT_BASE = 16
/** Between a card and the fitted shape. */
const FIT_GAP = 12
/** The share of the height the fitted area keeps on a phone, however large the chip and the legend. */
const MIN_SHARE = 0.4
/** From `md`, the uniform margin; past `WIDE_FRAME` px of frame width, the wider one. */
export const DESKTOP_FIT_MARGIN = 24
export const WIDE_FIT_MARGIN = 32
export const WIDE_FRAME = 1440

/** From `md`: the same margin on every side, whatever floats on the map. */
export function desktopFitPadding(frameWidth: number): FitPadding {
  const margin = frameWidth > WIDE_FRAME ? WIDE_FIT_MARGIN : DESKTOP_FIT_MARGIN
  return { top: margin, right: margin, bottom: margin, left: margin }
}

/**
 * Below `md`: a band above for the chip (to its bottom, plus a gap) and one below for the legend (from its top, plus a
 * gap), the base margin left and right (Romania centred across). Without a chip or a legend, the base margin there.
 */
export function phoneFitPadding({
  frame,
  head,
  legend,
}: {
  readonly frame: { readonly width: number; readonly height: number }
  /** Boxes relative to the frame's top-left corner; null or empty when not shown. */
  readonly head: FitRect | null | undefined
  readonly legend: FitRect | null | undefined
}): FitPadding {
  const shown = (box: FitRect | null | undefined): box is FitRect => box != null && box.right > box.left && box.bottom > box.top
  let top = shown(head) ? Math.max(FIT_BASE, Math.ceil(head.bottom + FIT_GAP)) : FIT_BASE
  let bottom = shown(legend) ? Math.max(FIT_BASE, Math.ceil(frame.height - legend.top + FIT_GAP)) : FIT_BASE
  const most = (1 - MIN_SHARE) * frame.height
  if (top + bottom > most) {
    const scale = most / (top + bottom)
    top = Math.floor(top * scale)
    bottom = Math.floor(bottom * scale)
  }
  return { top, right: FIT_BASE, bottom, left: FIT_BASE }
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
