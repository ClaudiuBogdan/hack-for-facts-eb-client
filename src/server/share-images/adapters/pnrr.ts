// The PNRR image's data adapter: what the mounted /pnrr page (PnrrDashboard and its overview tab) shows, from the same
// in-memory release model its server render reads, in the request's language. The owner chose variant C (3 Dec 2026):
// the allocation, the projects, the share of value marked completed and the page's top components; nothing else.
import type { ShareImageLocale } from '../types'
import { pnrrApi } from '@/features/pnrr/api/pnrr-api'
import { getPnrrFactReleaseId } from '@/features/pnrr/hooks/use-pnrr-live-data'
import type { PnrrOverviewMeta, PnrrWorkerRankedItem } from '@/features/pnrr/workers/pnrr-worker-types'
import { createLogger } from '@/lib/logger'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import type { PnrrAggregates } from '@/schemas/pnrr'
import type { PnrrLiveRelease } from '@/schemas/pnrr-live'
import { readReadyPnrrOverview, warmPnrrOverview } from '@/server/handlers/pnrr-overview'
import type { ProfileShareModel } from '../templates/profile'
import { compactMoney, upToTwoDecimals, wholeNumber } from '../templates/format'

export const PNRR_SHARE_IMAGE_DEADLINE_MS = 2_000

/** The page's top components the image lists beside the headline. */
const RANKED_COMPONENTS = 3

const logger = createLogger('pnrr-share-image')

/** The parts of the `/pnrr` server overview (`PnrrServerOverview`) the image reads. */
export type PnrrShareOverview = {
  readonly fileSetId: string
  readonly meta: Pick<PnrrOverviewMeta, 'officialAllocatedTotalEur'>
  readonly overview: {
    readonly aggregates: Pick<PnrrAggregates, 'projectCount' | 'completedCount' | 'completedValue' | 'rawTotalValue'>
    readonly topComponents: readonly Pick<PnrrWorkerRankedItem, 'prefix' | 'label' | 'pct'>[]
  }
}

/** The active release and the `/pnrr` overview built from it. */
export type PnrrShareImageFacts = {
  readonly release: PnrrLiveRelease
  readonly overview: PnrrShareOverview
}

/** The page's own words (PnrrHeader, PnrrOverview), in each language. */
const TEXT = {
  ro: {
    source: 'Situația proiectelor MIPE',
    title: 'Planul Național de Redresare și Reziliență',
    allocation: 'alocat total PNRR',
    listed: 'finanțare UE listată',
    projects: 'Proiecte',
    completed: (count: string) => `${count} marcate finalizate`,
    completedShare: 'Ponderea valorii proiectelor marcate finalizate',
    components: 'Top componente',
  },
  en: {
    source: 'MIPE project snapshot',
    title: 'National Recovery and Resilience Plan',
    allocation: 'total PNRR allocation',
    listed: 'listed EU funding',
    projects: 'Projects',
    completed: (count: string) => `${count} marked as completed`,
    completedShare: 'Share of value of projects marked as completed',
    components: 'Top components',
  },
} as const

/** The MIPE projects lane's date as the page header writes it (`formatPnrrSourceDate`): „15 oct. 2026", „15 Oct 2026". */
function snapshotText(release: PnrrLiveRelease, locale: ShareImageLocale): string {
  const asOf = release.lanes.find((lane) => lane.lane === 'mipe_projects')?.asOf
  const match = asOf?.match(/^(\d{4})-(\d{2})-(\d{2})/u)
  if (!match) return ''
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(day)
}

/**
 * The PNRR image's model: the overview tab's own figures (PnrrOverview), with its labels. The headline is the official
 * allocation in EUR or, without one, the listed EU funding in RON, as the page's first card; the completed share only
 * with listed funding to divide. Null (the static image) without facts or anything to headline.
 */
export function pnrrShareModel({ facts, locale }: { readonly facts: PnrrShareImageFacts | null; readonly locale: ShareImageLocale }): ProfileShareModel | null {
  if (!facts) return null
  const { meta, overview } = facts.overview
  const { aggregates } = overview
  const text = TEXT[locale]
  const official = typeof meta.officialAllocatedTotalEur === 'number' && meta.officialAllocatedTotalEur > 0 ? meta.officialAllocatedTotalEur : null
  if (official === null && !(aggregates.rawTotalValue > 0)) return null
  const headline = official !== null
    ? { value: compactMoney(official, locale, { currency: 'EUR' }), label: text.allocation }
    : { value: compactMoney(aggregates.rawTotalValue, locale, { currency: 'RON', code: true }), label: text.listed }
  const components = overview.topComponents.filter((component) => component.pct > 0).slice(0, RANKED_COMPONENTS)
  return {
    section: 'PNRR',
    period: snapshotText(facts.release, locale),
    source: text.source,
    title: text.title,
    headline,
    ...(components.length > 0
      ? {
          ranking: {
            caption: text.components,
            items: components.map((component) => ({
              label: [component.prefix, component.label].filter(Boolean).join(' '),
              value: `${upToTwoDecimals(component.pct, locale)}%`,
              share: component.pct,
            })),
          },
        }
      : {}),
    figures: [
      { label: text.projects, value: wholeNumber(aggregates.projectCount, locale), note: text.completed(wholeNumber(aggregates.completedCount, locale)) },
      ...(aggregates.rawTotalValue > 0
        ? [{ label: text.completedShare, value: `${upToTwoDecimals((aggregates.completedValue / aggregates.rawTotalValue) * 100, locale)}%`, wrap: true }]
        : []),
    ],
  }
}

/**
 * The active release, and the `/pnrr` overview from this server's memory only (`readReadyPnrrOverview`): the image never
 * waits for a release model. Null under an abstained release: there is nothing to draw. While the model is not in memory
 * or belongs to another release, the read fails, as it does when the API does not answer, and the load starts beside it as
 * the page starts it: without that, a server that no reader has asked for /pnrr would refuse the card for good.
 */
export async function readPnrrShareImageFacts(
  deadlineMs = PNRR_SHARE_IMAGE_DEADLINE_MS,
  parent?: AbortSignal,
  readOverview: (releaseId: string) => PnrrShareOverview | null = readReadyPnrrOverview,
  warm: (releaseId: string) => void = warmPnrrOverview,
): Promise<PnrrShareImageFacts | null> {
  const signal = withDeadline(parent, deadlineMs)
  try {
    const { pnrrCurrentRelease: release } = await pnrrApi.status(signal)
    const releaseId = getPnrrFactReleaseId(release)
    if (!releaseId) return null
    const overview = readOverview(releaseId)
    if (overview?.fileSetId !== releaseId) {
      warm(releaseId)
      throw new Error('The release model is not in memory')
    }
    return { release, overview }
  } catch (error) {
    logger.warn('PNRR share image release read failed', {
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}

export async function loadPnrrCard({ params, locale, signal }: {
  readonly params: { readonly release: string | null }; readonly locale: ShareImageLocale; readonly signal: AbortSignal
}, readFacts?: () => Promise<PnrrShareImageFacts | null>): Promise<ProfileShareModel | null> {
  const facts = await (readFacts ? readFacts() : readPnrrShareImageFacts(undefined, signal))
  return facts && (params.release === null || params.release === facts.release.releaseId) ? pnrrShareModel({ facts, locale }) : null
}
