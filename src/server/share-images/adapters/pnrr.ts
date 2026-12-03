import type { ShareImageLocale } from '../types'
import { pnrrApi } from '@/features/pnrr/api/pnrr-api'
import {
  getPnrrFactReleaseId,
  readPnrrLiveOverview,
} from '@/features/pnrr/hooks/use-pnrr-live-data'
import { createLogger } from '@/lib/logger'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import { type PnrrLiveOverview, type PnrrLiveRelease } from '@/schemas/pnrr-live'
import type { ProfileShareModel } from '../templates/profile'
import { shortMoney, wholeNumber } from '../templates/format'

export const PNRR_SHARE_IMAGE_DEADLINE_MS = 2_000

const logger = createLogger('pnrr-share-image')

/** The active release and its overview, both from the same release. */
export type PnrrShareImageFacts = {
  readonly release: PnrrLiveRelease
  readonly overview: PnrrLiveOverview
}

const TEXT = {
  ro: {
    source: 'MIPE, indicatori naționali',
    title: 'Planul Național de Redresare și Reziliență',
    allocation: 'alocarea planului',
    received: 'Sume primite de la UE',
    paid: 'Sume plătite',
    indicator: 'indicator național MIPE',
    projects: 'Proiecte',
    completed: (count: string) => `${count} marcate finalizate`,
  },
  en: {
    source: 'MIPE, national indicators',
    title: 'National Recovery and Resilience Plan',
    allocation: 'plan allocation',
    received: 'EU receipts',
    paid: 'Paid',
    indicator: 'MIPE national indicator',
    projects: 'Projects',
    completed: (count: string) => `${count} marked completed`,
  },
} as const

/** The MIPE snapshot's date as the reader writes it: „15 oct. 2026", „15 Oct 2026"; null when the release has none. */
function snapshotText(date: string | null, locale: ShareImageLocale): string | null {
  const match = date?.match(/^(\d{4})-(\d{2})-(\d{2})/u)
  if (!match) return null
  const day = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(day)
}

const euros = (amount: string, locale: ShareImageLocale): string => shortMoney(Number(amount), locale, { currency: 'EUR' })

/**
 * The PNRR image's model: the live overview's own figures, each standing alone with the page's label (the page never
 * adds or compares allocation, receipts and payments; the owner approved this redraw, round 10). A withheld figure is
 * left out; no allocation, or no facts, is the static image. The release id is never shown.
 */
export function pnrrShareModel({ facts, locale }: { readonly facts: PnrrShareImageFacts | null; readonly locale: ShareImageLocale }): ProfileShareModel | null {
  const program = facts?.overview.program
  const allocation = program?.allocationEur.amount
  if (!facts || !program || !allocation) return null
  const text = TEXT[locale]
  const period = snapshotText(program.snapshotDate, locale)
  const received = program.receivedEur.amount
  const paid = program.paidEur.amount
  return {
    section: 'PNRR',
    period: period ?? '',
    source: text.source,
    title: text.title,
    headline: { value: euros(allocation, locale), label: text.allocation },
    figures: [
      ...(received ? [{ label: text.received, value: euros(received, locale), note: text.indicator }] : []),
      ...(paid ? [{ label: text.paid, value: euros(paid, locale), note: text.indicator }] : []),
      ...(program.projectCount === null ? [] : [{ label: text.projects, value: wholeNumber(program.projectCount, locale), note: text.completed(wholeNumber(facts.overview.delivery.completedCount, locale)) }]),
    ],
  }
}

export async function readPnrrShareImageFacts(
  deadlineMs = PNRR_SHARE_IMAGE_DEADLINE_MS,
  parent?: AbortSignal,
): Promise<PnrrShareImageFacts | null> {
  const signal = withDeadline(parent, deadlineMs)
  try {
    const { pnrrCurrentRelease: release } = await pnrrApi.status(signal)
    const releaseId = getPnrrFactReleaseId(release)
    if (!releaseId) return null
    const overview = await readPnrrLiveOverview(releaseId, signal)
    return { release, overview }
  } catch (error) {
    logger.warn('PNRR share image release read failed', {
      error: error instanceof Error ? error.message : String(error),
    })
    return null
  }
}

export async function loadPnrrCard({ params, locale, signal }: {
  readonly params: { readonly release: string | null }; readonly locale: ShareImageLocale; readonly signal: AbortSignal
}, readFacts?: () => Promise<PnrrShareImageFacts | null>): Promise<ProfileShareModel | null> {
  const facts = await (readFacts ? readFacts() : readPnrrShareImageFacts(undefined, signal))
  return facts && (params.release === null || params.release === facts.release.releaseId) ? pnrrShareModel({ facts, locale }) : null
}
