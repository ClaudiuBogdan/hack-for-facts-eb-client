# Public map viewer: one map for the public page, articles and embeds

Status: for the owner's approval (6 Dec 2026); builder check done, its questions answered (§6 item 5, §9, §12). Session client-maps-editor-20261205. Nothing here is built yet.

## 1. Intent

A map made in the maps editor (`/maps/editor`) and published should be easy to read, share and reuse:

- on its public page (`/maps/public/$mapId`), redesigned in the spirit of `/map`: one row of controls, then the map or the table;
- with its groups working everywhere it is shown;
- inside articles on transparenta.eu (a component in the article), and inside articles on other websites (an iframe the author copies, with options);
- later, as the map card on the entity, `/primarie`, group and lesson pages, which today mount the whole editor.

The owner's words (6 Dec): "New viewer from scratch, but reuse code and learning from the old one if you need to. Cleanup and replace the old one with the new when you are done. Make sure the map component is efficient, fast, use astra high to improve if you need to. Design good ui, for both desktop, mobile and embeding." Articles: "Both" (ours and other websites). Embed options: "Author chooses per embed".

## 2. Goals, non-goals, anti-goals

**Goals**
- One read-only viewer component, written new, used by every non-editor place that shows an editor map.
- A public page that reads like `/map` on desktop and on a 360 px phone.
- Groups work: see the checklist in §6.
- An embed page for iframes with author options, and a "Copy embed code" dialog on the public page with a live preview.
- An article component for our MDX pages.
- Fast: measured against today's numbers (§8), reviewed by Codex Astra (high).
- The old viewers are deleted at the end (§10).

**Non-goals**
- No change to the editor (`/maps/editor`) or to how maps are saved or published. There is one exception, decided by the owner on 6 Dec: the group-sum rule in §6 item 5 changes in the shared code, so the editor and the viewer give the same, corrected numbers.
- No new data: the viewer shows what the map's saved state and the existing API give.
- No share pictures for maps in this project (ME-02's picture part); the page gets its own title and description only. A share picture can follow later.

**Anti-goals** (these would make it a failure even if it works)
- An embed that loads the editor's code, or that is slow on a phone on someone else's site.
- A map whose numbers differ from the editor's for the same map state.
- Anything in an iframe on another site that tracks readers (PostHog), sets cookies, or shows our cookie banner.
- Showing a CNP or a private person's data: the viewer shows only what the API returns, masked as the API masks it.
- An embed URL that later breaks: embed links are a permanent public contract.

## 3. Constraints

- TanStack Start with server rendering. Nothing touches `window` during the first render; MapLibre loads only in the browser.
- Texts through Lingui, Romanian and English. The embed's language comes from `lang=` in its URL (Romanian by default), never from cookies.
- `DESIGN.md`: tokens, status marks instead of tinted pills, mobile-first, shadcn components first. Data-trust rules: sources and caveats are shown, and a missing value is never drawn as zero.
- The site shell (`src/components/app/app-shell.tsx`) wraps every route in the sidebar, header, footer, consent card, sign-in provider and analytics. It has no bare mode today. The embed page needs one; that is a shared file, so it goes through root.
- Framing: neither dev nor prod (transparenta.eu, through Cloudflare) sends `X-Frame-Options` or a CSP `frame-ancestors` today (root checked `/` and `/maps/public/<id>` on 6 Dec), so any page of the site can be framed by any site. §9 says which pages may be framed.
- The public repository rule: no 13-digit runs in any file.
- Only public data in embeds: an embed reads by public id, exactly as the public page does.

## 4. Approaches considered

1. **Grow the public page's viewer** (`map-analytics-public-view.tsx`, about 2,000 lines with its helpers; it does not load the editor) into a component with page / embed / card modes.
2. **Extend the entity card** (`MapAnalyticsPublicPreviewCard`, which mounts the 5,500-line editor workspace in "preview" layout). Every embed would carry the editor.
3. **A new viewer from scratch**, reusing the parts of today's code that are right (value and colour-class computation, group values, table rows) and leaving the rest.

**Chosen: 3**, by the owner. The new viewer reuses pure logic where it is correct and tested (`src/lib/map-series/*`, `src/lib/map-bins/*`, the table-row builders) and writes its own layout, controls and map wiring.

## 5. The viewer

**Inputs.** Either a public map id, or a map state plus overrides; the entity cards need the second. The overrides are today's card props: year, report period, report type, normalisation, currency, inflation, map name, zoom and centre, view type, viewport callback, entity click, and `outlineGroupWorkspaceId` (entity-groups' prop).

