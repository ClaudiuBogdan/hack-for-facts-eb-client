import { renderEntityShare } from './templates/entity'
import { renderNationalBudgetBalance, type NationalBudgetShareData } from './templates/national-budget'
import { renderPnrrShare } from './templates/pnrr'
import { SHARE_IMAGE_VERSIONS } from '../../lib/share-image-version'
import { renderCompanyShare } from './templates/company'
import type { loadEntityCard } from './adapters/entity'
import type { loadNationalBudgetCard } from './adapters/national-budget'
import type { loadPnrrCard } from './adapters/pnrr'
import type { loadCompanyShare } from './adapters/company'

/** One shared contract per family. API code loads only when that family's request is admitted. */
export const templates = {
  // The open company page's read and gate, rechecked on every request (adapters/company.ts).
  company: {
    id: 'company', version: SHARE_IMAGE_VERSIONS.company, render: renderCompanyShare,
    load: async (input: Parameters<typeof loadCompanyShare>[0]) => (await import('./adapters/company')).loadCompanyShare(input),
  },
  entity: {
    id: 'entity', version: SHARE_IMAGE_VERSIONS.entity, render: renderEntityShare,
    load: async (input: Parameters<typeof loadEntityCard>[0]) => (await import('./adapters/entity')).loadEntityCard(input),
  },
  'national-budget': {
    id: 'national-budget', version: SHARE_IMAGE_VERSIONS['national-budget'], render: renderNationalBudgetBalance,
    load: async (input: Parameters<typeof loadNationalBudgetCard>[0]) => (await import('./adapters/national-budget')).loadNationalBudgetCard(input),
    // Drawn without its lines or GDP share (a read failed or ran out of time): served uncached, read again next time.
    complete: (data: NationalBudgetShareData) => data.complete,
  },
  pnrr: {
    id: 'pnrr', version: SHARE_IMAGE_VERSIONS.pnrr, render: renderPnrrShare,
    load: async (input: Parameters<typeof loadPnrrCard>[0]) => (await import('./adapters/pnrr')).loadPnrrCard(input),
  },
} as const

export type CardId = keyof typeof templates
export type CardData<Id extends CardId> = Parameters<(typeof templates)[Id]['render']>[0]['data']
