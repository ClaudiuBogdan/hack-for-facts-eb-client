import { createContext, use } from 'react'

/**
 * Direction A — „Carte". Class strings and the typeface switch, in one place so
 * the cover, the chapters, the figure and the notes cannot drift apart (the
 * `study-theme.ts` pattern). Every string is a literal: Tailwind reads this
 * file as text.
 */

/** Every anchor and id of this direction is prefixed: the harness can draw several directions on one page. */
export const CARTE_ID = 'carte'

/**
 * The page. Up to 64rem of page width it is one column on the reading measure;
 * from there it is the measure plus an outer margin that belongs to the notes
 * (a paragraph's provenance, a figure's caption and sources). Container
 * queries, never viewport breakpoints: the app sidebar opens beside the page.
 */
export const CARTE_LAYOUT = {
  root: 'w-full @container/carte',
  page: 'mx-auto w-full max-w-[44rem] px-5 sm:px-8 @5xl/carte:max-w-[66rem]',
  grid: '@5xl/carte:grid @5xl/carte:grid-cols-[minmax(0,40rem)_minmax(0,1fr)] @5xl/carte:gap-x-12',
  measure: 'max-w-[40rem]',
} as const

/**
 * The stand-in for the serif this direction asks for. Charter ships with macOS
 * and iOS and is the closest system face to the one recommended for production
 * (Source Serif 4, OFL, self-hosted like Inter): low contrast, sturdy serifs,
 * lining figures. Named faces come first on purpose: `ui-serif` does not
 * resolve in every browser.
 */
export const CARTE_SERIF_STACK = "Charter, 'Bitstream Charter', 'Iowan Old Style', 'Sitka Text', Cambria, ui-serif, Georgia, serif"

export type CarteFace = 'serif' | 'inter'

/** The study's own voice (title, standfirst, chapter titles, prose) takes the face the page root sets in `--carte-voice`. */
const VOICE = 'font-[family-name:var(--carte-voice)]'

/**
 * The long-form scale in the two faces that were tested against each other.
 *
 * - `serif`: the study's voice in the serif, 19px/30px on a phone and 20px/33px
 *   from `sm:`, with the app's `0.02em` tracking removed (a text serif is
 *   spaced by its designer). About 66 characters on the 40rem measure.
 * - `inter`: the best Inter can do for the same job (`?font=inter`): the text
 *   end of its optical-size axis pinned for the prose (`opsz 14`: opener
 *   apertures, looser fit than the automatic 18), tracking brought down to
 *   near zero, and the display cut left automatic for the titles.
 */
export const CARTE_TYPE = {
  serif: {
    title: `${VOICE} text-[2.5rem] leading-[1.08] font-normal tracking-[-0.015em] text-balance sm:text-6xl sm:leading-[1.05] @5xl/carte:text-7xl`,
    standfirst: `${VOICE} text-[1.3125rem] leading-8 tracking-normal text-pretty text-muted-foreground sm:text-2xl sm:leading-9`,
    chapterTitle: `${VOICE} text-[2rem] leading-[1.12] font-normal tracking-[-0.01em] text-balance sm:text-5xl sm:leading-[1.08]`,
    dek: `${VOICE} text-xl leading-8 tracking-normal text-pretty text-muted-foreground italic sm:text-[1.375rem]`,
    shellTitle: `${VOICE} text-2xl leading-[1.2] font-normal tracking-normal text-balance`,
    contentsTitle: `${VOICE} text-lg leading-6 tracking-normal text-pretty`,
    prose: `${VOICE} text-[1.1875rem] leading-[1.875rem] tracking-normal text-pretty sm:text-xl sm:leading-[2.0625rem]`,
    claim: 'font-bold tabular-nums lining-nums',
  },
  inter: {
    title: 'text-4xl leading-[1.04] font-semibold tracking-tight text-balance sm:text-6xl @5xl/carte:text-7xl',
    standfirst: 'text-xl leading-8 text-pretty text-muted-foreground sm:text-2xl sm:leading-9',
    chapterTitle: 'text-3xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-5xl',
    dek: 'text-lg leading-8 text-pretty text-muted-foreground sm:text-xl',
    shellTitle: 'text-2xl leading-tight font-semibold tracking-tight text-balance',
    contentsTitle: 'text-base leading-6 font-medium text-pretty',
    prose: "text-lg leading-[1.9375rem] tracking-[0.003em] text-pretty [font-variation-settings:'opsz'_14]",
    claim: 'font-semibold tabular-nums',
  },
} as const

export const CARTE_FOCUS = 'rounded-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-hidden'

/** A link inside a note or a list: underlined, so it never depends on colour. */
export const CARTE_NOTE_LINK = `text-foreground underline decoration-border decoration-1 underline-offset-2 hover:decoration-foreground ${CARTE_FOCUS}`

/** The shadcn popover's entrance, switched off for a reader who asked for less motion. */
export const CARTE_POPOVER_STILL = 'motion-reduce:data-[state=closed]:animate-none motion-reduce:data-[state=open]:animate-none'

export const CarteFaceContext = createContext<CarteFace>('serif')

export function useCarteType() {
  return CARTE_TYPE[use(CarteFaceContext)]
}