**Options** (embed URL parameters and component props, all optional; an unknown or bad value is ignored and never an error):
- `view`: `map` or `table`; the default is `map`.
- `table`: whether readers can switch to the table; default on.
- `series`: which series is shown, and whether readers can switch series; default: the map's active series, switching on when there are several.
- `legend`, `title`, `description`: shown or hidden; default all shown.
- start view: the map's saved view, or fitted to a group or a UAT.
- `height`: for embeds; default 480, limits 320–900.
- `lang`: `ro` or `en`.

**Layout** (to be shown as prototypes before approval, see §11):
- A control row as on `/map`: Map | Table switch and the series picker. Analytics appears only on the public page, as a third switch, as today.
- The map with its legend; hover shows the value of a UAT or a group; a click opens details (a side panel on desktop, a bottom sheet on a phone, a link to the full page inside an embed).
- A source line ("Sursa: … · Transparenta.eu") and, in embeds, "Deschide pe Transparenta.eu".
- The table: the same rows as the editor's table (UATs, groups, groups with members), sortable, with search on the page and in larger embeds.

**Map engine.** Two engines exist: `InteractiveMap` (shared, 2,700 lines plus labels; it draws group outlines and grouping boundaries) and the landing engine that `/map` uses (`map-engine.ts`, about 1,500 lines with its style, lean). The first build step compares them on a map with groups:
- what each does for group outlines, group values, the county view, labels and uploaded series;
- chunk weight and time to the first drawn map on a 360 px phone and on desktop.

Whichever wins on those numbers is used. My leaning: the landing engine's lean setup, with the group layers ported, if the comparison confirms it is lighter.

## 6. Groups work: the checklist

Tested on a fixture with two group sets (workspaces), and live on a published TEST map:
1. Group outlines are drawn for the active group set; the other set's outlines are not.
2. A series computed per group colours each group as one area; hover and click show the group's value, its member count and its members.
3. A UAT series in a map with groups: hover on a UAT shows the UAT's value and the group it belongs to.
4. The table's Groups and Groups with UATs views match the editor's rows and sums.
5. Group totals follow one rule, in the shared code that the editor and the viewer both use (`map-analytics-render-units.ts`, `src/lib/map-series/decimal.ts`). The owner chose this on 6 Dec ("Fix it in both"). It covers ME-37 and ME-17:
   - A group adds up the members that have a value and says how many do ("4 din 5 membri au date"). A member with no value shows "fără date", never 0. A member with no shape, such as Bucharest, counts as a member with no value.
   - Per-inhabitant values are recomputed from the group's total and its population, not added up.
   - Percentages and other values that cannot be added show "nu se poate aduna" for the group.
   - The editor shows the same numbers; tests cover both.
6. With every series of the active group set switched off, the viewer shows "no active series" and never another set's series (ME-40).
7. Uploaded series show their notes (text, link, markdown) in details, and the map's warnings are shown (ME-21).

## 7. The public page

- The server renders the title, the description, the control row and the table rows. The page has its own `<title>`, description and canonical (ME-02), and readers and search engines see numbers before the map loads.
- Desktop: the map takes the full width, as on `/map`; details open beside it.
- Phone: one column; the map has the one-finger / two-finger gesture rule from `/map`; details open in a bottom sheet.
- Actions: "Copiază linkul", "Încorporează" (the embed dialog), "Creează o copie editabilă" (signed in).
- The embed dialog: the options in §5 as switches and selects, a live preview at the chosen size, and the iframe code with a copy button.

## 8. Speed

- Baseline before building: today's public page and the entity card. Measure server time, JS weight to the first drawn map, time to the first drawn map, and long tasks, on desktop and on a throttled phone profile.
- Budget for the embed page: no editor code, MapLibre and the GeoJSON loaded once and cached, a server-rendered frame with the table data, no layout shift when the map arrives.
- Astra (high) reviews the measurements and the code at the end of phase 1 and of phase 2; at most two rounds per phase.

## 9. Embed page

