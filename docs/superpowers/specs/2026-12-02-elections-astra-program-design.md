# Elections: the Astra-coordinated programme, owner decisions (2 December 2026)

Status: approved by the owner, piece by piece, by question tool in the client `elections` session. This page is the
committed record that `docs/platform/privacy.md` (data repo, Elections row) cites for the naming ruling.

## Scope

The owner asked the elections session to coordinate Codex `gpt-6.2-astra` (reasoning effort high) researching and
implementing "all the work on elections, both client and server", with accurate figures, full data coverage and the UAT
map. The session verifies, commits and sends each piece to root, which pushes. Sol (`gpt-6.2-sol`, xhigh) reviews each
change; web search is off for every Codex run.

- The session owns the server's `src/modules/elections`.
- Production reads: read-only checks run by the coordinator only, aggregates only.
- Scrapper / data repo: research only; each data-side item returns to the owner first.

## Backlog (approved 2 December 2026)

- Server: SV1 one-read UAT table (`electionUatTable`); SV2 Chamber/Senate county and diaspora aggregates; SV3 tally
  filters; SV4 the candidate's printed ballot name on single-seat tallies; SV5 issue-code descriptions and the public
  territory predicate.
- Client: CL1 accuracy fixes; CL2+CL4 the UAT map and paging-safe locality reads; CL3 Primării and Fluxuri; CL5+CL6
  adopting the server pieces and wider coverage.

## Naming ruling (2 December 2026, 21:02:25Z)

Question as shown: "On 2 Dec you ruled candidates in public elections may be named. Today the election page's contest
list shows an independent leader's ballot name across localities and it is in the server-rendered HTML, while analysis
lists say 'independent'. Which rule should the elections pages follow now?"

Options: "Name candidates everywhere (Recommended)" — follow the 2 Dec ruling: ballot names may appear in lists and
server HTML (never a CNP); analysis lists may name independents too. / "Keep browser-only names" — names only in
browser reads on contest and place pages; the edition list and its SSR seed say 'independent'.

Answer: **"Name candidates everywhere (Recommended)"**, with no note.

Scope as implemented: the printed ballot name only, in reader casing, for presidential, local, parliamentary and
European candidates, in lists across localities and in server-rendered HTML. Never a CNP, competitor key, reported
label or any other identifier; no members inside party lists; test fixtures stay name-free or synthetic. It replaces the
28 November rule (an independent reads „independent" in cross-locality lists) and the browser-only name reads.

## Mayors per locality, and "kept"

- 2004, 2012, 2016: the source-declared award (`mandates/final` = 1 at the UAT contest) — verified on production:
  2012 and 2016 cover all 3,186 UATs.
- 2024: no per-UAT declaration is published or archived (census of the raw sources, 2 December). Owner: **by the legal
  rule** — the ranked race's leader (complete roster, final, untied, not annulled; runoff and repeat UATs on their own
  date), labelled as derived from votes under the single-round rule, never as a declared award.
- 2020: per-UAT sources are not archived; shown as not in the data, never derived.
- "Kept" = the same party line in both elections; alliances without a clear line and independent→independent are
  „necomparabil".
