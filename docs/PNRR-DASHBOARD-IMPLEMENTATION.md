# PNRR Dashboard Implementation

**Date:** May 2026

The PNRR dashboard reads one published release of the PNRR data through the
site's own API. It no longer reads raw source files, and the browser gets only
what a view needs.

## Data Flow

```
PNRR release in the API
    ↓
src/server/handlers/pnrr-dashboard-release.ts reads the active release
    ↓
/api/pnrr/overview: summaries, one page of rows, details, CSV
    ↓
React receives view models, rows, summaries and selected details
```

## Current Architecture

- `src/server/handlers/pnrr-overview.ts` answers the parts of the page for one
  release, and decides which of them need a signed-in visitor.
- `src/features/pnrr/hooks/usePnrrData.ts` holds the hooks for view models and
  details.
- `src/features/pnrr/workers/pnrr-query-model.ts` groups, filters, sorts and
  sums; the server runs it.
- `src/features/pnrr/lib/data-transform.ts` contains the shared pure helpers.

## Data Semantics

- `PnrrProjectRecord` is one official row from `progres_tehnic_proiecte`.
- `PnrrProject` is a grouped project keyed by `id_angajament`.
- Project count is the distinct grouped project count.
- Record count is the raw official row count.
- Listed/contracted values are summed from row-level `valoare_fe`.
- Filters apply to records first, then matching records are regrouped into
  projects for display.
