import type { PrototypeDefinition } from '@/development/harness/entry'
import { PagesVariant } from './pages.shell'

/**
 * The four maps pages (`/maps/editor`, `/maps/datasets`, `/maps/datasets/new?draftId=`, `/maps/datasets/$id`) and the
 * map editor's way in and out, as direction A of the R13 audit (§10 A): section switch + breadcrumbs. Mock data
 * shaped like the API; the 3,186 UATs are the real list. `RATIONALE.md` has every choice and the audit ids.
 *
 * Judge it alone and full width: `?v=a`. The bar on top switches screens (`screen=`), states (`stare=`), the phone
 * frame (`telefon=1`) and the dialogs open on load (`deschis=`).
 */

export const prototype = {
  title: 'Maps pages — A: section switch + breadcrumbs',
  variants: {
    a: {
      title: 'A · section switch + breadcrumbs',
      component: PagesVariant,
      note: 'screen=harti|serii|serie-noua|serie|editor|harta-lipsa|serie-lipsa · stare=gol|incarcare|eroare|multe · telefon=1 · deschis=…',
    },
  },
  compare: ['a'],
} satisfies PrototypeDefinition
