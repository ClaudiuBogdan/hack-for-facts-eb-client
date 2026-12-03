// Share image for /entities/$cui and /primarie/$cui: the page's selected budget view on the shared profile template.
// The model comes from `entityShareModel` (existing/entity-data.ts), already in the request's language.
import type { ReactElement } from 'react'
import type { ShareImageAssets, ShareImageLocale } from '../types'
import { renderProfileShare, type ProfileShareModel } from './profile'
import { SHARE_THEMES } from './theme'

export function renderEntityShare({ data, assets }: { readonly data: ProfileShareModel; readonly locale: ShareImageLocale; readonly assets: ShareImageAssets }): ReactElement {
  return renderProfileShare({ model: data, theme: SHARE_THEMES.split, logo: assets.logo })
}
