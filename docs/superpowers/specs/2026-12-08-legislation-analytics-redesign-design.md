# Legislation analytics page: redesign (prototype first)

**Owner's request, 8 December 2026:** "keep working on all the pending work on the legislation work, especially
the analytics page, think how to make it intuitive to use but useful and powerful".

**Status:** prototype at `/development/legal/analytics2`, on live dev data. The owner approved the promotion on
8 December 2026 (question dialog: "Yes, promote it") with all four changes below („No section tabs", „Drop
'Temă' and 'Domeniu'", „Acts list as a tab", „Flux/Stoc in filters"). Plan:
`docs/superpowers/plans/2026-12-08-legislation-analytics-promotion.md`. The push is a separate decision.

## What is wrong today

Seen on dev on 8 December (1280 px and 390 px):

- The page opens on its own vocabulary („Flux", „Stoc", „Felul actului", „Dinamică", „Grilă"), not on a question a
  reader has. Nothing suggests a first question.
- The headline is a long sentence with two grey phrases („toate domeniile, toate temele") for filters that do not
  exist. Two of the seven lens tabs say „în curând".
- The chart in time starts in 1926: 300 acts sit before 1990, so two thirds of its width is empty. The current,
  partial year reads as a collapse.
- The acts list is always under the answer, 25 rows long. On a phone its first column is squeezed to one word a
  line. Its number columns are abbreviations („modif.", „vers.").
- Eight notes in prose close the page. The owner's rule is one marker for caveats ("let the data speak").
- The page does not look like the other analysis pages (`/companies/analytics`, `/procurement/analytics`).

## Goals

1. A reader with no vocabulary gets an answer in one click: ready questions, plain names.
2. A journalist can still ask anything the layer answers: every lens, filter, cross and order stays, and the
   answer can be taken away (link, CSV).
3. One language with the companies and procurement analysis pages.

Non-goals: no new API, no new lens (Temă and Domeniu are not served and are not shown), no status figure
(owner, 25 November: "None for now"), no change to the hub or to the act pages.

Anti-goals: a "questions page" of cards (rejected for the national budget, 2 October); prose between figures;
a figure without its denominator; a total written in the code.

## Approaches

- **A. Polish the current page.** Fix the phone table, zoom the chart, move the notes. Cheap, but the page keeps
  its vocabulary and its own shape.
- **B. The companies/procurement shape, on the same question model (chosen).** The head, the pinned bar, the
  figures, the axis tabs and the years band of those pages, composed over the existing reads and URL keys.
  Promotion is a component swap: the route, its loader, the SEO head and old links keep working.
- **C. A guided page of question cards over a separate explorer.** Closest to what the owner rejected, and two
  pages to keep in step.

B: it is the language the owner chose for analysis pages (2 and 12 October), and it removes the jargon without
removing power.

## The page

1. **Head.** „← Legislație / Analize", the data's date at the right. The headline is the selection in a few words,
   each filter a phrase with its ✕: „Actele publicate" → „Legile din 2015–2024, emise de Parlament". One row of
   controls: the period (a dropdown with presets), „+ Adaugă un filtru", „Filtre" with a count, „Întrebări" (ready
   questions that only set the address), the link, and one marker for every caveat.
2. **Pinned bar.** The selection again, and how the answer is shown: „Tabel · În timp · Încrucișat".
3. **Four figures** of the selection: acts; the fullest year; the share that sets rules (firm placements); the
   share with consolidated versions.
4. **Axis tabs.** „Ce fac" (groups / kinds) · „Emitenți" (families / issuers) · „Tip" · „Versiuni" · „Legături" ·
   „Actele". A row's click filters by it. Uncertain and unplaced stay their own rows. The table goes out as CSV.
   „Actele" is the list of the selection's acts, as a tab (as „Firmele" is): sort by a column's head; on a phone
   the name and the sorted figure, the rest on a line under the name. First page only without sign-in, no export.
5. **Years band**, under every answer: the selection's acts a year, from 1990 unless the reader asks for every
   year; the partial year dashed and named; a click on a year sets the period. Acts before the window and acts
   without a year are counted in words.
6. **Source line** with „Cum am citit cifrele": the layer, its dates and every disclosed limit with its issue.

Population („ce s-a publicat" / „legislația așa cum este") becomes a filter in the panel and a phrase in the
headline, as the companies' state did (owner, 12 October).

## What the reader loses or finds elsewhere (the owner decides each)

- **The section tabs „Caută · Analiză · Modificări" leave this page.** The head has the way back to „Legislație",
  as the companies and procurement analysis pages have; search and changes are reached from the hub. The tabs
  stay on the search and changes pages (owner's section decision, 27 November).
- **Temă and Domeniu are no longer shown.** Today two tabs and a grey phrase say „în curând"; the layer serves
  neither and no date is planned (legislation session, 8 December).
- **The acts list is a tab**, not a band under every answer.
- **Flux / Stoc is a filter** („Ce numărăm") in the panel, not a control above the figures.

## Rules kept

- Counts from the API; shares computed on the page over the denominator the answer carries; bars on a 0–100% track.
- Tip shows „tip nerecunoscut" as its own row (LEG-PDYY). The acts' „felul" keeps the layer's label (LEG-F7RR).
- The acts and links views show only what was read since the view mounted; later pages need sign-in.
- Totals, the layer's id and its dates are read from the answers, never written in the code.

## Address

The existing keys stay (`populatie`, `vedere`, `fin`, `forma`, `cu`, `an`, `tip`, `emitent`, `familie`, `felul`,
`dinamica`, `ordine`). New values only: `vedere=familie` (issuer families), `vedere=acte` (the acts tab).
`vedere=tema|domeniu` read as the default. No key changes meaning, so no redirect is needed.

## Promotion (a later plan, after the owner's yes)

What the real page needs beyond the prototype, so "promote" is an informed decision:

- **English.** The headline is built from Romanian grammar and the model's labels are plain strings. Production
  needs every string through `t` at render, an English headline builder, and both catalogues filled by hand
  (a catalogue note to root first).
- **Server render.** The route loader seeds the production page's reads. The new reads (the families level, the
  cross by family, the years band's series) must be seeded too, or they appear after hydration.
- **Components.** Radix `Tabs` for the axis tabs, as the companies page; the shared CSV formula guard instead of
  a local one; the production page's filter sheet and acts band are replaced, their tests moved.
- **Tests.** The page's unit tests (requests, unavailable state, paging gate), the integration spec, the SEO
  head's canonical for the new `vedere` values.
- **Who.** Opus agents write the production code from this spec and a plan; Codex reviews it (two rounds at
  most); the legislation session reviews; root pushes on the owner's word.

## Future (needs API or data)

- The acts list shows the Portal's label, not what an act is about: a descriptive title in the `acts` view.
- Temă and Domeniu (LEG-HMRP; the labels' export from raw).
- A status figure, after the status redesign (I-27 to I-29).

## Left to the builder

The exact presets of the period menu and of the ready questions; chart heights; the CSV's column names.
