# Stenogram sitting page: prototype rationale

Owner, 10 Dec 2026: "Improve also the stenogram page design." The page is
`/parlament/stenograme/sedinte/$sessionKey`. It has just moved onto the one-line way back
(`stenogram-record-frame.tsx`). The prototype redraws it in the front-door look of the
Parliament main page and the six lists: `RuledFrame`, the hubs' way-home line, a large
title, ruled rows, and neutral chamber marks.

```
/development/parliament/stenogram-sitting?v=a&sesiune=cdep:9095
/development/parliament/stenogram-sitting?v=b&sesiune=cdep:9095
```

Other sittings: `sesiune=senat:senate_stenogram:2026:11:9811:0` (Senate, with printed agenda
headings), `sesiune=cdep:7188` (20 Dec 2012: 411 speakers, 1,195 blocks), and `sesiune=cdep:0`
(not found). `vorbitori` and `interventie` are the real page's keys.

## The two variants

**a: summary first.** The head says what the sitting was:
- the chamber and the weekday;
- an h1 built from the date and the chamber;
- the times, the chairs and the pauses;
- three figures: turns, speakers, and votes on the same day;
- the course of the sitting as a row of jumps (start, pause, end);
- the actions: the source link, copy and print.

The head's right column is the day card: the agenda (the transcript's printed headings, or the
Chamber's published plan) and the same day's votes in that chamber.

Beside the transcript sits **„Cine a vorbit"**, sticky from `lg`. The chairs are listed apart,
then the speakers, most turns first. Each row shows the group and the number of turns, with a
fill bar. The panel is also the speaker filter: a checked name narrows the reading to that
speaker, which replaces the bare select. On a phone the panel stands above the text and shows
five names until it is opened.

**b: document with contents.** A compact head, then a contents rail beside the transcript. The
rail holds, in this order:
1. speakers: a name jumps to their first turn, and a small toggle filters to them;
2. the agenda;
3. the same day's votes;
4. the course of the sitting.

On a phone the rail is a „Cuprins" sheet behind a sticky button that also gives the counts.

Both variants keep the same transcript:
- A turn opens with a head: the printed name (a link when the source resolved a mandate, not
  underlined) and the group in grey. A chair's first turn adds „a condus ședința", once, as a
  fact about the speaker. The notes do not say which turns were spoken from the chair, since a
  member can speak before taking it, so no turn is set apart as procedure.
- Paragraphs are real paragraphs.
- „Consemnare" notes are indented italics with no box. A pause is a rule across the column.
- The start and end notes carry the printed clock times.
- Printed agenda headings open sections.
- Each turn has a quiet link icon to its permanent address, `/parlament/stenograme/$speechKey`.
  In the prototype, a click highlights the turn in place (`?interventie=`).

Kept from today's page:
- the speaker filter, as a list of names with several selectable;
- the excerpt notice (the real `ParliamentStenogramFilterNotice`);
- the official source link, copy and print;
- the per-turn links and the highlighted contribution, with the legacy-key lookup;
- scroll to top (the real component);
- previous and next sitting, and provenance at the foot;
- the loading, not-found, unavailable and failed states (the real
  `ParliamentStenogramFailureNotice`);
- a skip link past the rail in b, whose rail comes before the text in source order.

Dropped, and open for the owner:
- the intervention rail (`parliament-stenogram-intervention-rail.tsx`), the strip of ticks
  beside the text. The speaker list and the course of the sitting cover its jumps;
- the multi-select control. The speaker list replaces it and still takes several names.

## The title

The API serves the sitting's title in English for the Chamber ("Sittings of the Chamber of
Deputies of December 7, 2026"), even on the Romanian page. For the Senate it is letter-spaced
and glued together ("S T E N O G R A M Aședinței Senatului din …"). So the h1 is built from the
served date and chamber, with one whole Lingui message per chamber in the genitive: „Ședința
Camerei Deputaților din 7 decembrie 2026". There is a separate message for a sitting with no
date. The served title appears only at the foot, as „Titlul tipărit la sursă", for citation.

## Reads (all existing queries of the feature)

