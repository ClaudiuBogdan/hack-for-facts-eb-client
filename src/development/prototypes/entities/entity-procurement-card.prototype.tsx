import type { PrototypeDefinition } from '@/development/harness/entry'
import { ProcurementCardFigures, ProcurementCardSuppliers } from './entity-procurement-card.variants'

/**
 * A „Achiziții publice" card on the entity page's main view (owner, 6 Dec 2026): first of the connected cards, before
 * the public enterprises and PNRR, read only when the reader scrolls near it. Live data from the buyer profile the
 * procurement view reads, so opening the view after it costs no new read.
 *
 * Deep links: `?v=figures&cui=4270740&year=2025`.
 */
export const prototype = {
  title: 'Cardul „Achiziții publice” pe pagina entității',
  spec: 'docs/design/entities/features/entity-procurement-card.md',
  variants: {
    figures: { title: 'A · Trei cifre', component: ProcurementCardFigures },
    suppliers: { title: 'B · Cifre și primii furnizori', component: ProcurementCardSuppliers },
  },
  compare: ['figures', 'suppliers'],
} satisfies PrototypeDefinition
