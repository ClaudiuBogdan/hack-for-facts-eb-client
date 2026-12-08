import type { PrototypeDefinition } from '@/development/harness/entry'
import { MapsPages } from './pages.shell'

/**
 * The maps pages after the two R13 prototypes (8 Dec 2026): C's hub with item pages as the base, with A's in-use delete
 * dialog, the locked „Privată”, the „nu e număr · arată-mi” link and the phone frame; the lead's settled questions 1–7
 * applied, then one polish pass. `/maps/editor` and `/maps/datasets` are one hub whose path is the tab; the series page is
 * a full-width tool with one sticky bar, „Detalii” in a side sheet and the filled values first. Mock data shaped like the
 * API; 3,186 UATs. `RATIONALE.md` has every choice.
 *
 * The switch at the top moves between the screens and the states (`s=`, `state=`, `telefon=1`); `chrome=0` hides it.
 */
export const prototype = {
  title: 'Maps pages — merged (C base + A pieces), polished',
  variants: {
    merged: {
      title: 'Hub + item pages',
      component: MapsPages,
      note: '&s=maps|series|series-new|series-edit|map|map-missing|series-missing · &state=empty|loading|error|many · &telefon=1 · &details=1 · &leave=1 · &dirty=1 · &invalid=1 · &fail=1 · &chrome=0',
    },
  },
  compare: ['merged'],
} satisfies PrototypeDefinition
