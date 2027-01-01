---
version: alpha
name: Transparenta.eu
description: Investigative work surfaces for Romanian public-money transparency
colors:
  background: "hsl(0 0% 99%)"
  foreground: "hsl(0 0% 12%)"
  card: "hsl(0 0% 100%)"
  card-foreground: "hsl(0 0% 12%)"
  popover: "hsl(0 0% 100%)"
  popover-foreground: "hsl(0 0% 12%)"
  primary: "hsl(220 80% 35%)"
  primary-foreground: "hsl(0 0% 98%)"
  primary-hover: "hsl(220 80% 30%)"
  secondary: "hsl(0 0% 96%)"
  secondary-foreground: "hsl(0 0% 10%)"
  muted: "hsl(0 0% 96%)"
  muted-foreground: "hsl(0 0% 45%)"
  accent: "hsl(0 0% 0%)"
  accent-foreground: "hsl(0 0% 100%)"
  destructive: "hsl(0 72% 41%)"
  destructive-foreground: "hsl(0 0% 98%)"
  border: "hsl(0 0% 90%)"
  input: "hsl(0 0% 90%)"
  ring: "hsl(220 80% 35%)"
  sidebar: "hsl(0 0% 98%)"
  sidebar-foreground: "hsl(0 0% 26%)"
  sidebar-primary: "hsl(222 47% 20%)"
  sidebar-primary-foreground: "hsl(0 0% 98%)"
  status-live-bg: "hsl(142 60% 94%)"
  status-live-fg: "hsl(142 70% 25%)"
  status-mock-bg: "hsl(0 0% 95%)"
  status-mock-fg: "hsl(0 0% 25%)"
  status-partial-bg: "hsl(35 90% 93%)"
  status-partial-fg: "hsl(28 90% 28%)"
  status-blocked-bg: "hsl(0 80% 96%)"
  status-blocked-fg: "hsl(0 72% 38%)"
  pnrr-bg: "#fafaf8"
  pnrr-fg: "#1f1f1f"
  pnrr-border: "#1f1f1f"
  pnrr-green: "#b6ff00"
typography:
  page-title:
    fontFamily: Inter
    fontSize: 1.5rem
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.01em
  section-title:
    fontFamily: Inter
    fontSize: 1.125rem
    fontWeight: 600
    lineHeight: 1.4
  body-md:
    fontFamily: Inter
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0.02em
  body-sm:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: Inter
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0.01em
  numeric:
    fontFamily: Inter
    fontSize: 0.875rem
    fontWeight: 500
    fontFeature: "tnum"
rounded:
  sm: 4px
  md: 6px
  lg: 8px
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  "2xl": 32px
components:
  page-shell:
    backgroundColor: "{colors.background}"
    textColor: "{colors.foreground}"
    padding: 24px
  card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-foreground}"
    rounded: "{rounded.lg}"
    padding: 16px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.primary-foreground}"
    rounded: "{rounded.md}"
    padding: 12px
    typography: "{typography.label}"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "{colors.primary-foreground}"
  button-secondary:
    backgroundColor: "{colors.secondary}"
    textColor: "{colors.secondary-foreground}"
    rounded: "{rounded.md}"
    padding: 12px
  badge-live:
    backgroundColor: "{colors.status-live-bg}"
    textColor: "{colors.status-live-fg}"
    rounded: "{rounded.sm}"
    typography: "{typography.label}"
  badge-mock:
    backgroundColor: "{colors.status-mock-bg}"
    textColor: "{colors.status-mock-fg}"
    rounded: "{rounded.sm}"
    typography: "{typography.label}"
  badge-partial:
    backgroundColor: "{colors.status-partial-bg}"
    textColor: "{colors.status-partial-fg}"
    rounded: "{rounded.sm}"
    typography: "{typography.label}"
  badge-blocked:
    backgroundColor: "{colors.status-blocked-bg}"
    textColor: "{colors.status-blocked-fg}"
    rounded: "{rounded.sm}"
    typography: "{typography.label}"
  sidebar-item:
    backgroundColor: "{colors.sidebar}"
    textColor: "{colors.sidebar-foreground}"
    padding: 8px
  sidebar-item-active:
    backgroundColor: "{colors.sidebar-primary}"
    textColor: "{colors.sidebar-primary-foreground}"
    rounded: "{rounded.md}"
---

## Overview

