# Elections pages: front door, analytics, details

Owner's brief, 28 November 2026: turn the elections prototypes into real pages on Chronos dev, laid
out like legislation and the national budget; keep every prototype tab; design the main page with
the most relevant sections and links to the analytics and details pages.

Prototype: `/development/elections/pagini`. It reads live from the API the dev server points at,
and has four variants: `principal`, `analize-buget`, `analize-legislatie`, `detalii`.

## Decisions

All of these were taken by the owner in the session on 28 November 2026.

| Question | Decision |
|---|---|
| Routes | `/alegeri` (front door), `/alegeri/analize` (analytics), `/alegeri/loc/<SIRUTA>` (place) |
| Analytics head | **The national budget's**: the question as the headline over the lattice; a controls row (county, copy link, one amber caveats marker); a pinned bar of five views; each view's tabs stacked as sections under a jump row |
| Tabs | **All 25 kept.** A tab without served data shows a dashed panel that names what is missing. A tab that is served but not built yet says „În curând" until its change lands |
| Front door bands | **Six bands, as built**: Parlament, Primării și consilii, Președinte, Harta, Prezența, Toate alegerile. Then the start cards and the sources line |
| Front door map | **One map section, with buttons that switch the dataset**: Romania by county, drawn from the INS hub's locality shapes merged per county. The buttons are Primăriile 2024 (most mayoralties), Președintele turul 2 (who led), Prezența turul 2 (five steps) and Europarlamentare 2024 (leading list). Each costs one request. The map by locality waits on the server memo and lives on the analytics Hartă view |
| County councils | The two allocation phases side by side, never summed |
| Independents in lists across places | Owner, 2 December 2026: public candidates may be named across localities and in server-rendered HTML. Show an independent’s printed ballot name in reader casing. Keep fixtures name-free. |
| Presidential band | Ballot names, as served: an independent by name, a party candidate by the party's short name |
| Comparison | 2020 → 2024 now; earlier elections join when they are published |
| Curse view | **County first** (owner, 28 November 2026): the view opens on a county picker; a chosen county draws its four sections from one read of that county's mayor races. The whole country joins when the server cache lands with the map and the front door. **Years** (owner, 1 December 2026; `docs/superpowers/specs/2026-12-01-elections-curse-years-design.md`): chips in the figures band, newest first: 2024 · 2020 · 2016 · 2012 · 2004 t2 · 2004 t1 (`an`); each reads its year's ballot day. 2016 and 2020 show the dashed „Încă nu e în date" panel and read nothing: the source does not rank those races (server ask S11), and no winner is inferred. 2004 round 2 holds only the places with a runoff, its note says so |
| ADU line | **Only the full alliance** (owner, 28 November 2026): the list „USR - PMP - Forța Dreptei" is ADU; the Dreapta Unită lists with fewer parties stay in „Alte partide", and the notes say so |
| Known defects | **Mark every affected line** „defect cunoscut" (owner, 28 November 2026), and the county tiles |
| Partide lines | (owner, 28 November 2026) The 2020 list „Alianța USR PLUS" goes **on the USR line**; SOS România and POT get **their own lines**; the European 2024 list „Alianța AUR" goes **on the AUR line**. The notes say each grouping. The European column is votes only: its seats are not served |
| Prezență localities | **County first, Chamber** (owner, 29 November 2026): „Localități" and „Tip" read one county at a time from the Chamber's county contests, 2020 and 2024; the European and presidential elections join with the server cache (no county filter on the localities today) |
| Turnout rate | **A rate only where the API serves one** (owner, 29 November 2026, superseding the same day's „no rate for Parliament" and the derived presidential rate): `participation` where served; otherwise who voted and who is on the lists, each numbered to what the source says it takes in: `PROTOCOL_LIST_TOTAL` (the protocol totals several lists), a roll inside Romania beside attendance that takes in abroad (`includesDiaspora` false against true; European 2024), `TURNOUT_INCLUDES_SUPPLEMENTARY_VOTERS`, `POSTAL_VOTED_ENVELOPES`. No register is called wider or narrower in general: the base depends on the year and the office (2004: the presidential roll adds 552,327 special-list entries to the Chamber's 17,897,017). Counties: a rate map for a day with served county rates, the counties' counts as a table for a day without (local councils 2024). Localities: every one kept as a row of counts (Cluj-Napoca, Chamber 2024: 156,743 voted, 281,339 on the lists); the rate steps, the extremes and the rate by type only from served rates |
| Annulled round | **Shown, marked annulled** (owner, 29 November 2026): the presidential first round of 24 November 2024 stays on the turnout timeline, hatched and labelled „tur anulat" |
| Hartă scope | **Chamber, European and local councils 2024** (owner, 29 November 2026): Putere switches between Camera 2024, Europarlamentare 2024 and Consilii locale 2024 (`alegere`), one party at a time (`partid`, default the election's most voted); Schimbare is the Chamber 2020 → 2024. Built so the history work adds older years to the same switch. **Older years** (owner, 30 November 2026; `docs/superpowers/specs/2026-11-30-elections-harta-history-design.md`): Putere switches between every election the API serves by county, 22 in all: Camera 2012/2020/2024, Europarlamentare 2007–2024, Consilii județene 2004/2012/2016/2020/2024 (the county contests, București's General Council), Consilii locale 2024 and the presidential rounds served by county (2000 t2, 2014, 2019, 2024 t1 annulled, 2025). The reader picks **a kind, then a year** (chips; the address keeps `alegere`). A presidential round maps one candidate (`candidat` = national place, never a name), **named as on the front door** (a party's candidate by the party's short name, an independent by the ballot name; the browser's read only), in the national order. Transparenta.eu's calls: the 2020 county lists without a party key join PRO România, AUR and ALDE by name; PUR (6.4% of the 2004 county-council votes) is a line; a county alliance („PSD+ALDE Dolj") stays in „Alte partide", the notes say so |
| Referendumuri | **A sixth view** (owner, 1 December 2026; `docs/superpowers/specs/2026-12-01-elections-referendums-view-design.md`): `tip=referendum`, sections Rezultate (each national question's wording as on the ballot, the API's yes/no shares, who voted and who is on the lists, the day's validity as published: „valid, cu efect obligatoriu", „valid, consultativ", „nevalid: cvorum neatins", a status mark; an invalid day keeps its figures), Hartă (the share of „Da" by county, chips per question, `referendum=<key>`) and Prezență (counts nationally, never a rate: the roll is domestic, the voters include abroad; by county a rate map only where served: 2003, 2007 ×2, 2012, 2018; counts table for 2009, 2019). 1991 is national only; the 2024 and 2026 local referendums are not in the view. No Cifre-cheie band. On a phone the six-view bar breaks „Referen-dumuri" at a soft hyphen |
| Polish of the three views | **Six fixes** (owner, 1 December 2026; `docs/superpowers/specs/2026-12-01-elections-views-polish-design.md`): (1) Curse 2016/2020 say once, in the figures band, that the source does not rank the races yet, with no ticket number; the four panels say only „Încă nu e în date". (2) Hartă Putere's caption names the election shown, and a presidential round's title is „Unde e puternic un candidat". (3) The places count uses the Romanian plural. (4) 2012's „Uniunea Social-Liberală Cluj PSD+PNL" joins the USL line (that exact name, the only county variant). (5) Served names (candidates, lists, places) show in reader casing, with party acronyms in capitals; also on the front door, through the shared `candidateLabel`. (6) Referendumuri has one question picker above Hartă and Prezență |
| Hartă form | **Real shapes** (owner, 29 November 2026): counties drawn from the INS hub's locality outlines joined per county, as on the front-door prototype; a chosen county (`judet`) draws its localities. Shares in the design system's five navy choropleth steps, equal between the lowest and highest place on the map; changes diverging, amber for a loss and navy for a gain, in points. A table of every place beside each map |
| Hartă tabs | **Four drawn** (owner, 29 November 2026): Putere (a party's share of the valid votes by county; Cluj-style locality map at the Chamber 2024 only, the European and local reads have no county filter), Schimbare (Chamber share change 2020 → 2024; a party in one year only is „nou în 2024" / „doar în 2020", never a change from zero), Prezență (turnout change between the 2025 presidential rounds from the served county rates), Diferențe (the API's gap between the two most voted for mayor, 2024, on a county's localities). Primării and Fluxuri wait for the API to name the elected mayor per locality (server ask S5); local 2016 and 2020 are in the data |
| History scope | **Prezență, Partide and Hartă** (owner, 29 November 2026; the API serves 50 elections, 1990–2026): Prezență draws every national ballot day 1990–2025 as counts (no national rate is served for an older day) and adds county maps for the European elections 2007–2019 and the presidential rounds of 2014 and 2019 (served county rates), the presidential rounds of 2000 as county tables; Partide draws the Chamber and the Senate 1992–2024 and the European elections 2007–2024 in its time series and shares; Hartă's election switch adds the Chamber 2012 (the only older year with county contests) and the European elections 2007–2019. Mandate and Curse stay on 2024: the older local elections have no national or county results by party. Deployed together with Hartă |
| Older lists | **As on the ballot** (owner, 29 November 2026): before 2020 the Chamber's and the Senate's lists carry no party key, so Transparenta.eu links them by their ballot name. A list with a party's own name joins that party's line („Partidul Social Democrat" 2016 → PSD); alliances (CDR, USD, Polul PDSR, Alianța pentru România, PSD+PUR, DA PNL-PD, PSD+PC, USL, ARD, PSD-UNPR-PC) and renamed parties (FDSN, FSN, PDSR, PD, PNG-CD, PLD, PP-DD) are lines of their own, their members said in a note. A list under 3% in every election stays in „Alte partide". The 2019 European „Alianța 2020 USR PLUS" goes on USR, as the Chamber's 2020 „Alianța USR PLUS" does |
| Party families | **Striped joins** (owner, 30 November 2026): on Partide's time charts each list keeps its own line, and a striped join in the two forms' colours ties a political family's form at one election to its form at the next (renamed, or in an alliance). An alliance carries every member family: DA continues PNL and PD, USL continues PSD and PNL, the European 2024 PSD+PNL list both. The families (Transparenta.eu's reading, in `lib/party-families.ts` and the notes): PSD (FDSN, PDSR, Polul PDSR, PSD+PUR, PSD+PC, USL, PSD-UNPR-PC), PNL (CDR 1996, DA, USL), PD (FSN, USD, DA, PDL, ARD, into PNL 2014), CDR (CDR 2000), PLD (into PDL) |
| All elections | **By kind** (owner, 30 November 2026): the front door's „Toate alegerile" band is one row per kind of election (presidential, parliamentary, European, local, referendum) with its count, each year a link to the election's page, oldest first. A kind with two elections in one year shows their dates (the 2025 local by-elections, the 2007 referendums); an annulled election says „anulate" in plain muted text. A layout by decade was the alternative (`principal-decenii` in the prototype) |
| Front door shape | **Shared hub parts** (owner, 30 November 2026, after client-dev-polish's list of the same day): `HubWayHome`, `HomeSectionNav` with an icon per band, `HubFiguresBand plain arrow`, `HubSectionHead` without a number, `HubInfoNote` from `hub-info-note.tsx`, `RuledFrame` for the gutters; the headline at legislation's fixed size (two lines from 320 px). The turnout band reads the Prezență view's days (1990–2025, a column per day as tall as the count, coloured by kind); „Ultimele alegeri" shows the rate where served, else how many voted, else a dash. Every onward link opens a real `/alegeri/analize` view and section |
| Head search and sources | **As legislation's and the national budget's** (owner, 30 November 2026): the site's search field with an „Alegeri" pill, held to the places (`isUat`, as the landing's „Primării" chip; an optional prop on the shared search, root's OK the same day). A place opens its place page through `/alegeri/loc?cui=<CUI>`, which joins the city hall's CUI to its SIRUTA (`src/assets/data/uat-cui-map.csv`, read there, so no page carries the table) and redirects; a CUI with no place goes to the country's Hartă (until the place page landed, a place opened its county on Hartă). The head says „Surse: Autoritatea Electorală Permanentă, Biroul Electoral Central", each a link; the page's last line adds the elections' span and the last publication date |
| Place page | **Local first, names as on a contest page** (owner, 30 November 2026): `/alegeri/loc/<SIRUTA>` shows one locality's own races, so a candidate reads as on the ballot, independents included, as the contest page does; the names are read in the browser only, never in the server's HTML. Sections: the head (the whole name, county, kind, population; companies' profile head and the entity-header rule, an icon bar) · Primăria (mayor races 2012–2024) · Consiliile 2024 (local and county) · Parlament 2020–2024 · Președinte 2019–2025 · Europarlamentare · Prezența over time; each compared with the county and the country where served. One request of about 15 aliases (about 47 KB) reads a locality's elections (probe, Cluj-Napoca, 30 November 2026); Chamber 2016 and older have no county contests, so no place figures. The prototype (`/development/elections/pagini?v=localitate`, Cluj-Napoca, Sânger, Sector 3) was approved the same day. In single-seat races the API serves a party's candidate as the party, so such a row reads the party's short name; an independent reads as on the ballot. Server ask S10 asks for the candidate's own name. Built 30 November 2026 (`src/features/elections/place/`): the place is its own 2024 mayor contest (the Capital's general mayor's), so an unknown SIRUTA is a 404; three shapes, a locality, a sector (its own races and the Capital's voted there) and the Capital (read at `county:B` outside its own races); the server renders the place and its turnout (name-free), the browser reads the vote rows. Head (client-seo-ssr): indexed, „Name (County) — Alegeri — Transparenta.eu", a description of at most 160 characters, `buildRouteHead` with the request's origin, JSON-LD WebPage + BreadcrumbList; a place the server could not read in time is noindex with no canonical; a 404 has no head |
| Order | Analytics first, with all five views in the bar from the first push, filled view by view (Mandate, Curse, Partide, Prezență, Hartă); then the front door; then the place page |

## Page shapes

- **Front door, `/alegeri`.** Built like the `/legislation` hub and `/national-budget`.
  - **Head:** the way home „Acasă / Alegeri", the headline and lede, the place search (it lands with the
    place page), shortcuts, and a „Ultimele alegeri" card listing the latest ballot days with their turnout,
    each row linked to its election page. The sources line sits at the head's foot.
  - **Body:** the pinned bar, the figures band, the six bands (each with one link onward), then the start cards.
  - **Today's list:** the event list now at `/alegeri` becomes the „Toate alegerile" band, by kind (see the
    decision). Its only URL key, `pagina`, is dropped, because the 50 elections fit in five rows.
- **Analytics, `/alegeri/analize`.** The URL keys are `tip` (view), `dupa` (tab) and `judet`. `partid` joins when
  the Partide view gains a party focus; its first release (change 3) draws every party at once and reads no `partid`.
  The five views are real links (the SEO session, 29 November 2026), each noindex. Every key is written on every link (the router merge trap). `dupa` scrolls the page to its
  section; the county is read only by the views that take one (Mandate today).
- **Details pages** (an election, a race, a place). Legislation's slim head without the sibling row: the way
  home, the title, one sentence and the sources line. The bodies don't change in this round.

## Shared parts

Per client-dev-polish, 28 November 2026:

- **Import, don't copy:** `HomeSectionNav numbered={false}`, `HomeBand`, `HubSectionHead` (no `index`),
  `HubFiguresBand` (`plain`, `arrow`) and `HubInfoNote`.
- **Coming polish:** client-dev-polish polishes these on `feat/hub-polish-20261128`. The bar gains icons, the
  current-section underline and the phone follow. Merge dev again before every pre-push note.
- **Prototype only:** the prototype's icon bar is a local copy under `/development`.
- **Patterns:** the way home, the hero, the bar and the figures band follow `person-head.tsx` and
  `landing-polish-20261128/SPEC.md`.

## Data rules the pages keep

- Party lines by actor key. The lists, which carry no actor key, are matched by their normalised ballot label:
  ADU and PSD + PNL as lines of their own, „Alianța USR PLUS" on USR, „Alianța AUR" on AUR. The independents are
  one line, by kind, with the label dropped. Everything else is „Alte partide".
- Across elections a line with no row is missing, never zero: it has no gain or loss to draw (SOS România and POT
  in 2020; PSD, PNL and USR in the European column, where they ran on joint lists).
- Shares are a line's votes over the election's vote rows, which add up to its valid votes (checked 29 November
  2026). The Chamber and the Senate are never summed.
- Missing is never zero: a county without figures is dashed (București in local 2024). National totals say „fără
  București" from `MISSING_SCOPE:county:B`.
- A line with any SUSPECT member carries „defect cunoscut" in its legend.
- Turnout: the served rate only; elsewhere the two counts with what each takes in (see Turnout rate above). The
  client never divides two counts.
  Abroad: votes cast and their share of all votes, never a rate. Diaspora is included where the source includes it.
- Sources: the official results with the publication's `activatedAt`. No source links until the API names the
  publisher (server ask S6).

## Left to the builder

- Each change: tests, one Sol review, the owner's word, a pre-push note to root. The heads go to the SEO session.
  Root is told before the catalogue extract.
- The wide UAT reads are county-first; the national UAT maps wait for the server memo (root's call).
