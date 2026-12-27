import { isExecutionReport, pinnedCityHallScope } from '@/features/entities/seo/budget-part'
import { imageLocale } from '../share-images/locale'
import { templates } from '../share-images/registry'
import { imageHeaders, shareImages, staticImage } from '../share-images/service'
import { isShareCui } from '../share-images/identifier'
import { parseEntityShareFilterContext } from '../share-images/adapters/entity'

export * from '../share-images/adapters/entity'

// The parser also supplies defaults for omitted fields. A malformed explicit
// selection must never fall through to a different period, report or creditor.
function matchesRequest(url: URL, context: ReturnType<typeof parseEntityShareFilterContext>): boolean {
  const q = url.searchParams
  for (const key of ['year', 'period', 'month', 'quarter', 'report_type', 'main_creditor_cui', 'transferFilter']) {
    if (new Set(q.getAll(key)).size > 1) return false
  }
  if (q.has('transferFilter') && q.get('transferFilter') !== 'all') return false
  if (q.has('countyCodes') || q.has('fundingSourceCodes') || q.has('fundingSourceIds')) return false
  if (q.has('report_type') && (!isExecutionReport(context.reportType) || q.get('report_type') !== context.reportType)) return false
  if (q.has('main_creditor_cui') && (!isShareCui(context.mainCreditorCui) || q.get('main_creditor_cui') !== context.mainCreditorCui)) return false
  if (url.pathname.startsWith('/primarie/') && !pinnedCityHallScope(context.reportType, context.mainCreditorCui)) return false
  if (q.has('year') && q.get('year') !== String(context.year)) return false
  if (q.has('period') && q.get('period') !== context.period) return false
  if (q.has('month') !== (context.period === 'MONTH') || q.has('quarter') !== (context.period === 'QUARTER')) return false
  if (q.has('month') && q.get('month')?.padStart(2, '0') !== context.month) return false
  if (q.has('quarter') && q.get('quarter') !== context.quarter) return false
  return true
}

/** One card for an institution, whichever of its two addresses (`/entities`, `/primarie`) asks. */
export async function handleEntityShareImageRequest({ request, cui }: {
  readonly request: Request
  readonly cui?: string
}) {
  if (!isShareCui(cui)) return staticImage(request, templates.entity)
  const url = new URL(request.url)
  const context = parseEntityShareFilterContext(url.searchParams)
  if (!matchesRequest(url, context)) return staticImage(request, templates.entity)
  const locale = imageLocale(url.searchParams)
  return shareImages.serve({
    request, template: templates.entity, params: { cui, context: { ...context, lang: locale } },
    locale, seconds: 86400,
  })
}

export function buildShareImageResponseHeaders({ cacheable }: { readonly cacheable: boolean }) {
  return imageHeaders(cacheable ? 86400 : 0)
}
