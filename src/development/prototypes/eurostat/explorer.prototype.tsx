import type { PrototypeDefinition } from '@/development/harness/entry'
import { ExplorerPage } from '@/features/eurostat/explorer/comparison/page'
import { ReleaseContext } from '@/features/eurostat/explorer/publication'
import { savedRelease } from './data'

/** The page of `/eurostat` over the saved captures: no publication, so nothing is read from an API. */
function SavedExplorer() {
  return (
    <ReleaseContext value={savedRelease()}>
      <ExplorerPage />
    </ReleaseContext>
  )
}

/** România beside the EU or one member state, one Eurostat indicator at a time: `&indicator=GD&peer=PL&year=2023`. */
export const prototype = {
  title: 'Eurostat — comparație europeană',
  spec: 'docs/design/eurostat/features/explorer.md',
  standalone: true,
  variants: {
    explore: {
      title: 'Explorare',
      component: SavedExplorer,
      note: 'Evoluție, clasament și hartă pentru același indicator.',
    },
  },
} satisfies PrototypeDefinition