- An embed always shows the map's latest published version, as the public page does (owner, 6 Dec). If the map is unpublished or deleted, the embed shows a small "Harta nu mai este publică" card with no error and no redirect.
- Route `/maps/embed/$publicId`: no sidebar, header, footer, consent card, sign-in or PostHog. Sentry only if consent rules allow it inside a third-party frame; otherwise none.
- No `localStorage` writes. Table preferences live only for the page view.
- `noindex`, canonical to the public page, and not in the sitemap.
- Framing:
  - The embed route, and only the embed route, sends `Content-Security-Policy: frame-ancestors *` from its own route headers, so any site may frame it.
  - Every other page should send `frame-ancestors 'self'` (plus `X-Frame-Options: SAMEORIGIN` for old browsers). Today any site can frame any page, which leaves signed-in pages such as the editor and the account open to clickjacking.
  - That second part is a site-wide change in `__root.tsx` headers or at Cloudflare. It is root's decision. The embed route works either way.
- Optional auto-height: the page posts its height to the parent window; the embed code includes a small script that uses it, and works without the script at the chosen height.

## 10. Phases (each approved separately, prototype first)

1. **Viewer core and public page.** The engine comparison and baseline; the viewer with page mode; the new public page replaces the old one; groups checklist; ME-02 (title and description), ME-21, ME-40.
2. **Embed.** The bare shell mode (through root), `/maps/embed/$publicId`, the embed dialog with preview, the headers.
3. **Article component** for our MDX pages (learning modules today), reading by public id with the same options.
4. **Cards.** Entity, `/primarie`, group page, lessons and the dataset preview move from `MapAnalyticsPublicPreviewCard` (editor workspace) to the viewer's card mode. This is coordinated with root and the sessions that own those pages.
5. **Cleanup.** Delete `map-analytics-public-view.tsx` and its helpers, `MapAnalyticsPublicPreviewCard`, and the editor workspace's read-only "preview" and "public" paths that nothing uses any more.

"The old one" here means both today's public viewer and the entity card; both are replaced and deleted.

## 11. How the owner sees it before approval

Prototypes on `/development/…` with served data (a published TEST map on dev, made by the test user once root grants the publish permission), at desktop width, at 360 px and inside an iframe on a plain test page. For a choice of look, two or three side by side.

## 12. Calls made by the lead (the owner may correct them)

- **Look chosen by the owner, 7 Dec (task 8 gate).**
  - The owner chose **A**: the head and the Hartă|Tabel switch sit above the map, as on /map. The owner asked for these changes:
    - On a phone the head takes too much space. The controls collapse into a drawer.
    - The details panel overlays the map on the right and does not push the map aside.
    - The description is markdown and can be long. It shows a few lines with "Arată mai mult / mai puțin".
  - The owner asked to keep improving the prototype's design before the page switches to it.
  - The owner approved server change S1 (§13) the same day.
- **Owner rounds 2 and 3, 7 Dec: look A3, editorial title.**
  - Round 2 (owner): the map fills the page and the UI floats over it. The title and description sit top left, the controls top right, the legend bottom left, and the details under the controls. Romania is fitted into the space the overlays leave free. The description is one line, and "Mai mult" opens a dialog ("Despre această hartă"). On the phone: a title strip with an options sheet, and details in a bottom sheet.
  - Round 3 (owner): the controls have no card around them, and the title block needed more polish. Of the two styles shown, the owner chose **editorial**: no box, a larger title and a one-line description directly on the map over a soft fade. The phone keeps the strip.
  - Source and notes are the last line of the legend card, because the app's fixed Feedback button covers the bottom-right corner.

