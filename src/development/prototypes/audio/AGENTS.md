# Audio player — articles and summaries (prototype)

A player for listening to an article or a summary. At rest it is one quiet row
under the title: a play button labelled „Ascultă articolul", with „3 min. ·
voce sintetică" beneath. The first press turns the same row into the player —
elapsed time, timeline, time left, speed — at the same height. It is a
prototype, served at `/development/audio/player`, and must not ship as is
(`PROTOTYPE_MARKER`).

| File | What it holds |
| --- | --- |
| `player.prototype.tsx` | the harness registration: variants `cerc` (A3, chosen), `intrare` (A), `plin` (A1), `contur` (A2), `stari` (A3's states) |
| `player.model.ts` | the pure state machine and every formatter (clocks, spoken lengths, „3 min."); `player.model.test.ts` pins it down |
| `player.engine.ts` | `useAudioPlayer` and the `AudioTrack` type: the `<audio>` element's half |
| `player.parts.tsx` | presentational pieces, each drawn in several looks |
| `player.intrare.tsx` | the entry row and its looks: `cerc` (A3), `baza` (A, variant `intrare`), `plin` (A1), `contur` (A2) |
| `player.stari.tsx` | A3 in every state, with no audio behind it |
| `player.fixtures.tsx` | the test recording (`TEST_TRACK`) and the article around it |

## Every audio link is recorded with its length

When a recording's link is added to an article or a summary, its length is
added in the same change, in the same record: `durationSeconds` beside `src`.
Wherever the link lives — the content today, an API field later — the length
travels with it.

Measure it from the **hosted** file, not a local export:

```bash
ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 '<the file URL>'
```

Record the figure without trailing zeros (`164.688000` → `164.688`). If a file
is replaced — another voice, revised text — measure again and update the length
in the same change.

Why the length is recorded rather than read from the file:

- **The file carries no length.** The test narration has no Xing/Info header,
  no ID3 `TLEN` frame and no object metadata on the bucket. A length can only be
  worked out from the file's size and bitrate, which means fetching it.
- **A page view downloads no audio.** The element is `preload="none"`; nothing
  is fetched until the first press. Reading the length from the file instead
  (`preload="metadata"`) was tried on 8 December 2026 and reverted: Chrome
  buffered about 70 KB per view to learn it, the server's HTML had no length,
  and „3 min." appeared about 200ms after load. Do not switch back to avoid
  recording a length.
- **The length prints before any audio loads**, the server's HTML included,
  and on browsers that read nothing before a tap.

Once playback starts, the element's own figure replaces the recorded one, so a
wrong length is visible only until the first press — and is still a data bug.
A link recorded without a length (0) prints no length rather than a guess
(`isDurationKnown`); that is a fallback, not an allowed state.

`docs/design/legal/features/explanation-audio-player.md` (26 June 2026)
predates this rule: it allows `durationSeconds: null` and reads the length on
`loadedmetadata`. Follow this rule when that player is built, and update that
spec then.

## Hosting

Recordings sit in the public assets bucket the map tiles load from,
`https://s3.devostack.com/transparenta-eu-assets/audio/…`. The element must
keep `crossOrigin="anonymous"`: the dev server sends
`Cross-Origin-Embedder-Policy: require-corp`, which blocks a no-cors
cross-origin media load, and the bucket answers the CORS request.

## Design

The chosen look is A3 (`ENTRY_LOOKS.cerc`: the `circle` toggle, `rail`
timeline and `tag` speed control). DESIGN.md holds except where noted:

- The round button breaks the 8px radius cap. That exception needs a DESIGN.md
  decision-log entry when the player leaves the prototypes. (The round knob is
  the app's own slider shape, `src/components/ui/slider.tsx`.)
- Navy marks what is happening: the button fills while playback is on,
  buffering included, and the speed tag turns navy at any speed but 1×.
- Motion is limited to indicators: the buffering ring (after 300ms, standing
  still under reduced motion) and the knob growing a step under the pointer.
- The row is the same height in every state but the error, so the article
  below never moves. Nothing shifts as the clocks tick or the speed changes;
  below a 20rem row (a 320px phone) the time left is hidden to keep the
  timeline usable.
- The unplayed part of the rail is below WCAG's 3:1 against the page; the knob
  and the played range carry the slider's state. Under forced colours the
  rail and range switch to system colours.
- A, A1 and A2 stay as they are, for comparison. Polish A3 in its own looks.

## On promotion

Prototype files are `git rm`'d when the player moves into a feature
(`docs/design/prototyping.md`), so carry these with it:

- This length rule, into the feature's design doc.
- The `/// <reference lib="es2021.intl" />` in `player.model.ts`: it widens the
  Intl typings for the whole app, so move it to `tsconfig.app.json`.
- Key the player by `src` where it is mounted: the state is set up once, so a
  player whose link changes in place (client navigation between articles)
  would keep the old status and length.
- The copy is Romanian and not yet in Lingui, so the formatters are pinned to
  `ro` (`usePlayerLocale`). Move the copy to Lingui and unpin them together.

## Checks

```bash
yarn run check
npx vitest run src/development/prototypes/audio
node scripts/audit-page.mjs 'http://localhost:3000/development/audio/player?v=stari' --scope '[data-dev-marker]'
```

`?v=stari` draws every state; hover, drag and focus work there too, but a real
seek and a changed speed (the navy tag) need a live player (`?v=cerc`). For a
real error, open a live player on a missing file (`?v=cerc&audio=eroare`) and
press play.
