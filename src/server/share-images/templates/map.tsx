import { clipToLines, Text } from './parts'
import type { ShareImageAssets, ShareImageLocale } from '../types'

export type MapShareData = { readonly title: string; readonly image: string | null }

export function renderMapShare({ data, assets, locale }: {
  readonly data: MapShareData
  readonly assets: ShareImageAssets
  readonly locale: ShareImageLocale
}) {
  const title = data.title || (locale === 'ro' ? 'Hartă publică' : 'Public map')
  return (
    <div style={{ display: 'flex', width: 1200, height: 630, backgroundColor: '#f5f8fc', fontFamily: 'Inter', color: '#102347', alignItems: 'center', padding: '0 44px' }}>
      <div style={{ display: 'flex', flexDirection: 'column', width: data.image ? 425 : 1050 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 36 }}>
          <img width={46} height={46} src={assets.logo} alt="" />
          <Text style={{ marginLeft: 12, fontWeight: 700, fontSize: 30 }}>Transparenta.eu</Text>
        </div>
        <Text style={{ fontSize: 21, fontWeight: 600, color: '#475b77', marginBottom: 14 }}>
          {locale === 'ro' ? 'Hartă creată de un utilizator' : 'User-created map'}
        </Text>
        <Text style={{ fontSize: 46, fontWeight: 800, letterSpacing: -1.6, lineHeight: 1.13, maxHeight: 316, overflow: 'hidden' }}>
          {clipToLines(title, data.image ? 425 : 1050, 6, 46)}
        </Text>
      </div>
      {data.image ? <img src={data.image} width={687} height={516} alt="" /> : null}
    </div>
  )
}