- **Server-rendered content.** The server renders the page frame: title, description, control row, legend frame and source line. It renders the table's rows only when the reader opens the Table view by URL (`view=table`) and the public read carries bundled values for every series. Otherwise the rows load in the browser. In map view no rows are in the HTML. Reason: the UAT shapes file (400 KB) would otherwise load on the server for every request.
- **Dataset previews stay with the editor.** The dataset editor's preview and the uploaded-dataset dialog show private or unsaved data inside signed-in editor pages. They keep using the editor workspace and are not part of phase 4. Phase 5 deletes the public viewer, `MapAnalyticsPublicPreviewCard` and the workspace's code paths that only those used, not the workspace's preview layout as a whole.
- **Caching of the embed page.** `public, max-age=300, stale-while-revalidate=600`, with the theme fixed to light; a `theme` option can come later. An unpublish takes effect within about 5 minutes. Root decides the headers.
- **Today's features carried over to the page.** Table filter by colour class, the population methodology note (under "Despre această hartă"), the selected UAT kept in the page address, and the Analytics view as today. Embeds have no Analytics.
- **Baseline recorded on 6 Dec** (today's page, TEST map `73dyMJXG1FLg`, dev-chronos, headless, no throttling):
  - Desktop 1280: first map canvas at 3.3 s, 3.6 MB of JS transferred, 800 ms of long tasks.
  - Phone 360: first map canvas at 2.4 s, 3.6 MB of JS, 480 ms of long tasks.
  - With the group set "Zone metropolitane" active, only grouped UATs are coloured, and the map opens zoomed into the centre of the country, with one group in view.
- **After, measured on 7 Dec (Task 10).** Median of 5 warm runs per cell, headless, no throttling. The old page was also re-measured the same day, so compare the same-day columns: the 6 Dec figure was a single cold load, and a cold load on 7 Dec gave 3.5 s.
  - **JS transferred.** Two local Nitro builds with the same env: new (80d67463d) 3432 KB, old (c9f2b8b85) 4177 KB, 18 % less. Old on dev-chronos: 4309 KB.
  - **Long tasks.** Desktop: new 299 ms, old build 347 ms, dev-chronos 406 ms. Phone: new 333 ms, old build 447 ms, dev-chronos 450 ms.
  - **Desktop 1280:**
    - first canvas: new 1.46 s, old build 1.75 s, dev-chronos 2.16 s;
    - data drawn: new 1.96 s, old build 2.46 s, dev-chronos 2.96 s;
    - map finished: new 2.35 s, old build 4.15 s, dev-chronos 4.25 s.
  - **Phone 360:**
    - first canvas: new 1.34 s, old build 1.55 s, dev-chronos 1.92 s;
    - map finished: new 1.94 s, old build 2.76 s, dev-chronos 3.25 s;
    - data drawn: new 1.75 s. The old page opens with no data in view, so it has no data-drawn time.
  - **Caveat.** The new page ran from a local build behind one extra local hop, and dev-chronos runs behind Cloudflare, so the times are indicative. JS and long tasks compare like for like.
  - **Biggest new-page chunks.** maplibre-gl 951 KB (lazy), index 838 KB, the Lingui catalogue 658 KB. Report and raw data: the session's gates/perf-phase1.md.

## 13. Server change (named, needs the owner's approval)

**S1: per-inhabitant group values bundled with saved maps (ME-17 follow-up).**
- **Why.** Since phase 1, the client asks the API for the group values of every enabled per-inhabitant financial series in the active group set, not only for grouped-value series. The server's `deriveSnapshotFinancialGroups` (`src/modules/advanced-map-analytics/shell/rest/snapshot-financial-groups.ts`, called at `routes.ts:344` in the checkout of 10 Nov) still bundles only grouped-value series. For such maps the bundle no longer matches what the client asks for (`matchesFinancialMapGroups`), so the client fetches fresh values. The numbers stay correct, but the server-rendered page has none and the first paint is slower.
- **Change.** `deriveSnapshotFinancialGroups` also builds requests for each enabled per-inhabitant financial series × each group of `state.activeGroupWorkspaceId`. A per-inhabitant financial series is a `line-items-aggregated-yearly` or `commitments-analytics` series whose normalization is `per_capita` or `per_capita_euro`.
  - Request shape: `{ groupWorkspaceId, groupId, sourceSeriesId, memberTerritoryCodes }`.
  - The set must match the client's exactly: the same de-duplication and the same sort order (by `JSON.stringify` of the request).
  - Client function: `buildFinancialMapGroups(series, workspaces, activeGroupWorkspaceId)` in `src/lib/map-series/financial-groups.ts`. Its commit is named here once committed.
- **Who.** Root assigns it once the owner approves the change: either this session in the server repo, under the usual pre-push note, or a server session.
- **Client correctness does not depend on it.**

## 14. Left to the builder

- File layout: a new feature folder, `src/features/map-viewer/`.
- Exact control components: reuse `/map`'s segmented control and picker where they fit.
- Test split: unit tests for the pure parts, component tests for modes and options, one Playwright spec each for the public page and the embed page against recorded API answers.
