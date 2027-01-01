# ENT-006: Transfers left out on the page are still in its Markdown and in its links

**Status:** open, filed 2026-12-31 17:20 UTC. **Type:** defect. **Priority:** P2. **Related:** `use-entity-transfers-view.tsx`, `entity-markdown.ts`,
`entity-cite-url.ts`, `entity-webmcp-tools.ts`. Filed by client-entity-groups.

## Problem

`/entities/<cui>?transferFilter=no-transfers` shows the expenses without titles 51.01 and 51.02. The same address as Markdown
(`.md`), and the page's tool for browser agents, give the whole expenses, and the address they cite has no `transferFilter`: whoever
follows it sees another figure than the page it came from. Seen on dev, 2026-12-31, for Cluj-Napoca, 2025.

The subtraction is done in the page, after the reads. The page's description for search engines already leaves the figure out in this case.

## Fix

One function for the subtraction, used by the page and by the Markdown, and the choice carried by the cited address. The balance stays
whole and is named so, as on the page. Until then the Markdown can say that the choice is not applied (new words: the owner).

Closure: for an address with the choice, page, Markdown, tool and cited address give the same expenses.
