/**
 * Every word the API's finder answers with (its contract, draft 4 of 28
 * December 2026, and draft 4 of its version 1.1, a day later). Each has its text in `finder-words.ts`. The API adds a
 * word only after the page knows it; one that arrives all the same is read
 * as null and shown as unknown, so it never takes the list down.
 */

export const ACTIVITIES = ['active', 'probably_active', 'inactive', 'unclear'] as const
export type Activity = (typeof ACTIVITIES)[number]

export const TRENDS = ['rising', 'falling', 'mixed'] as const
export type Trend = (typeof TRENDS)[number]

export const STATEMENT_STATES = ['filed', 'none_served', 'no_approved_cui'] as const

export const REASONS = ['status_disagrees', 'status_not_recognised', 'no_approved_cui', 'no_recent_statement', 'income_not_usable', 'no_income'] as const
export type Reason = (typeof REASONS)[number]

export const CONFLICTS = ['registrationDate', 'name', 'category', 'status', 'publicUtility', 'county', 'locality'] as const
export type Conflict = (typeof CONFLICTS)[number]

/** The labels of the user's own list by their place in it, and an organisation that is not on it. */
export const RELATIONS = ['group_1', 'group_2', 'group_3', 'group_4', 'group_5', 'none'] as const
export type RelationWord = (typeof RELATIONS)[number]

/** The six groups a user can take out of the list, marked by the register's type or by words in the name. */
export const SPECIAL_GROUPS = ['religious', 'hunting_fishing', 'inter_municipal', 'mutual_aid', 'breeders_growers', 'owners_tenants'] as const
export type SpecialGroup = (typeof SPECIAL_GROUPS)[number]

export const SIGNAL_KINDS = ['registry_status', 'statement', 'tax_registration'] as const
export type SignalKind = (typeof SIGNAL_KINDS)[number]

export const SOURCES = ['ngo_register', 'finance_ministry', 'tax_office'] as const
export type Source = (typeof SOURCES)[number]

export const SIGNAL_VALUES = [
  // the register's status
  'registered',
  'dissolved',
  'in_liquidation',
  'struck_off',
  'status_disagrees',
  'status_not_recognised',
  // a year's statement
  'income_above_zero',
  'income_zero',
  'income_negative',
  'income_flagged',
  'income_not_assessed',
  'income_blank',
  'none_served',
  // the tax registration
  'tax_active',
  'tax_inactive',
  'tax_winding_up_or_suspended',
  'tax_not_registered',
  'tax_not_known',
  // a statement and the tax registration
  'no_approved_cui',
] as const
export type SignalValue = (typeof SIGNAL_VALUES)[number]
