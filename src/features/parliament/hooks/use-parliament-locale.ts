import { useLingui } from '@lingui/react/macro'
import type { SupportedLocale } from '@/lib/i18n'

/** The page's language, for the date and number formatters: English with `lang=en`, Romanian otherwise. */
export function useParliamentLocale(): SupportedLocale {
  const { i18n } = useLingui()
  return i18n.locale === 'en' ? 'en' : 'ro'
}
