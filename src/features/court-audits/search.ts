import { z } from 'zod'
import { lazySchema, type LazyOutput } from '@/lib/route-contract'
import { ROMANIA_COUNTIES } from '@/lib/territory-counties'

/** The kinds a reader can ask for. */
export const AUDIT_TYPES = ['financial', 'compliance', 'performance'] as const
export const FIRST_YEAR = 2011

export function auditCounties() {
  return ROMANIA_COUNTIES.map(({ nameRo }) => ({
    label: nameRo,
    value: nameRo.normalize('NFD').replace(/\p{M}/gu, '').replace(' ', '-'),
  }))
}

export const auditSearchSchema = lazySchema(() => z.object({
  type: z.enum(AUDIT_TYPES).optional(),
  // No bound from a clock: around New Year the server's and the browser's differ.
  year: z.coerce.number().int().min(FIRST_YEAR).max(2100).optional(),
  county: z.enum(auditCounties().map(({ value }) => value)).optional(),
  followUp: z.union([z.boolean(), z.enum(['true', 'false']).transform(value => value === 'true')]).optional(),
  page: z.coerce.number().int().positive().max(2147483647).optional(),
}), { dropUnreadableKeys: true })

export type AuditSearch = LazyOutput<typeof auditSearchSchema>
