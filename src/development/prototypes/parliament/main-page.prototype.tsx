import type { PrototypeDefinition } from '@/development/harness/entry'
import { ChosenModel } from './main-page.model'

/**
 * The Parliament main page in the combination the owner chose on 9 December 2026: front-door look, the section
 * bar on the main page and the lists, a one-line way back on record pages. Rationale: `main-page.RATIONALE.md`.
 *
 *   /development/parliament/main-page?v=sus     the bar first, where it is on the lists
 *   /development/parliament/main-page?v=sub     the bar under the head
 */

function BarAtTheTop() {
  return <ChosenModel bar="top" />
}

function BarUnderTheHead() {
  return <ChosenModel bar="under-head" />
}

export const prototype = {
  title: 'Parliament: main page',
  variants: {
    sus: { title: 'Bar at the top', note: 'the bar is first on every Parliament page', component: BarAtTheTop },
    sub: { title: 'Bar under the head', note: 'as the hubs; on a phone the latest votes move under the bar', component: BarUnderTheHead },
  },
  compare: ['sus'],
} satisfies PrototypeDefinition
