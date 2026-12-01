# Referendumuri: a sixth view on the analysis page — design

Date: 2026-12-01 · Page: `/alegeri/analize?tip=referendum` · Status: for the owner's approval

## Intent

The owner opened the analysis page to the elections before 2020 (30 November 2026) in the order Hartă → referendums →
Curse, and placed the national referendums in **a sixth view of their own** (question tool, 1 December 2026), so each
question's wording sits next to its result.

## What the API serves (dev probe, 1 December 2026)

Eight national referendum days, ten questions:

| Day | Questions | Result (API share) | Validity (served, per day) | County scopes | County turnout rate |
|---|---|---|---|---|---|
| 8 Dec 1991 | 1 | Da 79.11 % | valid, binding | none | — |
| 18–19 Oct 2003 | 1 | Da 91.06 % | valid, binding | 42 | served |
| 19 May 2007 | 1 | **Nu 75.06 %** | valid, binding | 42 | served |
| 25 Nov 2007 | 1 | Da 83.42 % | quorum not met | 42 | served |
| 22 Nov 2009 | 2 | Da 77.78 % / 88.84 % | valid, consultative | 42 | not served (counts) |
| 29 Jul 2012 | 1 | Da 88.70 % | quorum not met | 42 | served |
| 6–7 Oct 2018 | 1 | Da 93.40 % | quorum not met | 42 | served |
| 26 May 2019 | 2 | Da 85.91 % / 86.18 % | valid, consultative | 42 | not served (counts) |

- Each question's wording as on the ballot: `electionContest.ballotQuestion` (67–235 characters).
- No national turnout rate for any day: `registered` excludes voters abroad, `voted` includes them (`includesDiaspora`
  false against true, as the European 2024 day); 1991 serves no `registered`.
- The 2024 (Bucharest) and 2026 (Sânger) referendums are local: not in this view.

## Design

- **The view:** „Referendumuri" joins the view bar after Curse (`tip=referendum`), with three sections (`dupa`):
  `rezultate`, `harta`, `prezenta`. Headline in the views' question form: „Ce au hotărât românii la referendumuri,
  1991–2019". Head per the SEO session's rules for views (title naming the content, noindex like every view).
- **Rezultate:** one block per day, newest first: the date, then each question — its wording as on the ballot, the
  yes/no bar with the API's shares, and the day's validity as served, as a status mark with plain text (owner,
  26 November 2026: no tinted pill): „valid, cu efect obligatoriu", „valid, consultativ", „nevalid: cvorum neatins".
  An invalid day keeps its figures, the mark beside them; nothing is called adopted or rejected beyond what the
  validity says.
- **Hartă:** the share of „Da" by county for one question, chips by day (and question), the same county shapes, five
  navy steps and „nu e în date" dashing as Putere; the API's county shares. 1991 has no chip (national only).
- **Prezență:** per day, who voted and who is on the lists, both nationally (counts only, the base note numbered as
  on the Prezență view) and by county: a rate map where the API serves county rates (2003, 2007 ×2, 2012, 2018), a
  counts table where it does not (2009, 2019).
- **Address:** `referendum=<key>` picks the day and question on Hartă/Prezență: `r2019a r2019b r2018 r2012 r2007b
  r2007a r2009a r2009b r2003` (a/b = the first and the second question of a day, or May and November 2007); default
  the newest. Every key returned (root merge trap); the front door's `analyticsSearch` clears it.
- **Reads:** one browser request for all ten questions' national results, wording and validity (aliased, ~10 aliases);
  one per chosen question for its counties. Nothing on the server render beyond the view's shell. No person's name is
  involved anywhere.

## My calls (owner can override)

- The view's name, headline, section names and the validity wording above.
- Prezență's main view keeps leaving referendum days out (its timeline is elections); this view carries them.

## Non-goals

Local referendums; the referendums on the front door's bands; anything computed from counts (no rate, no validity).

## Checks

Unit: the keys and the address; the folds (shares, validity, counties, rate-or-counts); the notes. Integration
(recorded fixtures): the view in the bar, the three sections, a quorum-not-met day marked, the 2009 counts table. Sol
review, owner's word, pre-push note.
