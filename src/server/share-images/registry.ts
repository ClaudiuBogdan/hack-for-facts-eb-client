import { renderMapShare } from './templates/map'
import type { loadMapShare } from './adapters/map'
import { renderEntityShare, type EntityShareModel } from './templates/entity'
import { renderNationalBudgetShare, type NationalBudgetShareData } from './templates/national-budget'
import { renderPnrrShare } from './templates/pnrr'
import type { ShareCardId } from '../../lib/share-cards'
import { SHARE_IMAGE_VERSIONS } from '../../lib/share-image-version'
import type { ShareImageFallback } from './types'
import { renderCompanyShare } from './templates/company'
import type { loadEntityCard } from './adapters/entity'
import type { loadNationalBudgetCard } from './adapters/national-budget'
import type { loadPnrrCard } from './adapters/pnrr'
import type { loadCompanyShare } from './adapters/company'
import { renderLegalActShare } from './templates/legal-act'
import type { loadLegalActShare } from './adapters/legal-act'
import { renderInsDatasetShare, type InsDatasetShareData } from './templates/ins-dataset'
import type { loadInsDatasetShare } from './adapters/ins-dataset'
import { renderInsPlaceShare, type InsPlaceShareData } from './templates/ins-place'
import type { loadInsPlaceShare } from './adapters/ins-place'
import { renderVoteShare } from './templates/vote'
import type { loadVoteShare } from './adapters/vote'
import { renderBillShare } from './templates/bill'
import type { loadBillShare } from './adapters/bill'
import { renderEnterpriseShare } from './templates/enterprise'
import type { loadEnterpriseShare } from './adapters/enterprise'

/** The ready-made card of the section a kind of page stands in (`yarn share:cards`): what is shown when it has none to give. */
const sectionCard = (card: ShareCardId): ShareImageFallback => ({ ro: `assets/images/share/${card}-ro.png`, en: `assets/images/share/${card}-en.png` })

/** One shared contract per family. API code loads only when that family's request is admitted. */
export const templates = {
  map: {
    id: 'map', version: SHARE_IMAGE_VERSIONS.map, render: renderMapShare, fallback: sectionCard('general'),
    load: async (input: Parameters<typeof loadMapShare>[0]) => (await import('./adapters/map')).loadMapShare(input),
  },
  // The open company page's read and gate, rechecked on every request (adapters/company.ts).
  company: {
    id: 'company', version: SHARE_IMAGE_VERSIONS.company, render: renderCompanyShare, fallback: sectionCard('companies'),
    load: async (input: Parameters<typeof loadCompanyShare>[0]) => (await import('./adapters/company')).loadCompanyShare(input),
  },
  entity: {
    id: 'entity', version: SHARE_IMAGE_VERSIONS.entity, render: renderEntityShare, fallback: sectionCard('institutions'),
    load: async (input: Parameters<typeof loadEntityCard>[0]) => (await import('./adapters/entity')).loadEntityCard(input),
    // Drawn without what a place's money went to (that read failed): served uncached, read again next time.
    complete: (data: EntityShareModel) => data.complete,
  },
  'national-budget': {
    id: 'national-budget', version: SHARE_IMAGE_VERSIONS['national-budget'], render: renderNationalBudgetShare, fallback: sectionCard('general'),
    load: async (input: Parameters<typeof loadNationalBudgetCard>[0]) => (await import('./adapters/national-budget')).loadNationalBudgetCard(input),
    // Drawn without its lines (a read failed or ran out of time): served uncached, read again next time.
    complete: (data: NationalBudgetShareData) => data.complete,
  },
  pnrr: {
    id: 'pnrr', version: SHARE_IMAGE_VERSIONS.pnrr, render: renderPnrrShare, fallback: sectionCard('general'),
    load: async (input: Parameters<typeof loadPnrrCard>[0]) => (await import('./adapters/pnrr')).loadPnrrCard(input),
  },
  // The act page's own read; the act's texts only for an act known to be open (adapters/legal-act.ts).
  'legal-act': {
    id: 'legal-act', version: SHARE_IMAGE_VERSIONS['legal-act'], render: renderLegalActShare, fallback: sectionCard('legislation'),
    load: async (input: Parameters<typeof loadLegalActShare>[0]) => (await import('./adapters/legal-act')).loadLegalActShare(input),
  },
  // The page's own reads and view of the address (adapters/ins-dataset.ts); kept only for the set's current source update.
  'ins-dataset': {
    id: 'ins-dataset', version: SHARE_IMAGE_VERSIONS['ins-dataset'], render: renderInsDatasetShare, fallback: sectionCard('ins'),
    load: async (input: Parameters<typeof loadInsDatasetShare>[0]) => (await import('./adapters/ins-dataset')).loadInsDatasetShare(input),
    complete: (data: InsDatasetShareData) => data.current,
  },
  'ins-place': {
    id: 'ins-place', version: SHARE_IMAGE_VERSIONS['ins-place'], render: renderInsPlaceShare, fallback: sectionCard('ins'),
    load: async (input: Parameters<typeof loadInsPlaceShare>[0]) => (await import('./adapters/ins-place')).loadInsPlaceShare(input),
    // Drawn without the country's shapes: served uncached, drawn again next time.
    complete: (data: InsPlaceShareData) => data.complete,
  },
  // One final vote on one bill; any other vote has the section's card (adapters/vote.ts).
  vote: {
    id: 'vote', version: SHARE_IMAGE_VERSIONS.vote, render: renderVoteShare, fallback: sectionCard('parliament'),
    load: async (input: Parameters<typeof loadVoteShare>[0]) => (await import('./adapters/vote')).loadVoteShare(input),
  },
  bill: {
    id: 'bill', version: SHARE_IMAGE_VERSIONS.bill, render: renderBillShare, fallback: sectionCard('parliament'),
    load: async (input: Parameters<typeof loadBillShare>[0]) => (await import('./adapters/bill')).loadBillShare(input),
  },
  // The company card's gate, and the enterprise in business by every source (adapters/enterprise.ts).
  enterprise: {
    id: 'enterprise', version: SHARE_IMAGE_VERSIONS.enterprise, render: renderEnterpriseShare, fallback: sectionCard('public-enterprises'),
    load: async (input: Parameters<typeof loadEnterpriseShare>[0]) => (await import('./adapters/enterprise')).loadEnterpriseShare(input),
  },
} as const

export type CardId = keyof typeof templates
export type CardData<Id extends CardId> = Parameters<(typeof templates)[Id]['render']>[0]['data']
