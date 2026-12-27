import type { ReactElement } from 'react'
import type { Places } from './templates/kit/places'

export type ShareImageLocale = 'ro' | 'en'

export type ShareImageAssets = { readonly logo: string }
/** All the drawing process reads once for its cards: the logo, and the country's shapes for those that draw a place. */
export type DrawingAssets = ShareImageAssets & { readonly places: Places }

export type ShareTemplate<Params, Data> = {
  readonly id: string
  readonly version: number
  readonly load: (input: { readonly params: Params; readonly locale: ShareImageLocale; readonly signal: AbortSignal }) => Promise<Data | null>
  readonly render: (input: { readonly data: Data; readonly locale: ShareImageLocale; readonly assets: DrawingAssets }) => ReactElement
  /**
   * False when the data were read without one of their optional parts (a read that failed or ran out of time): the
   * image is still drawn, but served `no-store` with no memory copy, so the next request reads again. Default: complete.
   */
  readonly complete?: (data: Data) => boolean
  readonly fallback?: ShareImageFallback
}

/**
 * The picture of a kind when it has no card to give (closed, not found, unreadable, too busy): an asset under `public/`
 * for each language. Default: the general picture.
 */
export type ShareImageFallback = Readonly<Record<ShareImageLocale, string>>
