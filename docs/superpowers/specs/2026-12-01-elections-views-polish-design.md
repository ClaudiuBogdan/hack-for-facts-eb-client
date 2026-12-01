# Hartă, Referendumuri, Curse: polish — design (short)

Date: 2026-12-01 · Page: `/alegeri/analize` (`tip=harta|referendum|curse`) · Status: approved by the owner (question tool, 1 December 2026)

**Intent.** The owner picked a polish pass on the three „before 2020" pieces (question tool, 1 December 2026). I read
them live on Chronos dev at 1440 and 390 px (no console errors, nothing broken) and listed six fixes. The owner
approved all six (question tool, 1 December 2026). This spec records them before any work.

## The six fixes

1. **Curse 2016/2020 note.** Readers see the internal ticket „(cerere către server S11)", and the same sentence shows
   five times (the figures band and the four dashed panels). The fix drops the ticket from the text and keeps the
   sentence once, in the figures band. The four panels say only „Încă nu e în date".
2. **Hartă Putere caption and title.** The caption says „la Camera 2024" for every election. The fix makes it name
   the election shown, e.g. „Partea partidului din voturile valabile ale fiecărui județ, la Consilii județene 2004."
   It adds „Cu un județ ales, localitățile, doar la Camera 2024." only where that is true, which is Camera 2024.
   For a presidential round, the title is „Unde e puternic un candidat" and the caption says „Partea candidatului
   din voturile valabile ale fiecărui județ, la {alegere}." The page `<h1>` and the view's question stay as they are.
3. **„1 localități".** Curse › Cel mai votat counts places with a fixed plural. The fix uses Lingui's Romanian
   plural: „1 localitate", „4 localități", „75 de localități".
4. **2012's Cluj USL list.** In Curse, „UNIUNEA SOCIAL-LIBERALĂ CLUJ PSD+PNL" shows grey as a raw name. The dev API
   probe (1 December 2026) covered every county's mayor races for 2012 and both 2004 rounds. That list is the only
   county-named USL variant, leading or second in 10 races. The fix adds that exact name to the USL line
   (`LIST_LINES` in `lib/lines.ts`): its short name and colour. It adds no pattern, and every other alliance stays
   as served.
5. **Reader casing for names.** The API serves names in capitals. The three views now show them in reader casing,
   display only:
   - candidates (e.g. „CĂLIN GEORGESCU" → „Călin Georgescu");
   - ballot lists (e.g. „ALIANȚA CREȘTIN-LIBERALĂ …" → „Alianța Creștin-Liberală …");
   - places (e.g. „MUNICIPIUL CLUJ-NAPOCA" → „Municipiul Cluj-Napoca").

   The fix reuses the place page's `formatEntityDisplayName`, with party acronyms kept in capitals (PSD, PNL, PD,
   PDL, UDMR, …). Diacritics stay as served and none are added. Tests run on the browser-side display only; nothing
   changes in the data or in what is sent.
6. **One referendum picker.** Referendumuri's Hartă and Prezență sections each have an identical picker, and both
   switch together. The fix shows one picker above the two sections. It still writes `referendum=<key>`, and the
   chips, labels and default stay the same.

## Front door (owner, 1 December 2026)

**Fix 5 reaches the front door too.** The presidential candidates are „named as on the front door": both pages share
one label function (`candidateLabel`). The owner chose to recase inside it, so the two pages keep naming candidates
the same way.

## Non-goals

- New data, or any change to which elections are shown.
- Patterns that join other alliances to a party.
- The Hartă Schimbare and Prezență sections, which stay on their fixed elections.

## Checks

- Unit tests: caption and title per ballot, the plural, the USL entry, the casing (acronyms, small words, hyphens).
- Page tests: one note on 2016, one referendum picker, the presidential title.
- Integration: the existing elections specs.
- Then the Sol review, the owner's word and the pre-push note.
