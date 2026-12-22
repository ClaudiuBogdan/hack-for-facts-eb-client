# The election page and the contest page: design

Status: approved by the owner on 22 December 2026 (question tool), with the full year strip on local pages.

## Why

Owner, 22 December 2026, on `/alegeri/ro:presidential:1996`: „This page design doesn't make any sense at all. We need to
prototype a much better design, more visual and intuitive. Check if we have other pages in elections with similar design
issues and let's rethink them."

The audit on prod that day found two page types with the problem: the election page (`/alegeri/$electionKey`, 50 pages) and
the contest page (`/alegeri/contest/$contestKey`). Neither has a chart or a map in any kind of election. The first result
stands 1,045–1,310 px down on a desktop and 1,436–1,850 px on a phone, under the record's type, year and key. The page of
the 1996 presidential election opens on the first round and names Ion Iliescu's party, though Emil Constantinescu had the
most votes in the runoff. The hub, the analysis page and the place page are sound; the place page has two small faults.

**Good means:** a reader sees who came first, by how much, and what it looked like on the first screen, for every
election the site holds, on a phone too.

## Decided by the owner (22 December 2026, question tool)

| Question | Answer |
|---|---|
| Who designs | Opus (this session) |
| Election page | **A, results first.** Prototype `/development/elections/alegere?v=rezultat` |
| Contest page | **The new design.** Prototype `/development/elections/cursa?v=cursa` |
| Local pages' year strip | **The full strip anyway**, its cost known (470 KB for the five mayoralty tables) |
| Who builds | Opus, from the prototype; separate Opus high reviewers |
| The contest list and „Alege zona" | **Keep both, tidied up.** The list at the end of the election page, closed until opened; „Alege zona" as a place search on the contest page. No link on the site breaks |

Rejected: B, the map beside the ranking on one board. It is compact and keeps its shape without counties, but shows one round
or one chamber at a time. Its board is A's „Pe județe" section. The prototype and both variants stay.

## The election page

From the top:

1. **Head.** The way home, the election's name, the ballot days, the one notes marker (⚠, today's notes), one computed
   sentence, up to three figures. Beside it, the picture. On a phone the picture comes before the figures.
2. **Year strip.** Every election of the same kind: the year, who came first, their share. Opens on the current one.
3. **The full result.** 4. **Pe județe**, only where counties are served. 5. **Prezența.**
6. **Toate scrutinele**: today's list with its filters and pages, closed until opened.
7. **Despre aceste date**, closed: sources, publication date, the API key. Then the previous and the next election.

| Kind | Picture | Full result |
|---|---|---|
| President | The runoff as two sides of one bar; one round: 100 squares | Round 1 ranked, finalists marked, how each finalist's votes grew; the counties of either round |
| Parliament | The seats, one dot each, Chamber or Senate; without seats, 100 squares | Both chambers side by side; the counties of either |
| European | The seats; without seats, 100 squares | The ranking, the counties |
| Local, general | The mayoralties, one square for ten | „Cum s-a votat la tine" (place search) first, the counties, the councils' votes; the county councils' two allocations apart |
| Local, partial or old | — | The contests as cards, twenty at a time |
| Referendum | Each question with its „Da" and „Nu" | The counties shaded by the share of the leading answer; a local referendum names its place |

A chosen county changes the ranking beside the map and offers its own contests. București offers the general mayor and the
General Council. „Votul din străinătate" opens the diaspora contest where there is one.

## The contest page

