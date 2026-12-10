import { plural } from '@lingui/core/macro'

/**
 * The counted words of the "Ordinea de zi" list (`/parlament/agenda`), shared by the ledger and the opened agenda, and
 * the list's whole-number address keys. Called at render, so they speak the page's language.
 */

/** The list's whole-number keys: written as numbers, so the address reads `pagina=2`, `an=2019`. */
export const AGENDA_NUMBER_KEYS: readonly string[] = ['pagina', 'an']

export const pointsText = (count: number) => plural(count, { one: '# punct', few: '# puncte', other: '# de puncte' })
export const billsText = (count: number) => plural(count, { one: '# proiect', few: '# proiecte', other: '# de proiecte' })
export const transcriptsText = (count: number) => plural(count, { one: '# stenogramă', few: '# stenograme', other: '# de stenograme' })
export const sittingDaysText = (count: number) => plural(count, { one: '# zi de ședință', few: '# zile de ședință', other: '# de zile de ședință' })
export const undatedSittingsText = (count: number) => plural(count, { one: '# ședință fără dată', few: '# ședințe fără dată', other: '# de ședințe fără dată' })
