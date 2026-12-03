# Public enterprise pages: the new design and more data (design, 3 Dec 2026)

Pages: `/public-enterprises/$cui` (one enterprise) and `/public-enterprises/authorities/$cui` (an authority's
enterprises). Earlier decisions: `docs/design/public-companies/design.md` §12.7 (enterprise page) and §12.9
(authority page). Everything there stays unless this note changes it.

## Intent

The owner, 3 Dec: "Work on these pages, add more useful data, polish the design following the new design style."
Asked who reads them: "It can go from high level to details. It will be seen mainly by journalists and people that
need insights."

So each page opens on the big picture (who this is, how it is doing, how much public money touches it) and goes
down to the detail (year by year, board answers, each source's word). A journalist should be able to read the
first screen and know whether there is a story, then find the evidence below.

## Goals

1. Both pages take the company page's current design (`src/features/private-companies/components/profile/`,
   also used by the NGO page since c4c35aa1e). That means the head, the pinned icon bar
   (`company-section-bar.tsx`), the figures, sentence-case labels and plain `text-xs` notes.
2. The enterprise page shows more of what the API serves for its CUI:
   - every year of its statements (the company page's years chart, from the read the page already makes);
   - what it receives: SEAP contracts and direct purchases as a supplier, and PNRR commitments, by year, with who
     pays and the newest records (the company page's „Contracte, achiziții și PNRR"). MIPE lists PNRR projects for
     some enterprises (dev API, 3 Dec: CUI 11054529 has 9, 16054368 has 39, Hidroelectrica 13267213 has none);
     the band shows what the company read serves;
   - SEAP as a buyer: what it buys, as today.
3. The authority page gets the same head and bar, and its table and bands get the new look.
4. High level to details on both pages, in that order down the page.

## Non-goals

- No new API, no server change, no new aggregate. A source the API doesn't serve by CUI gets no section
  (`no-mock-ui-before-go-live`).
- No duplicate of the company page. Activities, court cases and the registry stay on `/companies/$cui`; the
  enterprise page links to them.
- No written findings by the page ("losses three years running"): option C, left for later.
- The hub `/public-enterprises` is not redesigned here.

## Anti-goals (failure even if it works)

- A figure summed across enterprises, or any money the API doesn't serve shown as if it did (§12.4 rules:
  never sum money across enterprises; „<1 %", never „0 %"; a lane down is „not read", never „none").
- The company page or the NGO page changing in look or behaviour.
- A slower first load or a hydration mismatch. New reads must not hold the server render.
- A 13-digit personal code printed or linked (public repo and owner privacy rule).

## Approaches considered

- **A (picked by the owner, 3 Dec): restyle both pages and add depth, keeping their own story.** They keep
  control, AMEPIP and the authority's other enterprises, which only these pages have, and add the years, PNRR
  and SEAP-as-supplier.
- B: make the enterprise page the company page plus one public-ownership band. It's less code, but two
  addresses would show nearly the same page, and what is specific to a public enterprise would shrink to one
  band.
- C: written findings. These are the insights a journalist wants, but they are conclusions the page computes,
  each labelled „calculat de Transparenta.eu", against `let-the-data-speak`. Later, once A is in place.

## The enterprise page

Order from the big picture to the detail:

```
Head     way back · name · one sentence (form, county, owner, staff) with linked words
         status marks per source · CUI · Pagina firmei
Bar      Afacerea · Bani publici · Conducere · Control · Surse     (icons, pinned, as on the company page)
Figures  turnover · net result · staff (the company page's, admitted values only) · one money figure
Afacerea     every year since the first statement: the company page's years chart, full width
Bani publici PNRR received · sells to institutions (SEAP) · buys (direct purchases, 12 months)
Conducere    AMEPIP: the board's answers first, then all values by year one click away
Control      the authority (or authorities) and its other enterprises, with the portfolio link
Surse        a row per source with its date and word on the status
Mai departe  links to the company page's Activități, Litigii and Registru
```

- **As built:** `CompanyMoneyBand` is a section of its own (`#bani-publici`), so what the enterprise buys became its
  own band, „Ce cumpără" (`#achizitii`), after it: six icons, as on the company page. „Mai departe" links to the
  company page's activities and registry only (its court-case band appears only on some company pages).
- **Order (owner, 3 Dec: "Business and money first"):** this replaces §12.7's control → money → AMEPIP → status.
  The head's sentence already says who controls the enterprise, and the control band is the detail behind it.
- **Head:** the company page head's layout and text style. The five-year mini chart leaves the head, because the
  full years chart is the first band. The status chips become status marks: a small coloured shape and plain text
  (`status-mark-not-tinted-badge`). The source line becomes plain `text-xs`, not monospace.
- **Head sentence and links:** the company head's own sentence and links (`CompanyProfileHead`'s builder, as it is),
  then who controls it (the authority linking to its portfolio when `hasPortfolio`, else its budget page, as
  today). No new link targets.
- **Figures:** turnover, net result, staff and the 12-month direct purchases, as today (§12.7). *My call:* the
  money figure stays what it buys; what it receives is the first thing in „Bani publici", one scroll below.
- **Afacerea:** `CompanyYearsBand` (or the chart inside it) from the profile the page already reads, with no new
  read. The figures link to it.
