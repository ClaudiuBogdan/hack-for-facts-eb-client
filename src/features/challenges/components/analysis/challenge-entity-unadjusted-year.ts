import { t } from '@lingui/core/macro'

/** A year the API has no price index for yet, so its amounts cannot be real. */
export function unadjustedYearMessage(year: number): string {
  return t`${year} nu este ajustat la inflație: indicele pentru ${year} nu este publicat încă.`
}
