# TEST-004: The mocked browser tests run on the day their answers were recorded

**Status:** fixed (27 December 2026). **Owner:** client-companies. **Related:** TEST-001, PROC-009, `tests/fixtures/ssr-api/recorded-day.mjs`.

A page asks the API for years and months by its own clock. The recorded answers are for the questions it asked on the day of the recording, so with the clock at 4 January 2027 28 of 438
mocked browser tests failed without a fault on the page.

In these tests the app's server and the browser now run on `RECORDED_DAY`, at the real time of day. Recording the folder again on a later day moves that day first.

What keeps the real clock: every unit test (one of them fails when `SEAP_WHOLE_YEAR` is forgotten for a second year), and the nightly live run, which opens the real site.
