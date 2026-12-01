# Curse: a year switch — design (short)

Date: 2026-12-01 · Page: `/alegeri/analize?tip=curse` · Status: for the owner's approval

**Intent.** Third piece of „before 2020" (owner, 30 November 2026). Curse (county-first mayor races: gaps,
closest races, candidates, most voted by kind of place) gains the older local elections.

**What the API serves** (probe, 30 November 2026, Cluj's 81 races): the races are ranked (`race` computed) for
2004 round 1 (6 June) and round 2 (20 June, the runoffs only), 2012 and 2024; for 2016 only 3 of 81 and for 2020
none (`INCOMPLETE_BALLOT_ROSTER`; server ask S11). Before 2024 the leaders are lists with no party key: they join
their party's line by ballot name (`lib/lines.ts`), an independent stays „independent".

**Owner's decision (question tool, 1 December 2026).** Chips for every year: 2024 · 2020 · 2016 · 2012 · 2004 t2 ·
2004 t1. 2016 and 2020 open the dashed „Încă nu e în date" panel saying the source does not rank those races yet
(S11); nothing is read for them, no winner is inferred (root, 30 November).

**Design.** The address gains `an` (Curse only): `2024 2020 2016 2012 2004b 2004a`, default 2024. The chips sit in
the Curse figures band, above the sections. The county read takes the year's ballot day
(`fetchCountyMayorRaces(county, occurrence)`, query key by day), the same 100-race pages and wholeness check; Hartă's
Diferențe stays on 2024. The notes follow the year: 2024 keeps its note on the other ballot days; 2004 says round 2
holds only the runoffs; 2016/2020 say the ranking is missing. The sources line names the year shown.

**My calls.** Chip order newest first; the round-2 chip of 2004 before round 1 (newest first); 2004 round 2 counts
only places with a runoff, said in its note.

**Non-goals.** Ranking 2016/2020 from vote rows; the other ballot days of 2004/2012 (repeats); Hartă changes.

**Checks.** Unit (the key, the read's day, the dashed years, the notes); page tests (chips, 2012 draws, 2016 dashed);
integration (2012 recorded, 2016 reads nothing); Sol; owner's word; pre-push note.
