# Elections place page, step 3 of the result pages

**Goal:** on `/alegeri/loc/<SIRUTA>` a phone can compare the shares, and no party's name is cut; the code that nothing
uses any more goes.

**Spec:** `docs/superpowers/specs/2026-12-22-elections-result-pages-design.md` (my call 4, step 3 of „Building it").
Owner, 22 December 2026: „Do step 3 now"; one review; dev and production on the owner's word.

## What was wrong, measured on dev at 360 px (Cluj-Napoca)

- The bar shared its row with a 14rem name column: 49 bars had a track of 2 px, 54 a track of 90 px.
- 19 names were cut, printed as the source's full label in capitals („ALIANȚA DREAPTA UNITĂ USR - PMP - FORȚA …").

## What changes

1. **`ShareBars`** (`front-door/components/front-door-parts.tsx`): below `sm` the name and the share stand on one line and
   the bar takes the whole width under them; from `sm` the three columns stay. A name wraps, never truncates. The hub's
   bars use the same part, so its phone view changes in the same way.
2. **Names and colours as on the contest page** (`place/lib/place.ts`): `lineFor` and `listName` from
   `results/lib/contenders.ts` in place of the page's own rule. UDMR's lists read „UDMR" in its colour, not grey.
3. **Comparisons keep their rule:** a party is compared only with its own row, never with a list on its line, either way.
4. **Removed, used by nothing but their tests:** `mayoraltyEditions`, `chamberPlacesOf` with its schema and query key,
   `readElectionEventsForSsr`. Their tests now hold the code the app runs (`MAYORALTY_DAYS`, `scopeCountiesOf`,
   `readElectionContestForSsr`). `useElectionEvents` stays: a prototype reads it.

## Checks

Unit tests of the place page, the hub, the reads and the analysis; an integration test that measures the bar at 360 px;
the rows of three places compared before and after on real data (same rows, votes, shares and comparisons); one Opus
high review; then the usual gates.
