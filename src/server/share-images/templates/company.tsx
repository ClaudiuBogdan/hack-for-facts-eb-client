// Share image for /companies/$cui on the shared profile template. The model comes from `companyShareModel`
// (adapters/company.ts): only what the open company page shows, for legal persons only, in the request's language.
import type { ReactElement } from 'react'
import type { ShareImageAssets, ShareImageLocale } from '../types'
import { renderProfileShare, type ProfileShareModel } from './profile'
import { SHARE_THEMES } from './theme'

export function renderCompanyShare({ data, assets }: { readonly data: ProfileShareModel; readonly locale: ShareImageLocale; readonly assets: ShareImageAssets }): ReactElement {
  return renderProfileShare({ model: data, theme: SHARE_THEMES.split, logo: assets.logo })
}
