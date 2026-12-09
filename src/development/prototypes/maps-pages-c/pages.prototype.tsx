import type { PrototypeDefinition } from '@/development/harness/entry'
import { MapsPagesC } from './pages.shell'

/**
 * Direction C of the R13 audit (§10 C, 8 Dec 2026): one hub page with item pages. `/maps/editor` and `/maps/datasets`
 * render one hub (the path is its tab: Hărți · Serii de date), each tab a compact table with its actions always shown,
 * the data-series tab with its unsaved drafts; the series page is a full-width tool with one sticky bar, „Detalii” in a
 * side sheet and the filled values first. Mock data shaped like the API; 3,186 UATs. `RATIONALE.md` has the choices.
 *
 * The switch at the top moves between the screens and the states (`s=`, `state=`); `chrome=0` hides it.
 * Judge it alone and full width: `?v=c`.
 */
export const prototype = {
  title: 'Maps pages — C · hub + item pages',
  variants: {
    c: {
      title: 'C · one hub, item pages',
      component: MapsPagesC,
      note: '&s=maps|series|series-new|series-edit|map|map-missing|series-missing · &state=empty|loading|error|many · &details=1 · &leave=1 · &dirty=1 · &invalid=1 · &fail=1 · &chrome=0',
    },
  },
  compare: ['c'],
} satisfies PrototypeDefinition
