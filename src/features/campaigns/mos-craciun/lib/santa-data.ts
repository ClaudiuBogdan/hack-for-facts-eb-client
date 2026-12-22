import type { MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

/**
 * Moș Crăciun Laponia: an invented company, for a Christmas campaign. Nothing
 * here comes from a register and nothing here may reach one; the page says so
 * beside the name, at its end and in its title.
 *
 * The numbers and lines are the promo film's (branch `feat/christmas-promo`).
 * Real companies do carry „Moș Crăciun" in their names, so this one is named
 * after Lapland (no company matched on 22 December 2026), its fiscal code
 * fails the official check digit, and its courts and authorities do not exist.
 */

export const SANTA_CUI = '24122025'
export const SANTA_SINCE = '1823'

export type RoleKey = 'elf' | 'reindeer' | 'accountant' | 'santa'
export type Role = { readonly key: RoleKey; readonly count: number; readonly label: MessageDescriptor; readonly note: MessageDescriptor }

export const STAFF: readonly Role[] = [
  { key: 'elf', count: 2400, label: msg`spiriduși`, note: msg`cu normă întreagă, în decembrie` },
  { key: 'reindeer', count: 9, label: msg`reni`, note: msg`la transporturi` },
  { key: 'accountant', count: 2, label: msg`contabili`, note: msg`numără cadourile` },
  { key: 'santa', count: 1, label: msg`Moș`, note: msg`administrator unic` },
]
export const ELVES = STAFF[0].count
export const EMPLOYEES = STAFF.reduce((sum, role) => sum + role.count, 0)

/** Net profit, in lei. */
export const YEARS: readonly { readonly year: number; readonly profit: number }[] = [
  { year: 2016, profit: 12_100_000 },
  { year: 2017, profit: 13_400_000 },
  { year: 2018, profit: 14_900_000 },
  { year: 2019, profit: 16_200_000 },
  { year: 2020, profit: -7_300_000 },
  { year: 2021, profit: 9_800_000 },
  { year: 2022, profit: 15_500_000 },
  { year: 2023, profit: 18_700_000 },
  { year: 2024, profit: 20_240_000 },
  { year: 2025, profit: 25_122_025 },
]
const [BEFORE, LAST] = YEARS.slice(-2)
export const PROFIT = LAST.profit
export const PROFIT_GROWTH_PERCENT = (LAST.profit / BEFORE.profit - 1) * 100

export type Contract = { readonly authority: MessageDescriptor; readonly subject: MessageDescriptor; readonly lei: number }

export const CONTRACTS: readonly Contract[] = [
  { authority: msg`Primăria Polul Nord`, subject: msg`Deszăpezire cu sania, 365 de zile`, lei: 24_120_000 },
  { authority: msg`Ministerul Hornurilor`, subject: msg`Coborâre pe horn, loturile 1–42`, lei: 2_512_000 },
  { authority: msg`Agenția pentru Copii Cuminți`, subject: msg`Verificarea listei, de două ori`, lei: 1_224_000 },
  { authority: msg`Institutul Cozonacului`, subject: msg`Cozonac cu nucă, acord-cadru`, lei: 412_000 },
]
export const CONTRACTS_LEI = CONTRACTS.reduce((sum, contract) => sum + contract.lei, 0)

export type CourtCase = {
  readonly key: 'train' | 'socks' | 'doll'
  readonly number: string
  readonly complaint: MessageDescriptor
  readonly claimant: MessageDescriptor
  readonly outcome: MessageDescriptor
}

export const CASES: readonly CourtCase[] = [
  { key: 'train', number: '1/HO/2025', complaint: msg`Trenuleț livrat fără baterii`, claimant: msg`Reclamant: M.P., 6 ani`, outcome: msg`Pierdut: 4 baterii AA` },
  { key: 'socks', number: '2/HO/2025', complaint: msg`A cerut dronă, a primit șosete`, claimant: msg`Reclamant: A.I., 8 ani`, outcome: msg`Amânat pe 24 decembrie` },
  { key: 'doll', number: '3/HO/2025', complaint: msg`Păpușa vorbește doar finlandeză`, claimant: msg`Reclamantă: I.D., 5 ani`, outcome: msg`Se așteaptă traducerea` },
]
