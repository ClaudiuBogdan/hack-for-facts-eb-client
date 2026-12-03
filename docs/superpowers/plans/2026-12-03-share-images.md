# Social Share Images Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every listed page family gets a fast, custom split-v2 share image, rendered off the request thread and showing no more than its page.

**Architecture:**
- Astra's engine is already in this worktree, uncommitted (`src/server/share-images/`, see `/home/sysadmin/projects/agent-sessions/share-images-astra-20261203/reports/PROPOSAL.md`). It provides:
  - a typed template registry;
  - one persistent render worker per pod, with admission (3), single-flight, a 2.5 s deadline and a static fallback;
  - an LRU PNG cache;
  - `iv` versioning;
  - the CH-01 id check and the 11-digit text check.
- This plan:
  - turns the coordinator's design prototypes (`src/server/share-images/templates/`) into production templates;
  - writes one data adapter per family that reuses the page's own read;
  - points each page's head at its image;
  - retires the old per-family handlers.

**Tech Stack:** TanStack Start (Nitro), React element trees, satori + @resvg/resvg-js in `worker_threads`, Vitest, Inter 18pt.

**Spec:** `docs/superpowers/specs/2026-12-03-share-images-design.md`. The owner's decisions are also in `/home/sysadmin/projects/agent-sessions/share-images-astra-20261203/DECISIONS.md`.

## Global Constraints

- **Reviews:** `gpt-6.2-astra` at `model_reasoning_effort=high` (the owner, 3 Dec 2026: "Use astra high for review during this work"). Run it as `~/.local/bin/codex exec --skip-git-repo-check -m gpt-6.2-astra -c model_reasoning_effort=high -s read-only -c web_search='"disabled"' -c tools.web_search=false -o <out> - < <brief>`. The brief forbids database, cluster, kubectl, ssh and network access. Check the rollout for model and effort, a `search_query` count of 0, and its command list.

