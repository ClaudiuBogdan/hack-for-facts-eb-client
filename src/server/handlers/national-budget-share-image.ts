import { imageLocale } from '../share-images/locale'
import { templates } from '../share-images/registry'
import { imageHeaders, shareImages } from '../share-images/service'
import { askedYearOf, loadNationalBudgetCard, type NationalBudgetShareFacts } from '../share-images/existing/national-budget-data'

export * from '../share-images/existing/national-budget-data'

export async function handleNationalBudgetShareImageRequest(request: Request, options: {
  readonly readFacts?: (year: number | undefined) => Promise<NationalBudgetShareFacts | null>
} = {}) {
  const query = new URL(request.url).searchParams
  const year = askedYearOf(query.get('an'))
  const locale = imageLocale(query)
  return shareImages.serve({
    request, params: { year }, locale, seconds: 3600, validateBeforeHit: true,
    template: options.readFacts ? { ...templates['national-budget'], load: input => loadNationalBudgetCard(input, options.readFacts) } : templates['national-budget'],
  })
}

export function buildNationalBudgetShareImageResponseHeaders({ cacheable }: { readonly cacheable: boolean }) {
  return imageHeaders(cacheable ? 3600 : 0)
}
