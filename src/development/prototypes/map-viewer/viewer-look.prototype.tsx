import type { PrototypeDefinition } from '@/development/harness/entry'
import { VariantA, VariantA2, VariantA3, VariantB, VariantC, VariantEmbed, VariantIframe } from './viewer-look.variants'

/**
 * Public map viewer, phase 1, task 8: the looks of the viewer for the owner to choose from, on the published TEST map
 * (`73dyMJXG1FLg`), served data only. The page-layout choices the design leaves open: details beside the map or below
 * it, and where the control row sits.
 *
 * - `a3`      the owner's round 2 (7 Dec): the map fills the page, edge to edge and the window's height; the title
 *             card (title, one-line description, „More" → „About this map"), the controls, the details, the legend and
 *             the source line float on it, and Romania is fitted into the room they leave. `&card=2|1` picks the
 *             title look (editorial on a scrim, the owner's choice and the default; refined card); `&scrim=soft` the
 *             lighter scrim; `&dark=1` a dark palette for the contrast check; `&longdesc=1` as in a2.
 *             The default.
 * - `a2`      the owner's choice, A, with their round 1 (7 Dec): a one-line phone head with an options drawer, the
 *             description as Markdown clamped to three lines, details as a card over the map; `&longdesc=1` swaps in
 *             a long sample description.
 * - `a`       control row in the head (as on `/map`), details beside the map from 1024 px
 * - `b`       control row in the head, details below the map, full width, from 1024 px
 * - `c`       a compact control row floating on the map's top-left corner, details beside the map
 * - `embed`   embed size: 480 high, title, no description, compact controls, a click gives a link to the full page
 * - `iframe`  the embed framed at 100 % × 480 and 360 × 480 (frames `?v=embed&bare=1`)
 *
 * Below 1024 px every page variant opens the details in a bottom sheet. The details' breakpoint is the window's, not
 * the pane's: judge each look alone (`?v=a`), or stacked (`&layout=stack`).
 */

export const prototype = {
  title: 'Map viewer — look',
  spec: 'docs/superpowers/specs/2026-12-06-public-map-viewer-design.md',
  variants: {
    a3: {
      title: 'A3 · Full-bleed map, owner round 2',
      component: VariantA3,
      note: 'the map fills the page; title, controls, details and legend float on it; &card=2 editorial (default) | 1 refined; &scrim=soft; &dark=1; &longdesc=1',
    },
    a2: {
      title: 'A2 · A, owner round 1',
      component: VariantA2,
      note: 'phone: title + options drawer; description clamped with Show more; details over the map from 1024 px; &longdesc=1 for a long description',
    },
    a: { title: 'A · Controls above, details beside', component: VariantA, note: 'the /map head; details on the right from 1024 px, a sheet below' },
    b: { title: 'B · Controls above, details below', component: VariantB, note: 'details under the map, full width, from 1024 px; a sheet below' },
    c: { title: 'C · Controls on the map, details beside', component: VariantC, note: 'a compact row on the map’s top-left corner; in the table view it moves to the head' },
    embed: { title: 'Embed · 480', component: VariantEmbed, note: 'title on, description off; a click gives “Open on Transparenta.eu”; &bare=1 covers the window' },
    iframe: { title: 'Embed in iframes', component: VariantIframe, note: '100 % × 480 and 360 × 480, framing ?v=embed&bare=1' },
  },
  compare: ['a3'],
} satisfies PrototypeDefinition
