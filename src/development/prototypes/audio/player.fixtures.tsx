import type { ReactNode } from 'react'
import { useSearch } from '@tanstack/react-router'

import type { AudioTrack } from './player.engine'

/** Literal marker. `yarn build:validate` fails if this reaches `.output/`. */
export const PROTOTYPE_MARKER = 'TRANSPARENTA_PROTOTYPE_MUST_NOT_SHIP'

/** The public assets bucket the map tiles load from (`src/components/maps/map-overlay-layers.ts`). */
const ASSETS_URL = 'https://s3.devostack.com/transparenta-eu-assets'

const STUDY_TITLE = 'Populația și mobilitatea României'

/**
 * The test narration: a synthetic Romanian voice, 24 kHz mono at a constant
 * 64 kbps. The words do not match the article text around it.
 *
 * Its length is recorded here, with the link, as `AGENTS.md` asks: measured
 * from the hosted file with `ffprobe` on 8 December 2026. The file itself
 * carries no length tag, so the figure is worked out from its size and
 * bitrate — exact for a constant bitrate, and the same 164.688 the browser
 * reports once it loads the file.
 */
export const TEST_TRACK: AudioTrack = {
  src: `${ASSETS_URL}/audio/test/romanian-romanian-female-1-sample4-clear-explainer-s103-v1-p0-24k-64kbps.mp3`,
  title: STUDY_TITLE,
  durationSeconds: 164.688,
}

/** `?audio=eroare` points every player at a file that does not exist, to see the error state for real. */
export function useTestTrack(): AudioTrack {
  const search = useSearch({ strict: false }) as { readonly audio?: unknown }
  const src = search.audio === 'eroare' ? `${ASSETS_URL}/audio/test/nu-exista.mp3` : TEST_TRACK.src
  return { ...TEST_TRACK, src }
}

const ARTICLE = {
  kicker: 'Studiu · Populație',
  title: STUDY_TITLE,
  standfirst: 'Unde locuim, unde muncim și cât de departe ajungem zilnic — citit din recensământ și din registrele publice.',
  meta: 'Actualizat la 2 decembrie 2026',
} as const

/** A study's opening, without figures, so a design is judged at the scale it will live at. */
export function ArticleHead({ children }: { readonly children?: ReactNode }) {
  return (
    <header className="max-w-[40rem]">
      <p className="text-xs font-medium text-muted-foreground">{ARTICLE.kicker}</p>
      <h2 className="mt-2 text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
        {ARTICLE.title}
      </h2>
      <p className="mt-3 text-lg text-pretty text-muted-foreground">{ARTICLE.standfirst}</p>
      <p className="mt-3 text-xs text-muted-foreground">{ARTICLE.meta}</p>
      {children}
    </header>
  )
}
