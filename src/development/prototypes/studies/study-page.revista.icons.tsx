/**
 * The pixel vignettes of direction D: one small drawing per chapter, and one
 * for the explorer. Original, drawn here from a 16 × 12 grid of characters.
 * They are decoration and `aria-hidden`: none of them encodes a number, and
 * none is drawn with an axis, a scale or a row of marks a reader could count
 * as data.
 *
 * The place colours keep their meaning here too: `#` is only ever a city and
 * `+` only ever the places around one. Everything that is not a place (a
 * person, a bus, a suitcase, a factory) is drawn in ink (`x`) and the neutral
 * (`o`); `p` is the app's accent, for the explorer's pin.
 */
const VIGNETTES = {
  // Chapter 1, where Romania lives: three homes of three sizes.
  homes: [
    '................',
    '................',
    '.....#..........',
    '....###.........',
    '...#####....+...',
    '..#######..+++..',
    '...#####..+++++.',
    '...#.#.#...+++..',
    '...#####...+.+..',
    '...##.##...+++..',
    'xxxxxxxxxxxxxxxx',
    '................',
  ],
  // Chapter 2, the metropolitan country: a city inside its dashed limit, places around it.
  limit: [
    '................',
    '..+.......+.....',
    '....x.xx.xx.x.+.',
    '.+..............',
    '....x.####..x...',
    '......####....+.',
    '.+..x.####..x...',
    '......####......',
    '....x.......x.+.',
    '..+.............',
    '....x.xx.xx.x...',
    '.......+........',
  ],
  // Chapter 3, cities change: from the tower to the houses.
  change: [
    '................',
    '..##............',
    '..##............',
    '.####...........',
    '.#.##...x...+...',
    '.####....x.+++..',
    '.#.##.xxxxx+++++',
    '.####....x.+++++',
    '.#.##...x..+.+.+',
    '.####......+++++',
    'xxxxxxxxxxxxxxxx',
    '................',
  ],
  // Chapter 4, who lives where: a person and the address in their documents.
  person: [
    '................',
    '...xx...........',
    '...xx..xxxxxxxx.',
    '.......x......x.',
    '..xxxx.x.oo.oox.',
    '..xxxx.x.oo...x.',
    '..xxxx.x....oox.',
    '..xxxx.x......x.',
    '..x..x.xxxxxxxx.',
    '..x..x..........',
    'xxxxxxxxxxxxxxxx',
    '................',
  ],
  // Chapter 5, where we work: a factory.
  work: [
    '................',
    '..............xx',
    '............xx..',
    '...........xx...',
    '...x...x...xx...',
    '..xx..xx...xx...',
    '.xxx.xxx...xx...',
    '.xxxxxxxxxxxx...',
    '.xooxooxooxxx...',
    '.xxxxxxxxxxxx...',
    'xxxxxxxxxxxxxxxx',
    '................',
  ],
  // Chapter 6, everyday trips: a bus on its road.
  bus: [
    '................',
    '................',
    '................',
    '.xxxxxxxxxxxxx..',
    '.xooxooxooxoox..',
    '.xooxooxooxoox..',
    '.xxxxxxxxxxxxxx.',
    '.xxxxxxxxxxxxxx.',
    '.xx..xxxxxx..xx.',
    '...xx......xx...',
    'xxxxxxxxxxxxxxxx',
    '.oo..oo..oo..oo.',
  ],
  // Chapter 7, migration: a suitcase on its way.
  suitcase: [
    '................',
    '................',
    '....xxxx........',
    '....x..x........',
    '.xxxxxxxxxx.....',
    '.xxxxxxxxxx..x..',
    '.xoooooooox...x.',
    '.xxxxxxxxxx.xxxx',
    '.xxxxxxxxxx...x.',
    '.xxxxxxxxxx..x..',
    'xxxxxxxxxxxxxxxx',
    '................',
  ],
  // Chapter 8, territorial organisation: parcels side by side.
  parcels: [
    '................',
    '.#####.++++++++.',
    '.#####.++++++++.',
    '.#####.++++++++.',
    '.#####..........',
    '.#####.ooo.####.',
    '.......ooo.####.',
    '.+++++.ooo.####.',
    '.+++++.ooo.####.',
    '.+++++.ooo.####.',
    '.+++++..........',
    '................',
  ],
  // The explorer: a pin over a place.
  pin: [
    '................',
    '......pppp......',
    '.....pppppp.....',
    '.....pp..pp.....',
    '.....pp..pp.....',
    '.....pppppp.....',
    '......pppp......',
    '.......pp.......',
    '..oo...pp...oo..',
    '.oooo......oooo.',
    'xxxxxxxxxxxxxxxx',
    '................',
  ],
} as const satisfies Record<string, readonly string[]>

export type RevistaVignetteName = keyof typeof VIGNETTES

/** The vignette of each chapter, by chapter number. */
export const CHAPTER_VIGNETTES: Readonly<Record<number, RevistaVignetteName>> = {
  1: 'homes',
  2: 'limit',
  3: 'change',
  4: 'person',
  5: 'work',
  6: 'bus',
  7: 'suitcase',
  8: 'parcels',
}

const TONES = ['#', '+', 'o', 'x', 'p'] as const
type Tone = (typeof TONES)[number]

const TONE_FILL: Readonly<Record<Tone, string>> = {
  '#': 'fill-choropleth-5',
  '+': 'fill-choropleth-3',
  o: 'fill-chart-5',
  x: 'fill-foreground',
  p: 'fill-primary',
}

/** The same drawing with its colour taken out, for a chapter that is not written yet. */
const TONE_FILL_QUIET: Readonly<Record<Tone, string>> = {
  '#': 'fill-muted-foreground/55',
  '+': 'fill-muted-foreground/30',
  o: 'fill-muted-foreground/20',
  x: 'fill-muted-foreground/60',
  p: 'fill-muted-foreground/60',
}

/** One path per tone: each run of equal cells in a row is one rectangle. */
function tonePath(rows: readonly string[], tone: Tone): string {
  const parts: string[] = []
  rows.forEach((row, y) => {
    let start = -1
    for (let x = 0; x <= row.length; x += 1) {
      const filled = row[x] === tone
      if (filled && start < 0) start = x
      if (!filled && start >= 0) {
        parts.push(`M${start} ${y}h${x - start}v1h-${x - start}z`)
        start = -1
      }
    }
  })
  return parts.join('')
}

export function RevistaVignette({ name, quiet = false, className = '' }: { readonly name: RevistaVignetteName; readonly quiet?: boolean; readonly className?: string }) {
  const rows = VIGNETTES[name]
  const fills = quiet ? TONE_FILL_QUIET : TONE_FILL
  return (
    <svg viewBox="0 0 16 12" shapeRendering="crispEdges" className={className} aria-hidden="true" focusable="false">
      {TONES.map((tone) => (
        <path key={tone} d={tonePath(rows, tone)} className={fills[tone]} />
      ))}
    </svg>
  )
}
