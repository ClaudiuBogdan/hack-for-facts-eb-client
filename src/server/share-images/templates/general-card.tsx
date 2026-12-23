import type { ReactElement } from 'react'
import { SHARE_CARDS } from '@/lib/share-cards'
import type { ShareImageLocale } from '../types'
import { AXIS, Brand, fitted, Frame, Lines, MEASURE } from './kit/kit'
import { romania } from './section-signs'

/** The site's own card: who we are, what it is, what is in it, and the country in white. */
export function GeneralCard({ words = [], locale, logo }: { readonly words?: readonly string[]; readonly locale: ShareImageLocale; readonly logo: string }): ReactElement {
  const own = SHARE_CARDS.general[locale]
  const title = fitted({ text: words[0] ?? own[0], weight: 900, width: MEASURE, lines: 2, max: 100, min: 60 })
  const line = fitted({ text: words[1] ?? own[1], weight: 700, width: 480, lines: 2, max: 34, min: 34 })
  return (
    <Frame ground="money" picture={<path d={romania({ x: 795, y: 344, width: 376, near: 0.8 })} fill="#ffffff" stroke="#ffffff" strokeWidth={2} strokeLinejoin="round" />}>
      <Brand logo={logo} x={AXIS} y={54} size={48} />
      <Lines x={AXIS - 6} y={130} text={title} weight={900} lead={1.04} />
      <Lines x={AXIS} y={374} text={line} lead={1.3} />
    </Frame>
  )
}
