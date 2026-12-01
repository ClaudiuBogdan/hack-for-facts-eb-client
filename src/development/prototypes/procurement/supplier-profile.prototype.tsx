import type { PrototypeDefinition } from '@/development/harness/entry'
import { SupplierProfileClientsMirror, SupplierProfileHeadChart, SupplierProfilePrincipal } from './supplier-profile.page'

/**
 * The firm's procurement page (`/procurement/suppliers/$cui`) redesigned in
 * the company profile's and the national budget page's language, on the dev
 * API's real firms (`?cui=`, `?year=`). One complete page, and one
 * alternative for each of the two open choices: the head, and how the largest
 * clients are shown. Rationale: `supplier-profile.RATIONALE.md`.
 */
export const prototype = {
  title: 'Furnizor: pagina de achiziții a unei firme',
  spec: 'docs/design/procurement/design.md',
  variants: {
    principal: { title: 'Propunerea: cap compact, bară cu pictograme, o bandă pe întrebare', component: SupplierProfilePrincipal },
    'cap-grafic': { title: 'Alternativă pentru cap: graficul anilor lângă nume', component: SupplierProfileHeadChart, note: 'Restul paginii e același; prima bandă arată atunci doar lunile.' },
    'clienti-oglinda': { title: 'Alternativă pentru clienți: oglindă firmă ↔ instituție', component: SupplierProfileClientsMirror, note: 'Restul paginii e același; se schimbă doar lista primilor clienți direcți.' },
  },
  // The page is a whole page: it opens alone, full width. The alternatives are a `?v=` away.
  compare: ['principal'],
} satisfies PrototypeDefinition
