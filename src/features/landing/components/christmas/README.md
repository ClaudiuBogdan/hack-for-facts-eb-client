# The Christmas header

The landing's hero, dressed for the season. `lib/christmas-season.ts` says from when until when;
the route's loader asks it, so it comes off by itself on 7 January 2027.
The Moș Crăciun page (`features/campaigns/mos-craciun`) borrows the scenery and the snowfall, whatever the date.

| File | What it is |
|---|---|
| `christmas-scenery.tsx` | Garland, balls, a line of snow, and on a phone a tree with gifts: still pictures behind the content. Lamps and balls move by CSS. |
| `christmas-elves.tsx` | Two elves on the snowy edge of the search field, in parts on one sheet, moved by CSS. |
| `christmas-scarf.tsx` | The scarf over the institutions window: five still pictures in the window's own tilt scene. |
| `christmas-motion.ts` | The falling snow and the moving scarf, from the page's side. A chunk of its own, loaded when the page is idle. |
| `christmas-frames.ts` | The drawing itself (2D canvas and WebGL), in a worker where the browser can (`christmas-motion.worker.ts`). |
| `scarf-motion.json` | How the simulated cloth moves, as six harmonics for each row of either end. |
| `../../lib/christmas-arrival-script.ts` | Shows each group of pictures once all of it has arrived. |
| `art/` | The pictures. Only those of the reader's theme and width are downloaded. |

## Where the art comes from

Branch `feat/christmas-promo`, which also holds the promo film:

- `scripts/build-christmas-decor.py`, `build-christmas-cast.py`: Blender, one PNG per thing (`perch` is the elves).
- `scripts/flatten-christmas-header.mjs`: lays them out and photographs each layer whole.
- `scripts/build-christmas-scarf.py` with `tails` and `motion`: the scarf's ends, and `scarf-motion.json`.

## Rules it keeps

- The headline stays the largest paint: every picture is lazy, none is written into the HTML, and a group is
  drawn before it is shown (`[data-xmas]` in `christmas-scenery.tsx`). Measure it again after changing either.
- Nothing shifts: all of it is laid out in the hero's own box.
- `prefers-reduced-motion` and data saving get the still scene and never load the motion code.
- Nothing is drawn while the hero is off screen.
