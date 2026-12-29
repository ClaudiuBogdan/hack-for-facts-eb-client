import type { PrototypeDefinition } from '@/development/harness/entry'
import { ExplorerPage } from './comparison/page'

/** România beside the EU or one member state, one Eurostat indicator at a time: `&indicator=GD&peer=PL&year=2023`. */
export const prototype = {
  title: 'Eurostat — comparație europeană',
  spec: 'docs/design/eurostat/features/explorer.md',
  standalone: true,
  variants: {
    explore: {
      title: 'Explorare',
      component: ExplorerPage,
      note: 'Evoluție, clasament și hartă pentru același indicator.',
    },
  },
} satisfies PrototypeDefinition
