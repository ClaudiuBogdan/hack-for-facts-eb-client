import { ANALYSIS_REPORT_UNUSUAL_K_MAX, ANALYSIS_REPORT_UNUSUAL_K_MIN, DEFAULT_UNUSUAL_K } from '@/schemas/advanced-map-analytics'
import { UNUSUAL_PRESETS, type UnusualPresetId } from '../stats/stats'

/**
 * The unusual rule's k as the report applies it: one number for the presets, the „Altul…” field, the fences, the count
 * and „Cum alegem”, so what a reader sees is what was applied.
 */

/** „Altul…” takes k in steps of a half. */
const UNUSUAL_K_STEP = 0.5

function isK(value: number | undefined): value is number {
  return value !== undefined && Number.isFinite(value)
}

/**
 * The reader's k, else the author's, else the default; kept within 1–6 and moved to the nearest half (an author's 2.3
 * from a hand-edited map is applied, and shown, as 2.5).
 */
export function resolveUnusualK(readerK: number | undefined, authorK: number | undefined): number {
  const wanted = isK(readerK) ? readerK : isK(authorK) ? authorK : DEFAULT_UNUSUAL_K
  const within = Math.min(ANALYSIS_REPORT_UNUSUAL_K_MAX, Math.max(ANALYSIS_REPORT_UNUSUAL_K_MIN, wanted))
  return Math.round(within / UNUSUAL_K_STEP) * UNUSUAL_K_STEP
}

/** What a reader typed in „Altul…”, as a k: a number from 1 to 6 in steps of a half („2,5” or „2.5”); else undefined. */
export function parseUnusualK(text: string): number | undefined {
  const trimmed = text.trim().replace(',', '.')
  if (!/^\d+(\.\d+)?$/u.test(trimmed)) return undefined
  const value = Number(trimmed)
  if (value < ANALYSIS_REPORT_UNUSUAL_K_MIN || value > ANALYSIS_REPORT_UNUSUAL_K_MAX) return undefined
  return Number.isInteger(value / UNUSUAL_K_STEP) ? value : undefined
}

/** The preset a k is, if it is one. */
export function unusualPresetOf(k: number): UnusualPresetId | undefined {
  return UNUSUAL_PRESETS.find((preset) => preset.k === k)?.id
}