Transparenta.eu turns Romanian public-money data into **investigative work
surfaces**: dense, scannable pages that let public-sector analysts and journalists
find and verify anomalies in public spending. This file is the root design
contract for the whole client. It exists in the
[`google-labs-code/design.md`](https://github.com/google-labs-code/design.md)
format so the YAML tokens above are machine-checkable (structure, broken token
references, and WCAG AA contrast) and the prose below tells agents and humans
*why* each decision exists.

**This is a living document.** When we make a design decision while building, we
record it here — update the relevant section and add a line to the
[Decision Log](#decision-log). The deeper, per-domain handoff specs live under
[`docs/design/`](docs/design/README.md); this file is the layer above them: the
shared visual system, the cross-cutting principles, and the index into the domains.

- **Audience:** public-sector analysts, investigative journalists, and the
  implementation agents building for them.
- **Language:** Romanian-first (primary production language), English via Lingui
  (a study's own text is the exception: see the decision log, 2026-12-07).
- **Stack it targets:** React 19 · TypeScript · TanStack Router · TanStack Query ·
  Tailwind v4 · shadcn/ui (new-york, zinc base) · Recharts/Visx/D3-Sankey ·
  Leaflet + MapLibre.
- **Canonical sources this consolidates:** `src/index.css` (tokens),
  `docs/design/README.md` (foundation), `docs/mock-first-ui-development.md`
  (method), and the eight `docs/design/<domain>/` specs shipped 2026-06-26.

## Design Principles

The non-negotiables. Every page and component is judged against these.

1. **Clean and clear over noisy.** A page surfaces the few things that matter, in
   a strict visual hierarchy, and pushes everything else behind progressive
   disclosure. Three text tiers, not four: a muted label, a strong value, quiet
   metadata. One accent per page. Borders, not shadows. Numbers in tabular figures.
   If an element doesn't change a decision, demote it to metadata or cut it. Dense
   *with signal* is good; noisy is not — density comes from packing relevant
   information efficiently, never from decoration or competing emphasis. The
   **Parliament** and **PNRR** pages are our worked references for this — see
   [Reference Patterns](#reference-patterns-parliament--pnrr).
2. **Work surfaces, not marketing.** Lists, tables, maps, timelines, evidence
   panels, and entity-centric profiles — not decorative dashboards. Scannable
   beats impressive.
3. **Provenance is part of the data.** Every source-derived claim shows its
   source, its publication/retrieval date, and its confidence/coverage caveats
   *next to the result*, never buried in docs. If we can't cite it, we don't
   assert it.
4. **Honest uncertainty is a designed state.** Partial, mock, stale, blocked, and
   name-only data each have an explicit visual treatment. Absence of data renders
   a labeled placeholder, never a blank. Weak or name-based joins are flagged at
   the point of use.
5. **Neutral language, never accusation.** Use `semnal`, `necesită verificare`,
   `diferență`, `concentrare`, `necorelare`. Never wrongdoing labels or guilt
   iconography. A review signal is a prompt to verify, not a conclusion.
6. **Privacy boundaries are structural.** For justice and NGO identity, public
   entities and institutions surface first; individuals are aggregated or redacted
   where exposure isn't essential, and the boundary is explained. This is enforced
   in the Zod schema layer, not just the UI — there is no shape that can render a
   named natural person where the boundary forbids it.
7. **Identity confidence is visible.** When records are linked across sources
   (CUI, SIRUTA, names), the certainty tier — confirmed / candidate / unconfirmed
   / rejected — is shown, and "candidate" matches never masquerade as confirmed.
8. **Mock-first, API-shaped.** Build the best UI before the serving API exists;
   shape mock data like the scraper/source contracts so going live is an adapter
   swap, not a UI rewrite. Join only on stable keys (CUI, SIRUTA, CPV) — never on
   names.
9. **Color encodes status only when redundant.** Any meaning carried by color is
   *also* carried by text, icon, or position. Badges are never the only signal.
10. **Restraint.** Neutral backgrounds, subtle borders, one accent (navy). No
    gradient orbs, bokeh, decorative blobs, or stock atmosphere. No nested cards.
    Large type for page titles only.
11. **Shareable by URL.** Filters, tabs, selected geography, sort, and comparison
    state live in TanStack Router search params with predictable names; the
    default view renders with no params.

## Colors

A high-contrast neutral system with a single navy accent. Color is a status
channel, not decoration.

- **Primary — navy `hsl(220 80% 35%)` (≈ `#1241A1`).** The only brand accent:
  primary actions, links, focus ring, and the first chart series. Dark mode lifts
  it to `hsl(220 80% 64%)` for contrast on dark surfaces.
- **Foreground / background.** Near-black text `hsl(0 0% 12%)` on off-white
  `hsl(0 0% 99%)`. Cards step up to pure white.
- **Accent — pure black/white.** Reserved for the hardest-contrast elements
  (e.g. high-emphasis chips). Not a second brand color.
- **Muted.** `hsl(0 0% 96%)` surfaces with `hsl(0 0% 45%)` text for metadata and
  secondary labels.
- **Destructive.** Used sparingly — this is public-data, not a transactional app.
  Risk/destructive actions are generally kept off these surfaces.

**Status palette (data-trust system).** Each state pairs a tinted container with
a dark label so it reads at AA on any surface and never relies on hue alone:

| State    | Meaning                              | Token pair                            |
| -------- | ------------------------------------ | ------------------------------------- |
| live     | served from a production API         | `status-live-*` (green)               |
| mock     | fixture data, not live evidence      | `status-mock-*` (neutral)             |
| partial  | covered, but with known gaps         | `status-partial-*` (amber)            |
| stale    | live but past its freshness window   | `status-partial-*` (amber) + date     |
| blocked  | source unreachable / access-gated    | `status-blocked-*` (red)              |
| unverified | present but not yet corroborated   | `status-mock-*` + caveat text         |

**Chart colors** are navy-first then neutral steps (`--chart-1…5`): one accent,
then greys, so a series chart never becomes a rainbow. Per-series color is
user-overridable. Maps and charts always ship an adjacent textual/tabular summary.
One recorded exception: the INS series charts draw in `--chart-sky` (4.3:1 on
white, 10:1 on the dark card; Tailwind `chart-sky`) — the dataset page's
chart, the hub's two-line chart and the comparison's first territory. See the
decision log, 2026-09-24.
A **choropleth** uses `--choropleth-1…5`: one navy hue in five even lightness
steps (dark to bright in dark mode); text on steps 1–3 is `foreground`, on
4–5 `background`, which keeps ≥ 4.5:1 in both themes.

**Dark mode** uses the same hues at inverted lightness (`.dark` class, SSR-safe
via theme cookie to avoid FOUC). Source of truth for all values: `src/index.css`.

**PNRR brutalist exception.** The PNRR dashboard runs a deliberately separate
token set (`--pnrr-*`): warm off-white, thick black borders, hard offset shadows,
0 radius, and an electric-green `#b6ff00` accent. It is the one sanctioned
departure from the system — quarantined to PNRR surfaces, never leaking into the
neutral investigative pages.

## Typography

One typeface — **Inter** (variable, self-hosted; Noto Sans is the diacritic/IPA
fallback). No second display font, no Google Fonts CDN. Base 16px / 1.5 line
height / `0.02em` tracking.

| Role          | Token          | Tailwind                          | Use                                   |
| ------------- | -------------- | --------------------------------- | ------------------------------------- |
| Page title    | `page-title`   | `text-2xl font-semibold tracking-tight` | First-level H1 only             |
| Section title | `section-title`| `text-lg font-semibold`           | Section/band headers                  |
| Body          | `body-sm`      | `text-sm`                         | Default operational text              |
| Body (long)   | `body-md`      | `text-base`                       | Reading surfaces (legal acts, prose)  |
| Label / meta  | `label`        | `text-xs text-muted-foreground`   | Badges, captions, source chips        |
| Numeric       | `numeric`      | `tabular-nums`                    | Money, CUI, SIRUTA, CPV, vote counts  |

- Reserve large type for page titles. Operational density comes from `text-sm`
  defaults, not from shrinking everything. The one surface with its own,
  larger scale is long-form reading: see
  [Editorial & long-form (Studies)](#editorial--long-form-studies).
- Codes and identifiers (CUI, SIRUTA, CPV, matrix codes like `POP107D`) use
  tabular figures and appear in provenance/secondary text — never as a record's
  primary human label.
- **Mono only where it is necessary.** A monospaced face is for what is read
  character by character: codes and identifiers, keyboard hints, figures that
  must line up in a column. Words a reader reads as language (labels, captions,
  sentence fragments, navigation) are set in Inter, in sentence case. A mono
  capital caption is a second voice on the page; use one only where it names a
  column of codes or figures, and never for text that continues into a sentence
  or a link.
- All money, dates, numbers, and percentages use locale-aware formatting (Lingui /
  `Intl`), keyed to the active locale — never hardcoded `ro-RO`.

## Layout

Pages are composed as full-width bands or unframed constrained columns. Cards are
for *repeated records, modals, and genuinely framed tools* — not page scaffolding.

**Canonical page shell** (every domain page follows this spine):

```
PageHeader            — H1, status/family badges, breadcrumb
  → CoverageRibbon    — source · freshness · DataStatusBadge · known gaps
    → Primary band    — winner/summary, list, table, or map
      → Tabs / sections (Radix) — detail behind tabs, never a wall
        → RelatedLinksRail      — narrow cross-entity / cross-domain links
          → Source footer       — provenance, retrieval dates
```

**Container widths:**

| Surface                        | Width                          |
| ------------------------------ | ------------------------------ |
| Reading (acts, profiles, prose)| `max-w-5xl mx-auto px-6`       |
| Search / listing with facets   | `max-w-6xl` (two-column shell) |
| Map / geographic discovery     | `max-w-7xl`                    |
| Long-form study (`/studii`)    | `max-w-[84rem]`, rail + content by container query; prose on `max-w-[40rem]` ([Editorial & long-form](#editorial--long-form-studies)) |

- **Spacing** is an 8px rhythm (`xs 4 · sm 8 · md 12 · lg 16 · xl 24 · 2xl 32`).
- **Filter bars** on list-heavy pages are compact and sticky.
- **Geography domains** use the `MapListSync` pattern: a faceted list and a map
  bound to the same filter/selection state.
- A scrollbar gutter is reserved globally so content width stays stable across
  pages and scroll-locking dialogs.

## Elevation & Depth

Flat by default. Hierarchy comes from **borders and spacing, not shadows**.

- Separation is a 1px `border` (`hsl(0 0% 90%)`), not a drop shadow.
- Shadows are reserved for genuinely floating layers — popovers, dropdowns,
  sheets, dialogs, tooltips — using shadcn defaults.
- No ambient/decorative shadows, no glow, no layered "depth for depth's sake."
- Focus is a 2px `ring` (navy) at `2px` offset, visible for keyboard users and
  suppressed for mouse users (`:focus-visible`).
- The PNRR surface is the exception: it uses hard, offset, non-blurred shadows as
  a brutalist motif — confined to PNRR.

## Shapes

- **Radius caps at 8px** (`rounded.lg`). Scale: `sm 4 · md 6 · lg 8`. Sharper,
  more document-like than a consumer app — appropriate for an evidence surface.
- Pills/fully-rounded shapes are avoided except where a shadcn primitive enforces
  its own local style (e.g. switches, avatars).
- PNRR uses `0` radius by design (see Colors → brutalist exception).

## Motion

Motion here is **arrival and orientation, never decoration**. Three things are
allowed to move: content arriving as the reader reaches it, an indicator
reporting where they are, and ambient scene-setting that is not keyed to
anything they do. Nothing else moves. A page where four things animate is a page
where the reader cannot tell which one meant something.

Worked example: the landing rewrite (`src/development/prototypes/landing/`),
where every number below was measured rather than chosen.

### The three rules that are not negotiable

- **The server never sends a hidden state.** Render content visible in the HTML
  and apply the hidden state client-side, *only to elements that are off screen
  at the time*. A reader whose JavaScript fails or is blocked must get all of the
  words. This is not theoretical: an earlier version keyed hiding to the observer
  margin rather than to real off-screen-ness and erased 70px of a figures strip
  about a second after first paint, at one viewport size that the first round of
  checking happened to miss.
- **Any offset trigger is bounded by a clock.** If an entrance fires when a block
  is *N* pixels past the fold, a second observer at the true viewport edge must
  start a timer that reveals it anyway. Without it, a reader who stops scrolling
  inside the offset band is looking at something the observer will not speak
  about again until it moves. Bound every wait, and where two waits chain — an
  offset clock handing over to a decode wait, say — document the *sum*, because
  the constant nobody reads is the one that lies.
- **The first rule is about content, and about state JavaScript has to arrive to
  *undo*.** A decorative `aria-hidden` canvas is not an exception to it but a
  case it never covered: the element ships in the HTML, nothing is hidden, and
  there is no state to undo — there are simply no pixels yet. A reader without
  JavaScript loses atmosphere and not one word. `home-refs.pixel-canvas.tsx` is
  the precedent. The distinction matters because it is narrow: the moment a
  canvas carries information, it is content, and content that only exists after
  hydration is the thing the first rule forbids.
- **Reduced motion keeps the content and drops the flourish.** Not "animate
  faster". Under `prefers-reduced-motion: reduce` the hook must not arm at all,
  so nothing is ever hidden even for an instant, and the CSS must independently
  neutralise every hidden state. Check both halves agree; a rule that hides at
  specificity (0,2,0) is not undone by one that shows at (0,1,0).

### Entrance recipe

The default for a block arriving on scroll. Values are the library's own
recommendations for this pattern, confirmed against our surfaces:

| Property | From → to | Notes |
| --- | --- | --- |
| `opacity` | `0 → 1` | always |
| `translate` | `12–20px → 0` | 12 for text, 20 for a large image |
| `scale` | `0.985 → 1` | optional; never below 0.98 on large artwork |
| `filter: blur()` | `≤5px → 0` | optional, and the expensive one — see below |
| duration | 600–820ms | text at the short end, imagery at the long |
| easing | `cubic-bezier(0.16, 1, 0.3, 1)` | strong ease-out |
| stagger | 70–90ms | capped by a total window (~280ms) so eight siblings do not read as a queue |
| entrance delay | 80–180ms | so a block does not snap the instant it qualifies |

Blur finishes *before* the motion does (≈620ms against 820ms). A picture still
fractionally soft while it settles reads as out of focus rather than as
arriving.

### Trigger geometry

A trigger offset is a **vertical** distance, so it must be bounded by a fraction
of the viewport **height** — never selected by a `max-width` media query alone.
A phone in landscape is wide and short, so a width-keyed breakpoint hands it the
desktop constant against a viewport less than half the height it was chosen for.
Measured, before and after clamping to 35% of viewport height:

| Viewport | Picture top at arrival, before → after |
| --- | --- |
| 1440×900 desktop | 64% → 64% |
| 390×844 phone portrait | 78% → 78% |
| 844×390 phone landscape | **14% → 58%** |
| 932×430 phone landscape | **24% → 65%** |
| 1440×520 short desktop window | **34% → 63%** |

At 14% the reader watched a blank bordered box cover most of the screen and
*then* start arriving — the failure the offset exists to prevent, inverted.

Two consequences. An `IntersectionObserver` cannot be retuned in place, so a
changed offset means a new observer; rebuild on a debounced `resize`, not only
on a breakpoint change. And rebuilding must **skip elements that have already
arrived**, because iOS Safari and Chrome Android fire `resize` when the URL bar
collapses mid-scroll — without the filter, ordinary scrolling re-hides pictures
the reader has already seen.

### Property budget

- **Free:** `opacity`, `transform`, `translate`, `scale`, `rotate`. The
  compositor interpolates these without touching the main thread.
- **Not free:** `filter: blur()`. It can be GPU-accelerated in current browsers,
  but the shader still runs over the whole surface every frame and cost scales
  with **radius × area**. A picture rendering 338×423 CSS px is 1014×1268 device
  pixels at DPR 3 — about 1.8× the desktop surface — which is why the phone gets
  a smaller radius, not the same one. Keep radii ≤ 8px and prefer finishing the
  blur early.
- **`translate`, `scale` and `transform` are separate properties that compose**
  (translate → rotate → scale → transform). That is what lets a JS drag write
  `translate` while a CSS animation owns `transform`, with neither knowing about
  the other. Mind the order: a `scale: -1 1` sits *outside* the transform and
  negates its translation, so a mirrored element needs its direction flipped
  back.
- **Never write a custom property on `:root` during scroll.** It invalidates
  style for everything that could read it. Measured: 25 writes over an 1800px
  scroll took p95 frame time from 18.4ms to 48.5ms at 6× CPU throttle. Write on
  the narrowest host that needs it, where it is free.
- **`will-change` is not a default.** An element with a running `transform`
  animation is already promoted, and adding it changes nothing — measured
  identical layer counts. It *does* become load-bearing under reduced motion,
  where the animation is `none` but JS still writes transforms; removing it there
  dropped 16 composited layers to 11.

### When the population is the cost

Per-element CSS animation is the right default and stops being right somewhere
around a few hundred elements. Past that the expense is not drawing — it is
asking the engine to recalculate style and composite that many elements sixty
times a second, and no amount of staying on compositor properties avoids it.

Measured on the landing's margin field, the same artwork drawn three ways over
the 2.2s its intro occupies, at 1920×1080:

| Renderer | Elements per side | Intro frames | Over 33ms | SSR HTML |
| --- | ---: | ---: | ---: | ---: |
| SVG, 24px module | 494 | 196 | 5 | 281 KB |
| SVG, 12px module | 1,943 | 66 | 27 | 692 KB |
| **Canvas, 12px module** | **1** | **230** | **1** | **137 KB** |

An 8px module was built and dropped on the way: 4,309 elements a side managed
four frames in 2.2 seconds. Note the shape of it — the canvas at 12px beats the
*24px* SVG it replaced while drawing four times the cells, and the SSR payload
falls because thousands of elements with per-cell inline custom properties were
most of the document.

The move costs two things, and both are worth naming before making it. The field
is no longer painted server-side, which is only acceptable for decoration (see
the fourth rule above). And a cell stops being an element, so it cannot be
inspected or targeted by a stylesheet — anything to be verified about it has to
be verified in pixels.

Three disciplines make the swap safe:

- **Transcribe, do not reinvent.** Keyframe stops, easing curves, per-cell delays
  and durations move across unchanged; every constant the two could disagree
  about is *imported from one module*, not copied. Remember that CSS applies its
  timing function between each pair of keyframes, not once across the run — an
  eased-over-the-whole-run port looks close and is wrong.
- **Prove it by diff, not by eye.** Screenshot the same crop from both renderers
  at rest and difference them. Ours came out at one level on one pixel in
  239,400; anything more is a wrong fill, wrong alpha compositing or a half-pixel
  offset, none of which the eye catches and all of which a diff does.
- **Stop the loop.** A rAF loop that runs while nothing moves is the idleness
  cost below, with a main-thread bill on top. End it when the last cell settles
  and verify by CPU profile that the draw function records zero samples at rest.

### Ambient motion must be able to stop

Anything that animates forever — a drifting background, a looping scene — has to
be gated on an `IntersectionObserver` that pauses it when off screen. This will
not move any frame metric and is not meant to: measured against a paused arm,
frame median, p95 and long-animation-frame counts were identical. What it fixes
is **idleness**. With the drift running, the compositor and Viz threads tick at
60Hz drawing nothing; paused, the compositor logged no tasks at all in 37 of 40
runs. Chromium already throttles to ~7Hz past about 2000px below the fold, so
what the gate covers is the band from the fold out to ~1800px — on a long page,
most of the scroll range.

### Library or not

`motion` is a dependency and its `whileInView` is the idiomatic way to do this in
2026. Use it where an animation is genuinely stateful or needs sequencing. Do
**not** reach for it to interpolate two compositor properties a CSS transition
already interpolates, and be aware that it renders its `initial` state into the
server HTML — which is the one thing the first rule above forbids.

## Imagery

Illustration on this system is **cut-out artwork on transparency**, never a
photograph in a box and never a decorative gradient. Allegory generates safely;
real institutions do not — a rendered building that is almost right undercuts the
one thing the platform sells.

### Delivery

```tsx
<picture>
  <source type="image/avif" srcSet={artAvif} />
  <img
    src={artWebp}
    alt=""
    width={760}
    height={1250}
    loading="lazy"
    decoding="async"
    fetchPriority="low"
  />
</picture>
```

- **Everything that configures loading stays on the `<img>`.** `loading`,
  `decoding`, `fetchPriority`, `width`, `height` and `alt` are the image's own
  properties; a `<source>` has no say in them. No `<source type="image/webp">` is
  needed — the `<img src>` *is* the fallback.
- **Every format must be the same crop at the same pixel dimensions.** A source
  whose intrinsic ratio differs changes the framing depending on which format the
  reader's browser supports — a difference nobody would think to look for.
- **AVIF is worth it at roughly a third off**, but only encoded **from the
  original art**. Re-encoding a shipped lossy WebP compounds loss and cost 18
  levels of alpha error in practice against 5 from the source. On cut-outs the
  alpha channel *is* the silhouette, so keep the alpha plane at quality ~90; 80
  saves a little and doubles the silhouette error.
- **Never upscale.** Cap the rendered scale at or below 1 relative to the art's
  own pixels. Chunky source pixels at 1:1 read as a low-resolution asset next to
  crisp type; if a slot needs something bigger, use a bigger silhouette rather
  than a magnified small one.

### What is and is not true about lazy loading

`loading="lazy"` is the right default and does not need replacing with an
`IntersectionObserver`. But its threshold is generous and **images close to the
fold loading before any scroll is correct behaviour, not a bug**: Chromium's
look-ahead is 1250px on 4G and 3000px when the effective connection type is
unknown — which includes localhost, because the network quality estimator does
not sample loopback. Measure distance below the fold before concluding anything.

`decoding="async"` schedules a decode; it does not promise one has happened. If
an entrance animation can fade onto an image the browser has not finished
reading, gate the arrival on `img.decode()` **at the moment the element is
reached**, not at mount — a grace started at mount has already expired by the
time anyone scrolls to a below-the-fold image. Bound the wait, and let a
rejection release it so a broken image never holds its cell blank.

One trap: `width`/`height` do **not** reserve the box when the CSS sets
`width: 100%; height: 100%` on an absolutely-positioned image. The containing
cell's `aspect-ratio` does that work. Write the attributes anyway — they are
true, and they start mattering again the moment the positioning changes — but do
not claim in a comment that they are preventing layout shift when they are not.

## Components

Build on shadcn/Radix primitives in `src/components/ui/` (55 present) before
inventing anything. Prefer `Button`, `Badge`, `Tabs`, `Table`, `Sheet`,
`Dialog`, `Tooltip`, `Select`, `MultiSelect`, `EmptyState`, and the existing
filter tags. Propose a new cross-domain component only when **two or more domains**
need the same pattern.

**Shared data-trust system** (the cross-cutting components that make provenance a
first-class citizen — consolidating under `src/components/data-trust/`; the
NGO mock pages' `src/components/identity/` and `src/components/provenance/`
were removed with them on 2026-10-02):

| Component                | Purpose                                                            |
| ------------------------ | ----------------------------------------------------------------- |
| `CoverageRibbon`         | Page-level source / freshness / known-gap summary band            |
| `DataStatusBadge`        | `live · mock · partial · stale · blocked · unverified` state      |
| `SourceProvenanceDrawer` | Source URL, scraper reference, retrieval/publication dates, caveats|
| `EvidenceLink`           | Inline link to a document, publication entry, or source row       |
| `FreshnessBadge`         | `actualizat la` / `publicat la` / `date până la`                  |
| `IdentityConfidenceBadge`| confirmed / candidate / unconfirmed / rejected, with explanation  |
| `PrivacyBoundaryNotice`  | Why a record is aggregated, redacted, or withheld                 |
| `ReviewSignalBadge`      | Neutral verification prompt — never implies wrongdoing            |
| `RelatedLinksRail`       | Narrow cross-domain links for the current entity/geography/source |
| `MapListSync`            | Synchronized map + result list for geography-heavy domains        |
| `ShareFilteredView`      | Copy-current-view affordance for filtered investigative states    |
| `RequestDatasetAction`   | CTA to request missing or blocked public data                     |

> **Single-owner rule.** Each of the above has exactly one canonical
> implementation and one prop contract. The 2026-06-26 integration review found
> these forked across domains (four `IdentityConfidenceBadge`s, six+
> `SourceProvenanceDrawer`s, three unrelated `CoverageRibbon`s under one name).
> Consolidation is the top design-debt item — see the Decision Log.

**Buttons** use the navy accent on interactive states. **Status badges** use
tinted-container + dark-label pairs (never hue alone). **Cards** are `8px`,
`16px` padding, single-level (no nesting).

## Reference Patterns (Parliament & PNRR)

`/parlament` and `/pnrr` are our worked examples of clean, low-noise UI. New
pages should reuse their **structure and clarity techniques** — that is what
Principle 1 points at.

> **Reuse the structure, not the skin.** Parliament wears a GOV.UK palette (chamber
> greens/crimsons/purples on warm gray `#f3f2f1`) and PNRR wears a brutalist skin
> (`--pnrr-*` tokens, neon `#b6ff00`, `0` radius, hard `2px` black borders, offset
> shadows). Those are **page-level brand identities** and stay on their own
> surfaces. The default skin for every other page is the neutral-navy system above.
> Both reference pages stay clean for *structural* reasons that are entirely
> skin-agnostic — port those.

### Clarity techniques (adopt everywhere)

- **Three-tier text hierarchy, never four.** Muted label
  (`text-xs font-semibold uppercase tracking-wide text-muted-foreground`) → strong
  value → quiet metadata. *Ref:* PNRR `InsightCard` (`PnrrOverview.tsx`), parliament
  `lib/hub-theme.ts`.
- **One accent, used semantically and sparingly.** PNRR's green appears only on the
  active tab indicator, filter chips, and focus rings; parliament carries status in
  a single `w-[5px]` left border, not a background fill. Color is always redundant
  with text/icon/position.
- **Borders, not shadows or gradients.** Flat, bordered cards; shadows reserved for
  truly floating layers. The legacy `PnrrStatsRibbon` gradient was *replaced* by the
  flat `InsightCard` precisely because the gradient added noise.
- **Summary-first, then progressive disclosure.** Lead with 3–4 KPIs; show top-N
  with an expand affordance; collapse routine/secondary items behind a toggle.
  *Ref:* PNRR overview (KPIs → ranked top-5 → map → top-10 beneficiaries), parliament
  `BillPassageTracker` (routine procedural steps collapse).
- **Stacked section bands, one rhythm, no nested cards.** A single `max-w-*` column
  with `space-y-8`/`space-y-10`; sections are flush bands, not cards-in-cards.
- **Tabular figures on every number.** `tabular-nums` so columns don't jitter and
  data reads as data.
- **Inline proportion fill instead of a chart library** for ranked lists — an
  absolutely-positioned bar at low alpha behind each row. *Ref:* PNRR `RankedListCard`.
- **Compact number split** — big amount, small unit (`28.5` / `mld. EUR`) via
  `Intl.NumberFormat.formatToParts`. *Ref:* `pnrr-compact-currency-display.ts`.
- **Theme constants per surface.** Class strings live in a `*-theme.ts` file that
  components import; they never hardcode their own. *Ref:* `src/features/parliament/lib/*-theme.ts`.
- **No-JS tab indicator** — an `h-[3px]` underline toggled by `opacity` on the active
  `<Link>`. *Ref:* `ParliamentTabNav`.
- **Skeletons that match the real layout**, with `aria-busy`/`aria-label`. *Ref:*
  `PnrrContentSkeleton`, `MembersTableSkeleton`.

### Reusable structural components (promote to shared)

These are skin-agnostic — they reference page tokens only for color, so re-skinning
to neutral-navy is a token swap.

| Pattern                         | Reference implementation                                   | Reuse for                                              |
| ------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------ |
| KPI / stat tile                 | PNRR `InsightCard` (`PnrrOverview.tsx`)                     | Every domain landing's headline band                   |
| Ranked leaderboard + fill bar   | PNRR `RankedListCard` / `BeneficiaryValueCard`             | Procurement top authorities/suppliers, investments     |
| Selectable signal tile          | PNRR `AnomalyTile` (`PnrrAnomalyRibbon.tsx`)              | Anomaly/review-signal ribbons                          |
| Stacked segment bar (no chart)  | PNRR `PnrrFundingBar`                                       | Funding splits, absorption, composition                |
| Section card (header band+body) | Parliament `ParliamentHubSection`                          | Any framed content section                             |
| Page frame + back link          | Parliament `ParliamentPageFrame` / `ParliamentBackLink`   | Standard detail-page wrapper                           |
| Clickable card anatomy          | Parliament `VoteChamberVoteCard` / `BillListCard`         | Title band · data columns · metadata footer · 5px accent |
| Detail page shell               | Parliament `MemberProfileLayout`                           | breadcrumb band → hero → sidebar/content grid          |
| Sticky compact header on scroll | PNRR `PnrrHeader` (extract a `useStickyHeader` hook)       | Feature pages with their own full header               |
| Active-filter chip strip        | PNRR `PnrrActiveFilters` / parliament `MembersActiveFilters` | Any list page (renders `null` when empty)           |
| Map + legend + toolbar + sheet  | PNRR `PnrrMapView` + `PnrrMapDetailsDrawer`                | `MapListSync` for `/investitii-publice`, `/ins` |
| Deferred render + CLS guard     | PNRR `DeferredOverviewSection`                              | Heavy below-the-fold sections                          |

When two domains need one of these, lift it into `src/components/` with a
neutral-navy default skin rather than re-implementing per domain — the same
single-owner rule that applies to the data-trust components.

## Editorial & long-form (Studies)

`/studii` is the one surface here that is **read from top to bottom**. A study
is an argument in chapters, carried by prose and figures; the rest of the app is
work surfaces a reader queries. This section is the contract for that surface,
and a **scoped exception** to four rules above: large type is not for the page
title only, the reading column is narrower than `max-w-5xl`, a page does not
open on KPIs, and the study's own words are not in Lingui (decision log,
2026-12-07). Everything else holds: one typeface, one accent, borders not
shadows, radius ≤ 8px, tokens only, provenance next to the claim.

Code: `src/features/studies/components/`. Every class string the surface shares
lives in `study-theme.ts` (the Parliament `*-theme.ts` pattern); a component
that needs a size, a rule or a colour role imports it from there.

### Page skeleton

**The article** (`/studii/<slug>`, `STUDY_ARTICLE_LAYOUT`; the owner's pick of
8 December 2026, prototype `study-page?v=sinteza`) is one wide page, top to
bottom:

```
cover        title (very large), standfirst, byline   | the study's picture + key
reading bar  sticky: „Cuprins · <chapter being read>"  | the chapter's picture; progress line
contents     every chapter with its pixel picture, all drawn alike; the AI notice
highlights   „Câteva date interesante": the territory, then each share as one sentence
chapters     written: picture, „Capitolul N", title, dek, prose | margin (pull-quotes)
             in progress: one row under a hairline
explorer     the call to „Cum arată situația în localitatea ta?"
end          onward rows (methodology, explorer, all studies) and the colophon
```

- **One navigation follows the reader**: the reading bar. Its control is a link
  to the contents without script and opens the same list in a popover with it;
  the line on its lower edge is the reading progress, measured on the article.
  Both are indicators, which [Motion](#motion) allows.
- **The prose holds the measure; the margin beside it** takes pull-quotes (a
  sentence of the paragraph, repeated, `aria-hidden`) and a figure takes both
  columns.
- **What belongs to one study** (its cover picture, its chapter pictures, its
  highlights and pull-quotes) is that study's `ARTICLE`, never the generic
  components' (`docs/studies/README.md`). Pictures are decoration: no axis, no
  count, `aria-hidden`.
- **Every split is a container query, never a viewport breakpoint.** The
  article root is `@container/article`, a figure's view `@container/figure`. The
  window is not the page: the app sidebar and the reserved scrollbar gutter sit
  inside it, so `lg:`/`xl:` would hand a narrow page a wide layout. For the same
  reason never size anything with `100vw`.

**The sub-pages** (catalogue, methodology, explorer, editions) keep two columns
once the page is 64rem wide (`STUDY_LAYOUT`): facts or in-page links in a
12–13rem rail, the subject in the content column (`@5xl/study:`,
`@4xl/content:`).

### Reading measure and type scale

Inter only. The article's scale is `STUDY_ARTICLE_TYPE`, the sub-pages'
`STUDY_TYPE`; interface text stays at the app's sizes. Headings set large pin
the optical-size axis at its largest (`STUDY_DISPLAY`, Inter Display) and
tighten their tracking to match.

| Role | Classes | Notes |
| --- | --- | --- |
| Study title (h1) | `text-[2.75rem]` → `text-7xl` → `text-[5.5rem]`, bold, `leading-[1.1]` | nothing over it: no badge, no kicker |
| Standfirst | `text-xl` → `text-2xl` | the study's subtitle; one sentence |
| Highlights title (h2) / statement | `text-3xl` → `text-5xl` / `text-2xl` → `text-4xl` | the title one step above the statements at every width |
| Chapter title (h2) | `text-4xl` → `text-6xl` → `text-7xl`, bold, `leading-[1.1]` | written chapters only, `max-w-[18ch]` |
| Chapter in progress (h2) | `text-xl leading-7` semibold | see Chapter rhythm |
| Prose | `text-lg leading-8` → `text-xl leading-9`, `text-pretty` | on the measure |
| Pull-quote | `text-2xl leading-8` semibold | in the margin, under a 2px rule |
| Figure title (h3) | `text-2xl` → `text-3xl` | states what the figure shows, as a sentence |
| Note (caption) | `text-sm leading-6` | foreground, not muted: it is read |
| Labels („Capitolul 2", contents numbers) | `text-sm` medium, muted, tabular | the app's label tier |

- No multi-line heading is set tighter than `leading-[1.1]`: under it the comma
  of ș and ț touches the line above.
- **The measure is `max-w-[40rem]`**: about 68 characters of 18px Inter with
  the app's `0.02em` tracking. Do not widen it to fill a screen; put a figure or
  the margin there instead.
- Large type always takes `text-balance`; prose takes `text-pretty`.
- Numbers in prose are `tabular-nums` and `whitespace-nowrap`, so a percentage
  never breaks across lines and matches the same number in the figure.
- No serif, no second display face. A serif for the running prose was
  prototyped and is a question for the owner, not a rule (decision log).

### Chapter rhythm

Rules carry the rhythm, not boxes (`STUDY_RULE`):

- A **written chapter** opens under a full-strength rule (`border-foreground`):
  its pixel picture, „Capitolul N", the large title, the dek, then prose. It is the page's one visual
  transition, so nothing else uses that weight except a figure and the footer.
- A **chapter in progress** is a short entry under a hairline: „Capitolul N"
  on the label line, the title and the one sentence that says what it will
  cover (in the margin on a wide page); no picture. Its `section`, `id` and `h2` are
  always rendered, so an anchor shared early still lands. Seven unwritten
  chapters must never read as seven empty pages.
- The contents draw every chapter alike, written or not: no „în lucru", no
  greyed title or picture (owner, 8 December 2026, while the design and
  layout are settled). Whether to mark unwritten chapters again is decided
  before publication.
- Sections take `scroll-mt-12`, the reading bar's height; a chapter's `id` is
  its `anchor`, and anchors never change after publication.
- The article ends on the onward links (methodology, explorer, all studies) as
  plain rows under a full-strength rule, not as cards, then the colophon.

### Figure anatomy

A figure is a `<figure aria-labelledby>` under a full-strength rule that takes
both columns of the chapter: the drawing and, from `@5xl/article:`, a 17rem
margin beside it for its notes; narrower, the margin folds under the drawing,
in the same order. The view answers to its own width (`@container/figure`).

| Slot | Where | Rule |
| --- | --- | --- |
| Title (`h3`) | above the view, on the measure (`STUDY_ARTICLE_TYPE.figureTitle`) | a sentence that says what is shown; no „Figura 3" label doing the title's job |
| View | under the title, the drawing's full width | `StudyFigureView`: the static view is server-rendered; a figure with an interactive view swaps it in, in the same reserved box, once near the viewport. A view whose only interaction is a native control (the coverage figure's tabs) is one view, the same on the server and in the browser |
| Table | directly under the view | `<details>` „Vezi datele ca tabel": the accessible alternative, works without script, scrolls inside itself |
| Caption | top of the margin (`figcaption`) | one or two sentences: what to look at and what the figure does **not** show |
| Sources | under the caption | one per line: publisher and title as the link, the edition after it |
| „Verifică datele" | under the sources | one link to where the figure's numbers can be checked. Today that is the figure's first claim on the methodology page (`#cifra-<id>`); when the tested links into Transparenta's own analytics exist (`docs/studies/TRACKER.md`, iteration 7) the slot takes those and the methodology link stays on the numbers in the prose |
| Download | under „Verifică datele" | ships only when every source's reuse terms are verified (`docs/studies/README.md`). While one is `unverified`, one line says the data cannot be downloaded yet and why. Never a disabled button |

- **Static and interactive are one skeleton.** Both views are built from the
  same component with the same classes; an interactive control occupies a slot
  the static view already draws (the figure's key becomes its buttons). Measure
  the box with script off and after the swap at 390 and 1440: the heights must
  be equal. A `min-h-*` reserves nothing by itself.
- A key is part of the view, above the marks; values are written on or beside
  the marks, so the figure reads without the key and without colour.
- Controls are bordered `rounded-md` toggles of at least 36px, never pills.
- Maps and wide charts may take the whole content column (title above, notes
  under) when the drawing needs the width; the slots and their order stay.

### Claims

A number in the prose comes from the study's claim ledger (`<Claim id>`), never
from the text. It is set semibold with tabular figures and a **dotted
underline**, and it is a link to its own row of the methodology page, where the
count, the definition, the limits and the sources are. Dotted, in the text
colour, so a paragraph with five numbers does not become a paragraph of navy
links; hover turns it navy. Without script it is that link; with script a
plain click or Enter opens its card instead (a popover: the value, its measure
and period, the count behind a share, where, what the number does not say, its
sources, and the link to its row), so a reader checks a number without losing
their place. A modified click still opens the row.

On the methodology page the row or source arrived at is tinted: `target:` covers
a full page load, and `useLocationHash` covers the click from the article, which
is a client-side navigation and never sets `:target`. Each claim shows value, code, what it measures, where, its
limits (behind a left rule) and the count behind the share, and each source id
links to its entry.

### Study colour roles

A colour means one thing through a whole study — in a map, a bar, a key and a
table. Roles map onto existing tokens (`STUDY_PLACE_ROLE`, `STUDY_MARK_ROLE`);
a figure never picks a colour of its own.

| Role | Token | Also told apart by |
| --- | --- | --- |
| City core (the municipality inside its limit) | `choropleth-5` | its value written on the mark; first position |
| Surroundings (localities listed around it) | `choropleth-3` | adjacent to the core, labelled in the key |
| Rest of the country | `chart-5` (neutral) | last position; never competes |
| Resident population (counted where people live) | solid `choropleth-5`: filled mark, solid line | shape |
| Registered population (address in documents, *domiciliu*) | the same hue, open: hollow mark, dashed line | shape |
| Observed (a source reports it) | solid | shape |
| Inferred (the study deduces it) | dashed outline, no fill | the word „dedus" beside it |

- One hue. Place is carried by the navy ramp's lightness; **what kind of
  number it is** (resident or registered, observed or inferred) is carried by
  the mark's shape, never by a second hue.
- Text on `choropleth-5` is `text-background`; on `choropleth-3` and `chart-5`
  it is `text-foreground` (the choropleth rule under [Colors](#colors)).
- Two measures with different reference periods are never drawn as a series,
  and a caption says so when they sit in one figure.

### Draft and translation notices

- **Draft study.** A band in the `status-partial` pair at the top of every page
  of the study, on the page's own columns: „Ciornă" in the rail, the sentence in
  the content column. In the catalogue the entry carries a „Ciornă" badge. A
  draft renders only under `yarn dev`; the band is for the reviewer.
- **Chapter or page in progress.** In the article, for now, a chapter in
  progress is told only by its shorter row (see Chapter rhythm). The explorer
  placeholder says it in its sentence.
- **No badges over or beside a title** (owner, 8 December 2026): not on the
  study's cover, a chapter, the explorer block or a sub-page. A badge stacked on
  a heading reads as noise; status is said in words, on the label line or in
  the sentence under the title. The catalogue's „Ciornă" badge on a list entry
  is the one exception.
- **Untranslated study.** An English reader gets the Romanian text with
  `lang="ro"` on the article and one line under the header facts, marked
  `lang="en"`, behind a left rule: the study is in Romanian only for now.
- These are the data-trust states of [Data Trust & Provenance](#data-trust--provenance);
  none of them is a toast, a modal or a dismissible banner.

### Mobile

- One column. Order: draft band, cover (the picture under the byline), reading
  bar, contents (two columns from `@5xl/article:`), highlights, chapters. A
  pull-quote marked for phones opens its paragraph instead of sitting beside it.
- A figure is: title, view, table toggle, then caption, sources and „Verifică
  datele" under a hairline. The margin never becomes a side-scroll.
- Page padding is `px-5`; the title drops to `text-[2.75rem]`. Prose stays 18px.
- Nothing scrolls sideways at 390px. A table that needs more width scrolls
  inside its own box; the methodology ledger folds its third column under the
  second instead (`@2xl/content:`).
- Controls in a figure are at least 36px tall and wrap.

### Dark mode

- Tokens only, so both themes come for free: the choropleth ramp inverts (the
  core is the brightest step on dark), `chart-5` becomes a dark grey, the
  full-strength rule is `foreground` in both.
- Check every figure in dark: label contrast on each role, and that core,
  surroundings and rest are still three distinct steps.
- No `dark:` overrides in study components and no hard-coded colour.

### Do / Don't

**Do** keep prose on the measure and give the extra width to figures and their
notes · put caption, sources and „Verifică datele" beside the figure · take
every number from the claim ledger · reuse the colour roles · label a draft, a
chapter in progress and an untranslated study in words · keep the static and
interactive views one skeleton · check 390px and dark before calling a figure
done.

**Don't** frame chapters, figures or catalogue entries as cards · tint a figure
band or add a gradient to make it „feel" editorial · open a study on a KPI
strip (four shares with four reference periods side by side invite the
comparison the text warns against) · centre long-form headings or set
decorative chapter numerals · add a second hue for a second category when a
shape will do · write interface text (labels, actions, notices) into the
`{ ro, en }` records, or study text into Lingui · invent a number, a rounded
headline figure or a derived statistic the ledger does not carry.

## Do's and Don'ts

**Do**

- Lead with 3–4 headline KPIs, then progressive disclosure; collapse routine or
  secondary items behind a toggle.
- Hold a strict three-tier text hierarchy (label → value → metadata) and tabular
  figures on all numbers.
- Reuse the Parliament/PNRR structural patterns (stat tile, section card, ranked
  list with fill bar, chip strip, layout-matching skeletons) — see Reference Patterns.
- Show source, date, and confidence next to every claim.
- Render explicit states for partial / mock / stale / blocked / name-only data.
- Keep status meaning in text + icon + position, with color as reinforcement.
- Use tables for comparison, lists for scanning, maps for distribution, timelines
  for lifecycle/order.
- Put shareable state in the URL; let the default view render with no params.
- Reuse the data-trust components and the canonical page shell.
- Render content visible from the server and hide it client-side only, only when
  it is genuinely off screen.
- Bound every offset trigger with a safety clock, and document the *sum* when two
  waits chain.
- Gate anything that animates forever on visibility, so the page can reach idle.
- Ship illustration as AVIF + WebP through `<picture>`, encoded from the original
  art, at identical crops and dimensions.
- Settle the animations before reading any contrast result.

**Don't**

- Don't nest cards, add gradient/bokeh/decorative backgrounds, or use radius > 8px.
- Don't add a fourth text-emphasis level or a second accent hue per page, or a
  second display font.
- Don't set words in mono, or in tracked mono capitals, when plain Inter says the
  same thing; keep mono for codes, key hints and aligned figures.
- Don't spread the PNRR brutalist skin or the Parliament GOV.UK palette beyond
  their own surfaces — reuse the structure, re-skin to neutral-navy.
- Don't reach for a chart library when an inline proportion fill conveys the
  magnitude.
- Don't present a ratio/KPI as currency, or sum mixed-currency values into a fake
  total.
- Don't link two records without showing *why* they're connected (shared CUI,
  source ID, dates) — and flag weak/name-only joins.
- Don't name or make searchable a natural person where the privacy boundary
  forbids it.
- Don't let mock data read as live evidence — `DataStatusBadge` must say `mock`.
- Don't hardcode `ro-RO` or bypass Lingui for any user-facing string, including
  SEO/head metadata. (One exception: a study's own prose and metadata, decision
  log 2026-12-07; its interface text stays in Lingui.)
- Don't ship a hidden state in the server HTML — not for text, and not via a
  library's `initial` prop.
- Don't select a vertical trigger distance with a `max-width` media query; a
  landscape phone is wide and short.
- Don't write a custom property on `:root` during scroll, and don't add
  `will-change` next to an already-promoting animation.
- Don't animate `filter: blur()` on a large surface, or exceed ~8px; the shader
  cost scales with radius × area.
- Don't upscale cut-out artwork, and don't re-encode a shipped lossy image into
  another lossy format — go back to the original.
- Don't pair a hard-coded background with an inherited foreground, or trust a
  `text-*/50` caption to pass AA.

## Accessibility

Target **WCAG 2.2 AA**. The obligations below are the ones this system keeps
getting wrong; the rest is the usual semantic HTML and Radix primitives that
shadcn already gives us.

### Auditing

```bash
node scripts/audit-page.mjs '<url>' --scope '[data-dev-marker]'
```

Two things that script does are the difference between a real result and a
comforting one, and both were learned by getting it wrong first:

- **Settle the animations.** axe files an element caught mid-fade as
  `incomplete` rather than as a violation. The same page reported **3**
  colour-contrast failures with entrances running and **21** with
  `prefers-reduced-motion` forced. A sevenfold undercount that looks clean.
- **Scope to the surface under test.** A prototype renders inside the real app
  shell, so most findings belong to the sidebar and the shell footer. Of 41
  violation nodes on the landing page, **19 were the shell** — report them
  separately rather than dropping them or claiming them.

Automated coverage is partial. Deque's own figure for axe-core is about **57%
detection** on their dataset — not a compliance score, and no automated tool can
determine conformance. Keyboard order, focus restoration, whether a screen
reader's announcement makes sense, and whether an entrance is disorienting are
outside what any of this sees.

### Colour

- **A hard-coded background needs a hard-coded foreground.** A button painted
  `bg-[#3565c4]` that lets its text take the variant's foreground agrees with
  that background in exactly one theme; in the other it resolved to `#1a1a1a`
  and measured 3.15:1.
- **A fraction of a colour is a fraction of its contrast.** `text-*/50` on a
  10px caption cannot pass AA — and check the base token first, because if the
  token at full strength is already marginal (ours measures 4.34:1 on the muted
  card) then every step below it fails by construction and no amount of nudging
  the opacity helps.
- Below 18pt the requirement is **4.5:1**, not the 3:1 large-text allowance. Most
  of our micro-labels are 10px.

### Landmarks

- **One navigation landmark per region, with a unique role + accessible name.**
  Two `nav`s both named "Legal" are indistinguishable in the landmark list, which
  is the one place landmarks are actually used. Prefer a single named `nav` with
  headings inside over one landmark per column.
- `display: contents` on a landmark is safe in current browsers — the role and
  name still resolve — which makes it the right way to add a landmark without
  disturbing a grid. Verify rather than assume; this was historically broken.

### Recorded exceptions

An exception is a decision, and it belongs here rather than in a silent audit
diff. Currently: the landing page's mono captions (`text-muted-foreground/50`
through `/70` at 10px, 21 elements, worst 1.95:1) are **knowingly below AA**. The
judgement is that they are secondary to the information beside them. Noted
against it: two of the twenty-one are footer column headings, which name a
navigation group rather than decorate it. The exception covers what exists; it
is not a pattern to extend (Typography: mono only where necessary). The hero's
shortcut label left this list on 2026-11-22, rewritten as plain text at AA.
The footer's source line and copyright line left it on 2026-11-23 (the first
removed, the second plain text), and its two column headings went to full
`text-muted-foreground`.

## Data Trust & Provenance

This is the product's spine, so it gets its own contract beyond the component list.

- **Three-or-more sources per entity.** A single CUI can carry ONRC identity, ANAF
  fiscal status, SEAP procurement, AMEPIP/MFin financials, PNRR grants, and court
  references — each with its own retrieval date and trust level. The UI must let a
  reader trace any figure back to one source.
- **Lineage mode is explicit.** Source metadata carries `mode: live | sample |
  mock`; a sample/mock value can never be silently promoted to evidence.
- **Coverage gates are pre-computed.** Aggregate responses carry their own
  coverage grade / capability gate so the UI can annotate or gate a view without a
  second request.
- **Freshness is derived, not invented.** "Up to date" is computed from the data
  period the source actually published — we do not fabricate a "last sync" field.

## Mock-First Contract

(Full method: [`docs/mock-first-ui-development.md`](docs/mock-first-ui-development.md).)

- Each feature lives under `src/features/<domain>/` with `api/<domain>-api.ts`
  (dispatcher), `…-api.mock.ts`, `…-api.live.ts`, `mocks/fixtures/`, plus a Zod
  schema in `src/schemas/<domain>.ts`. The dataset is registered in
  `src/lib/scraper-references/catalog.ts`.
- Dispatch is `isMockDataEnabled('<dataset-id>')` — controlled by
  `VITE_USE_MOCK_DATA` (global) or `VITE_MOCK_DATASETS` (comma-separated
  allowlist). Unset = fail loudly, never silently return empty.
- Going live = implement `…-api.live.ts` (map server DTO → the same Zod schema),
  drop the `assertLiveApiAvailable()` guard, flip `apiReady` in the catalog.
  Fixtures stay as test backing data.
- **Field names match the scraper's serving columns exactly.** Don't invent
  fields; if a UI decision needs a field not in the source, mark it an assumption
  and verify against the scraper project.

## Domain Map

Eight domains shipped mock-first on 2026-06-26. Each has a full spec under
`docs/design/<domain>/` (`ux.md`, `design.md`, and per-feature files). Update the
domain spec first when a domain decision changes; reflect cross-cutting changes
here.

| Domain              | Route                  | Spec                                   | Anchor / signature concern                          |
| ------------------- | ---------------------- | -------------------------------------- | --------------------------------------------------- |
| NGOs                | `/ngos`                | `docs/design/ngos/`                    | Identity tiers; name-only refs zone; CUI spine      |
| Public companies    | `/public-enterprises`, `/public-enterprises/$cui`, `/public-enterprises/authorities/$cui` | `docs/design/public-companies/` §12 | Control edge ≠ ownership; missing ≠ zero; no national totals |
| Legal               | `/legislation`         | `docs/design/legal/`                   | Monitorul Oficial evidence; citation resolution honesty |
| Elections           | `/alegeri`             | `docs/design/elections/`               | Results ≠ roll-call votes; candidate names as source only |
| Justice             | `/justice`             | `docs/design/justice/`                 | Structural privacy: no party named, persons counted; case pages unindexed |
| Procurement         | `/procurement`         | `docs/design/procurement/` (its `README.md` first) | Two populations, never added; a ceiling is no purchase; unknown is not zero |
| Public investments  | `/investitii-publice`  | `docs/design/public-investments/`      | SIRUTA spine; `AmountWithEvidence`; map+list         |
| Statistics (INS)    | `/ins`          | `docs/design/statistics/`              | 27-vs-1,898 dataset gap; coverage-gated map levels   |

**Cross-domain join keys (safe):** `CUI` (entities/fiscal/procurement/grants),
`SIRUTA` (geography/investments/INS), `CPV` (procurement categories), `ECLI`
(jurisprudence), `document_id` (legal acts), `id_angajament` (PNRR). **Never
auto-join on names** (NGO ↔ company, candidate ↔ official, supplier ↔ supplier).

## Decision Log

Append-only. Newest first. Each entry: date · decision · why.

- **2026-12-28 — The audit reports' list opens with a search, and every control says its
  own state.** `/audit-reports`: whose report comes first (a field over institutions'
  names), then county and year as buttons that show the value chosen with its own ✕, then
  the kinds as boxes that say what each audit asks and how many reports it has under the
  other filters. A report is one compact row with one button per file. The notes on the
  list stand behind the day it was read, and in full where nothing is found. The rows
  follow their own list's width, so the institution's page uses the same parts.
  *Why:* the owner asked for a cleaner page with controls that are intuitive and useful;
  a reader comes for one institution. The sentence headline of `/ngos/registry` was not
  taken: four plain questions are quicker to use as visible controls.
- **2026-12-31 — PNRR says what is worth checking, and never what is wrong.** The tab of
  the coloured warnings becomes „Ce merită verificat": four comparisons of the ministry's own
  figures, each with its harmless reason, a count and no sum of money. One picture carries
  them and every project: what is done (dark) above what is paid (blue), on one scale with a
  line at 100%; a percentage nobody published is a dashed bar, and the key names the two
  dates the bars stand for. No red, no word of risk, here or in the panels, the filters and
  the export. „Finished" is the ministry's state everywhere, not a percentage. The help is
  one page of short answers in the order a first visitor asks, with the release's figures.
  *Why:* readers took a count of warnings for a verdict, and could not tell what „paid" was
  a percentage of, nor of which month.
- **2026-12-29 — The awarded contract, the institution, the supplier and the front door
  of procurement take their shorter shapes.** The contract's page stands on bands with a
  menu: how it was won, and where it is among its institution's contracts, in its category
  and between the two parties. The institution's and the supplier's pages have the same
  six bands, the roles swapped, with contracts gathered by notice. The front door sets who
  buys beside who sells, under one choice of money, and lists the largest contracts once.
  These last three explain their terms once, at the page's end. *Why:* the pages were long,
  said the same thing in several places, and did not say how a firm was chosen nor whether
  a contract is large for its institution. Details, in `docs/design/procurement/features/`:
  `contract-award-page.md`, `profile-pages.md`, `home-page.md`.
- **2026-12-24 — A final vote's page says which chamber adopted the bill, and on whose
  word.** In the line under the counts: „Adoptat de Senat, potrivit fișei proiectului pe
  senat.ro", by the rule of the share card (`features/parliament/lib/final-vote-record.ts`).
  A bill has a record in each chamber; the site named is the one whose record holds the
  step, the voting chamber's own first. Everywhere else the sentence of the counts
  stands, for a joint sitting too: no third wording. It stays as wide as that sentence,
  so nothing beside it moves.
  *Why:* the counts do not say whether a law had the majority it needs, and one chamber's
  vote makes no law.
- **2026-12-24 — A public enterprise's share card says whose it is, its sales by year
  and what was left of them.** The sales are the company card's own, under the company
  page's gate; the profit or the loss stands under them in the same size and colour, for
  it is half of what a reader wants, and nobody is judged; one of zero is neither. An enterprise of a ministry
  names it as everybody does, from a list by hand; any other says where it is. No share
  of the state: the sources give a control, not an ownership. The section's card comes
  where any source has the enterprise out of business (one list: the register's code
  „funcțiune"; of the notes in its file only those pass that say nothing of a firm's end,
  by the register's own list), where the sales are older than
  two years, and where the result is larger than the sales, which wants an explanation.
  An authority with enterprises keeps the section's card: nine in ten control one or two,
  and nothing may be summed. Code: `src/server/share-images/{adapters,templates}/
  enterprise.*`, `src/features/public-enterprises/lib/enterprise-share.ts`.
  *Why:* the sales alone do not say how a firm of the state does, and the figures of one
  in insolvency would read as those of a firm at work.
- **2026-12-24 — A place's INS share card: its shape and three counts, each with its own
  time.** Its population by domicile stands large, with INS's own limit under it
  („inclusiv cei plecați din țară"); below, the employees who work there, by INS's rule
  not those who live there, and its homes. All three or the section's card: one that is
  missing, marked by INS or old takes the card with it. The registered unemployed, a share
  that wants an explanation, stay on the page. No figure stands for another year than it
  says, none is set against another, and no place is compared with one. Code:
  `src/server/share-images/{adapters,templates}/ins-place.*`.
  *Why:* a shared place says where and how large it is, before anybody opens the page.
- **2026-12-24 — An INS set's share card says one figure that needs no explanation;
  every other set keeps the section's card.** The titles are written by hand, for the
  sets that the site's own pages lead to and some more (178): INS's own name up to its
  breakdowns, with the letters it leaves out, but for a word that is untrue of the
  country; a set INS renames loses its card until somebody reads the new name. One
  figure for the whole, or for the part the address names, never one the page had to
  pick; what it was a year before, and one slim column a year from edge to edge, all
  from zero. The drawing begins where the figures are of one kind: after the last change
  of rule INS's notes tell of, and for money after the old leu. Without two such years
  there is no drawing, and the figure is larger. A note in INS's sense stands under a
  figure that is read as another one without it („inclusiv cei plecați din țară",
  „estimare dintr-o anchetă statistică", „în prețurile fiecărui an"). Code:
  `src/server/share-images/adapters/{ins-dataset,ins-set-*}.ts`,
  `templates/{ins-dataset,kit/series}.tsx`.
  *Why:* INS's names are long and its sets have up to eight axes: a card made from any
  of them by rule named a part as the whole, or drew a new way of counting as a fall.
- **2026-12-24 — Above a share card's name stands what the name does not tell.** Over
  „PNRR" that it is the recovery plan and the EU's money; its source is the ministry's
  address, for the short name says little and the full one has no room. Over a ministry
  that the sum holds the institutions under it, where its main report is shown; over any
  other central institution what it is („Agenție", „Instituție publică"). An account of
  the state's that the register lists among them has no such line. Code:
  `src/server/share-images/adapters/{entity,pnrr}.ts`.
  *Why:* a reader who knew nothing of the site could not tell what the four letters
  were, nor whether the money was the ministry's own.
- **2026-12-24 — A final vote's share card draws the hall, a bill's its way; and where
  the steps, the title and the count do not tell one story, the section's card comes.**
  Both open with what the bill is about, in the words of its own title without those
  every title begins with, at the fullest length that fits. An article is left out only
  where its act is changed: to repeal an article is not to repeal the act; and never
  where the words between hold another verb or another act. An ordinance keeps its
  official name, and is approved or rejected by the text that was adopted, which may say
  the other thing than the title; where the Chamber's record is silent its committees
  are the witness, if they asked for the approval in the ninety days before. The vote: a
  bar as wide as the hall, those for at the left and those against at the right, in
  tones of one colour; the larger side carries every count in words („205 pentru", „29
  împotrivă, 1 abținere"), so a crop to the centre square loses none, and a zero is left
  out where there are others. An outcome stands over it only where it is sure: „Respins"
  by the count, „Adoptat" where the chamber's own record of the bill says it of this
  vote and the count agrees (`features/parliament/lib/final-vote-record.ts`); of a bill
  on an ordinance only where the record says that the adopted text does what the title
  says, and never beside „Respingerea", which at a glance would read as the opposite.
  Nor over the filed title where the record prints another one of the adopted text, cut
  off or in words the card cannot show: „Anularea amenzilor" is not what was adopted.
  Where only the other chamber's record holds that step, the foot names both sites
  („Surse: senat.ro, cdep.ro"), the voting chamber's own first.
  Without the chamber's record more than half of all seats must be for; a change of the
  Constitution always needs the record. The bill: where it is now or how it ended, and
  three steps, the first chamber, the deciding one, the law, in the order they happened;
  the step it is at has a dashed frame, as an unfinished year has. A law that came back,
  asked by the President or challenged at the Constitutional Court, has its chambers by
  name and no more: of a second round the source writes the decisions in words, late, or
  not at all. A chamber that let its term pass is „fără vot" on the day the term ran
  out. Two chambers that wanted opposite things of an ordinance say what: „aprobare",
  „respingere"; that a text changed on the way is left out. A law is about the title
  that was adopted, where the record gives it whole; where the card can show neither
  that one nor its beginning, the section's card comes. A small figure the source prints as
  a plain one („art. 29 1") names no article. A bill the Chamber handed to the Senate is
  „Trimis la Senat", with no word of what came of it: the Senate takes it up under
  another number. Without a step in twelve months the card says when the last one was,
  for an old status reads like news; and of a bill on its way whose record was read more
  than thirty days ago, on which day („la 17 iun. 2026: în comisii"). A final vote later
  than the last step: the section's card, unless the bill has a law's number. No
  forecast, no initiator, no group and no party colour. Code:
  `src/server/share-images/{adapters,templates}/{vote,bill}.*`,
  `adapters/{bill-steps,bill-subject}.ts`.
  *Why:* compared with the records of 6,060 bills and 5,632 votes, the title alone said
  „aprobarea" over 86 laws that rejected the ordinance, and a count alone is wrong for
  laws that need more than half of all seats. A card that is missing costs nothing.
- **2026-12-24 — The national budget, the PNRR and a company have a share card each,
  for one question a reader would ask.** Budget: „of 100 lei, how many go on what?" The
  parts are the page's own whole lei, and the bar takes the height of the figure; the
  year's total stands only where the lines are missing. A third part is named from 10
  lei on, where its words fit at 28 px. „Asistență socială" reads
  „pensii și alocații" and „Cheltuieli de personal" „salarii", after the page's own
  explanations. PNRR: „how much of the money has come?" The plan's total, and what
  Romania has received filling its part of the bar, with its day where that is the day
  the page prints, and what is still missing quietly at the right; no project, component or beneficiary (the components are shares of the listed
  funding, not of the plan). Company: „how large is it, and does it grow?" The turnover
  („vânzări (cifra de afaceri)", for some read the page's term as profit) and five years
  of it as columns, on the companies' ground; the sign where there is one year only.
  The figure is of the last year with a turnover, and a firm with none in the years
  shown has the section card. The amounts of one row of columns, an institution's too,
  stand all in the unit of the largest: „984 mil." beside „3,85 mld." reads as the
  larger. A year without data is quieter than a zero. No profit or loss, and no public money: a sum over „2007–2011 și fără an"
  says nothing without the page's notes. Code: `src/server/share-images/{adapters,
  templates}/{national-budget,pnrr,company}.*`, `templates/kit/statement.tsx`.
  *Why:* the old cards set six figures beside one another, and at the size of a chat
  none of them was read.
- **2026-12-24 — An institution's share card draws its own figures; a place shows
  what its money went to, any other institution its years.** The line above the name
  says whose money it is („Primăria comunei · județul Ialomița") or where an
  institution with a name of its own is. The amount has three digits and its size
  written out („2,29 miliarde de lei"), and stands in full below a million: at the size
  of a chat „mil." and „mld." look alike. A town hall or county council: its shape in
  white among its neighbours, and across the foot a bar of 100%: up to three chapters
  by a short plain name, the same on every card („educație", not the budget's own
  „Învățământ"; „social" for „Asigurări și asistență socială"), the third only
  from 12%, and „restul" at the right margin, smaller and softer, for it is the
  largest share and says the least. A part that cannot hold its own words goes into
  the rest, and where less than a fifth is left to name there is no bar. Any other
  institution: five periods at most as columns from zero, each with its amount; the
  unfinished year is hatched in a dashed frame, and the line names its months
  („ianuarie–noiembrie 2026") or, when they are not known, says „până acum" (the
  pages keep „(parțial)"); a quarter of the running year is whole only with its three
  months. A view of a part of the money says so under the period: „doar o parte: un
  singur finanțator", „fără instituțiile subordonate"; a part without figures has the
  section's picture, for „no data" is said of an institution. The line under a figure
  keeps 12 px from the tail of its comma. An address without a period shows the last
  year with figures, never „no data" of an institution that closed. A crop to the centre square
  never cuts a number. A drawing with values stands over a strip that holds the brand
  and the source. Code: `src/server/share-images/{adapters,templates}/entity.*`,
  `templates/kit/`; shapes: `yarn share:places`.
  *Why:* a reader took the county's budget beside its city's for an error, because
  nothing said whose it was. Nine in ten other institutions spend almost all in one
  chapter, where a bar would say „100%".
- **2026-12-23 — A share card is one strong flat ground, a few bold words and one
  large simple drawing.** The picture a shared link shows (Open Graph): the words
  start on one axis (x = 300, inside the centre square some apps crop to), in
  Inter up to Black; the ground names the domain (money blue, statistics sky,
  Parliament violet, law purple, one more tone for each other section); drawings
  are flat, in the ground's one lighter tone, white only for a real place; the
  brand stands at the foot. A main section's card carries its name, one line in
  plain words and one sign, whole and without values. This look is for the pictures
  only; the pages keep the neutral-navy system. Code: `src/server/share-images/templates/kit/`,
  `src/lib/share-cards.ts`; `yarn share:cards` draws the ready-made files.
  *Why:* the owner compared five directions and wanted a card that is bold but
  clean, understood at once in a chat at 300 px; the white panel with small
  figures (3 December) was not. Cards not yet redrawn keep the old theme.
- **2026-12-08 — The study article takes the „Sinteză" design; the rail stays
  on the sub-pages only.** The article is a cover (very large title beside the
  study's own picture), one sticky reading bar (contents popover, reading
  progress) in place of the rail, the contents with a pixel picture per
  chapter, a highlights band that says each share as a full sentence, chapters
  with pull-quotes in the margin, and numbers that open a card in place. Why:
  the owner compared five directions in `/development/studies/study-page` and
  combined the magazine's page with the book's navigation and end; one
  navigation that follows the reader leaves nothing beside the text on a
  phone. A study's own pictures and words live with its content (`ARTICLE`),
  so the components stay generic.
- **2026-12-07 — Studies read as a publication: a chapter rail, prose on one
  measure, figures with their notes in the margin.** `/studii` and its pages
  take the „Margine" skeleton: one wide container in two columns, the rail
  holding the chapter list (sticky, marking the chapter being read), the content
  column holding prose on a 40rem measure and figures on its full width, so a
  figure's caption, sources and „Verifică datele" sit beside the drawing. A
  written chapter opens under a full-strength rule with a large title; a chapter
  in progress is a short labelled entry under a hairline. Numbers in prose are
  links to their row of the methodology page. The study's colours are roles
  (core, surroundings, rest of the country on the navy ramp and a neutral;
  resident against registered and observed against inferred by the mark's
  shape), mapped onto existing tokens. Long-form has its own type scale, in
  Inter. Contract: [Editorial & long-form (Studies)](#editorial--long-form-studies);
  constants: `src/features/studies/components/study-theme.ts`. The layout's
  splits are container queries, because the app sidebar shares the window.
  *Why:* the
  owner asked for the editorial quality of Our World in Data, The Economist, FT
  and Reuters Graphics within this identity: sources and verification beside
  each figure, no repeated cards, no decorative gradients. Three skeletons were
  prototyped on the real study (`/development/studies/article-opening`).
  *Rejected:* „Coloană" (one centred column, the figure breaking out with its
  notes underneath): calm and familiar, but the notes end up under the drawing,
  nothing tells a reader where they are in eight chapters, and it wastes a wide
  screen. „Copertă" (a full-bleed cover with the headline numbers, a chapter
  index with summaries, figures in tinted bands, centred headings with large
  numerals): the most striking first screen and the weakest reading page; its
  number strip puts four shares with four reference periods side by side, the
  comparison the text itself warns against, its index is a card grid, and the
  bands and numerals are decoration. *Open, for the owner:* a serif for the
  running prose (variant `margine-serif` of the same prototype) is **not**
  applied; the typeface rule above stands unless the owner decides otherwise.

- **2026-12-07 — Study prose is MDX per chapter per locale with `{ ro, en }`
  metadata records beside it — a deliberate exception to 'all user-facing text
  in Lingui' (owner, 2026-12-07); interface text stays in Lingui.** A study's
  title, subtitle, chapter titles and summaries, figure titles and captions,
  claims and sources are `{ ro, en }` records in
  `src/features/studies/content/<slug>/`; its chapters are
  `chapters/<id>.<locale>.mdx`. Labels, actions, notices and anything else the
  interface says („Cuprins", „Verifică datele", „În lucru") go through
  `<Trans>`/`t` as everywhere else. *Why:* long-form text is written, reviewed
  and translated a chapter at a time, as a document; a catalog of sentence
  fragments is the wrong tool for it, and a study that is not translated yet
  must be able to say so and show its Romanian text marked `lang="ro"`.

- **2026-11-26 — `/national-budget` is back to one hue.** The budgets section („Prin ce bugete trec banii") drew its four budgets in
  the data-viz palette's blue, orange, aqua and yellow (entry of 25 November below); it now takes four even steps of the page's navy
  family, the largest the strongest, with the rest grey, and the palette is gone from the page (`lib/chart-palette.ts` removed). The
  page's other charts were already navy. *Why:* the owner tried the colours and preferred a shade of the main colour. Record:
  `docs/design/national-budget/design.md` §12.13.

- **2026-11-25 — The not-found and error pages stand on the landing's skin,
  with a page character.** One band (lattice, ruled frame, crossing marks), the
  words on the left, a pixel-art sheet with a cat face on the right
  (`src/components/errors/`): on the 404 it searches with a magnifier and the
  page names the address asked for, offers home, back and one row of the main
  sections; on an error it is torn in two and rejoins while reload is pointed
  at; for a new deploy it waves. The error page has no technical details;
  reload and home stay hard navigations. The character keeps the consent
  cookie's pixel vocabulary (whole cells, `steps()`, nothing moving under
  reduced motion) but has a face of its own. *Why:* the owner asked for
  playful pages in the new style, picked the page character over the cookie
  and the cat face over googly eyes (prototype `errors/pages`, kept).

- **2026-11-25 — `/national-budget`'s categorical charts use the data-viz
  reference palette, not navy-then-grey.** The budgets' squares and flow, and
  only that page's categorical charts, draw in blue, orange, aqua and yellow,
  with grey for „the rest" and the borrowed money hatched as well
  (`src/features/national-budget/home/lib/chart-palette.ts`). Each hue has its
  dark step, and there are no new `index.css` tokens. Amounts keep one hue
  (the borrowing bars, the lists' navy). *Why:* the product
  owner asked for more colour on the charts, the flow above all. The sets were
  run through the palette validator in both themes: adjacent pairs at CVD ΔE
  ≥ 8.4 and normal-vision ΔE ≥ 19.3. Three light steps are under 3:1 on the
  page, so every mark there carries a text label or a legend. Record:
  `docs/design/national-budget/design.md` §12.12–12.13.

- **2026-11-25 — `/map` draws in the landing's red–blue, not the navy
  choropleth.** The map page is now the landing's budget map, so it keeps its
  colours: the balance on ColorBrewer RdBu (deficit red, surplus blue), income
  and expenses on its blue and red arms. Over the counties the balance is cut
  at ±1/±3/±6% instead of the primării's ±3/±10/±20%, measured over
  2016–2025, and the legend prints the edges. *Why:* the owner chose one look
  for the two budget maps, and a deficit and a surplus need two hues; at the
  primării's edges most counties were the neutral class. Record:
  `docs/design/map/design.md`.
- **2026-11-23 — The landing budget map's legend prints boundaries, not
  class names.** An exception to the 2026-10-02 rule, by the owner's choice:
  the values sit under the joins between colours („−20%", „14 mil."), not one
  label per class. Classification is unchanged (a class still holds its lower
  bound), and the hover card gives each primărie's exact figure. *Why:* the
  owner did not like the legend's text, its font or its words; the class
  labels were 10px mono, and on a phone they needed a second list under the
  bar. The INS map legend is not changed. Record:
  `docs/design/landing/design.md` („Map legend and picker").
- **2026-11-22 — Mono only where it is necessary.** Monospaced type is kept for
  codes and identifiers, keyboard hints and figures that must align; labels,
  captions and navigation are set in Inter, in sentence case. First applied to
  the landing hero's shortcut row („Sau mergi direct la"), whose 10px mono
  capital label became plain `text-sm` text on the links' baseline. *Why:* the
  product owner asked for it; a tracked mono caption next to normal text is a
  second voice that adds noise without adding information, and at 10px in a
  faded grey it was below AA (about 2.7:1). Existing mono captions on the
  landing are not removed by this entry; each is reviewed when its section is.
- **2026-11-21 — Learning, challenges and the budget campaign follow the main
  system; the status tokens exist in code.** The data-trust pairs
  (`status-{live,mock,partial,blocked}-{bg,fg}`) were only in this file's YAML, so
  the classes that used them drew nothing. They are now defined in `src/index.css`
  (light values as above; dark: the same hues at inverted lightness) and exposed as
  Tailwind colours, and `src/styles/design-tokens.test.ts` holds their values,
  their hues across themes and AA for every label on its container and on the
  page. The lessons, challenges and campaign pages (reader and admin) moved off the
  raw palette onto the tokens by meaning: neutrals, `primary` for selection and
  information, `status-*` for outcomes, `chart-1…4` as fills for categories, with a
  word or icon beside every colour that carries meaning. `src/styles/raw-palette-guard.test.ts`
  keeps raw palette colours and hex colours in class names out of those folders.
  *Why:* those surfaces drew in eight decorative hues with shades, opacities and
  `dark:` variants, which made ≈100 KB of the global stylesheet theirs alone and
  set them apart from the rest of the app. The shipped stylesheet went from
  531,305 to 437,824 bytes minified (−17.6%, a compiled estimate). Design and record:
  `docs/design/learning-design-tokens.md`.

- **2026-10-02 — A map legend names exactly the values each class holds.**
  A class holds its lower bound and not its upper one unless its scale says
  otherwise, and its label says which: whole numbers as closed ranges („1–20",
  „81 sau mai mult"), decimals naming the open end („2,5 – sub 5", „peste 77,9
  – 78,9"). *Why:* the INS localities map coloured the UATs at 81 in its top
  class and labelled that class „peste 81"; an audit found two of them. The
  owner chose words over symbols („≥ 81") and over moving the boundary. Code:
  `ClassInterval.includesFrom/includesTo` and `classLabel`
  (`src/features/statistics/components/uat-map/`); details in
  `docs/design/statistics/design.md` §6al.

- **2026-10-01 — A registry is asked as the analytics page asks its records.**
  `/ngos/registry` takes the procurement analytics page's shape: the
  selection as the headline (each filter a phrase), the statuses in the
  pinned bar, four figures true of the selection, the answer as the records
  or the selection split on an axis its filters leave open, one source line,
  the caveats behind one marker, every filter in a sheet built as the
  approved procurement panel (groups, chips, 44/40 px controls, one county
  search). Where an API cannot count or group, the page counts from a full
  read of the same export kept with the app, used only while the API
  serves that export, and never estimates from part of a selection.
  *Why:* the owner asked for the registry to look like the analytics page
  and chose Fable's `intrebare` prototype; a list with no count answers
  „which ones" but not „how many, where, of what kind" (`docs/design/ngos/design.md` §15).
- **2026-09-28 — A record's page keeps the record and its context apart.**
  The direct-purchase page (`/procurement/direct-acquisitions/$id`) is the
  purchase first — how it ended, what, from whom, for how much, when; the
  institution's words; the value beside one grid of facts; the lines; the
  steps; delivery and payment; the source — and after it, in a tinted band
  labelled „Context", what else passed between the two parties. A note of
  context under one line (other institutions' prices, the institution's
  repeats) carries the same tint and label: tinted is context, plain is the
  record. The page shows patterns (a redo after a refusal, a weekly order, a
  basket split by product) as records, never names them. Titles set in
  capitals keep what their capitals mean — known acronyms, codes with
  digits, Roman numerals. *Why:* the owner picked the record sheet over
  profile bands and asked that the extra information be clearly apart from
  the purchase; the rule holds for the contract and procedure pages next.
  Details: `docs/design/procurement/design.md` §16.
- **2026-09-28 — Both profile pages open on the last twelve months.** A
  buyer's and a firm's procurement page describe, without a year in the URL,
  the twelve months ending at SEAP's derived cutoff, compared with the twelve
  before; the period list offers them first, then 2026 (in progress) and the
  complete years. Distinct counts over a window come from the concentration
  read (firms) or the ranking (a firm's institutions, a floor past a
  hundred), never from adding year buckets. *Why:* the owner wanted the
  newest data by default on both pages; twelve months are as fresh as the
  data and still a whole year's worth, so the comparison and the
  per-resident figure hold. Supersedes the entry below. Details:
  `docs/design/procurement/design.md` §15.
- **2026-09-28 — The institution page opens on the latest data.** Without a
  year in the URL, `/procurement/institutions/$cui` describes the year in
  progress once SEAP's derived cutoff falls in it (else the last complete
  year), read through that month, dated in the head, compared with nothing;
  2019 through the year in progress are picked from the chart or the year
  dropdown. *Why:* the owner wants the newest contracts, direct purchases and
  firms first; the page had described complete years only, a choice rather
  than a limit of the data. The firm page keeps the last complete year as its
  default, as asked. Details: `docs/design/procurement/design.md` §13.
- **2026-09-28 — A firm's contracts are counted from its own award rows,
  consortia included; the year in progress is read to SEAP's cutoff and says
  its date.** The analysis API withholds a consortium's money from each
  member's figures (and, for some firms, its rows), so any per-firm surface
  counts from the record list and finds the co-winners on the buyer's day
  under the same notice, contract number and value. A consortium is the same
  partners on every value under a notice and no „acord cadru" title; a
  framework's lots are not one, and a contract published at several values is
  never summed. A consortium contract shows at its whole value, labelled as not
  the firm's part. The year in progress is readable: reads stop at SEAP's
  derived cutoff (the earlier of direct purchases' and contracts'), it is
  compared with nothing (its last months may still be filling), and the head
  says the date, derived from the API, never written in the code. The firm's
  head is the company profile's own (sentence, status chips, notice, CUI
  button). *Why:* the
  owner picked the Opus version of three independent prototypes; a
  consortium road builder showed 2 contracts in the analysis against 16 rows.
  Details: `docs/design/procurement/design.md` §14.
- **2026-09-27 — A buyer's page leads with its direct purchases and names
  every firm; its year comes from the URL.** `/procurement/institutions/$cui`
  takes the company profile's rhythm (head with a years chart that picks the
  year, pinned numbered bar, figures band, one band per question, context
  last). Direct purchases lead because they are every buyer's dense, clean
  money; contract money stays provisional. Supplier lists render names or,
  when the name lookup fails, CUIs with a line saying so — never a list of
  bare CUIs while names load. The firms-by-year matrix shows who keeps
  selling to a buyer, stated and not judged; top-firm shares carry the
  two-CUIs caveat. *Why:* the owner picked the profile-band variant over an
  answer-first and a firms-first one; the old page led with six population
  tabs and unnamed suppliers. Details: `docs/design/procurement/design.md`
  §13.
- **2026-09-27 — Who won public money is shown per contract, winners named,
  never as a firm ranking by value.** SEAP publishes one award row per
  consortium member, each with the whole contract's value, and no member's
  part; the analysis API withholds that money from every firm's total. In
  2025 consortia took 52% of contract money, 89% for roads. The procurement
  front door (`/procurement`) therefore lists the year's largest contracts,
  one row per contract with every winner named and the value counted once,
  and says in its lede how much went to consortia. Rules that hold for any
  surface: never rank firms by contract money as if it were the whole; group
  a consortium's rows into one contract; a row links only where it opens the
  population it counts (a reader's category that gathers several CPV codes is
  not a link while the explorer filters by one). *Why:* the owner found the
  value ranking irrelevant (retail chains, one ceiling-sized award), and a
  firm ranking would hide the road builders entirely. Details:
  `docs/design/procurement/design.md` §12.3–12.4.

- **2026-09-26 — Missing completed-housing records stay missing.** An absent
  LOC104B cell is not a reported zero. The INS locality map hatches missing
  counts, excludes them from rankings and retains a separate grey class for
  recorded zeroes. The shared territory calculation follows the same rule,
  so future snapshots cannot turn an absent housing record into zero.
  *Why:* for 2025, Chronos has 19 zero-valued records and no records for 1,251
  other mapped localities. Their previous identical display concealed this gap.

- **2026-09-26 — Missing domestic-water volumes are missing data.** An absent
  GOS108A domestic-use cell does not establish whether a public water network
  exists. This corrects the water interpretation of “not covered” in the
  2026-09-25 decision below. On the INS locality map these cells share the
  existing hatched missing-data layer and are excluded from rankings;
  reported zeroes remain numeric. Tooltips and the shared territory calculation
  describe the missing value without inferring infrastructure coverage.
  *Why:* ten localities with missing domestic-use cells have positive total
  drinking-water distribution in INS. The two measures cannot be substituted.

- **2026-09-25 — A figure the platform computes shows its method beside it,
  on the same basis as its references.** The INS territory page divides
  source counts by population („Indicatori raportați la populație"). Rules
  that now hold for any derived figure: numerator and denominator come from
  the same year and a named population; the place and every reference it is
  compared with (county, country) use the same formula, period and basis —
  aggregate ratios, never a mean of rates; small-number figures are flagged
  and too-small ones withheld rather than hidden; an absent source cell is
  read by what its table means (zero, not covered, missing), and says so; the
  figure's breakdown gives the formula, the cells for every scope and a link
  to each source matrix; and it is labelled as computed by Transparenta.eu.
  *Why:* the entity page's derived block divided mixed years, misread a
  capacity as consumption and a thousand-unit as a unit, and offered nothing
  to compare with; a computed ratio carries our authority, not the source's.
  Details: `docs/design/statistics/design.md` §6ah.

- **2026-09-25 — A page whose figures share one source says it once; a
  row's one action is an icon.** On the INS territory page every figure is
  an INS Tempo matrix, and each of seventy-four rows and tiles carried its own
  „Sursă" button and the word „Compară". The source is now one statement in
  the line under the title (`Sursă: INS Tempo ↗, date până în …`), each row
  keeps its matrix code and opens its series, where that matrix's own link
  and date are; compare is a 32px icon with a tooltip and an accessible name
  that says what it compares. The whole row is the link to the series.
  Matrix names drop the place breakdown INS spells out („pe judete si
  localitati"), which on a page about one place is the page itself, and a
  name set in capitals reads in sentence case; the full name stays on hover
  and on the series. *Why:* the product owner found the repetition noisy and
  the phone rows four lines tall; the rule generalises — repeated provenance
  belongs once per surface when it is the same for every figure, and next to
  each figure when it differs (§Data Trust). Details:
  `docs/design/statistics/design.md` §6ag.

- **2026-09-24 — The INS dataset page's appendix is sections, not an
  accordion.** „Explorează datele" held five closed rows under the notes; the
  table and the related sets are now sections shaped like „Despre acest set de
  date", and the axes, the coverage and the provenance rows are gone — the
  rail and the line under the title already say them. The table shows only
  what tells rows apart (a complete series is its period and its value, the
  unit in the header), newest first, the latest five periods until the reader
  opens the rest into a bounded scroller; the related sets are one row each,
  with no „Date disponibile" down the list. *Why:* the product owner found the
  accordion and the table's per-row archive (identifiers, raw coordinates,
  JSON) heavy, and a closed row hides what it holds. Details:
  `docs/design/statistics/design.md` §6af.

- **2026-09-24 — Every navigation answers the click; the next page's code is
  fetched before it.** A client-side navigation changes the address at once
  but keeps the previous page until the next one's code has arrived (loaders
  do not block in the browser; the lazy route chunk does). Measured on the
  deployed site with no hover: 0.4s on Fast 4G, 1–1.2s on Slow 4G, 2.9–4.1s
  on Slow 3G of a page that did not move. Three layers, app-wide first:
  `NavigationProgress` (`src/components/app/`), a 4px `bg-primary` bar across
  the top from 120ms into any pending navigation, which fills and fades when
  the page arrives and stands still under reduced motion — an indicator
  reporting where the reader is, which [Motion](#motion) allows — with a
  status line that tells a screen reader the same; the router's preload on
  intent for every `<Link>` (`defaultPreload: 'intent'`: hover, focus, touch),
  which fetches the page's code and runs its loaders, so the click finds both
  on their way (and, within 30s, reuses what the hover read: router
  `defaultStaleTime`), plus a code-only warm-up for plain anchors
  (`useWarmRouteCodeOnIntent`); and, where a page mostly leads to one route,
  that route's code fetched when the browser is idle (`useWarmRouteCode`; the
  INS pages warm the dataset page), which is what helps a touch screen. A
  heavy route may add a `pendingComponent` in its eager route file that draws
  its own frame and skeletons (`/ins/seturi/$cod`, `/entities/$cui`).
  Speculative loads are made safe in one place (`src/lib/route-code-warmup.ts`,
  `quietRoutePreloads`): a preload fetches the page's code itself first,
  quietly, and runs the router's preload only once it has arrived; none runs
  for a link whose address resolves to another language (the root's
  `beforeLoad` would switch the page's; `browserLocaleFor` is the root's own
  resolution); a fetch that fails, the router's own preload included, never
  reloads the page being read, and since the document cannot fetch that code
  again (Chromium keeps a failed import, Vite a failed stylesheet), any
  navigation to that page — a link, a search result, the back button —
  becomes a full page load, decided at the router's `onBeforeLoad`, after
  link handlers and blockers. Route `beforeLoad`s with
  side effects skip them when `preload` is set (`/charts/new`), and a loader
  that starts a detached import awaits it on a preload, so it stays inside
  the quiet guard (the map pages). *Why:* the
  router shows a pending UI only for a route that declares one, so most clicks
  looked ignored. Hover preloading of data was first left out — about 20 route
  loaders read data in the browser, so a hover now costs the reads the click
  would have made — and adopted at the product owner's call. Rejected: a
  generic `defaultPendingComponent` (a skeleton that does not match the page
  is worse than none); `router.loadRouteChunk` for the warm-ups (router-core
  keeps a rejected chunk promise, so one failed background fetch hung every
  later click on that route).

- **2026-09-24 — Sky blue reaches the rest of the INS charts.** The hub's
  two-line chart draws its first series (and the shading where it runs above)
  in `chart-sky`, and the comparison palette's first slot is `--chart-sky` in
  both themes. *Why:* the product owner's call, so the INS pages read in one
  colour. The comparison's slot was checked against the other five under
  simulated colour blindness: as distinct as the old blue in light, far more
  distinct in dark. The county map and the ranking beside it keep the navy
  choropleth, whose five steps are tuned for the text on them. Supersedes the
  entry below where it kept the hub and the comparison navy.

- **2026-09-24 — The INS dataset chart draws in sky blue, not navy.** One
  token, `--chart-sky` (`203 80% 42%` light; `203 87% 72%` dark, the
  reference's own line), used by
  that chart and its loading skeleton only. The chart also took a deeper
  fading area, a soft glow under the line, a crosshair in the line's colour and
  a haloed dot on the hovered and the latest period. *Why:* the product owner's
  call, from a reference they chose — the page's one figure should read as the
  page's own. Scoped to the one single-series figure: the hub and the
  comparison charts keep navy, and where several series share a chart the
  navy-then-greys rule still holds. Detail in
  `docs/design/statistics/design.md` §6z.

- **2026-09-08 — A dense decorative field is drawn on a canvas, not as elements.**
  Past a few hundred animated elements the cost is style recalculation and
  compositing, not drawing, and it cannot be optimised away while each cell is an
  element. The landing's margin field went from 1,943 SVG rectangles a side to
  one canvas: 66 intro frames became 230, and the page's SSR HTML fell from 692KB
  to 137KB. Contract under [When the population is the cost](#when-the-population-is-the-cost).
  *Why:* the finer 12px module was the design everyone wanted and was
  unshippable as elements — an 8px version managed four frames in 2.2 seconds —
  so the choice was to abandon the look or change the renderer. Recorded with the
  three disciplines that make the swap safe, because the failure mode is a port
  that looks right: CSS eases *between* keyframe pairs rather than across the
  run, so a plausible transcription is subtly wrong, and only a pixel diff of the
  two renderers at rest catches it. Also recorded: this is the one case where
  content is legitimately absent from the server HTML, and it holds only because
  the field is `aria-hidden` atmosphere.

- **2026-09-07 — Illustration ships as a cut-out through `<picture>`, AVIF ahead
  of WebP, encoded from the original art.** Same crop and identical pixel
  dimensions in every format; all loading attributes on the `<img>`; the alpha
  plane kept at quality ~90. Measured on three statues: 404KB to 267KB, a third
  off, with colour error within half a level of the WebP it replaces and alpha
  error at most 5. *Why:* on a cut-out the alpha channel is the silhouette, so
  the usual "just re-encode it" shortcut is the one thing that breaks it — AVIF
  from the shipped lossy WebP cost 18 levels of alpha error, and dropping the
  alpha plane to 80 doubled it for 10KB. Recorded too because a wrong crop is
  invisible to file size and obvious to an alpha diff: one of ours disagreed with
  the shipped file by 252 levels before we noticed the source had never been
  cropped at all, only resized.

- **2026-09-07 — Accessibility is audited with one command, animations settled
  and the surface scoped.** `scripts/audit-page.mjs` runs axe-core in the
  Playwright Chromium the repo already installs. *Why:* both flags exist because
  the naive run lies. Elements caught mid-fade are filed `incomplete` rather than
  as violations — 3 reported contrast failures became 21 once entrances were
  settled — and a prototype rendering inside the real app shell attributes the
  shell's problems to itself, 19 of 41 nodes in our case. The landing's mono
  captions are a **recorded exception**, knowingly below AA, on the judgement
  that they are secondary to the information beside them.

- **2026-09-07 — Motion is arrival, orientation and ambience; nothing else
  moves.** Entrances are CSS transitions on compositor properties, triggered by
  one observer per surface; trigger offsets are bounded by a fraction of viewport
  *height*; ambient animation is gated on visibility. Full contract under
  [Motion](#motion). *Why:* three failures drove the three rules. Keying the
  hidden state to an observer margin rather than to real off-screen-ness erased
  70px of content a second after paint. Selecting a vertical offset by viewport
  *width* left a landscape phone watching a blank box cover 86% of the screen
  before it began to arrive. And a perpetual drift kept the compositor at 60Hz
  drawing nothing, which no frame metric shows — it is an idleness cost, not a
  frame cost, so the gate that fixes it will always look like it did nothing.

- **2026-09-05 — Design variants are prototyped at `/development/*` under
  `yarn dev` only, and promoted by moving code.** Variants live in
  `src/development/prototypes/<domain>/<name>.prototype.tsx`, render inside the
  real app shell, and are compared at `/development/<domain>/<name>?v=a,b`.
  Production builds answer 404 on the routes, images contain none of the
  directory, and a build validator plus an integration test keep it that way. The
  winner is recorded in the feature's design doc, moved into `src/features/`, and
  the prototype deleted in the same commit. *Why:* the route tree is generated and
  committed, so a route per prototype would touch it on every experiment; three
  guarded stubs plus glob discovery touch it once. The gate is
  `import.meta.env.DEV` rather than `VITE_APP_ENVIRONMENT`, because the deployed
  `dev` environment sets the latter to `development` while being a production
  build. Standard: [`docs/design/prototyping.md`](docs/design/prototyping.md).

- **2026-08-04 — A detail page ranks its blocks: one lead, one action, one
  accordion for everything else.** On `/legislation/acts/$actId` the summary is
  the only open card. Every block below it — relevance, key dates, publication
  proof, amendment timeline, both citation directions, article structure, and the
  catalogue of data limits — is a row of a single accordion, closed, mounting its
  content only when opened. The page's outbound action (the official text) is a
  solid button in the header rather than an underlined link in the eighth card
  down. The header itself is two columns, with act type, issuer, entry into force
  and aliases joined into one line instead of four. Counts are stated once: the
  header dropped the three stat chips that restated the amendment, citation and
  structure totals of the blocks below it. A taxonomy gets one chip shape,
  distinguished by fill, not three distinguished by border weight.
  *Why:* eleven sibling cards of identical weight is not a hierarchy, it is a
  list of containers, and the reader has to rank them personally. Principle 1
  says an element that does not change a decision gets demoted or cut — so the
  duplicated counts went and keywords dropped from chips to a line of text.
  Collapsing a block is not hiding it, provided the closed row still answers its
  own question: every row carries a count, and the relevance row puts its actual
  answer — the affected audiences — in the row itself. The caveats collapse on
  the same terms, because every claim they qualify is still stated where it is
  made: the mock badge beside the status badge, the AI notice along the bottom of
  the summary, "potrivire posibilă" on the citation row itself. Measured on the
  Codul Fiscal, the worst case in the corpus: 3.226px → 2.076px, header 335px →
  ~200px.

- **2026-08-04 — Border weight encodes altitude: heavy for page chrome, one
  hairline for everything inside it.** On `/legislation`, 2px near-black
  (`--pnrr-border`) is now reserved for page-level chrome — the header edge and the
  tab nav. Everything inside a tab draws a single 1px `--pnrr-subtle` hairline: the
  section container, the rule under a heading, and the rules of a grid. Containment
  comes from the card *fill* standing against the warm page background, not from
  stroke weight. Grids rule on each cell's **top and left**, so a rule only ever
  falls between two cells and never trails past the content; where the data does not
  fill the final row, empty cells close the rectangle, computed per breakpoint
  because the column count changes with it. Footnotes carry no rule — quiet type
  already demotes them.
  *Why:* the page previously ran four separator languages at once (2px black, 1px
  black, two greys), applying a 2px box, a 2px header rule, a 2px footnote rule and
  a cell lattice to every section. Nothing read as primary, every heading was walled
  off from the content it introduced, and inert label grids looked like spreadsheets.
  Principle 1 says hierarchy comes from borders *and spacing*; spacing was doing none
  of the work. One weight per altitude restores the hierarchy without giving up the
  brutalist skin, which stays quarantined to this surface as before.
- **2026-06-26 — "Clean and clear over noisy" set as Principle 1**, with Parliament
  and PNRR named as the worked references and a Reference Patterns section added.
  *Why:* the product owner wants a low-noise interface; those two surfaces already
  achieve it, so we codify their *structural* clarity techniques (three-tier
  hierarchy, one accent, borders-not-shadows, summary-first disclosure, tabular
  figures, inline fill bars) as the shared standard — while keeping their *skins*
  (GOV.UK palette, brutalist tokens) on their own pages.
- **2026-06-26 — Root DESIGN.md created** in the `design.md` format, consolidating
  `src/index.css` tokens + the `docs/design/` foundation into one living,
  lint-checkable contract. *Why:* give agents and humans one normative source for
  the shared visual system and cross-cutting principles, above the per-domain specs.
- **2026-06-26 — Eight domains shipped mock-first.** UI built ahead of serving
  APIs, fixtures shaped to scraper contracts, `isMockDataEnabled()` dispatch.
  *Why:* the upstream datasets are still experimental; lock the UX now, integrate
  by adapter later.
- **2026-06-26 — Privacy enforced in schema, not UI** (justice persons,
  NGO identity). *Why:* a UI-only guard can be bypassed; a schema with no
  named-person shape cannot.
- **2026-06-26 — Romanian path slugs** for new public domains (`/ong-uri`,
  `/achizitii`, `/legislatie`, `/alegeri`, `/justitie`, `/investitii-publice`,
  `/ins`, `/intreprinderi-publice`). English technical routes already
  shipped stay as-is. *Why:* Romanian-first audience; stable, understandable URLs.
  *Since reversed for procurement (`/procurement`) and NGOs (`/ngos`, 2026-09-30):
  English paths beside `/companies`, Romanian UI copy, the old paths 301s —
  the NGO ones removed on 2026-10-02, never having had readers. The mock-era
  `/intreprinderi-publice` pages were retired on 2026-10-07: the front door 301s
  to `/public-enterprises`; an old profile 301s to its enterprise page,
  `/public-enterprises/$cui`, since 2026-10-08.*
- **2026-06-26 — PNRR keeps its brutalist token set**, quarantined to PNRR
  surfaces. *Why:* it predates this system and tested well; isolating it avoids a
  disruptive reskin while keeping the rest of the app on the neutral system.

### Known design debt / follow-ups

From the 2026-06-26 UI integration review (383 findings). These are *design*
obligations, tracked here until closed:

- **Consolidate forked trust components** to single owners under
  `src/components/data-trust/` (`IdentityConfidenceBadge`, `SourceProvenanceDrawer`,
  `CoverageRibbon`, `EvidenceLink` currently fork across domains with incompatible
  prop contracts). *Highest priority.*
- **Privacy/telemetry:** keep justice case IDs out of analytics path segments;
  ensure `PrivacyBoundaryNotice` on every NGO name-only surface; mark
  person-linked elections data `privacySensitive`.
- **Routing:** global search must route `ngo` → `/ngos/$cui`,
  `public_enterprise` → `/intreprinderi-publice/$cui`, legal hits →
  `/legislatie/acte/$id`; unknown IDs return 404, not throw. Fix sidebar
  active-state prefix matching.
- **Derive `DataStatusBadge` state** from gate + mock mode instead of hardcoding
  `status="mock"`; reconcile divergent enum semantics across domains.
- **i18n:** purge Romanian strings left in the English catalog; route head/SEO
  metadata through Lingui; locale-aware dates everywhere.
- **Public investments:** replace the static CSS scatter "map" with a real
  interactive map; consume the parsed landing URL state.