Head: the office, the place and the year („Județul Cluj, 2024"), the day, the notes marker, links to the same race's other
days (first round, runoff, repeat, replacement), one sentence, three figures. The picture: 100 squares, or two sides for two
candidates; a county's seats under it, two allocations apart where no final one is served.

Then: every candidate as a bar and the ballots' counts · **Pe localități**, who came first in each, for a county's Chamber,
Senate or council · **Aici, la celelalte alegeri**, the same office here in other years, each on its deciding day · **În
aceeași zi**, what else this place voted · links to the place's page and the election · „Despre aceste date", closed.

**Another place's result** (`?loc=`, today's „Alege zona"): one search field, „Vezi rezultatul în altă localitate sau
județ", with „Străinătate" beside it where served. A chosen place puts its name in the heading, keeps the sentence and the
picture for that place, and offers „Rezultatul întregului scrutin".

## Rules for both

- **Words.** „a primit cele mai multe voturi", never „a câștigat alegerile", „ales" or „președinte". An annulled round says so
  first. „A câștigat" stays for mayoralties, as in Clasament.
- **Figures.** Only what the API serves. No turnout rate where it serves none: the counts, and why behind an ⓘ. Missing is said,
  never drawn as zero. „Se încarcă", „nu s-a încărcat" (with a retry) and „nu e în date" are three different states.
- **Quality.** Today's notes stay behind the one marker. „defect cunoscut" stays beside the row it marks. An incomplete list
  of candidates gets no „first".
- **Colours.** The site's party colours, always beside the name. Two contenders of one colour differ in strength.
- **Names.** Reader casing, short party names. An independent by the ballot name, also in the server's HTML (owner, 2 December
  2026). Fixtures stay name-free.
- **Maps.** Each has its table, closed under it, and a county list for the keyboard and small screens.
- **Both languages**, 360 px and up, no sideways scrolling except inside the year strip.

## Addresses

Nothing that works today stops working.

| Address | On the new page |
|---|---|
| `?data=` | The day of the contest list. The head always leads with the decisive result |
| `?functie=` `?arie=` `?judet=` `?pagina=` | The list, open and filtered. Pages after the first stay for signed-in readers |
| `?total=` `?zona=` | The chamber or office shown first, and the county chosen on the map |
| `#rezultate-nationale` `#scrutine` | The full result; the list, which opens |
| `/alegeri/contest/…?loc=` | The place's result |

Canonical addresses, titles, sitemaps and the no-store headers stay as they are.

## Reading the data

- **On the server**, in today's one-second budget: the election and its decisive result, so the sentence and the picture are
  in the HTML; the contest, its result and its election, as today. A read that is late is read again in the browser.
- **In the browser**, when near: the counties, the turnout, the localities, other years.
- **One new read:** the presidents' decisive rounds for the strip, one request. Everything else exists already.
- **Measured on the prototype** (compressed): president 12 KB, parliament 52 KB, European 38 KB, referendum 10 KB, contest
  11 KB. Local 2024: 482 KB, of which 470 KB are five country-wide mayoralty tables, for the strip.

## My calls, to check

1. **A local page reads its own year first**; the other four years' tables follow once its result stands, so the strip fills
   in without holding up the answer.
2. **Mayoralties are counted from the votes**, as you chose for Clasament on 21 December: 3,186 in 2024, PSD 1,677. The hub and
   Mandate show the published 3,184 and 1,674. The note on the page says why they differ.
3. **A national contest keeps its own page** (one presidential round, one referendum question) and links to the election
   page. The new links on the election page do not lead to it.
4. **The place page gets its two small fixes** in the same work: full-width bars on a phone (32 px today) and party names
   that are not cut („UNIUNEA DEMO…").

## Not in this work

New colours for independents and for alliances that read grey today (2014, 2025) · any server change · the hub and the
analysis page · the member page in Parliament, which still says that election data is not published.

## Building it

Three steps, each released on its own: **1.** the shared marks and the contest page; **2.** the election page; **3.** the place
page's two fixes and the removal of the old parts. Each passes the unit tests, the repo check, the CI build, the image's build
stage, the elections integration specs and a browser check on real data (desktop and phone), then one Opus high review; the
vote rules in step 1 and 2 get two. Each goes to dev and to prod on the owner's word.

New tests hold the twelve prototype cases, thin ones included: 1996 without counties, 1990 with seats only, the annulled round
of 2024, a county council's two allocations, a 2004 runoff, a local referendum, a by-election, and every address above.
