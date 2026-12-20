import type { PrototypeDefinition } from '@/development/harness/entry'
import { findings } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings'

function ReadingView() {
  return (
    <>
      {Object.entries(findings).map(([id, { component: Figure }]) => (
        <section key={id} id={id} className="scroll-mt-20">
          <Figure />
        </section>
      ))}
    </>
  )
}

export const prototype = {
  title: 'România dincolo de granițele administrative',
  spec: 'editorial/lectura-2026/SELECTIE.md',
  compare: ['all'],
  variants: {
    all: { title: 'Toate figurile', component: ReadingView },
    ...findings,
  },
} satisfies PrototypeDefinition
