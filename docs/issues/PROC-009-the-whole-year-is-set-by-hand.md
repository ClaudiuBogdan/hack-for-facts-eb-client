# PROC-009: The last whole year of SEAP data is set by hand

**Status:** open (filed 27 December 2026). **Owner:** client-companies. **Related:** `src/features/procurement/lib/direct-years.ts` (`SEAP_WHOLE_YEAR`), `docs/design/procurement/design.md` §15.

The procurement pages describe the last year that is whole in SEAP's data; `SEAP_WHOLE_YEAR` says which one, never the calendar. Move it when direct purchases and contract awards both reach
that year's December and the front door has the counties' population of the same year. Move the API's constant of the same name with it, and record the front door's answers again in the same
commit (`SSR_API_MODE=record`, `tests/integration/procurement-analytics.spec.ts`).

Better later: the API works the year out itself and serves it, as it does for the budget reports.
