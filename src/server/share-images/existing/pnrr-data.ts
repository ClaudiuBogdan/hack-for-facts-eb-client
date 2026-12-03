import type { ShareImageLocale } from '../types'
import { pnrrApi } from '@/features/pnrr/api/pnrr-api'
import {
  getPnrrFactReleaseId,
  readPnrrLiveOverview,
} from '@/features/pnrr/hooks/use-pnrr-live-data'
import { createLogger } from '@/lib/logger'
import { withDeadline } from '@/lib/ssr/deadline-signal'
import {
  PNRR_RELEASE_LANES,
  type PnrrLiveOverview,
  type PnrrLiveRelease,
} from '@/schemas/pnrr-live'

export const PNRR_SHARE_IMAGE_DEADLINE_MS = 2_000

const logger = createLogger('pnrr-share-image')

type ShareMetric = {
  readonly label: string
  readonly value: string
  readonly color: string
}

type ShareFooterItem = {
  readonly label: string
  readonly value: string
  readonly accent: string
}

export type PnrrShareImageViewModel = {
  readonly title: string
  readonly subtitle: string
  readonly badge: string
  readonly updatedLabel: string
  readonly metrics: readonly ShareMetric[]
  readonly footer: readonly ShareFooterItem[]
}

/** The active release and its overview, both from the same release. */
export type PnrrShareImageFacts = {
  readonly release: PnrrLiveRelease
  readonly overview: PnrrLiveOverview
}

function normalizeRomanianCompactUnit(value: string): string {
  return value.replace(/[\s\u00A0\u202F]K$/, ' mii')
}

function compact(value: number, locale: ShareImageLocale, digits: number): string {
  const result = new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'ro-RO', {
    notation: 'compact', maximumFractionDigits: digits,
  }).format(value)
  return locale === 'ro' ? normalizeRomanianCompactUnit(result) : result
}

const UNAVAILABLE = '—'

/** A source amount (exact decimal string) as a compact figure; null stays unavailable. */
function formatSourceAmount(amount: string | null, currency: 'RON' | 'EUR', locale: ShareImageLocale): string {
  if (amount === null) return UNAVAILABLE
  const value = Number(amount)
  return Number.isFinite(value) ? `${compact(value, locale, 2)} ${currency === 'EUR' ? '€' : 'RON'}` : UNAVAILABLE
}

/** A lane's own date as dd.mm.yyyy, read from its calendar part (no time zone shift). */
function formatLaneDate(release: PnrrLiveRelease, lane: string): string {
  const asOf = release.lanes.find((candidate) => candidate.lane === lane)?.asOf
  const match = asOf?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[3]}.${match[2]}.${match[1]}` : UNAVAILABLE
}

const MAX_RELEASE_LABEL_LENGTH = 48

export function buildPnrrShareImageViewModel(
  facts: PnrrShareImageFacts | null,
  locale: ShareImageLocale = 'ro',
): PnrrShareImageViewModel {
  const en = locale === 'en'
  const base = {
    title: en ? 'Romania’s recovery plan' : 'PNRR Romania',
    badge: 'Transparenta.eu',
  }

  if (!facts) {
    return {
      ...base,
      subtitle: en ? 'Data currently unavailable' : 'Date indisponibile momentan',
      updatedLabel: en ? 'No active release' : 'Fara publicare activa',
      metrics: [
        { label: en ? 'Allocation' : 'Alocare', value: UNAVAILABLE, color: '#2563eb' },
        { label: en ? 'Projects' : 'Proiecte', value: UNAVAILABLE, color: '#047857' },
      ],
      footer: [],
    }
  }

  const { release, overview } = facts
  const { program, beneficiaryPayments } = overview
  const paymentsWithheld =
    beneficiaryPayments.count === null || beneficiaryPayments.netRon.amount === null
  const ordsDate = formatLaneDate(release, PNRR_RELEASE_LANES.ordsPaymentsCapture)
  const releaseLabel = `${en ? 'Release' : 'Versiune'} ${release.releaseId}`

  return {
    ...base,
    subtitle: en ? 'National indicators reported by MIPE' : 'Indicatori nationali raportati de MIPE',
    updatedLabel:
      releaseLabel.length > MAX_RELEASE_LABEL_LENGTH
        ? `${releaseLabel.slice(0, MAX_RELEASE_LABEL_LENGTH - 1)}…`
        : releaseLabel,
    metrics: [
      { label: en ? 'Allocation' : 'Alocare', value: formatSourceAmount(program.allocationEur.amount, 'EUR', locale), color: '#2563eb' },
      { label: en ? 'Received from EU' : 'Incasat UE', value: formatSourceAmount(program.receivedEur.amount, 'EUR', locale), color: '#7c3aed' },
      { label: en ? 'Paid' : 'Platit', value: formatSourceAmount(program.paidEur.amount, 'EUR', locale), color: '#dc2626' },
      {
        label: en ? 'Projects' : 'Proiecte',
        value: program.projectCount === null ? UNAVAILABLE : compact(program.projectCount, locale, 1),
        color: '#047857',
      },
    ],
    footer: [
      {
        label: en ? 'MIPE project snapshot' : 'Situatie proiecte MIPE',
        value: formatLaneDate(release, PNRR_RELEASE_LANES.mipeProjects),
        accent: '#2563eb',
      },
      {
        label: en ? 'ORDS payment snapshot' : 'Captura plati ORDS',
        value: paymentsWithheld ? `${ordsDate} · ${en ? 'payments unavailable' : 'plati indisponibile'}` : ordsDate,
        accent: '#16a34a',
      },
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
}, readFacts?: () => Promise<PnrrShareImageFacts | null>) {
  const facts = await (readFacts ? readFacts() : readPnrrShareImageFacts(undefined, signal))
  return facts && (params.release === null || params.release === facts.release.releaseId) ? buildPnrrShareImageViewModel(facts, locale) : null
}
