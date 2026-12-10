import type { ArrivalPasses } from '@/components/landing-skin/reveal'
import { prepareCountUp } from './count-up'
import { prepareScramble } from './scramble-text'

/**
 * What starts as each landing block arrives: its headings decrypt and its
 * figures count up, on the block's own beat.
 *
 * In two passes (`ArrivalPasses`), so a batch of blocks reads every heading's
 * font and every figure's width before anything is written. In that order the
 * engine lays the page out once for the batch; written block by block, it laid
 * it out again for every block.
 */
export const landingArrival: ArrivalPasses = {
  read(block) {
    const scramble = prepareScramble(block)
    const count = prepareCountUp(block)
    return (delay) => {
      scramble?.(delay)
      count?.(delay)
    }
  },
}