- **Bani publici:** two parts.
  - *What it receives:* the company page's `CompanyMoneyBand` („Contracte, achiziții și PNRR"), imported as it is.
    Its sums by year (SEAP awards and direct purchases as supplier, PNRR commitments) come from the profile the
    page already server-renders. Only its names and newest records come from `useProcurementSupplierSlice` after
    hydration, in the band's own reserved pending block, as on the company page. *My call:* this replaces a
    separate MIPE PNRR read (the NGO page's `fetchNgoPnrrProjects`). It needs no new read or move, and has one PNRR
    source and one number. *My call:* the grain tab (`onGrain`) is local state on this page, not in the address.
    The enterprise route's search, canonical and hreflang stay as they are, and a shared link opens on the default
    grain.
  - *What it buys:* today's direct-purchase categories and suppliers (the procurement buyer read, already
    server-rendered).
  - Whether a part shows is decided from server-rendered data (the profile's flows, the buyer read). No part
    appears or disappears after hydration.
- **Conducere:** today's AMEPIP band in the new look. Same content and rules (§12.6 fraction rule, form trap).
- **Control and Surse:** today's bands in the new look, with the same rules.
- **Bar:** `ProfileSectionBar` takes the sections list. A section the page doesn't show has no icon (today's page
  already drops „Control" with no authority). Same on the authority page.
- **Reuse:** the company page's head builder, years band and money band are imported as they are. A prop is added
  only if one is needed, with the company page unchanged and its tests green. Nothing is copied.

## The authority page

```
Head     way back · county or „Autoritate centrală" · name · the sources sentence · CUI · budget page
         beside it: a bar per source (kept, restyled)
Bar      Întreprinderile · Surse · Ce fac          (icons, pinned)
Figures  the four counts (kept)
Întreprinderile  the table: same columns, order and filter in the address (§12.9), new look
Surse            the disagreements (only when there are some)
Ce fac           activities and seats (from five enterprises on)
```

- **Look:** sentence-case column headers and labels, no numbered „01 /" headings, no monospace eyebrows, plain
  `text-xs` notes, and status marks in the „Lista ANAF" column. Data and behaviour are as in §12.9.
- **CAEN names (owner, 3 Dec, over CQA-08 for this page only):** a group is named where ANAF's CAEN Rev.2 page and
  ONRC's Rev.3 give its division the same title (76 divisions, strict match: cedillas, case and spacing only), says
  „denumiri diferite" where both have it under different titles (10), and keeps the bare code otherwise (45, 77). The
  hub and the company analytics keep bare codes. `lib/caen-group.ts`; the test recomputes the sets from both sources.
  The original intent follows. Today the band says „CAEN fiscal 61". ANAF doesn't publish which revision the code is in. Show
  the division's name where CAEN Rev. 2 (`caen-divisions.ts`) and Rev. 3 (`caen-rev3-divisions.ts`) give the same
  name. Where they differ, show the code with „denumiri diferite", in the wording of `caenText` in
  `company-analytics-text.ts`.
- **Freshness:** the page reads the 7 Oct snapshot and says its date. Refreshing it (the generator: about 15
  minutes of API reads, and it rewrites the hub snapshot, the portfolio, the index and the version too) is a
  **separate step after the redesign** (owner, 3 Dec), approved on its own, with the hub checked too.

## States (both pages)

The pending screen, not-found and per-section failure or lane-down states stay as they are now, in the new look.
A new section with no data from the API doesn't appear. One whose read failed says so in its place, and the rest
of the page stands. The pending screen must match the new layout, so there's no jump when data arrives.

## Constraints

- **SSR and cache:** the loader, the server-rendered reads and the head (title, canonical, hreflang, JSON-LD,
  robots) are unchanged. The new reads (PNRR, supplier view) are optional client reads after hydration. Cache
  headers are unchanged (pages are kept out of shared caches since 6ed384ad7). The route's eager file imports no
  model.
- **Bundle:** the years chart and the money parts load with the lazy route component. There's no own `import()` on
  a path route preload reaches (`deferred-chunk-on-preload-path`). Report the route chunk size before and after.
- **Text:** Lingui `t`/`<Trans>`, Romanian source, ro and en filled (the extract prefills en with Romanian). Only
  this work's ids in `messages.po`. Restore `admin.po`/`pnrr.po`. No new duplicate msgids. No `routeTree.gen.ts`
  noise.
- **Data rules:** §12.4, §12.6, §12.7, §12.9 and the memory notes `public-enterprises-hub`,
  `procurement-national-data-semantics` (contract money provisional, count first), `seap-supplier-slice-window`,
  `owner-privacy-rule-2026-11-30`, `chart-details-tooltip-on-hover`, `profile-page-design-preferences`.
- **Mobile:** `docs/mobile-testing.md`: 390, 360, 320, landscape, 1280; RO/EN; light/dark; no sideways scroll; the
  bar works on a phone as on the company page.

## How the owner sees it before it ships

The style is already approved (the company page), so no separate prototype. The branch runs on a dev server
through Tailscale for the owner to try. Screenshots go before and after at 390 and 1280. Nothing is pushed until
the owner says so.

## Test pages

- **Enterprises:** Hidroelectrica 13267213 (rich, no PNRR); 11054529 and 16054368 (PNRR); plus a small local
  enterprise, an inactive one, and one with a held (`held_profile`) value or no company record. The builder picks
  these three from the snapshot and names them.
- **Authorities:** Consiliul General al Municipiului București 4267117 (22 enterprises, disagreements), a ministry
  (Ministerul Transporturilor 13633330), and an authority with one or two enterprises.

## Gates

- Unit tests for the new sections (shown, hidden with no data, pending, failed), the order, the bar's icons, the
  links (supplier page, portfolio) and the CAEN names. Existing enterprise, authority, company and NGO
  tests stay green.
- `yarn run check`, the CI Build step, and the public-enterprises, companies and NGO integration specs on their
  own ports. A missing mock read is recorded alone. Run the CNP scan.
- Hydration detector on both pages (survivor count vs dev).
- Review: Opus and Codex, at most 2 rounds.

## Left to the builder

The icons, the empty and failed wording (in the pages' existing voice), and the three extra test enterprises.
