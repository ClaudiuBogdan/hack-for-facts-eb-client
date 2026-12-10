import type { PrototypeDefinition } from '@/development/harness/entry'
import { StenogramSittingPage } from './stenogram-sitting.page'

/**
 * The stenogram sitting page, redrawn in the front-door look (owner, 10 Dec 2026). Rationale:
 * `stenogram-sitting.RATIONALE.md`. Real reads only; the sitting is `sesiune` (default `cdep:9095`).
 *
 *   /development/parliament/stenogram-sitting?v=a&sesiune=cdep:9095     summary first, „Cine a vorbit" beside the text
 *   /development/parliament/stenogram-sitting?v=b&sesiune=cdep:9095     contents rail beside the text, a sheet on a phone
 */

function SummaryFirst() {
  return <StenogramSittingPage variant="a" />
}

function DocumentWithContents() {
  return <StenogramSittingPage variant="b" />
}

export const prototype = {
  title: 'Parliament: stenogram sitting page',
  spec: 'src/development/prototypes/parliament/stenogram-sitting.RATIONALE.md',
  variants: {
    a: { title: 'Summary first', note: 'the day in the head; who spoke beside the text, sticky from lg; the panel is the filter', component: SummaryFirst },
    b: { title: 'Document with contents', note: 'course, agenda, votes and speakers in a rail; a Cuprins sheet on a phone', component: DocumentWithContents },
  },
} satisfies PrototypeDefinition
