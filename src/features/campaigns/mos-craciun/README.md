# The Moș Crăciun page (`/mos-craciun`)

A Christmas campaign: the profile of a company that does not exist, told with the promo film's words and numbers.
Each band leads to where the platform has the same about real companies.

- **Everything about the company is invented**, and the page says so beside the name, at its end, in its title and
  on its share picture. It is `noindex` and in no sitemap; its fiscal code fails the official check digit.
- `lib/santa-data.ts` holds the numbers and lines, `lib/elf-crowd.ts` draws the 2,400 elves (one canvas, still at rest).
- Garland, balls, snow and snowfall are in `components/christmas`, used whatever the date. The landing wore them too,
  with a scarf and two elves, from 22 December 2026 until 2 January 2027 (owner, 1 January 2027: taken off).
  Every picture is lazy and shown with its whole group (`lib/christmas-arrival-script.ts`), so the heading stays the
  largest paint; the snow is drawn in a worker where the browser can, after the page is idle, and never under
  reduced motion or data saving.
- The night band's snow is asked for with `data-christmas-snow="night"`: white in either theme.
- Its texts are in the `campaigns` part of the catalogue (`src/lib/catalog-scopes.ts`).

The art is made on branch `feat/christmas-promo`: `scripts/build-christmas-cast.py` (Blender), then
`scripts/encode-santa-page.sh` for `art/`, and `scripts/render-santa-share.mjs` for
`public/assets/images/campaigns/mos-craciun.jpg`.
