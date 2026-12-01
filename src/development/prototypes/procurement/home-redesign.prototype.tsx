import type { PrototypeDefinition } from '@/development/harness/entry'
import { HomeRedesignPage } from './home-redesign.page'

/**
 * The procurement front door, redesigned: the hubs' frame with a chart in
 * every band, on live reads only. `home-redesign.RATIONALE.md` has the
 * sections, the reads and the open choices.
 */

function Main() {
  return <HomeRedesignPage hero="evidenta" categories="treemap" />
}

function HeroRanking() {
  return <HomeRedesignPage hero="clasament" categories="treemap" />
}

function CategoryBars() {
  return <HomeRedesignPage hero="evidenta" categories="bare" />
}

export const prototype = {
  title: 'Procurement front door, redesigned',
  spec: 'docs/design/procurement/design.md',
  variants: {
    principal: { title: 'Main: what stands out in the hero, a chart in every band', component: Main },
    'hero-clasament': { title: 'Alternative hero: the largest buyers (today’s panel)', component: HeroRanking },
    'categorii-bare': { title: 'Alternative categories: rows with bars instead of the treemap', component: CategoryBars },
  },
  compare: ['principal'],
} satisfies PrototypeDefinition