| What | Read | Scope as shown |
|---|---|---|
| The sitting and its blocks | `useParliamentTranscript` (REST, whole sitting) | the sitting |
| Speakers' groups | `useParliamentChamberComposition('camera' / 'senat')`, matched on `mandateKey` | the mandate's group **today**; older legislatures show none |
| Chairs | `presidingText` plus the „Consemnare" notes that say who conducted, cut before „asistat de" | „named in the transcript's note on who conducted" |
| Course of the sitting | „Consemnare" notes classified by their first words (start, pause, change of chair, end) | the transcript's own notes |
| Agenda | the transcript's `AGENDA_HEADING` blocks; otherwise, for the Chamber, `parliamentAgendasQuery({ sittingFrom = sittingTo = date })` and `parliamentAgendaPointsQuery` | headings: the transcript's own. Plan: „the plan published for 7 and 9 Dec, same day and chamber; it does not say what was debated" (`resolutionStatus: candidate`, `stenogramSessionKey` null) |
| Votes | `parliamentVotesQuery({ chamber, from = to = date })` | „same day and same chamber; the source does not link the votes to the transcript" |

Following `bill-vote-stenogram-context.ts`, no vote or bill is ever presented as debated in
this sitting. 25 Nov 2026 has two Chamber sittings in one day; the votes panel does not pretend
to know which one held them.

## Data gaps (API needs)

1. **Speaker group on the day.** The transcript carries no group. GraphQL `member { groupName
   groupIntervals }` exists, but no client read selects it. Today's roster gives the current group
   only (one member moved from AUR to Neafiliați in April 2025), and nothing for earlier
   legislatures. Wanted: a group on each block, or a per-sitting speaker summary with the group
   as of the sitting date.
2. **Chairs.** `presidingText` names one chair. On `cdep:9095` it names the chair of the second
   part (1 turn), while the chair of the first part had 32 of 62 turns. The client derives chairs
   from the notes' text. Wanted: a served list of chairs per part, as identities.
3. **Time per turn.** Not served; only the sitting's start and end are printed.
4. **Agenda ↔ sitting.** The Chamber agenda's sitting for 7 Dec is a `candidate` with no
   `stenogramSessionKey`. There is no Senate agenda lane.
5. **Votes ↔ sitting.** There is no edge, only the date. The votes register also does not cover
   every year (none for 2012–2013), so an empty day says „we have no votes for this day", never
   „no votes", and the figure is not shown as 0.
6. **Senate text.** The Senate blocks carry no paragraph breaks or spaces between sentences
   („colegi,Vă rog să luați loc.Începem"). The reader shows them as served; today's page does
   the same.
7. **Chair per turn.** The notes say who chaired each part, but not from which turn, so the
   page marks a chair once, not per turn.
8. **Printed name variants.** One person can appear twice („Alexandru Nazare" and „Alexandru
   Nazare – ministrul …") because the filter groups by printed name. Kept, as today.

## Smaller decisions

- The way back is the hubs' „Acasă / Parlament / Stenograme" inside the head. The sitting is the
  h1, so the line needs no fourth item and stays on one line at 360. On the error states there is
  no second „Toate stenogramele" link.
- The front-door surface is white, so the reading text no longer sits grey on grey, and the
  agenda box is gone: its contents moved to the day card (a) or the rail (b).
- The chambers are neutral `ChamberMark`s. Green and red appear only on the votes' thumbs.
- An incomplete capture is a hollow mark and its word next to the chamber, not a tinted badge.
- Jumps scroll instantly, then align again for half a second. A smooth scroll lays out the
  `content-visibility` blocks it passes, and the target drifts.
- The prototype loads the transcript in the browser. The real route seeds it on the server, so
  its SSR HTML carries the debate.

## Language

The prototype's new strings are Lingui macros with Romanian source. Prototypes are not
extracted, so on `lang=en` they stay Romanian. Most ids it reuses from the reader (print, copy,
„Intervenția din link") are among the untranslated ones below, so they stay Romanian too.

The real reader's English gap is a different problem. Its strings are wrapped in Lingui, but the
English catalog holds the Romanian source as the `msgstr` (the extract prefill). This is true for
75 of the 96 ids from the stenogram files, for example „Filtrează după vorbitor" and „Vezi în
stenograma oficială ({host})". The fix is translation, not wrapping.
