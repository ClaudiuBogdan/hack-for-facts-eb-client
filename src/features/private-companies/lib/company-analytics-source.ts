import { t } from '@lingui/core/macro'
import type { CompanyAnalysisReleaseRef, CompanyAnalysisSource } from '@/schemas/company-analytics'
import { isRegistryPublished, type CompanyRegistryEnvelope } from '@/schemas/private-company-registry'
import { civilDateText } from './company-analytics-text'

/**
 * The ONRC edition an analysis release was exported from (`release.source`),
 * as the page cites it and as the name picker checks it against the
 * companies directory's own pin.
 */

/** The release's ONRC edition in a few words: its number and ONRC's publication date, as the civil date it is. */
export function sourceEditionText(release: CompanyAnalysisReleaseRef, locale: 'ro' | 'en'): string {
  const { editionId, sourcePublishedAt } = release.source
  return sourcePublishedAt ? t`ediția ONRC ${editionId}, publicată de ONRC pe ${civilDateText(sourcePublishedAt, locale)}` : t`ediția ONRC ${editionId}, cu data publicării necunoscută`
}

/** A source's day in words; an unreadable date as it comes. */
export function dateText(value: string | null, locale: string): string | null {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString(locale === 'en' ? 'en-GB' : 'ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Bucharest' })
}

/** The fiscal entry's `<first>/<last>` retrieval span, both ends as dates; null when it is not two readable times. */
export function spanText(value: string | null, locale: string): { readonly from: string; readonly to: string } | null {
  const ends = value?.split('/') ?? []
  if (ends.length !== 2) return null
  const [from, to] = ends.map((end) => (Number.isNaN(new Date(end).getTime()) ? null : dateText(end, locale)))
  return from && to ? { from, to } : null
}

/**
 * The directory's pinned edition is the analysis release's own — the same
 * published edition and publication — so the directory's names may stand
 * for the analysis's companies. Anything else (another edition or
 * publication, an unpublished directory, no pin yet) is not.
 */
export function directoryReadsSource(directory: CompanyRegistryEnvelope | null, source: CompanyAnalysisSource | null): boolean {
  return directory !== null && source !== null && isRegistryPublished(directory) && directory.editionId === source.editionId && directory.publicationEpoch === source.publicationEpoch
}
