// Share image for /pnrr: the live overview's own figures on the shared profile template (the owner approved the
// round-10 redraw, 3 Dec 2026). The model comes from `pnrrShareModel` (existing/pnrr-data.ts), in the request's language.
import type { ReactElement } from 'react'
import type { ShareImageAssets, ShareImageLocale } from '../types'
import { renderProfileShare, type ProfileShareModel } from './profile'
import { SHARE_THEMES } from './theme'

export function renderPnrrShare({ data, assets }: { readonly data: ProfileShareModel; readonly locale: ShareImageLocale; readonly assets: ShareImageAssets }): ReactElement {
  return renderProfileShare({ model: data, theme: SHARE_THEMES.split, logo: assets.logo })
}