- **Look:** split v2, Inter 18pt at 400/500/600/700/800 only; the owner chose "A · Inter, as now".
- **Canvas:** 1200×630 PNG, at most 100 KB per image.
- **Headline figure:** at most 600 px wide (square-crop safe).
- **Brand column:** its bottom 92 px empty (X's domain label).
- **Text sizes:** nothing that must be read below 21 px.
- **Data:** an image shows only what its page shows, from the read the page's loader or head already makes. No new API calls.
- **Labels:** the page's own words; every figure has its year or period; provisional values say "provizoriu".
- **Privacy:**
  - ids are checked before any read, cache key or log;
  - any rendered run of 11 or more digits gets the static image;
  - companies only while the profile is open and the company is a legal person;
  - no valid CNP in tests.
- **Rendering:** no render on the request thread, ever.
- **Code:**
  - `yarn run check` clean;
  - no `any`, named exports, RO-RO;
  - kebab-case files;
  - no new runtime dependency without the owner's approval.
- **Language (the owner, 3 Dec 2026):** "default language is romanian, we show english if the url has the english language".
  - An image is Romanian unless its own URL has `lang=en`. Never take it from cookies, the request locale or Accept-Language.
  - Heads add `lang=en` to the image URL only when the page's URL has it.
- **Lingui:** don't run `lingui extract`. Template words stay in each template's `ro`/`en` map, like the existing images.
- **Git:**
  - commit subjects ≤50 characters, conventional;
  - no AI-attribution trailers;
  - merge `origin/dev`, never rebase;
  - root pushes after a pre-push note.
- **Heavy runs:** under `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock`.

## Review Focus

1. A page whose data is partly missing: no filed accounts, a missing year, null totals. Expected: the image drops that figure or chart, never shows "NaN", "0 lei" or an empty axis, and falls back to static when the headline is missing.
2. A loss or negative balance, and a surplus year. Expected: "Pierdere netă" or "excedent", with the sign in words, never "−" on a value whose label already says "loss".
3. A very long name in English or Romanian: 120 characters, all caps, no spaces. Expected: three lines, then an ellipsis; nothing leaves the panel.
4. A cached image for a page whose eligibility changed: a company profile closed after the first render. Expected: the next request rechecks the gate and serves the static image.
5. A crawler asking with `lang=en`, an old `iv` or extra query keys. Expected: English words; the static image for a stale `iv`; unknown keys ignored and not part of the cache key.

---

## Phase 0: the engine (Astra's work, reviewed and committed first)

### Task 0: Engine review gate and first commit

**Files:** Astra's uncommitted engine: `src/server/share-images/{types,identifier,assets,registry,render,worker,pool,service,cache,company-route}.ts`, `existing/*`, `config/share-image-worker-plugin.ts`, `src/lib/share-image-version.ts`, the edited routes and handlers, `vite.config.ts`, `vitest.config.ts`.

**Interfaces:**
- Produces:
  - `ShareTemplate<Params, Data>`, `ShareImageAssets` and `ShareImageLocale` (`types.ts`);
  - `isShareCui(value)` (`identifier.ts`);
  - `templates` and `CardId` (`registry.ts`);
  - `shareImages.serve({ request, template, params, locale, seconds, validateBeforeHit })` and `staticImage(request)` (`service.ts`);
  - `SHARE_IMAGE_VERSIONS` (`src/lib/share-image-version.ts`).

- [ ] **Step 1:** Wait for Astra's `reports/DONE`, then read BENCH.md and PROPOSAL.md. Record the renderer decision (satori 0.29 or 0.63) and its numbers in DECISIONS.md.
- [ ] **Step 2:** Run the engine tests. Run: `node_modules/.bin/vitest run src/server/share-images src/server/handlers src/routes`. Expected: all pass, including the CH-01 test (an invalid 13-digit id never reaches the loader) and the CH-05 test (saturated pool → exact static bytes, zero main-thread draws). Add these if missing: a stale `iv` → static bytes with `no-store`; an unknown query key does not change the cache key; `lang=en` reaches the loader as `en`.
- [ ] **Step 3:** Run CI's Build step locally under the heavy lock. Run: `yarn build && yarn build:validate && node scripts/check-built-cookie-render.mjs && node scripts/check-built-page-cache-headers.mjs`. Expected: all four exit 0. The worker's virtual module bundles.
- [ ] **Step 4:** Built-server HTTP check, outside the sandbox. The production company loader returns `null` until Task 5, so this step exercises the **entity** family against a fixture API.
  - First fix `bench/local-http.mjs`: take the family path and `iv` from `SHARE_IMAGE_VERSIONS` instead of a hard-coded `iv=1`; compare the static fallback **byte for byte**; save every PNG.
  - Expected:
    - `200 image/png` with the entity cache headers for a valid CUI;
    - the exact static bytes with `no-store` for an invalid id (`'123456' + '7890123'`, which fails the CNP check digit), for a stale `iv` and for a saturated pool;
    - HEAD with no body.
  - Save the result to `evidence/built-http.json`. The company path is checked again in Task 5.
- [ ] **Step 5:** Astra high review of the engine diff (the owner's rule, 3 Dec: "Use astra high for review during this work"). Fix confirmed findings, writing a failing test first for each.
- [ ] **Step 6:** Commit, then append the result to the workspace ledger.
  ```bash
  git add -A src/server/share-images config/share-image-worker-plugin.ts src/lib/share-image-version.ts src/routes src/server/handlers src/features vite.config.ts vitest.config.ts
  git commit -m "feat(share): Render share images in a worker pool"
  ```

## Phase 1: the four public families (one owner approval)

### Task 1: Production template foundation

**Files:**
- Modify: `src/server/share-images/templates/{parts,theme,format}.tsx|ts`.
- Delete: the prototype themes `navy`, `paper` and `pnrr`, and the `type` variants. Keep `SHARE_THEMES.split` and `INTER_TYPE`.
- Create: `src/server/share-images/templates/parts.test.tsx`.
- Note: adapters move to `src/server/share-images/adapters/` in Task 5.

**Interfaces:**
- Produces (`parts.tsx`):
  - `ShareCanvas({ chrome, children })`, `Title`, `Headline`, `Figures`, `Bars`, `Stack100`, `Spacer`, `contentWidth(theme)`;
  - `SQUARE_SAFE_WIDTH = 600`;
  - types `Figure`, `BarPoint`, `StackSegment`, `ShareChrome`.
- Produces (`format.ts`): `shortMoney(amount, locale, { signed })` and `wholeNumber(value, locale)`, both joining number and unit with no-break spaces.
- Produces (`profile.tsx`): `renderProfileShare({ model, theme, logo })` and the type `ProfileShareModel`. It is the shared detail template.

- [ ] **Step 1: Write the tests.** Two kinds; say which is which in the test names.
  - **Characterisation tests** for rules the prototype already follows. They should pass on first run:
    - no readable text below 21 px;
    - the headline fits within 600 px;
    - `shortMoney(30828147506)` gives „30,83 mld. lei" and "30.83 bn RON";
    - the series with fewer than three points has no chart.
  - **New rules**, which must fail first:
    - an **all-null** series of any length draws no chart (today it draws an empty axis);
    - a 120-character name **with no spaces** is cut to an ellipsis inside three lines: the rendered title text ends in "…" and is at most the three-line budget;
    - the prototype themes and the `type` variants are gone (`Object.keys(SHARE_THEMES)` equals `['split']`).
  - Build any 13-digit fixture from shorter strings (`'123456' + '7890123'`) so the pre-push scan of added lines stays clean. The same goes for `engine.test.ts`'s literal 13-digit values: rewrite them this way.
- [ ] **Step 2:** Run `node_modules/.bin/vitest run src/server/share-images/templates/parts.test.tsx`. Expected: the characterisation tests PASS; the three new-rule tests FAIL.
- [ ] **Step 3:** Prune the prototypes, keeping the split theme and Inter. Make `fitSize` the only headline sizing, and the three-line title rule (over 58 characters → 38 px) the only title rule.
- [ ] **Step 4:** Run the tests again. Expected: PASS. Then run `yarn run check`. Expected: exit 0.
- [ ] **Step 5:** Commit: `git commit -m "feat(share): Split-theme share image templates"`.

### Task 2: Entity and city-hall image

**Files:**
- Modify: `src/server/share-images/templates/entity.tsx`, rewritten onto `renderProfileShare`.
- Modify: `src/server/share-images/existing/entity-data.ts`; the adapter returns the new model.
- Modify: `registry.ts` (the `entity` entry) and `src/lib/share-image-version.ts` (`entity: 2`).
- Test: `src/server/share-images/templates/entity.test.tsx`.

**Interfaces:**
- Consumes: Task 1's `ProfileShareModel` and `renderProfileShare`; `loadEntityCard`'s existing read, `fetchRedesignEntityDetails` via `getEntityShareSnapshot`, with the page's period, report type, normalisation and currency.
- Produces: `entityShareModel({ snapshot, context, locale }): ProfileShareModel | null`. It shows the page's **selected view**:
  - The totals already carry the page's normalisation and currency. Label them with that unit, for example "lei pe locuitor" or "% din PIB", as the page does. **Never divide them again** by population.
  - Mapping:
    - title: `name`;
    - subtitle: `Județul {county} · {population} locuitori`;
    - period: the page's own period text from the filter context;
    - headline: `totalExpenses`, `cheltuieli în {period}`;
    - figures: `Venituri`, then `Venituri − cheltuieli` (signed, same unit).
  - **No chart.** `getEntityShareSnapshot` sets the trend window to the selected report period (`src/lib/api/entities.ts:229`), so the read has no year-by-year series. A chart would need a new read, which is out of scope.

- [ ] **Step 1: Write the failing tests.**
  - Cluj fixture (2025, total, RON): expenses `2,35 mld. lei`, revenue `2,66 mld. lei`, balance `+308,8 mil. lei`.
  - A per-capita view keeps the snapshot's values as they are, with the "pe locuitor" unit.
  - EUR shows "EUR".
  - Missing `totalExpenses` → `null` (static image).
  - From the engine review (#3):
    - the head advertises the custom image only for views that show budget figures: `?view=ins` and other identity-only views use the static image;
    - population appears only when the page shows it (`is_territorial_executive`, `entity-page-bootstrap.ts:126`);
    - a partial year carries the page's partial-year label.
  - EN labels with `lang=en`. Romanian without it, even when a cookie says English: drop `cookieLocale` from `resolveEntityShareLocale`.
  - Invalid CUI → the loader is never called (route test).
- [ ] **Step 2:** Run `node_modules/.bin/vitest run src/server/share-images/templates/entity.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement `entityShareModel` and point the registry's `entity.render` at `renderProfileShare` with `SHARE_THEMES.split`.
- [ ] **Step 4:** Run the tests and `yarn run check`. Expected: PASS, exit 0.
- [ ] **Step 5:** Commit: `git commit -m "feat(share): Entity image on the split template"`.

### Task 3: National budget image (balance variant)

**Files:**
- Modify: `src/server/share-images/templates/national-budget.tsx`. Keep `renderNationalBudgetBalance` and delete `renderNationalBudgetDeficit`.
- Modify: `existing/national-budget-data.ts`, `registry.ts`, `share-image-version.ts` (`'national-budget': 2`).
- Test: `src/server/share-images/templates/national-budget.test.tsx`.

**Interfaces:**
- Consumes: the page's helpers, never new math:
  - `viewOfYear`, `TOTAL_ITEMS` and `SPENDING_PARTS` (`features/national-budget/home/lib/home-data.ts`);
  - `outOfHundred` and `perResident` (`lib/per-resident.ts`);
  - `gdpOf` (`home-data.ts:220`);
  - the exact-decimal change helpers the page's Bilanțul band uses (`components/person-head.tsx:51` and `:272`).
- Consumes the page's own reads for its Bilanțul band. These are more than `readNationalBudgetShareFacts` does today: that grid has no revenue, drops the previous window it already fetched, and has no printed GDP shares.
  - Use the same request builders the page's hooks use, called server-side:
    - revenue and the previous window: `use-home-data.ts:178`;
    - the GDP shares: `use-person-data.ts:101`;
    - all under the existing deadline.
- Produces: `nationalBudgetShareData({ facts, locale }): NationalBudgetShareData | null`.
  - `uses` comes from the page's own `hundredOf` (`hooks/use-person-data.ts`, tested in `lib/receipt.test.ts`): the four largest named lines and the page's "rest" line. Do not re-round a subset, which overstates every named line.
  - The period text and the deficit or surplus wording come from the data. The template no longer hard-codes a year or „deficit".

- [ ] **Step 1: Write the failing tests.**
  - The 2025 fixture gives 808,7 / 662,7 / 146,0 / 7,65% / 50,5 mld. lei.
  - The `uses` shares equal `hundredOf`'s output for the same lines: they sum to 100, with Asistență socială 31 first.
  - A surplus year is labelled „excedent bugetar (cash)", never with a minus sign.
  - A partial year shows „ian.–oct. 2026" as the period.
  - Missing spending → `null`.
  - No word „împrumut" anywhere in the tree.
- [ ] **Step 2:** Run `node_modules/.bin/vitest run src/server/share-images/templates/national-budget.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement the adapter and point the registry entry at `renderNationalBudgetBalance`.
- [ ] **Step 4:** Run the tests and `yarn run check`. Expected: PASS, exit 0.
- [ ] **Step 5:** Commit: `git commit -m "feat(share): National budget balance image"`.

### Task 4: PNRR image, redrawn on the live overview

The design prototype's component bar comes from the MIPE page. The share image reads `pnrrOverviewSchema` (`src/schemas/pnrr-live.ts:75`), which has no components:
- `program.allocationEur`, `receivedEur`, `paidEur`, `projectCount`, `snapshotDate`;
- `delivery.completedCount` and `missingFinancialProgressCount`.

**Files:**
- Modify: `templates/pnrr.tsx`, `existing/pnrr-data.ts`, `registry.ts`, `share-image-version.ts` (`pnrr: 2`).
- Test: `templates/pnrr.test.tsx`.

**Interfaces:**
- Produces: `pnrrShareData({ facts, locale }): PnrrShareData | null`:
  - headline: allocation in EUR;
  - two progress rows, "încasat de la UE" and "plătit", each as an amount and as a bar against the allocation;
  - figures: projects, completed, without financial progress;
  - period: the snapshot date (as in `15 oct. 2026`), not the release id.
- Produces: `Progress({ theme, rows, width })` in `parts.tsx`. A bar per row: the filled part in navy, the remainder neutral, and the amount in words beside it.

- [ ] **Step 1 (design gate):** Render the redrawn PNRR from the current overview fixture into `design/round10/` and send it to the owner. Continue only on approval.
- [ ] **Step 2: Write the failing tests.**
  - Use the existing overview fixture (`src/server/handlers/pnrr-share-image.test.ts:65`): `21,41 mld. EUR` allocated, and `paidEur.amount === null`, so **no paid row**. Add a second fixture with a paid amount for the two-row case.
  - EN: the handler hard-codes Romanian today (`pnrr-share-image.ts:12`). The adapter must produce English text when `lang=en`, and the test asserts it.
  - The release id never appears in the tree.
  - A stale release → `null`.
- [ ] **Step 3:** Implement `Progress`, the adapter and the registry entry.
- [ ] **Step 4:** Run `node_modules/.bin/vitest run src/server/share-images/templates/pnrr.test.tsx` and `yarn run check`. Expected: PASS, exit 0.
- [ ] **Step 5:** Commit: `git commit -m "feat(share): PNRR image on the live overview"`.

### Task 5: Company image (adapter and privacy gate)

**Files:**
- Create: `src/server/share-images/adapters/company.ts`.
- Modify: `templates/company.tsx` (onto `renderProfileShare`), `registry.ts` (`company.load`), `share-image-version.ts` (`company: 2`).
- Test: `src/server/share-images/adapters/company.test.ts`.

**Interfaces:**
- Consumes the page's own read and gate, which no other code path uses:
  - `fetchPrivateCompanyProfile(cui, signal)` (`features/private-companies/api/private-company-api.ts:13`);
  - `isCompanyProfileOpen(profile)` (`seo/company-profile-access.ts:20`), which is open only if `registry.state === 'published'` and `legalPersonEligibility === 'eligible'`;
  - `buildCompanyProfileModel(profile)` (`lib/company-profile-model.ts:708`);
  - `reportedNumber(latest, 'turnover' | 'employees')` and `admittedNet(latest)` (`lib/financial-qualification.ts:55`, `:82`);
  - `legalFormName(form, translate)` (`lib/company-legal-forms.ts:36`);
  - `moneyFigureLabel` (`lib/company-profile-text.ts:515`).
- Produces: `loadCompanyShare({ params: { cui }, locale, signal }): Promise<ProfileShareModel | null>`. Mapping:
  - title: `model.displayName`;
  - subtitle: `{legalFormName} · {place.label}`;
  - period and source: `latest.fiscalYear` and `latest.sourceSystem` (`anaf` → "ANAF", `mfp` → "Ministerul Finanțelor");
  - headline: turnover, `cifra de afaceri în {year}`;
  - series: `model.series.turnover`, at most the last 7 years, with gaps kept as gaps;
  - figures:
    - "Profit net" or "Pierdere netă" with the absolute value;
    - "Salariați";
    - the page's own public-money figure, `money.received`, with the page's own `moneyFigureLabel` wording. That label names what it sums, which satisfies CSEO-011 (the reason the head carries no public-money figure: `private-company-seo.ts:41`).

**Rules:**
- Anything the gate doesn't open returns `null`, so the route serves the static image.
- No turnover also returns `null`.
- Every translated helper gets `translatorFor(locale)`. The page helpers read the shared Lingui instance, not the request's locale.
- **No copies at all:** `seconds: 0` **and** `memorySeconds: 0`. The gate is rechecked on every request, and no PNG outlives a closure.
- **Read the way the page reads.** Use the route's stamped path (`companies.$cui.tsx:95`, `seededUnder`) and its disclosure publication check (`features/procurement/lib/disclosure-seed.ts:64`). A superseded publication → `null`.
- **Translation without ambient Lingui.** `buildCompanyProfileModel` (legal form), `moneyFigureLabel`, `periodText` and `awardsNote` read the shared Lingui instance. `companyFigures` returns JSX and link functions.
  - Do not call them for image text.
  - Give `moneyFigureLabel` and the legal-form name an explicit `translate` parameter, with the default keeping today's behaviour and tests. Pass `translatorFor(locale)`.
  - Project everything to plain strings and numbers before dispatching to the worker.
- **Bound the model's work.** `buildCompanyProfileModel` builds year arrays from the profile's span with a synchronous `Array.from`, and it runs on the request side. Return `null` when the fiscal-year span is over 60 years, before building the model.
- **The money figure keeps its qualifications:** a valued receipt, its own period (which can include undated records), and the page's label in full. The label may wrap to two lines; `Figures` gets a `wrapNote` option for this one figure.
- Move Astra's `existing/*-data.ts` adapters to `adapters/` in the same commit, and set the worker plugin's `external` to `['./adapters/*']`. Keep API code out of the worker bundle.

- [ ] **Step 1: Write the failing tests** with fixtures built from the API's mock profiles, using an invented company with no real personal data:
  - an open legal person → Petrom-shaped values (`30,83 mld. lei`, `6.701`, a loss case reading "Pierdere netă 7,90 mil. lei");
  - `registry.state !== 'published'`, eligibility `'excluded'`, `'unresolved'` (the schema's values, `COMPANY_LEGAL_PERSON_ELIGIBILITIES`), eligibility missing (an older API), and a null profile → `null`, with `render` never called (spy);
  - two open requests in a row draw twice (no memory copy), and a closed request after them gets the static bytes;
  - a superseded disclosure publication → `null`;
  - a 200-year fiscal span → `null`, without building the model;
  - EN: the legal form in English;
  - the public-money label equals the page's `moneyFigureLabel` output for the same profile;
  - no turnover → `null`;
  - a route test: a closed profile serves the exact static bytes with `no-store`.
- [ ] **Step 2:** Run `node_modules/.bin/vitest run src/server/share-images/adapters/company.test.ts src/server/share-images/company-route.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the adapter, the template change and the registry entry. Move the adapters and update the plugin `external`.
- [ ] **Step 4:** Run the tests, the worker-bundle test (`engine.test.ts`) and `yarn run check`. Expected: PASS, exit 0. The worker bundle contains no `private-company-api` (assert with the plugin's metafile).
- [ ] **Step 5:** Commit: `git commit -m "feat(share): Company image behind the profile gate"`.

### Task 6: Heads point at the new images

**Files:**
- Modify: `src/features/entities/seo/entity-share-seo.ts`, `src/routes/national-budget.index.tsx`, `src/features/pnrr/seo/pnrr-live-seo.ts` (`:64`; also `pnrr-seo.ts`) and `src/features/private-companies/seo/private-company-seo.ts`.
- Fix the national budget head test that expects English from a cookie (`src/routes/-national-budget.index.test.ts:70`): it must expect Romanian without `lang=en` in the page URL (engine review #5). These are the files Astra already touched; extend its URL builders.
- Test: their existing tests.

**Interfaces:**
- Consumes: `SHARE_IMAGE_VERSIONS`.
- Produces, for each head:
  - `og:image` and `twitter:image` = `{site}{path}/share-image.png?iv={version}`, plus `lang=en` **only when the page's URL has `lang=en`**, plus the page's own image keys (entity: year/period/normalisation…; budget: `an`). Today the heads use the request locale (`match.context.locale`), which the `user-locale` cookie can set; switch them to the URL's `lang` search value;
  - `og:image:width` 1200 and `og:image:height` 630;
  - `og:image:alt` = the head's title;
  - `twitter:card` = `summary_large_image`.
  - The company head emits these only when the profile is open.

- [ ] **Step 1: Write the failing tests.**
  - Each head's image URL carries `iv` equal to `SHARE_IMAGE_VERSIONS[family]`.
  - With `?lang=en` in the page URL, the image URL has `lang=en`.
  - With an English request locale (cookie) but no `lang` in the page URL, the image URL has **no** `lang`, so the image is Romanian.
  - The company's closed head has no `og:image`.
  - The entity URL keeps the page's filters.
- [ ] **Step 2:** Run `node_modules/.bin/vitest run src/features/entities/seo src/features/pnrr/seo src/features/private-companies/seo src/routes/-national-budget.index.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run the same command and `yarn run check`. Expected: PASS, exit 0.
- [ ] **Step 5:** Commit: `git commit -m "feat(share): Heads name versioned share images"`.

### Task 7: Retire the old handlers, gate and hand over

**Files:**
- Keep: `src/server/handlers/{entity,national-budget,pnrr}-share-image.ts`. These are now thin handlers that own validation and delegate to `shareImages.serve`; the routes import them.
- Delete: the old card trees `src/server/share-images/existing/{entity,national-budget,pnrr}.ts`, once the registry renders the new templates.

- [ ] **Step 1:** Run `grep -rn "existing/\(entity\|national-budget\|pnrr\)'" src`. Expected: no hits.
- [ ] **Step 2:** Run the full suite and the checks:
  - `node_modules/.bin/vitest run`;
  - `yarn run check`;
  - CI's Build step (Task 0, Step 3).
  - Expected: all green.
- [ ] **Step 3:** Built-server pass (Task 0, Step 4) for the four families with fixture APIs. Save every image to `design/release/`, look at each one, and check that each is under 100 KB. Run `design/platform-preview.mts` on one image per family.
- [ ] **Step 4:** Astra high review of the whole branch. Fix confirmed findings, with a failing test first.
- [ ] **Step 5:**
  - Merge `origin/dev`.
  - Run the scan of added lines: no runs of 13 digits, no valid CNP.
  - Make a bundle.
  - Write the pre-push note to root. It must quote the owner's approvals and list the gates with their exit codes, the image sizes, and the request to check the edge cache rule for `iv` and `lang`.
- [ ] **Step 6 (after deploy, via root):** fetch each family's image on dev and on prod twice. Entity, national budget and PNRR go MISS then HIT; **company stays `no-store` both times**. Confirm `image/png`, the size and the headers, and the static image for an invalid id. Ask the owner to share-test one link each on WhatsApp, X, Facebook and LinkedIn.

## Phase 2: more families (each family approved on its own)

Each family below is its own owner approval, its own commit and its own pre-push note.
- Each follows Task 5's shape: an adapter in `adapters/<family>.ts` returning `ProfileShareModel | null` or `SectionShareModel`, a registry entry, a version in `SHARE_IMAGE_VERSIONS`, a route `<page>/share-image.png` that validates its id first, and a head that names the image (`iv`, `lang`, 1200×630, alt).
- Steps per family:
  1. failing adapter and route tests (the cases in the table, plus an invalid id never reaching the loader, plus EN);
  2. run → FAIL;
  3. implement;
  4. run, plus `yarn run check` → PASS;
  5. commit;
  6. render the fixtures into `design/` for the owner.

### Task 8: Public enterprise `/public-enterprises/$cui`

- **Read:** `readPublicEnterpriseForSsr(cui)` (`features/public-enterprises/api/public-enterprise-ssr.ts:46`). Three reads side by side; only the enterprise part is memoised for 10 minutes.
- **Mapping:**
  - title: `seo.name`;
  - subtitle: `Controlată de {seo.authority}`;
  - headline: turnover;
  - change notes only when `model.comparable`;
  - series: `model.recent.turnover`, the last 5 statements;
  - figures: net, employees, and contracts awarded in the last 12 months (`read.buyer.awards.count`), which the page's lede states.
  - Labels and figures come from `companyFigures(model, anchors)` with `translatorFor(locale)`.
- **Gate:**
  - the id must pass the page's own `parsePublicEnterpriseCuiParam` (2–10 digits, `features/public-enterprises/lib/enterprise-cui.ts:7`), not just `isShareCui`;
  - then the page's own `noindex` rule (historical, or no name) → `null`.
- **Translation:** project the values `companyFigures` computes through its pure helpers, with `translatorFor(locale)`. Never ship its JSX.
- **Cache:** 1 day.
- **Tests:** a one-digit CUI is refused before the read; the Hidroelectrica-shaped fixture (`9,8 mld. lei`, `3.554`, `429`); historical → `null`; not comparable → no "+x%" notes.

### Task 9: Procurement buyer `/procurement/institutions/$cui`

- **Read:** `fetchProcurementBuyer(cui, lastTwelveMonths, signal)` (`features/procurement/api/procurement-buyer-api.ts:554`), returning `BuyerProfile`.
- **Mapping:**
  - title: `identity.name`;
  - subtitle: `{buyerKind} · {place}`;
  - period: `periodText(period)`;
  - headline: `awards.count`, `contracte atribuite`, with the note taken **exactly** from the page's `awardsNote`: the number of valued awards, or that no value is available. Translate it with `translatorFor(locale)`.
  - series: `awardYears` counts, complete years;
  - figures: direct purchases (value, with count and change), framework agreements, direct suppliers.
- **Gate:**
  - the page's `noindex` rule (no records) → `null`;
  - **and** a name that comes from the buyer directory. A registry-fallback name (`procurement-buyer-api.ts:639`) carries no evidence that the buyer is a legal person or public body → `null`.
- **Cache:** the page's own disclosure-cache rule (`features/procurement/lib/disclosure-cache.ts:3`): at most 10 minutes, no stale time, and no copy at all while the publication is partial or unknown.
- **Tests:** a fallback-name buyer → `null`; a partial publication → no memory copy; the CNAIR-shaped fixture (`1.233`, `29,0 mil. lei`, `146`, `284`); no records → `null`; `awards.valued < awards.count` keeps the "provizoriu" note.

### Task 10: INS dataset `/ins/seturi/$cod`

- **Reads:** `fetchDatasetTier0` (`features/statistics/api/dataset-detail-api.ts:42`), then `resolveDatasetSeries` (`lib/detail-series-resolution.ts:76`), as the page does. The summary comes from the page's `summarizeSeries` via `deriveDetailSeriesView` (`detail-series-view.ts:78`, `:150`).
- **Mapping:**
  - title: `datasetDisplayName`;
  - subtitle: `{code} · INS Tempo`;
  - period and source: `latest.period`, and `INS Tempo, {source_last_update}`;
  - headline: the page's latest **published** cell (the logic at `components/detail/detail-body.tsx:207`), with its unit and its provisional mark. Not `summarizeSeries().latest`, which skips unreadable cells;
  - series: annual observations only;
  - figures: max (year), mean, and the years covered.
- **Gate:** the sitemap's full key check for `ins-datasets` (`src/server/sitemap/child-sitemaps.ts:104`): the pattern **and** the refusal of any run of 11 or more digits. Do not use the pattern alone, which would accept a 13-digit personal code. A catalogue-only dataset, or a series the page withholds as ambiguous → `null`.
- **Cache:** 1 day.
- **Tests:** a 13-digit code (built from shorter strings) is refused before the read; a POP105A-shaped fixture (`19.041.322 persoane`); a provisional latest cell keeps its mark; catalogue-only → `null`; monthly-only data → no chart.

### Task 11: Section hubs

- **Data:** static. No API call: the hub head's own title and description, plus the counts those heads already state:
  - `/companies`: `COMPANY_HUB_SNAPSHOT`;
  - `/public-enterprises`: `PUBLIC_ENTERPRISE_HUB_SNAPSHOT`;
  - `/ngos`: its generated summaries.
  - Hubs without counts get title and description only: `/procurement`, `/legislation`, `/alegeri`, `/ins`, `/justice`.
- **Template:** `renderSectionShare`, rendered on request like the other families. No prebuilt files: the data is static, so the memory and edge caches serve almost every request. Route: `/{hub}/share-image.png`, from an allowlist of hub ids.
- **Cache:** 1 day.
- **Out of scope:** `/parlament` has no head at all (it inherits the root's English defaults). That needs its own head first.
- **Tests:** every allowlisted hub renders; an unknown hub id serves the static image; the counts equal the head's snapshot values.

## Phase 3 (not planned here)

Elections (contest and place pages), NGOs, courts, legislation acts and parliament members. Each needs the owner's privacy ruling for its page type before a design.
