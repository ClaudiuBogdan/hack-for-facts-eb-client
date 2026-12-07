import type { PrototypeDefinition } from '@/development/harness/entry'
import { Band, InlineLine, NoteWithButton } from './ranking-empty-detailed.variants'

/**
 * /public-institutions: the ranking is empty because the filters chose a
 * school or a hospital while the page shows principal credit officers only
 * (owner, 7 Dec 2026). Each variant tells why and offers the switch to the
 * detailed reports; clicking it shows example rows.
 */
export const prototype = {
  title: 'Institutions ranking — empty under „Ordonator principal"',
  spec: 'src/features/public-institutions/components/public-institutions-ranking.tsx',
  variants: {
    inline: { title: 'A · Text line + link', component: InlineLine, note: 'the page’s empty line, then why and a text action' },
    note: { title: 'B · Note + button', component: NoteWithButton, note: 'icon, title, one sentence, bordered button' },
    band: { title: 'C · Full-width band', component: Band, note: 'tinted band, button on the right on a wide screen' },
  },
  compare: ['inline', 'note', 'band'],
} satisfies PrototypeDefinition
