import { renderMapShare } from './templates/map'
import type { loadMapShare } from './adapters/map'
import { renderEntityShare } from './templates/entity'
import { renderNationalBudgetBalance, type NationalBudgetShareData } from './templates/national-budget'
import { renderPnrrShare } from './templates/pnrr'
import { SHARE_IMAGE_VERSIONS } from '../../lib/share-image-version'
import { renderCompanyShare } from './templates/company'
import type { loadEntityCard } from './adapters/entity'
import type { loadNationalBudgetCard } from './adapters/national-budget'
import type { loadPnrrCard } from './adapters/pnrr'
import type { loadCompanyShare } from './adapters/company'
import { renderLegalActShare } from './templates/legal-act'
import type { loadLegalActShare } from './adapters/legal-act'
import { renderInsDatasetShare, type InsDatasetShareData } from './templates/ins-dataset'
import type { loadInsDatasetShare } from './adapters/ins-dataset'

/** One shared contract per family. API code loads only when that family's request is admitted. */
export const templates = {
  map: {
    id: 'map', version: SHARE_IMAGE_VERSIONS.map, render: renderMapShare,
    load: async (input: Parameters<typeof loadMapShare>[0]) => (await import('./adapters/map')).loadMapShare(input),
  },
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
  // The act page's own read; the act's texts only for an act known to be open (adapters/legal-act.ts).
  'legal-act': {
    id: 'legal-act', version: SHARE_IMAGE_VERSIONS['legal-act'], render: renderLegalActShare,
    load: async (input: Parameters<typeof loadLegalActShare>[0]) => (await import('./adapters/legal-act')).loadLegalActShare(input),
  },
  // The page's own reads and view of the address (adapters/ins-dataset.ts); kept only for the set's current source update.
  'ins-dataset': {
    id: 'ins-dataset', version: SHARE_IMAGE_VERSIONS['ins-dataset'], render: renderInsDatasetShare,
    load: async (input: Parameters<typeof loadInsDatasetShare>[0]) => (await import('./adapters/ins-dataset')).loadInsDatasetShare(input),
    complete: (data: InsDatasetShareData) => data.current,
  },
} as const

export type CardId = keyof typeof templates
export type CardData<Id extends CardId> = Parameters<(typeof templates)[Id]['render']>[0]['data']
