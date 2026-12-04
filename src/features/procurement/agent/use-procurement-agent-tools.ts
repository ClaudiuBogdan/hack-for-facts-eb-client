import { useLingui } from '@lingui/react'
import { useWebMcpTools } from '@/lib/webmcp/use-webmcp-tools'
import { buildProcurementRecordTools, type Locale, type ProcurementRecordPageState } from './procurement-webmcp-tools'

/**
 * Where the Procurement WebMCP tools are registered (browser only, after hydration, where `document.modelContext`
 * exists; nothing on the server render): each record page here, the analytics page in
 * `use-procurement-analytics-agent-tools.ts`. Never globally.
 */

export const siteUrlNow = (): string => (typeof window === 'undefined' ? '' : window.location.origin)
export const hrefNow = (): string => (typeof window === 'undefined' ? '' : `${window.location.pathname}${window.location.search}`)

/**
 * The language the address names (`?lang=`), whatever route validated the rest. Read from the browser's address, not
 * through a router hook: the record pages' suites mock the router whole, and nothing here is read on the server.
 */
export function addressLangNow(): Locale | null {
  if (typeof window === 'undefined') return null
  const lang = new URLSearchParams(window.location.search).get('lang')
  return lang === 'en' || lang === 'ro' ? lang : null
}

export function useToolLocale(): Locale {
  const { i18n } = useLingui()
  return i18n.locale === 'en' ? 'en' : 'ro'
}

/** A record page's reader (`get_procurement_record`): the page hands over what it shows. */
export function useProcurementRecordAgentTools(state: ProcurementRecordPageState): void {
  const locale = useToolLocale()
  useWebMcpTools(buildProcurementRecordTools({ ...state, siteUrl: siteUrlNow(), locale, addressLang: addressLangNow() }))
}
