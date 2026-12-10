import type { PrototypeDefinition } from '@/development/harness/entry'
import { MainHeadPage } from './main-head.page'

/**
 * The Parliament main page with the six lists in its head, figures, the order of the day opened first and the votes
 * as their list draws them (owner, 10 Dec 2026). Rationale: `main-head.RATIONALE.md`.
 *
 *   /development/parliament/main-head?v=a     figures in the head's right column
 *   /development/parliament/main-head?v=b     latest votes in the head, figures in a row under it
 */

function FiguresInTheHead() {
  return <MainHeadPage variant="a" />
}

function VotesInTheHead() {
  return <MainHeadPage variant="b" />
}

export const prototype = {
  title: 'Parliament: main page, lists in the head',
  spec: 'src/development/prototypes/parliament/main-head.RATIONALE.md',
  variants: {
    a: { title: 'Figures in the head', note: 'the latest votes only as the votes band', component: FiguresInTheHead },
    b: { title: 'Votes in the head', note: "today's latest votes panel in the head; figures in a row under it", component: VotesInTheHead },
  },
} satisfies PrototypeDefinition
