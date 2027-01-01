# Years set by hand

Some years, lists of years and copied figures on the site do not follow the data or the calendar: somebody has to move them.
This page says where each one is, who moves it, when, and what a reader sees until then. Checked on 29 December 2026.

None of them makes a page empty on the first of January. Each one gets old when its data arrives, and nothing on the site
says so by itself. Rows 1 to 3 change what readers see first, so the owner decides when they move. Whoever moves a year
updates its row here in the same commit. Row numbers stay as they are; a new row takes the next free number.

"Who" names the work area that owns the page.

## Move together, when 2027 or the whole of 2026 is in the data

| # | What | Where | Today | Who | When | What a reader sees if nobody moves it |
|---|---|---|---|---|---|---|
| 1 | The years offered in budget pages, institution pages, groups and the map editor (a chart's own range follows its data) | `src/schemas/chart-defaults.ts` `defaultYearRange.end` | 2026 | shared parts | when the first 2027 budget reports are loaded. It also moves the year new commitments series and new population map layers start on: both need data for it | 2027 cannot be chosen; an address with `year=2027` opens 2026 without a word |
| 2 | The year those pages open on | same file, `DEFAULT_SELECTED_YEAR` | 2026 | shared parts, after the owner's yes | with row 1 or later: a separate decision. Before it: EUR/USD rates for 2027 on the server, recorded test answers | the pages keep opening on 2026 |
| 3 | The budget map page: list of years and first year | `src/features/budget-map/lib/map-page-measures.ts` `YEARS`, `DEFAULT_YEAR` | 2016 to 2025, opens on 2025 | maps, after the owner's yes | when the server says 2026 is whole (`latestCompleteYear` = 2026) | 2026 cannot be chosen on the map |
| 4 | The map on the home page | `src/features/landing/lib/budget-map-measures.ts` `BUDGET_YEAR` | 2025 | shared parts | together with row 3 (the two maps show the same year) | the home page keeps showing 2025 |
| 5 | Public procurement: the last whole year | `src/features/procurement/lib/direct-years.ts` `SEAP_WHOLE_YEAR`, and the constant of the same name on the server | 2025 | procurement ([PROC-009](issues/PROC-009-the-whole-year-is-set-by-hand.md)) | when purchases AND awards reach December 2026; look at it by 1 February 2027. Refresh row 11 first: the home page's county map needs the population of the same year and goes away without it; its source line (`countyPopulationNote` in `use-procurement-analytics.ts`) names 1 January 2025 | 2026 stays "incomplete"; December's direct purchases stay out of the totals |

## Figures copied into the site

| # | What | Where | Today | Who | When | What a reader sees if nobody moves it |
|---|---|---|---|---|---|---|
| 6 | Four national figures on the home page (GDP, spending, deficit, population) | `src/features/landing/lib/national-facts.ts` | 2025; population at 1 January 2026 | shared parts | spending and deficit for 2026: the ministry's December bulletin (last year published on 27 January); GDP for 2026: first estimate in spring; the final population figure for 1 January 2026: around January | older figures, each with its year beside it |
| 7 | Population and GDP on the per-person budget page | `src/features/national-budget/home/lib/per-resident.ts` | population to 2026, GDP to 2025 | national budget ([NB-002](issues/NB-002-population-and-gdp-tables.md)) | 2027 population: when INS publishes it. It is needed as soon as the 2027 bulletins are loaded. The notes that call 2026 (`person-shell.tsx`) and 2025 (`person-debt.tsx`) provisional are texts of their own | 2027 is missing from the page's list of years; an address that asks for it opens the default year and says why |
| 8 | Courts: years offered, year the pages open on | `src/features/justice/lib/hub-years.ts` (written by a script) | to 2026, opens on 2025 | justice ([JUST-001](issues/JUST-001-justice-years-come-from-a-script.md)) | rerun the script when cases of 2027 are loaded. It keeps the Constitutional Court's decisions as read on 7 October 2026 (`hub-snapshot.ts`) | 2027 cannot be chosen; the Constitutional Court's 2026 stays at nine decisions |
| 9 | Courts: first incomplete year | `src/features/justice/lib/portal-move.ts` `JUSTICE_INCOMPLETE_FROM` | 2026 | justice | when the new portal is read. The sentence „Cifrele din 2026 sunt incomplete" (`portal-move-note.tsx`) needs new words once 2027 is shown | the sentence speaks of 2026 alone |
| 10 | European Court of Human Rights judgments | `src/features/justice/lib/echr-years.ts` (written by a script) | to 17 September 2026, opens on 2025 | justice | rerun the script when documents of 2027 are loaded: only then does the page open on 2026. Before that, check 2026 against HUDOC and move `ECHR_CHECKED` (`echr-model.ts`); a test asks for it | 2026 stays the running year |
| 11 | Companies hub | `src/features/private-companies/lib/hub-snapshot.ts` and, with its own script, `hub-activities.ts` | read 7 December 2026, financial year 2025 | companies | after 6 January 2027 (already planned there) | older figures, with their date |
| 12 | NGO hub | `src/features/ngos/hub/registry-summary.ts`, `finance-summary.ts` | registry of 20 September 2026; statements for 2025 | NGOs | statements for 2026: when the ministry publishes them (last time June). New registrations and their population: `YEAR` in `scripts/summarize-ngo-registry.mjs`, from January | older figures, with their date |
| 13 | Statistics hub, national series | `src/features/statistics/lib/hub-national-series.ts` | read 7 October 2026 | statistics | at the next refresh | the newest year comes from the API; corrections to stored years, and a year skipped in between, do not show |
| 19 | Statistics hub, map of localities | `src/features/statistics/data/uat-map-values.json` (`scripts/generate-ins-uat-map.ts`) | read 7 October 2026, years 2024 to 2026 by series | statistics | at the next refresh | older figures, with their year |
| 20 | Public enterprises hub and authority portfolios | `src/features/public-enterprises/lib/hub-snapshot.ts`; `FINANCIAL_YEAR` and `SEAP_SPAN` in `scripts/generate-public-enterprise-hub-fixture.mjs` | read 7 October 2026; financial year 2024; purchases to December 2026 | public enterprises | when the statements for 2025 are complete; the span with row 5 | rankings of 2024, with their year |
| 23 | Laws: the day up to which published changes are complete | `src/features/legal/lib/act-data-limit.ts` `LEGAL_CHANGES_KNOWN_UNTIL`; with `null`, raise `SHARE_IMAGE_VERSIONS['legal-act']` too | 19 May 2026 | legislation | when the data session says that the changes published after it are in | law pages and lists keep saying that later changes can be missing, and share images leave out most statuses |

## Forms and lessons

| # | What | Where | Today | Who | When | What a reader sees if nobody moves it |
|---|---|---|---|---|---|---|
| 14 | Campaign: objection to the local budget | `src/features/campaigns/buget/components/interactive/ContestationBuilder.tsx` `CURRENT_YEAR` | 2026 | shared parts; the campaign itself is the owner's decision | **before city halls publish the 2027 drafts** | signed-in readers get an e-mail with the subject „Contestatie proiect buget local 2026" or a file `contestatie-buget-2026.txt`, also for a 2027 draft. The form has no closing date |
| 15 | Campaign: "Has the 2026 budget been published?", its lesson, and the calendar's start day (27 March 2026) | `BudgetStatusReport.tsx`, `src/content/challenges/steps/civic-campaign/03-budget-status-2026`, `src/content/challenges/modules/civic-campaign.json` (title and description), `src/content/campaigns/buget/timeline.json` | 2026 | same as 14, together | same as 14 | last year's question and last year's calendar |
| 16 | Lessons on reading a local budget | `src/features/challenges/hooks/use-challenge-lesson-entity-data.ts` `CHALLENGE_LESSON_YEAR`; the county comparison in `lesson-budget-context-flow.utils.ts` asks for 2025 itself; the lessons' own texts name 2025 | 2025 | shared parts | only together with the lessons' texts | lessons about 2025, which they say |
| 17 | Lesson "Promises vs. reality" | `src/features/learning/components/interactive/PromiseTracker.tsx` | to 2024 | shared parts | only if the lesson is renewed | figures to 2024 |
| 21 | Lesson on budget rectifications | `src/features/learning/components/interactive/rectification-data.ts`, and the heading in `RectificationHistory.tsx` | 2020 to 2024 | shared parts | only if the lesson is renewed | a history that stops at 2024, as its heading says |
| 22 | Research table on city hall staff | `src/routes/research/employees-data.lazy.tsx`, `src/components/tables/EmployeesDataTable.tsx` | spending of 2024 | shared parts | only with newer staff figures | columns named 2024 |

## Tests

| # | What | Where | Today | Who | When |
|---|---|---|---|---|---|
| 18 | The day the browser tests run on | `tests/fixtures/ssr-api/recorded-day.mjs` `RECORDED_DAY` | 27 December 2026 | whoever records the answers again | with the next recording; rows 1, 2 and 5 need one |

## Needs nobody

- The Christmas header on the home page takes itself off on 7 January 2027 (`christmas-season.ts`).
- The year in the footer, the companies' court cases, the Parliament calendars and the statistics' age notes follow the calendar.
- The budget proposal for 2027 has its own page and its own data.
