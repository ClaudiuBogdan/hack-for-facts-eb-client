/**
 * The fixed 1200×630 legacy entity frame has an 86px CSS shadow. Satori 0.29
 * asks resvg for a roughly 4,800×4,200 intermediate for its 43px Gaussian.
 * Keep the whole visible surface plus four standard deviations on every side.
 * Match only this frame's known filter. The other shadows and all paths stay intact.
 */
export function boundEntityFrameShadow(svg: string): string {
  const frameFilter = /<filter id="satori_s-id-0-0" x="-[\d.]+%" y="-[\d.]+%" width="[\d.]+%" height="[\d.]+%"(?=><feGaussianBlur stdDeviation="43")/u
  return svg.replace(frameFilter, '<filter id="satori_s-id-0-0" filterUnits="userSpaceOnUse" x="-172" y="-172" width="1544" height="974"')
}
