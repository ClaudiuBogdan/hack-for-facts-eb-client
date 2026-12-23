# PERF-001: The speeches list waits six seconds for the list of years

**Status:** the page's part is built (22 December 2026), not yet released; the server's part is open. **Owner:** client-parliament (the page), server (the read). **Priority:** P2;
every reader who opens the speeches without a year waits. **Related:** `src/features/parliament/hooks/use-stenograme-model.ts`
(`bootstrap`, `yearReady`), `ParliamentSpeechActivity` in
`src/features/parliament/api/graphql/parliament-speeches-queries.ts`, server `parliamentSpeechActivity`. Found while
checking the ranked text search (7f3611b3b); older than that change.

## What happens

`/parlament/stenograme?view=interventii` shows no row for about 7.5 seconds. Time to the first row on production,
22 December 2026, three visits each:

| Address | First row |
|---|---|
| `?view=interventii` | 7.5–7.7 s |
| `?view=interventii&an=2026` | 1.5 s |
| the sittings (no key) | 1.0–1.2 s |

## Cause

- The list by year needs a year. Without one in the address, the page takes the newest year that has speeches from
  `availableYears`, and the list does not start before that answer (`yearReady`). This keeps January from opening on an
  empty year.
- That answer takes 5.7–6.1 s on dev and on production, and 3.0–3.6 s with a word. The API reads the whole speech
  table twice on every call, once for the days and once for the years (server-parliament, 22 December 2026).
- The sittings make the same read, but do not wait for it.

## What to do

Client (approved by the owner and built, 22 December 2026):

- without a year in the address, the current year's speeches are asked for at once;
- when that year has none, as in January, the page shows the year before, again without asking. Only under words, where
  the ranked search is off, does it ask which year has the newest match;
- the year box lists every year the transcripts cover, without asking: from 1996, for the Senate alone from 2002. Every
  year since then has speeches (checked on dev, 22 December 2026);
- the sittings and the ranked search make this read no more; the calendar still does, when it is opened, and
  lists only the years in which a chosen speaker spoke.

Server (proposed by server-parliament, waits for the owner): count once for all years and keep the answer for an hour.
With a word or a chosen speaker the read stays slow.

Check on production, after each part: the three addresses above, and the speeches in a year with no speech yet (a test
with a fixed date in January).
