# Supplier page prototype: rationale

Prototype of `/procurement/suppliers/:cui` in the language of the company profile and the national budget pages.

- URL: `/development/procurement/supplier-profile` (opens the proposal, `?v=principal`)
- Alternatives: `?v=cap-grafic`, `?v=clienti-oglinda`; side by side: `?v=principal,cap-grafic&layout=stack`
- Address keys: `cui`, `year` (as the live page), `timp=luni`, `ce`, `mari`
- Built 1 December 2026 against the dev API (SEAP cutoff: October 2026)
- Nothing on the page is mocked: every figure is read from the dev API (owner's decision, 1 December). Ideas that need data the API does not serve are under "Future".

## The page, in order

| # | Part | Question it answers |
|---|---|---|
| – | Head | Who is this firm, and what did it sell to the state in the period? The figures in its sentences are links into the analysis. |
| – | Pinned bar | Where am I on the page? (icons, no numbers) |
| – | Figures | The four numbers of the period |
| 1 | Vânzările către stat, an de an | Is it selling more or less, and when in the year? |
| 2 | Cine cumpără de la firmă | Does it depend on a few institutions? Do they depend on it? Who keeps coming back? |
| 3 | Cum ajunge la contracte | Direct purchases or tenders? Which procedures? How large is each purchase? |
| 4 | Ce vinde | What does the state buy from it? |
| 5 | Unde sunt clienții | Local or national? |
| 6 | Cu cine câștigă | Who are its partners in joint awards? (only when it has any) |
| 7 | Cele mai mari | Which records should I open first? |
| 8 | Firma | How large is the firm, and where do the data come from? |

Bands are unnumbered and each opens with at most one computed sentence. Every caveat sits behind one ⓘ marker beside the band's title. A band whose question the analytics page can answer ends with „Vezi în analiză". The source is said once, at the foot.

## Charts, and why each fits

| Chart | Where | Why this form |
|---|---|---|
| Two-panel years chart: direct purchases in lei (bars), contract awards as a count (narrower bars below) | Band 1, „Pe ani" | Two units, so two panels, each with one scale, as the company profile's chart. A bar is a button that makes its year the page's. A year whose awards are not published is hatched, never drawn as zero. |
| Year × month grid, shaded by direct-purchase money | Band 1, „Pe luni" | Shows seasonality (the December peak) that a yearly bar hides. Months after SEAP's cutoff are left open, not drawn as a drop. It is a real table, so it needs no fallback. |
| Share strip: largest five institutions, then the rest | Band 2 | One glance says whether one buyer dominates (87% for the small test firm) or none does (Vodafone: 93% „restul"). |
| Institutions per year (bars) | Band 2 | Whether the firm's customer base grows. A series the API already serves. |
| Institutions × years matrix | Band 2 | Kept from the live page: who keeps coming back. |
| Direct purchases by value band (rows with fill, number or lei) | Band 3 | Where the firm's sales sit, from routine small purchases to large ones. Round bands, not legal thresholds. |
| Awards by procedure (rows with fill) | Band 3 | The live page says this is not served. It is: see "Live data" below. |
| Category strip + rows | Band 4 | Strip for the split, rows for the figures. |
| County map + ranked list | Band 5 | The hubs' map (`HubCountyBand`), for firms with buyers in 12 counties or more; below that, the list alone. |

Every chart has one y-axis, colours by population (direct purchases navy, contract awards the neutral `chart-2`), a tooltip or readout, and a table or list for assistive technology.

## Live data

Everything is live. Through the supplier page's own hooks: profile, largest direct purchases, contract awards, award totals. The period choice, the D6 handling and the awards' states are therefore the live page's.

Two reads added by the prototype (`supplier-profile.data.ts`):

1. `ProtoSupplierTimeline`, one request: direct purchases per month since 2019, distinct institutions per year, and the period's awards by procedure type.
2. `ProtoSupplierValueBands`: six `procurementStats` reads with `valueMin`/`valueMax`. Read late (when the block nears the screen and the other reads are done), in three requests one after the other (the two smallest bands alone). Only for firms with 10 valued purchases or more.

A page view makes up to four more named requests than the live page (11 to 12 there; up to 16 here, three of them the value bands).

## Links into analytics

Every list of the firm's records is now `/procurement/analytics` filtered by the firm; the page no longer links to `/procurement/contract-awards/winners/:cui`. Each address is built as the analytics page's own `Query` and written by `urlSearchOf` (`supplier-profile.links.ts`). A link is offered only when `takesFilter` accepts every filter and the address reads back as the same question; otherwise the words stand unlinked. Each link has a `title` and a screen-reader hint saying where it leads.

| Where the link sits | The analytics question (address keys) |
|---|---|
| Head sentence: the money sold | The firm's direct purchases of the period, as records (`furnizor`, `perioada`, `dupa=inregistrari`) |
| Head sentence: the number of institutions | The firm's direct purchases by institution (`furnizor`, `perioada`) |
| Head sentence: the number of contracts | The firm's contract awards of the period (`tip=contracte`, `furnizor`, `perioada`, `dupa=inregistrari`) |
| Head sentence: what it mostly sells | Who else sells it: the category's CPV code by firm (`cpv`, `perioada`, `dupa=firma`). Only for a category that is one CPV code; else the words jump to „Ce vinde". |
| Head sentence: the largest direct client | What that institution bought from the firm (`cumparator`, `furnizor`, `perioada`, `dupa=inregistrari`) |
| Head, ways out: „Toate achizițiile directe", „Toate contractele", „Acordurile-cadru" | The firm's records of every year, per population (`tip=directe` / `contracte` / `acorduri`, `furnizor`, `perioada=2019-01..`, `dupa=inregistrari`) |
| Figures band: direct sales, contracts, institutions | The same three questions as the head's sentence |
| „Vânzările către stat": „Vezi în analiză" | The firm's direct purchases since 2019 by year, or by month in the months view; with a year chosen, that year by month (`dupa=an` / `dupa=luna`) |
| Months grid: each year's label | That year's direct purchases by month (`perioada=<year>`, the year in progress through SEAP's cutoff) |
| „Cine cumpără": under each institution | What it bought from the firm: direct purchases or contracts (`cumparator`, `furnizor`, `dupa=inregistrari`). The name still opens the institution's page. |
| „Cine cumpără": „Vezi în analiză" | The firm's buyers ranked (`furnizor`, `dupa=institutie`) |
| „Cum ajunge la contracte": under the two figures | The period's direct purchases; the period's contracts |
| Value bands: each band's label | The firm's direct purchases of that size (`furnizor`, `valoare=<min>..<max>`, `dupa=inregistrari`) |
| „Ce vinde": under a category, „ale firmei" | What the firm sold under that CPV code (`furnizor`, `cpv`, `dupa=inregistrari`) |
| „Ce vinde": under a category, „cine mai vinde" | The firms that sell under that CPV code (`cpv`, `dupa=firma`) |
| „Ce vinde": „Vezi în analiză" | The firm's sales by CPV division (`furnizor`, `dupa=categorie`) |
| „Unde sunt clienții": map counties and county rows | The firm's direct purchases from that county's institutions (kept from the live page) |
| „Cu cine câștigă": a partner named from the register | The partner's contracts of the period (`tip=contracte`, `furnizor=<partner>`); a partner with a supplier page still opens it |
| „Cele mai mari": „Toate achizițiile directe / contractele din perioadă" | The period's records, per population |

Checked on 1 December against the dev API: one link for each distinct address shape (17 opened, one at a time, Vodafone). Every one answered its question and none reported an unreadable filter. Counts matched the page (1,087 direct purchases; 234 under 1,000 lei; 845 in 2024; 897 in 2026 through October). Not exercised, because no test firm renders them: the head's category link (no test firm's main category is a single CPV code; it then jumps to „Ce vinde") and the partner link into the analysis (Vodafone's partners all have supplier pages). In every sample the analytics page's heading named the firm „Firma cu CUI 8971726", not by its name.

What does not line up, or has no link:

- **Contracts count.** The page says 266 contracts for Vodafone's last 12 months; the analysis says 247 contracts and, on its own tab, 19 framework agreements. The page counts both together (247 + 19 = 266). The link's hint says the frameworks are counted apart there. Decide at promotion whether the page should split the two as the analysis does.
- **Categories.** The page's reader categories are sets of CPV prefixes, and the analysis takes one CPV code. Only a category that is exactly one code gets its two links (5 of 22: railways, defence, medicines, design, repairs). For Vodafone that is 2 rows in 8.
- **County of the buyer on contracts**, **procedure**, **value range on contracts**: refused by the API for contracts and frameworks (`REFUSED_FILTERS`, PROC-003), so the contract-grain county rows and the procedure rows have no link.
- **„Unde sunt clienții" has no „Vezi în analiză"**: the analysis has no grouping by the buyer's county in its address.
- **The way-home line's county** (the company profile links it to the county's firms): no link here, since the firm's place is refused on every population (PROC-002).
- **Joint awards**: the analysis takes one firm, so „contracts won together with X" cannot be asked.
- **The year bars stay buttons** (they change the page's year); the year's link into the analysis is the band's „Vezi în analiză" and the months grid's year labels.
- The analysis reads direct purchases through November 2026; the supplier page stops at October. Links that carry a figure pass the page's own months, so they match.

Requests for the analytics page, in the order the owner would feel them: (1) a filter by reader category, or several CPV codes at once; (2) the buyer's county, the procedure and the value range on contracts (PROC-003); (3) the firm's place (PROC-002); (4) a grouping by the buyer's county; (5) two firms at once, for joint awards.

## Server requests

| Need | Today | Ask |
|---|---|---|
| Value bands | Six row-filtered reads; 6 s for a firm with 56,000 purchases on a quiet API, past the API's 15 s limit on a busy one (the block then shows „Încearcă din nou”) | A `valueBand` breakdown dimension: one grouped read. |
| Months | The profile read already fetches them and keeps only the years | Keep the months in `SupplierProfile`; the timeline read then drops two series. |
| Procedure mix | Served by `procurementBreakdown(dimension: procedureType)` on the contract grain; it counts standalone contracts only (Vodafone: 247), without the 19 framework agreements the award list also holds | Either serve the procedure of framework agreements too, or have the award list say the split. |

## Future (needs API/data)

Removed from the page on 1 December (owner: the page shows only what the dev API serves today). Kept here as suggestions.

### Ideas from the 1 December redesign that the API cannot serve yet

- **New and lost institutions per year**: of a year's institutions, how many bought for the first time and how many of last year's did not come back. The page shows how many institutions bought each year (one series read); telling new from returning needs the set of institutions per year, which only a ranking read per year gives (eight slow reads, capped at 100 rows). Server: a supplier-scoped series with a measure such as `newAuthorities` / `returningAuthorities`.
- **The firm's place among the sellers of its main category**: „al 3-lea vânzător de IT prin achiziții directe". Today it needs the full ranking of the category (a national scan per page view, and only 5 of the 22 reader categories are a single CPV code). Server: the rank of one supplier within a breakdown, as one figure. Until then the category row links to „cine mai vinde" in the analysis.
- **Average purchase size against the category's**: the page prints the firm's own average direct purchase; the category's average needs a national stats read per category on every page view. Server: the scope's average beside a breakdown bucket.
- **Value bands** (how many contracts under 100,000 lei, to 1 million, above): built in the prototype with three range reads that pass the deadline for large firms, so not promoted. Server: a `valueBand` breakdown dimension (one grouped read).
- **Procedure mix on the server render**: read in the browser beside the awards, because a firm's contract awards are not server-rendered (PROC-KB0Z). It moves with them.

### Offers per lot („Câte oferte a primit fiecare lot câștigat")

- **What it would show**: in „Cum ajunge la contracte", the lots the firm won in the period by the number of offers each received: one, two, three to four, five or more. Later, per lot: admitted, unaccepted, non-conforming and withdrawn offers.
- **Why it matters**: a firm that mostly wins lots with a single offer is winning without competition. It is the plainest competition signal a supplier page can carry, and the one journalists ask for first.
- **Scrapper**: collect e-licitatie `C_PUBLIC_CANotice/GetContractView` and `getContractLotList` (`numberOfReceivedOffers` and the admitted / unaccepted / non-conforming / withdrawn counts per lot). The P38 register lists both as not named, so they are not collected yet.
- **Server**: no offer field exists. Add the per-lot offer counts to contract-award records, and a supplier-scoped count of lots by number of offers (one grouped read).
- **Client**: the block was built and then removed with its invented data (`OffersMock`, `MOCK_LOT_OFFERS`, `OFFER_STEPS`, the `MockFrame` part). It is rows with a fill, the same as the value bands.

## Promotion to the real page (1 December 2026)

`?v=principal` is now `/procurement/suppliers/$cui`. The prototype files stay as they were (self-contained); the page's code is in `src/features/procurement/components/supplier/` and `src/features/procurement/lib/supplier-links.ts`.

What changed on the way:

- **The live shell stayed**: the route, its loader and server reads, the cache and D6 rules, the registry scope pin, the document title, the fall-back notices and the count-up are the live page's. The page reads nothing in the browser that it read on the server before.
- **No firm switch, no variants**: one design. `cap-grafic` and `clienti-oglinda` stay prototype-only.
- **No „Vânzările acestui furnizor nu sunt afișate" branch**: the API answers a withheld code as an empty firm, on purpose, so the page cannot say which codes are hidden. Such a code gets no analytics link at all (`linkCodeOf`) and its procedures are never asked.
- **Value bands not promoted** (see "Future").
- **Head**: a second sentence says what is distinctive, from figures already read: the main category with its share of the direct money, and the largest direct client with its share. Named only when the API names them; a category under a fifth of the money is not called the main one.
- **The firm's typical year** (new): each month's share of a year's direct-purchase money, averaged over the complete years with money (at least two), so one large year does not speak for the rest. Under the years chart and under the months grid.
- **Institutions per year** (new read, server-rendered): one series, `distinctAuthorities` by year, direct purchases since 2019. It has its own 2.5 s deadline and fails soft: late, failed or malformed, the chart is left out and the profile goes out whole (not partial, cached as any other).
- **Average direct purchase** in „Cum ajunge la contracte".
- **Tooltips** (owner, 1 December: „I prefer tooltip on hover"): every chart mark says its figures in a tooltip on hover, on keyboard focus and on a tap (`profile/mark-tip.tsx`); no fixed readout line. Hit targets are the whole column or cell. The months grid and the years matrix are one tab stop each, with arrow keys between cells. The year bars keep their click (it chooses the year). The county map keeps the hubs' own tooltip.
- **A withheld code is named by nothing** (Codex review, 1 December): the profile read drops the registry's record and name for a code the API echoes as withheld, the page ignores the company page's own read of it, and the head before the profile arrives no longer names the firm from the registry (only the profile says whether the code is withheld).
- **Review fixes**: the procedure mix asks for contract awards alone (`recordKind`); a year enters the typical year only when SEAP's cutoff covers its December; „Toate achizițiile…" only at exactly 100% (a part prints as 99,6%, never 100%); the grids' tab stop is kept by month or institution-year; under `sm` the years chart prints one figure where two would collide; a partial seed is read again on mount.
- **Links**: `supplier-links.ts` is the prototype's builder with two more guards: a code that is not a company's fiscal code (a 13-digit personal code, a masked or foreign key) never reaches an address, for the firm, an institution or a partner.

## Kept from the live page

- The period: last 12 months by default, the year list at the top right, the data's date, the year in progress read to the cutoff.
- D6: reads kept by no cache past the page (`DA_QUERY_CACHE`), awards read in the browser only; the prototype's own reads follow the same rules and are not made for a code the API withholds.
- The head's sentences (now with their figures as links), status chips and CUI button.
- The four figures and their rules (a floor is never printed as a figure).
- What the client rows say, with the institution's side („cel mai mare furnizor direct al ei"); the years matrix, the largest records, the three award totals side by side and never added.
- Unknown is never zero: unread awards, unpublished years, an abstained procedure answer.

## Dropped or changed

- Band numbers and mono-capital captions: icons in the bar, plain-text captions (company profile, 25 November).
- The chart in the head: the years are the first band, full width (the company profile's „fără grafic").
- The prose of „Cum câștigă" (two definitions and „nu este servită încă"): replaced by two figures, the procedure mix and the value bands; the definitions are behind the ⓘ.
- Notes under lists, the „An de an" paragraph and the firm band's lede: moved behind the ⓘ markers.
- Client lists open with five rows instead of eight; „Arată mai multe instituții" opens ten.
- Every link to `/procurement/contract-awards/winners/:cui` (the firm's and its partners'): those lists are the analytics page filtered by the firm.
- Client, category and partner rows are no longer one link each: the name keeps its page, and quiet links under the row open the analysis (see "Links into analytics").
- A code the API answers as withheld (D6, or not shown by its names view) gets one line, „Vânzările acestui furnizor nu sunt afișate", and no band („Cod nepublicat" in the firm switch). The live page has no such branch: it draws its bands with their empty states.
- A year before the awards' floor says so in the procedure block too, and an awards read that failed is „necitit", not „nepublicat", in the years chart.

## Not in the prototype

- The company-registry scope pin (`CompanyRegistryScopeProvider`, `useScopedCompanyRecord`). The prototype shows `profile.registry` as read. The promoted page must keep the pin.
- Server rendering of the profile (the prototype reads in the browser), the document title, arrival motion and count-up.
- English strings (prototype strings are Romanian source only).

## Open choices for the owner

1. **Head: compact, or with the years chart beside the name** (`?v=cap-grafic`). Recommendation: compact. It matches the company profile, the chart gets the full width with printed values, and the first band can switch to months.
2. **Largest clients: rows, or the mirror** (`?v=clienti-oglinda`). Recommendation: rows. The mirror is clearer about the two directions, but it only covers the five institutions whose totals are read, and it is weak when a firm has hundreds of small clients (Vodafone: every bar near 1%).
3. **Value bands: keep, and with which steps?** They cost three slow requests for large firms and can time out. Recommendation: keep, and ask the server for the grouped read.
4. **Contracts and framework agreements**: one count (today: 266) or two, as the analysis has them (247 and 19). Recommendation: two, so every figure matches the page its link opens.
5. **Map threshold**: the map shows from 12 counties. Recommendation: keep; under it the map is mostly blank.

## Shared parts that would need a change at promotion

- `HubSectionHead` has no slot for a marker beside the title; the prototype passes the ⓘ inside `title`.
- `ClientRows`, `CategoryRows` and `PartnerRows` make the whole row one link (or none), so a second link cannot sit in them. The prototype draws these three lists with its own rows (`FillRows`). At promotion they need a slot for a link under the row.
- `PartyYearsMatrix` prints its own caption in another style than the hubs; a `plain` option would align it.
- `ProfileYearsChart` would be retired if the compact head is chosen (the buyer page still uses it).

## Test firms

| Button | CUI | State it stresses |
|---|---|---|
| Vodafone | 8971726 | Large, both populations, joint awards, 42 counties |
| Dedeman | 2816464 | 56,000 direct purchases, thousands of institutions, almost no contracts |
| Un client domină | 43009216 | Small: two institutions in the period, one with 87% |
| Doar contracte | 6005180 | No direct purchase in the period, two contracts |
| O singură achiziție | 32922092 | One record in all of SEAP, so one institution |
| Cod nepublicat | 103029862 | The API answers the code as withheld: no figures |

Any other firm: `?cui=<CUI>` (for example `9813902`, two institutions at 61% and 39%, used in the mirror screenshot).

Data note: Vodafone's last 12 months hold 119 direct purchases filed as „Construcția și renovarea clădirilor" worth 82.8 million lei (72% of its direct sales), from commune social-assistance offices at about 1.5 million lei each. The page shows what the API serves; the records look worth a check in the source.
