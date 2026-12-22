import type { PrototypeDefinition } from '@/development/harness/entry'
import { RINGS_WORDS, ringsTableRows } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings/d02.rings.data'
import { MetropolitanRingsMap } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings/d02.rings'
import { FindingPlate } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings/frame'

/**
 * The 100 metropolitan territories on the UATs, built layer by layer: the
 * municipalities, the first ring, the second. It draws M01 (68,40% of residents
 * in the 100 territories); which finding it ends up illustrating is still open.
 */
function Rings() {
  return (
    <FindingPlate title={RINGS_WORDS.title()} source={RINGS_WORDS.source} table={{ caption: RINGS_WORDS.table.caption, columns: RINGS_WORDS.table.columns, rows: ringsTableRows() }}>
      <MetropolitanRingsMap />
    </FindingPlate>
  )
}

export const prototype = {
  title: 'Metropolitan territories — rings',
  spec: 'hack-for-facts-eb-scrapper/experimental/romania-commuting-study/editorial/DESCOPERIRI.md',
  variants: {
    rings: {
      title: 'Rings',
      component: Rings,
      note: 'the UATs; the 100 municipalities, then the first ring, then the second, each spreading out from its city; a residents bar fills beside the map; hover a UAT to outline its territory',
    },
  },
} satisfies PrototypeDefinition
