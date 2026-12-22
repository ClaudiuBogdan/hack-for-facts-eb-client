import { t } from '@lingui/core/macro'

/** A copy's title, in the active language: „Șomaj (copie)” for a Romanian reader. Maps, datasets and series share it. */
export function getAdvancedMapDatasetCopyTitle(title: string): string {
  return t`${title} (copy)`
}
