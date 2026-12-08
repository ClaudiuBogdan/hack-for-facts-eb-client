import type { StudyLocale } from '../../../registry/study-types'
import { MetroCoverageChart } from './metro-coverage-parts'

/**
 * Four separate shares of Romania, each in its own reference period: the
 * municipalities (strongest), their listed surroundings (lighter) and the rest
 * of the country (neutral). Drawn on the server from the claim ledger; no
 * script needed.
 */
export function MetroCoverageStatic({ locale }: { readonly locale: StudyLocale }) {
  return <MetroCoverageChart locale={locale} focus={null} />
}
