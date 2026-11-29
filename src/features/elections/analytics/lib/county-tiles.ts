/** The counties on a tile grid, roughly where each sits on the map (column, row): every county view's grid. */
export const COUNTY_TILES: Readonly<Record<string, readonly [number, number]>> = {
  SM: [1, 0], MM: [2, 0], SV: [4, 0], BT: [5, 0],
  BH: [0, 1], SJ: [1, 1], BN: [2, 1], NT: [4, 1], IS: [5, 1],
  AR: [0, 2], CJ: [1, 2], MS: [2, 2], HR: [3, 2], BC: [4, 2], VS: [5, 2],
  TM: [0, 3], AB: [1, 3], SB: [2, 3], CV: [3, 3], VN: [4, 3], GL: [5, 3],
  CS: [0, 4], HD: [1, 4], VL: [2, 4], BV: [3, 4], BZ: [4, 4], BR: [5, 4], TL: [6, 4],
  MH: [0, 5], GJ: [1, 5], AG: [2, 5], PH: [3, 5], IL: [4, 5], CT: [5, 5],
  DJ: [1, 6], OT: [2, 6], DB: [3, 6], IF: [4, 6], CL: [5, 6],
  TR: [2, 7], GR: [3, 7], B: [4, 7],
}
