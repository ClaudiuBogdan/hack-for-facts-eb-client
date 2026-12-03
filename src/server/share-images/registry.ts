import { renderEntityShare } from './templates/entity'
import { renderNationalBudgetBalance } from './templates/national-budget'
import { renderPnrrShare } from './templates/pnrr'
import type { ShareTemplate } from './types'
import { SHARE_IMAGE_VERSIONS } from '../../lib/share-image-version'
import { SHARE_THEMES } from './templates/theme'
import { renderCompanyShare, type CompanyShareData } from './templates/company'
import type { loadEntityCard } from './existing/entity-data'
import type { loadNationalBudgetCard } from './existing/national-budget-data'
import type { loadPnrrCard } from './existing/pnrr-data'

// Phase 0 uses fixture loaders. Until the coordinator connects the approved adapter, this route serves static.
const companyTemplate = {
  id: 'company', version: SHARE_IMAGE_VERSIONS.company,
  load: async () => null,
  render: ({ data, locale, assets }) => renderCompanyShare({ data, locale, theme: SHARE_THEMES.split, logo: assets.logo }),
} as const satisfies ShareTemplate<{ cui: string }, CompanyShareData>

/** One shared contract per family. API code loads only when that family's request is admitted. */
export const templates = {
  company: companyTemplate,
  entity: {
    id: 'entity', version: SHARE_IMAGE_VERSIONS.entity, render: renderEntityShare,
    load: async (input: Parameters<typeof loadEntityCard>[0]) => (await import('./existing/entity-data')).loadEntityCard(input),
  },
  'national-budget': {
    id: 'national-budget', version: SHARE_IMAGE_VERSIONS['national-budget'], render: renderNationalBudgetBalance,
    load: async (input: Parameters<typeof loadNationalBudgetCard>[0]) => (await import('./existing/national-budget-data')).loadNationalBudgetCard(input),
  },
  pnrr: {
    id: 'pnrr', version: SHARE_IMAGE_VERSIONS.pnrr, render: renderPnrrShare,
    load: async (input: Parameters<typeof loadPnrrCard>[0]) => (await import('./existing/pnrr-data')).loadPnrrCard(input),
  },
} as const

export type CardId = keyof typeof templates
export type CardData<Id extends CardId> = Parameters<(typeof templates)[Id]['render']>[0]['data']
