import type { ReactElement } from 'react'
import { SHARE_CARDS } from '@/lib/share-cards'
import type { ShareImageLocale } from '../types'
import { AXIS, Brand, fitted, Frame, GROUNDS, Lines, MEASURE, type GroundName } from './kit/kit'
import { SIGNS, type SectionId } from './section-signs'

/** Neighbouring sections stand on different grounds; those of one family of pages share it. */
const GROUND: Readonly<Record<SectionId, GroundName>> = {
  parliament: 'parliament',
  elections: 'elections',
  procurement: 'money',
  justice: 'justice',
  legislation: 'law',
  companies: 'companies',
  institutions: 'money',
  ngos: 'ngos',
  'public-enterprises': 'enterprises',
  ins: 'statistics',
  map: 'map',
}

const TOP = 56
/** The line ends before the sign, which reaches up to its height. */
const LINE_WIDTH = 540

/** A section's card: its name as the figure, one line that says what is found there, one sign. */
export function SectionCard({ section, words = [], locale, logo }: {
  readonly section: SectionId
  /** Other words than the section's own (the tests' long ones). */
  readonly words?: readonly string[]
  readonly locale: ShareImageLocale
  readonly logo: string
}): ReactElement {
  const own = SHARE_CARDS[section][locale]
  const title = words[0] ?? own[0]
  // A name of one word has the height of two lines to itself.
  const name = fitted({ text: title, weight: 900, width: MEASURE, lines: 2, max: title.includes(' ') ? 104 : 150, min: 60 })
  const line = fitted({ text: words[1] ?? own[1], weight: 700, width: LINE_WIDTH, lines: 2, max: 36, min: 32 })
  const ground = GROUND[section]
  return (
    <Frame ground={ground} picture={SIGNS[section](GROUNDS[ground].tone)}>
      <Lines x={AXIS - 5} y={TOP} text={name} weight={900} lead={1.06} />
      <Lines x={AXIS} y={TOP + name.lines.length * name.size * 1.06 + 24} text={line} lead={1.2} />
      <Brand logo={logo} />
    </Frame>
  )
}
