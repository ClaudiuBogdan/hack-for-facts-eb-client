import type { ReactElement } from 'react'

export type ShareImageLocale = 'ro' | 'en'

export type ShareImageAssets = { readonly logo: string }

export type ShareTemplate<Params, Data> = {
  readonly id: string
  readonly version: number
  readonly load: (input: { readonly params: Params; readonly locale: ShareImageLocale; readonly signal: AbortSignal }) => Promise<Data | null>
  readonly render: (input: { readonly data: Data; readonly locale: ShareImageLocale; readonly assets: ShareImageAssets }) => ReactElement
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
