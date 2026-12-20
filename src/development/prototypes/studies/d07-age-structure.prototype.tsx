import type { PrototypeDefinition } from '@/development/harness/entry'
import { AgeStructure } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings/d07-age-structure'

export const prototype = {
  title: 'România generațiilor',
  spec: 'editorial/lectura-2026/SELECTIE.md',
  variants: { national: { title: 'Populația pe vârste', component: AgeStructure } },
} satisfies PrototypeDefinition
