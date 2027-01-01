# ENT-005: The ranking's words leave out some of its filters

**Status:** open, filed 2026-12-31 17:20 UTC. **Type:** defect. **Priority:** P2: a right figure under a sentence that says something wider.
**Related:** `docs/design/entities/features/public-institutions.md`. Filed by client-entity-groups. New words need the owner's yes.

## Problem

Seen on dev, 2026-12-31, `/public-institutions`:

- **A filter without words.** With `expense_types: ["dezvoltare"]` the page says „Cheltuielile instituțiilor publice, în 2025” over
  61,48 mld. lei, which is the development section alone. No chip names it, and nothing on the page takes it out. The same holds for
  `report_ids`, `program_codes`, `regions`, `search`, `item_min_amount`, `item_max_amount` and `exclude_transfers`
  (`chipsOf` in `public-institutions-text.ts`).
- **A detailed code named as its chapter.** `economic_prefixes: ["10.01"]` (salaries in money) reads „pentru cheltuieli de personal”:
  `getEconomicChapterName` keeps the first two digits.
- **A filter that cannot match.** From spending on staff, pressing „Venituri” keeps the economic code. The page says „Veniturile
  instituțiilor publice pentru cheltuieli de personal” and „Nicio instituție în această selecție.”: income has no economic code.

## Fix

A chip for every filter that is sent, with its ✕; the name at the code's own depth, or the code when there is no name; and the filters
of the expense side leave when the side changes.

Closure: a unit test goes through every key of the filter and finds it in the headline or in a chip.
