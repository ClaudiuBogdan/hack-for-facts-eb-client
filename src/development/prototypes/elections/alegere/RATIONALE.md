# The election page and the contest page, rethought (22 December 2026)

Owner, on `/alegeri/ro:presidential:1996`: „This page design doesn't make any sense at all. We need to prototype a much
better design, more visual and intuitive." Audit on prod the same day: neither page has a chart or a map in any kind of
election, and the first result stands 1,045–1,310 px down on a desktop, below the record's type, year and key.

**One data layer** (`data.ts`): a `View` is one answer (a round, a chamber, the mayoralties, a question). Existing hooks,
plus one aliased read of the presidents' last rounds. Nothing the API does not serve: no turnout rate, no „winner" or
„elected", no zero for a missing figure, today's notes kept behind the same marker, „still reading" apart from „not in the data".

- **A, `alegere?v=rezultat`**: the answer in words and in a picture, the other years as a strip, the ranking, the
  counties, the turnout, the record's details closed at the end.
- **B, `alegere?v=harta`**: one board, a switch over a map beside a ranking, then every edition as a row.
- **`cursa?v=cursa`**: the contest page in the same marks, with the localities, the same office here before, and what
  else was voted that day.

**What decides between A and B.** B answers in one screen and keeps its shape without counties (a hundred votes or the
seats take the map's place: presidents 1990–1996, 2004 and 2009, parliaments 1990–2008 and 2016). It shows one round or
one chamber at a time. A shows both rounds or chambers together, how the finalists moved between them and the turnout
over the years, and holds B's board as its counties band; it is longer.

**Kept, not drawn here.** The full list of contests with its filters and gated pages (linked); a contest's figures at
another place (`?loc=`, „Alege zona"), which the place page's links and the localities of a presidential or European
vote depend on.

**Open at promotion.** The 2024 mayoralties here are counted from the votes (3,186), the front door shows the published
total (3,184). A national contest (a president, a European election, one referendum question) has the same content as
its election page, so one of the two addresses should lead to the other. The 2014 and 2025 alliances have no colour of
their own yet and read grey.
