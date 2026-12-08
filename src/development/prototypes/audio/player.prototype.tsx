import type { PrototypeDefinition } from '@/development/harness/entry'

import { PlayerIntrare, PlayerIntrareCerc, PlayerIntrareContur, PlayerIntrarePlin } from './player.intrare'
import { PlayerStari } from './player.stari'

/**
 * An audio player for listening to articles and summaries: the entry under the
 * title (direction A), which is one quiet row at rest and turns into the
 * player, at the same height, on the first press. Every live style plays the same
 * real file from the assets bucket (`player.fixtures.tsx`) through one hook
 * (`player.engine.ts`) and one state machine (`player.model.ts`); they differ
 * only in how the button, the timeline, the clock and the speed control are
 * drawn. The states board (`stari`) draws every state without playing.
 *
 * Owner, 8 December 2026: direction A chosen over the summary card (B), the
 * list button (C) and the docked bar (D); within A, the circle (A3) preferred,
 * then polished in its own looks (`circle`, `rail`, `tag`), so A, A1 and A2
 * keep their buttons, timelines and speed controls for comparison.
 */
export const prototype = {
  title: 'Player audio — articole și rezumate',
  variants: {
    cerc: {
      title: 'A3 · Cerc',
      component: PlayerIntrareCerc,
      note: 'ales: buton rotund cu glife desenate și inel de încărcare (excepție de la raza maximă de 8px din DESIGN.md), cronologie care arată unde sare un clic, timp de o parte și de alta, viteza devine bleumarin când nu e normală',
    },
    intrare: {
      title: 'A · Prima variantă',
      component: PlayerIntrare,
      note: 'pătrat bleumarin, cursor vertical, „0:42 / 2:44" după cronologie',
    },
    plin: {
      title: 'A1 · Plin',
      component: PlayerIntrarePlin,
      note: 'buton bleumarin la raza de 8px, cronologie cu buton rotund, viteză în chenar',
    },
    contur: {
      title: 'A2 · Contur',
      component: PlayerIntrareContur,
      note: 'buton conturat care se umple cât vorbește vocea, cronologie fină care se îngroașă sub cursor',
    },
    stari: {
      title: 'Stări · A3',
      component: PlayerStari,
      note: 'A3 în fiecare stare; eroarea reală: ?v=cerc&audio=eroare, apoi Ascultă',
    },
  },
  compare: ['cerc', 'intrare', 'plin', 'contur'],
} satisfies PrototypeDefinition
