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
export function useTestTrack(title: string = TEST_TRACK.title): AudioTrack {
  const search = useSearch({ strict: false }) as { readonly audio?: unknown }
  const src = search.audio === 'eroare' ? `${ASSETS_URL}/audio/test/nu-exista.mp3` : TEST_TRACK.src
  return { ...TEST_TRACK, src, title }
}

export const ARTICLE = {
  kicker: 'Studiu · Populație',
  title: STUDY_TITLE,
  standfirst: 'Unde locuim, unde muncim și cât de departe ajungem zilnic — citit din recensământ și din registrele publice.',
  meta: 'Actualizat la 2 decembrie 2026',
  paragraphs: [
    'Studiul urmărește oamenii, nu instituțiile: unde se mută, unde rămân și ce drum fac în fiecare dimineață. Fiecare capitol pornește de la o întrebare simplă și se oprește acolo unde datele publice nu mai pot răspunde.',
    'Primul capitol descrie harta de ansamblu, de la marile orașe la comunele care se golesc. Al doilea privește zonele metropolitane, unde granița administrativă a orașului nu mai coincide cu cea a vieții de zi cu zi.',
    'Navetismul este firul care leagă capitolele. Îl citim din două surse care nu spun același lucru: recensământul, care întreabă oamenii, și registrele, care urmăresc contractele de muncă. Unde cele două diferă, arătăm diferența în loc să alegem una dintre ele.',
    'Fiecare cifră din text are o sursă și o dată de publicare, iar metodologia explică cum a fost calculată. Acolo unde o estimare se sprijină pe ipoteze, ipotezele sunt scrise lângă ea.',
    'Versiunea audio citește același text, cu o voce sintetică. Este o cale de a parcurge studiul pe drum sau departe de ecran; textul scris rămâne referința pentru cifre, nume și surse.',
    'Ultimele capitole sunt încă în lucru. Le publicăm pe măsură ce sunt verificate, iar o versiune revizuită a studiului păstrează aceleași adrese pentru fiecare capitol.',
  ],
} as const

export const SUMMARIES = [
  {
    id: 'buget-local',
    title: 'Bugetul local, pe scurt',
    blurb: 'Ce încasează și ce cheltuie o primărie, explicat pas cu pas.',
    published: '28 noiembrie 2026',
  },
  {
    id: 'achizitii-directe',
    title: 'Achizițiile directe',
    blurb: 'Cum funcționează cumpărările fără licitație și unde le găsiți pe platformă.',
    published: '21 noiembrie 2026',
  },
  {
    id: 'contract-public',
    title: 'Cum citiți un contract public',
    blurb: 'Părțile unui contract și ce merită verificat în fiecare.',
    published: '14 noiembrie 2026',
  },
] as const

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
