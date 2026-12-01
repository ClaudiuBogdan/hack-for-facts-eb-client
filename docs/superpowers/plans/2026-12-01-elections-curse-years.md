# Curse year switch — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Curse draws the mayor races of 2024, 2012, 2004 (both rounds); 2016 and 2020 show a dashed panel.
**Architecture:** a new Curse-only search key `an`; the races read takes the year's ballot day; `curse-view` and
`curse-notes` follow the year. **Spec:** `docs/superpowers/specs/2026-12-01-elections-curse-years-design.md`.

## Global Constraints
- Never infer a winner; 2016/2020 read nothing and say why (S11).
- Every search key returned; `an` only on `tip=curse`; view bar, front door `analyticsSearch`, head bare keys.
- Route-contract module (`elections-search.ts`) computes nothing at module scope (literal lists only).
- Lingui, English filled; po_tool own ids.

## Review Focus
1. A shared `?tip=curse&an=2016&judet=CJ` → dashed panel in every section and the figures band, no read (Task 2 test).
2. Switching year keeps `judet` (Task 2 test).
3. 2004 round 2: a county with few runoffs (Cluj 56) draws them, the note says runoffs only (Task 2 test).
4. Hartă's Diferențe still reads 2024 (Task 1 test: hook key).

### Task 1: key and read
- `ELECTIONS_CURSE_YEARS = ['2024','2020','2016','2012','2004b','2004a']`, `ElectionsCurseYear`, `search.an` (Curse only).
- `lib/races.ts`: `CURSE_YEAR_OCCURRENCE: Record<ElectionsCurseYear, string>` (2024 `ro:local:2024:2024-06-09`, 2020 `ro:local:2020:2020-09-27`, 2016 `ro:local:2016:2016-06-05`, 2012 `ro:local:2012:2012-06-10`, 2004a `ro:local:2004:2004-06-06`, 2004b `ro:local:2004:2004-06-20`); `isRankedYear(year)` false for 2016/2020.
- `fetchCountyMayorRaces(county, occurrence = LOCAL_2024, signal)`; `useCountyMayorRaces(county, year = '2024')` (disabled for unranked years).
- Tests: search parse; API variables carry the day; the hook's key per day.

### Task 2: view
- Chips (`ToggleGroup`, label „Anul”) in `CurseFigures`; `CurseSection`/`CurseFigures` take `an`, `onAn`; unranked → `SectionPending state="waits"` with the S11 note; notes and sources by year; view bar writes `an`.
- Tests: page tests (chips, 2012 reads its day, 2016 dashed with no read, judet kept); integration 2012 Cluj (record), 2016 dashed.
- Catalogues, gates under the lock, Sol, owner's word, commits, pre-push note.
