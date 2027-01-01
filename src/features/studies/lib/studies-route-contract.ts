import { z } from 'zod'
import { lazySchema, type LazyOutput } from '@/lib/route-contract'

/**
 * The studies pages' URL contract (`docs/route-contracts.md`): built the first
 * time a studies route is matched, never at module scope.
 *
 * The explorer keeps the reader's selection in the address, so a link shares it:
 * `?siruta=54975&compara=55268,40198`. Any of these keys makes a view-state
 * variant, which is `noindex,follow` (D1, `docs/seo-agent-readiness.md`); only
 * the bare `/studii/<slug>/exploreaza` is indexed.
 *
 * A SIRUTA code is a number here, not a string: the app's search codec
 * (`src/lib/router-search-codec`) reads `179132` as a number and would write a
 * numeric-looking string back quoted (`?siruta=%22179132%22`). `compara` reads
 * a comma list, a single code or an array, and is written back as the codec's
 * JSON array.
 */
export const EXPLORER_MAX_COMPARED = 4

// An integer or a string of digits, nothing else: the codec reads `?siruta=true` as a boolean, which `z.coerce` would turn into 1.
const sirutaCode = () =>
  z
    .union([
      z.number(),
      z
        .string()
        .regex(/^\d{1,6}$/u)
        .transform(Number),
    ])
    .pipe(z.number().int().min(1).max(999_999))

export const parseStudyExplorerSearch = lazySchema(
  () =>
    z.object({
      siruta: sirutaCode().optional(),
      compara: z
        .preprocess((value) => {
          if (typeof value === 'string') return value.split(',').filter(Boolean)
          if (typeof value === 'number') return [value]
          return value
        }, z.array(sirutaCode()).min(1).max(EXPLORER_MAX_COMPARED))
        .optional(),
    }),
  { dropUnreadableKeys: true },
)

export type StudyExplorerSearch = LazyOutput<typeof parseStudyExplorerSearch>

export const STUDY_EXPLORER_SEARCH_KEYS = ['siruta', 'compara'] as const

/**
 * The keys by which each kind of study page shows a selection of the reader's; the catalogue and the other pages have
 * none. A campaign's `utm_*` or a network's click id is none either: it says how the reader came.
 */
export const STUDY_SEARCH_KEYS: Readonly<Partial<Record<string, readonly string[]>>> = { article: ['capitol'], visuals: ['tema'], explorer: STUDY_EXPLORER_SEARCH_KEYS, play: ['loc'] }

/** One selection per game. Numeric codes use the app search codec's number representation. */
export const parseStudyPlaySearch = lazySchema(
  () =>
    z.object({
      loc: z
        .union([
          sirutaCode(),
          z
            .string()
            .max(64)
            .regex(/^(?:judet-[a-z-]+|zona-[1-9]\d{0,5})$/u),
        ])
        .optional(),
    }),
  { dropUnreadableKeys: true },
)

// A copied link retains its fragment for the reader and names the preview for social clients.
export const parseChapterShare = lazySchema(
  () => z.object({ capitol: z.number().int().positive().optional() }),
  { dropUnreadableKeys: true },
)
export const parseThemeShare = lazySchema(
  () => z.object({ tema: z.string().regex(/^[a-z-]{1,48}$/u).optional() }),
  { dropUnreadableKeys: true },
)
