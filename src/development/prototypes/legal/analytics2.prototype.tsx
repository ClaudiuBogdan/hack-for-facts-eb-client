import type { PrototypeDefinition } from '@/development/harness/entry'
import { AnalysisPage2 } from './analytics2.page'

/**
 * The legislation analysis page, redesigned for the owner's review before promotion (spec
 * docs/superpowers/specs/2026-12-08-legislation-analytics-redesign-design.md). Live reads from the dev API, the
 * production page's own address keys.
 */
export const prototype = {
  title: 'Legislație — analiza, reproiectată (prototip, 8 decembrie)',
  spec: 'docs/superpowers/specs/2026-12-08-legislation-analytics-redesign-design.md',
  variants: {
    analiza: {
      title: 'Analiza, în limba paginilor de analiză ale firmelor și achizițiilor',
      component: AnalysisPage2,
      note: 'Owner, 8 December 2026: "think how to make it intuitive to use but useful and powerful". The selection as a short headline, the period as a dropdown, a filter by name, ready questions, one marker for the caveats; the pinned bar with the form (table, in time, crossed); four figures; axis tabs with drill-down (a group opens its kinds, a family its issuers), the acts as a tab; the years under every answer, a click sets the period. Live API.',
    },
  },
} satisfies PrototypeDefinition
