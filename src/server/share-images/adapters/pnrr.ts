// The PNRR image's data adapter: what the mounted /pnrr page (PnrrDashboard and its overview tab) shows, from the same
// in-memory release model its server render reads, in the request's language: the plan's total and what Romania has received
// of it. No project, no beneficiary and no name.
import type { ShareImageLocale } from '../types'
import { pnrrApi } from '@/features/pnrr/api/pnrr-api'
import { getPnrrFactReleaseId } from '@/features/pnrr/hooks/use-pnrr-live-data'
import type { PnrrOverviewMeta } from '@/features/pnrr/workers/pnrr-worker-types'
import { createLogger } from '@/lib/logger'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import type { PnrrAggregates } from '@/schemas/pnrr'
import type { PnrrLiveRelease } from '@/schemas/pnrr-live'
import { readReadyPnrrOverview, warmPnrrOverview } from '@/server/handlers/pnrr-overview'
import type { PnrrShareModel } from '../templates/pnrr'
import { figureWords } from './words'

export const PNRR_SHARE_IMAGE_DEADLINE_MS = 2_000

const logger = createLogger('pnrr-share-image')

/** The parts of the `/pnrr` server overview (`PnrrServerOverview`) the image reads. */
export type PnrrShareOverview = {
  readonly fileSetId: string
  readonly meta: Pick<PnrrOverviewMeta, 'officialAllocatedTotalEur' | 'officialReceivedTotalEur'>
  readonly overview: {
    readonly aggregates: Pick<PnrrAggregates, 'rawTotalValue'>
  }
}

/** The active release and the `/pnrr` overview built from it. */
export type PnrrShareImageFacts = {
  readonly release: PnrrLiveRelease
  readonly overview: PnrrShareOverview
}

const TEXT = {
  ro: {
    // Nobody spells the four letters out: here they are, in the words people use.
    who: 'Planul de redresare: bani de la UE',
    euro: 'euro',
    allocated: 'alocate României',
    listed: 'finanțare UE în proiectele listate',
    received: (date: string | null) => (date ? `primite până la ${date}` : 'primite până acum'),
    missing: 'neprimite',
  },
  en: {
    who: 'Recovery plan: money from the EU',
    euro: 'euros',
    allocated: 'allocated to Romania',
    listed: 'EU funding in the listed projects',
    received: (date: string | null) => (date ? `received by ${date}` : 'received so far'),
    missing: 'not received',
  },
} as const

/**
 * The day of MIPE's national totals, as the page header writes a day (`formatPnrrSourceDate`): „15 oct. 2026", „15 Oct 2026". The page
 * prints the day of the project list only: where the totals carry another one, the card says none.
 */
function totalsDay(release: PnrrLiveRelease, locale: ShareImageLocale): string | null {
  const dayOf = (name: string) => release.lanes.find(({ lane }) => lane === name)?.asOf?.match(/^(\d{4})-(\d{2})-(\d{2})/u)
  const match = dayOf('mipe_indicators')
  if (!match || dayOf('mipe_projects')?.[0] !== match[0]) return null
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(day)
}

/** What the plan still lacks, in the unit of the two amounts shown: the number a reader gets by taking one from the other, if it is also the true one. */
function difference(allocated: number, received: number, locale: ShareImageLocale): string | null {
  const unit = allocated >= 1e9 ? 1e9 : 1e6
  if (received < unit) return null
  const shown = Number((Number((allocated / unit).toPrecision(3)) - Number((received / unit).toPrecision(3))).toFixed(2))
  const digits = String(shown).split('.')[1]?.length ?? 0
  if (shown <= 0 || Number(((allocated - received) / unit).toFixed(digits)) !== shown) return null
  return new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { maximumFractionDigits: 2 }).format(shown)
}

const isAmount = (value: number | null | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value > 0

/**
 * The PNRR card's model: the official allocation in euros or, without one, the listed EU funding in lei, as the page's header; with the
 * allocation, what Romania has received of it. Null (the ready-made card) without facts or an amount.
 */
export function pnrrShareModel({ facts, locale }: { readonly facts: PnrrShareImageFacts | null; readonly locale: ShareImageLocale }): PnrrShareModel | null {
  if (!facts) return null
  const { meta, overview } = facts.overview
  const { officialAllocatedTotalEur: allocated, officialReceivedTotalEur: received } = meta
  const text = TEXT[locale]
  // The ministry's short name says little and its full one has no room: its address.
  const said = { source: 'mipe.gov.ro', who: text.who, name: 'PNRR' } as const
  const inEuros = (amount: number) => {
    const { figure, unit } = figureWords(amount, locale, 'EUR')
    return { figure, unit: unit.replace(/EUR$/u, text.euro) }
  }
  if (!isAmount(allocated)) {
    const listed = overview.aggregates.rawTotalValue
    return isAmount(listed) ? { ...said, ...figureWords(listed, locale, 'RON'), line: text.listed, received: null, missing: null } : null
  }
  const known = isAmount(received) && received <= allocated
  return {
    ...said,
    ...inEuros(allocated),
    line: text.allocated,
    missing: known && received < allocated ? { figure: difference(allocated, received, locale), line: text.missing } : null,
    received: known ? { share: received / allocated, ...inEuros(received), line: text.received(totalsDay(facts.release, locale)) } : null,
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
}, readFacts?: () => Promise<PnrrShareImageFacts | null>): Promise<PnrrShareModel | null> {
  const facts = await (readFacts ? readFacts() : readPnrrShareImageFacts(undefined, signal))
  return facts && (params.release === null || params.release === facts.release.releaseId) ? pnrrShareModel({ facts, locale }) : null
}
