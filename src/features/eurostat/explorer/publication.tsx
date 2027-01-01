import { createContext, use } from 'react'
import type { MetricId, Series } from '@/features/eurostat/model'

/** Every series the explorer shows, all from one publication, so no two figures come from different releases. */
export type Release = {
  /** The identifier of the published release; undefined for the gallery's saved copy. */
  readonly publication?: string
  readonly series: readonly Series[]
}

export const ReleaseContext = createContext<Release | null>(null)

/** The release whose figures are on screen. Undefined in the gallery, and where no figures are published. */
export function usePublication(): string | undefined {
  return use(ReleaseContext)?.publication
}

/** The gallery's saved copy is on screen. False without any release, when only the catalogue is published. */
export function useIsSaved(): boolean {
  const release = use(ReleaseContext)
  return release !== null && release.publication === undefined
}

export function useRelease(): Release {
  const release = use(ReleaseContext)
  if (!release) throw new Error('The Eurostat explorer needs a release')
  return release
}

/** Reads one indicator of the release on screen. */
export function useSeriesOf(): (id: MetricId) => Series {
  const { series } = useRelease()
  return (id) => {
    const found = series.find((item) => item.id === id)
    if (!found) throw new Error(`The release has no series for ${id}`)
    return found
  }
}
