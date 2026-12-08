import type { PrototypeDefinition } from '@/development/harness/entry'
import { ModelPage } from './navigation.model'

/**
 * How a reader moves between Parliament's sections: three models, each in two looks, on the dev API's data.
 * Rationale and what is and is not drawn: `navigation.RATIONALE.md`.
 *
 *   /development/parliament/navigation?v=a            the main page, front-door look
 *   …&aspect=skin                                     Parliament's own skin
 *   …&ecran=sectiune&sectiune=voturi                  a section page
 *   …&ecran=vot                                       the top of a record page
 */

function ModelA() {
  return <ModelPage model="a" />
}

function ModelB() {
  return <ModelPage model="b" />
}

function ModelC() {
  return <ModelPage model="c" />
}

export const prototype = {
  title: 'Parliament: navigation between sections',
  variants: {
    a: { title: 'A · Front door', note: 'the main page lists the sections; a section has a way-back line', component: ModelA },
    b: { title: 'B · Section bar', note: 'one bar on every Parliament page', component: ModelB },
    c: { title: 'C · Way-back line with a menu', note: 'as A; the section name opens the sections', component: ModelC },
  },
  // One model at a time: side by side, three whole pages would be three narrow columns.
  compare: ['a'],
} satisfies PrototypeDefinition
