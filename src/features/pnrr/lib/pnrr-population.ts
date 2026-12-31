/** Residents by home address, INS, on 1 January of `year`, for the territories of one map level. */
export type PnrrPopulation = {
  /** By county letters or SIRUTA code, as the map's shapes. */
  readonly byTerritory: ReadonlyMap<string, number>
  readonly year: number
  /** The year of Bucharest's sectors, when it is another one. */
  readonly sectorsYear: number | null
}
