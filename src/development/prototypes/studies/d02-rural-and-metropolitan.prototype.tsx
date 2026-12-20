import type { PrototypeDefinition } from '@/development/harness/entry'
import { Communes } from '@/features/studies/content/populatia-si-mobilitatea-romaniei/findings/d02-rural-and-metropolitan'

export const prototype = {
  title: 'Finding 2 — rural and metropolitan',
  spec: 'hack-for-facts-eb-scrapper/experimental/romania-commuting-study/editorial/DESCOPERIRI.md',
  variants: {
    panorama: { title: 'Comunele și teritoriile metropolitane', component: Communes },
  },
} satisfies PrototypeDefinition
