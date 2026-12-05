import type { ContractAward } from './contract-award-model'

/** A winner code the API takes for a by-winner list: 2–10 digits, no leading zero (server `ca-records-usecases.ts`). */
const WINNER_CODE = /^[1-9]\d{1,9}$/u

export function isCaWinnerCode(code: string): boolean {
  return WINNER_CODE.test(code)
}

/** The buyer's name for a title or a description: an authority's only, never a person's masked name. */
export function authorityNameOf(award: Pick<ContractAward, 'buyer'> | null | undefined): string | null {
  const buyer = award?.buyer
  return buyer && buyer.kind === 'company' && buyer.authority ? buyer.name : null
}
