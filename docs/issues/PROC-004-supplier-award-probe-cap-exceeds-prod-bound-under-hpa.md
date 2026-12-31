# PROC-004: Keep the supplier page's award probe within procurement-prod's bound of four when the client scales

**Status:** the client's part is done (one question at a time per pod in production; checked 31 December 2026); open until procurement-prod's measurement. An unanswered question gives a 503 with a retry, not a `noindex` page. **Type:** risk. **Priority:** P1, before the public switch (root, 28 November 2026: a launch
blocker, on the launch checklist). **Owner:** procurement-da-client. **Related:** PROC-KB0Z (scrapper), D5, CACHE-002.

## Problem

The supplier page's server render asks the API one yes/no question for a firm with no direct purchase since 2019: has the
code won any published contract award? The answer sets the robots line (owner, D5, via root, 28 November 2026: award-only
firms are indexed like any supplier page). The code is `src/features/procurement/api/procurement-supplier-award-probe.ts`,
which landed on dev in 1c5113de.

The API answers from `procurementContractAwardWinnerSummary`. That field scans the winners view on the production Postgres:
procurement-prod measured the scan at 0.56–0.66 s whatever the code, and procurement-da-api expects about 0.7 s of database
time per call. On 28 November 2026 procurement-prod set three limits, relayed by procurement-da-api:
- only an answer is cached;
- a cached answer lasts at most 1 h and is keyed on its `dataAsOf`;
- **at most four probes run in flight across all client pods.**

The cap is enforced per process: `inFlight: 2`. That holds the bound only at two pods:
- Chronos dev: `k8s/overlays/chronos-dev/workload-patch.yaml` fixes two replicas and removes the HPA, so 2 × 2 = 4.
- Base and prod: `k8s/base/hpa.yaml` scales from `minReplicas: 2` to `maxReplicas: 8`. At eight pods the probes could reach
  16 in flight, four times procurement-prod's bound, and a crawler burst is exactly what scales the pods up.

## Impact

Under load on production, the probe could stack up to 16 scans at once on procurement-prod's database, which also hosts the
workshop. The render itself stays safe: a busy or failed probe writes noindex and serves no-store. The risk is the
database.

## Fix

Pick one before the public switch:
1. **A lower cap with a fixed replica count.** Fix the production replicas (or the HPA max) and set the per-pod cap so that
   cap × max pods ≤ 4. For example, cap 1 with at most 4 pods, or cap 2 with exactly 2 pods. The cap would need to come
   from the environment, not the constant it is now.
2. **A cheap server field.** procurement-da-api serves award presence per code without the winners scan, for example from
   the money build once award-only firms carry a supplier id (money build 3, about 30 Nov – 1 Dec, PROC-KPZ4), or a
   precomputed set. The probe then reads that instead, and the cap can rise.

**Decided (procurement-prod via procurement-da-api, 28 November 2026).** A per-pod cap can't hold four in all at 2–8
pods, so production runs **one probe in flight per pod: eight at most**. After release 2's publish and before the switch,
procurement-prod will measure eight concurrent winner-summary scans on prod (read-only) and send a bound. If it comes out
under eight, the cap is lowered (or the replicas fixed). Chronos dev stays at two a pod × two fixed replicas. The cap follows
the deployment's existing `VITE_APP_ENVIRONMENT` (`production` in the prod secret, `development` in Chronos dev's ConfigMap),
so no configuration changes. procurement-prod also accepts the 4 s overhang (a 6 s client deadline against the server's
10 s statement timeout); procurement-da-api is filing a 5 s statement timeout for this read.

Closure criterion: production's per-pod cap × the largest pod count its HPA allows is within procurement-prod's bound. The
bound is four as first set, now eight by their decision above, pending their measurement before the switch. Or the probe
reads a field that procurement-prod agrees needs no such bound.

## Log

- 2026-11-28 · opened · root: a launch blocker, P1 before the public switch. Found while applying procurement-prod's limits
  to the award probe (e23a8df3, on dev in 1c5113de).
- 2026-11-28 · decided · procurement-prod: one in flight per pod in production (eight at most), to be checked against their
  measurement of eight concurrent scans before the switch. Fix on branch `fix/proc-004-probe-cap-prod-20261128`:
  `probeInFlight` gives 1 for `production`, 2 elsewhere.
- 2026-12-24 · changed · a code past the cap waits its turn (at most twelve in the line, 1.2 s each) instead of being refused
  at once; the cap itself is as it was, so the bound holds. With one read at a time, ten such pages asked for at once: nine
  had no verdict before, none after, at dev's timing (58 ms a question, median of 20 firms). At this file's 0.6 s a question
  most of ten would still have none; production answers faster today: median 52 ms, p95 160 ms (51 answers, 24 December, 03Z).
