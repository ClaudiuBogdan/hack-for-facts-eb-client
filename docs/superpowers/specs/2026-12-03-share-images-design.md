# Social share images: design (3 Dec 2026)

## Intent

The owner's request, 3 Dec 2026:

> "a very efficient way to generate them, but also … customized images for the different pages … as we do with the markdown for specific pages … on the private companies, we can generate a template for companies and use the data … We need to generate the image fast to be custom and look good and don't block the requests."

Today, 38 of 44 sampled production pages share one generic image. The three dynamic images use three different styles, and one is broken: PNRR wraps its currency units and prints a raw release id. On a Cloudflare miss, an entity image took 3.2 s. On a hit it takes about 0.06 s, and a warm render about 70 ms.

## Goals

1. **Custom.** Every listed page family gets an image built from its own data, in one shared look.
2. **Fast.** Rendering is cached at the edge and in memory. A miss costs one data read plus about 70 ms of render in a worker. Crawlers never wait longer than the engine's deadline: past it, they get the static image.
3. **Never blocks the request thread.** No satori, resvg or PNG work runs on the main event loop, even under overload (root's live-review finding CH-05).
4. **Shows no more than the page.** The same privacy rules apply as on the page.

## Non-goals

- No new API reads beyond what the page already does for its head or loader.
- No images for pages that are closed, `noindex` for privacy, or not public. They keep the static image.
- No change to the HTML pages, apart from their `og:image` and `twitter:image` tags.

## The owner's decisions (3 Dec 2026, client-seo-ssr)

1. **Split of work:** "astra should implement the part of optimization and you design the template for each page."
   - Astra (Codex `gpt-6.2-astra`, high, sandboxed) builds the engine: the worker pool, admission, deadline, single-flight, caches, the static fallback, the registry, routes and id validation.
   - The coordinator (Claude) designs the templates and writes the per-family data adapters and the privacy gates.
2. **Theme:** "I like the split one but I think you can improve it". Split v2 is a navy brand column (logo, wordmark, section, period, source) beside a white panel. The owner on v2: "Looks good!"
3. **Font:** "A · Inter, as now": Inter 18pt at 400/500/600/700/800. No second typeface.
4. **National budget:** the "Balance" variant. Per capita "not as that big": it stays a quiet note.
5. **Reviews:** "Use astra high for review during this work". Every review runs on `gpt-6.2-astra` at high effort, read-only, with web search off.
6. **Process:** "Write the plan". This document and the plan go to the owner for approval before anything is built. Each phase is approved on its own ([[owner-approves-each-implementation]]).

## The approved look: split v2

Reference renders: `/home/sysadmin/projects/agent-sessions/share-images-astra-20261203/design/round7/` and `round8/`.

- **Canvas:** 1200×630 PNG, under 100 KB. WhatsApp's practical limit is about 300 KB.
- **Brand column:** 250 px of navy `#1241a1`. Logo at the top, then "Transparenta.eu". At the foot: section, period, source. The bottom 92 px stay empty, because X writes the domain over the image's bottom-left corner.
- **Panel:** white. Optional title (the page's own name, at most three lines for long official names) and subtitle. Then one **headline figure** in navy, sized to fit **within 600 px, so it survives a centred square crop**, with its meaning in words. Then an optional year-by-year column chart (last column navy, the rest neutral) or a "din fiecare 100 de lei" bar. Then up to three supporting figures under a rule.
- **Phone rule:** the image shows at about 380 px wide on a phone, a third of its size. Nothing that must be read is set below 21 px. Figures are at least 40 px; the headline is 80–124 px.
- **Data trust (DESIGN.md):**
  - every figure carries its year or period;
  - the source is named in the brand column;
  - provisional values say "provizoriu";
  - labels use the page's own words (for example „deficit bugetar (cash)", never "împrumut").
- **CSS subset:** flexbox and inline styles only, with explicit `boxSizing: 'border-box'` on fixed-size padded boxes, so satori 0.29 and 0.63 (and takumi) render the same.

## Page families

| Phase | Family | Route | Template | Headline | Chart | Gate |
|---|---|---|---|---|---|---|
| 1 | Company | `/companies/$cui` | profile | turnover, latest filed year | turnover by year | profile open and a legal person; otherwise static |
| 1 | City hall / entity | `/entities/$cui`, `/primarie/$cui` | profile | spending in the page's selected view and unit | none (the read has no yearly series) | valid CUI; the page's route policy |
| 1 | National budget | `/national-budget` | balance | public spending in the year | 100-lei uses bar | — |
| 1 | PNRR | `/pnrr` | profile, **redrawn on the live overview** | allocation (EUR) | received / paid against allocation | current release only |
| 2 | Public enterprise | `/public-enterprises/$cui` | profile | turnover | turnover, last 5 years | page published |
| 2 | Procurement buyer | `/procurement/institutions/$cui` | profile | contracts awarded, last 12 months (count; value "provizoriu") | contracts per year | page published |
| 2 | INS dataset | `/ins/seturi/$cod` | profile | the default selection's latest value | yearly series if the SSR read has it | valid code |
| 2 | Section hubs | `/companies`, `/procurement`, … | section | the hub's title | — | allowlisted hubs; static data, rendered on request, cached 1 day |
| 3 | Elections, NGOs, courts, legislation, parliament | — | to be designed | — | — | the owner's privacy rulings first |

## Privacy

- **Ids are checked before anything else** (root's CH-01), with each page's own validator: a CUI `^[1-9][0-9]{0,9}$` (public enterprises: 2–10 digits); an INS code by the sitemap's full key check, which also refuses runs of 11 or more digits; a SIRUTA code by its pattern. Anything else gets the static image, with no read, no cache key and no log of the value.
- **Text check.** The engine refuses any rendered text with a run of 11 or more digits, and falls back to the static image.
- **Companies:** an image only while the company profile is open and the company is a legal person, rechecked on every request. Sole traders and closed profiles get the static image. The head omits `og:image` when closed, as the page already does.
- **Names:**
  - public bodies, companies and public-election candidates may be named (the owner, 30 Nov and 2 Dec);
  - private persons never.
- **Test data:** fixtures hold no real personal data, and any 13-digit test value fails the CNP check digit.

## Language

The owner, 3 Dec 2026: "default language is romanian, we show english if the url has the english language". An image is Romanian unless its own URL has `lang=en`. Heads add `lang=en` only when the page's URL has it; never from cookies.

## Caching and URLs

- **Image URL:** `/<page>/share-image.png?iv=<template version>`, with `lang=en` only for English, plus the page's own filters where the image depends on them, as in the entity's year and normalisation.
  - `iv` comes from `SHARE_IMAGE_VERSIONS`. Bumping it on a design change refreshes the crawlers' caches.
  - A stale `iv` gets the static image, not an old render.
- **Edge and memory cache:**
  - entity: 1 day;
  - national budget and PNRR: 1 hour;
  - company: no memory or edge copy at all (`no-store`), so the gate is rechecked on every request. A short edge cache can be proposed later, once the miss rates are measured.

## Left to the builder

- Astra's engine choices, made on its benchmarks: renderer version, pool size, queue limit and deadline.
- Exact wording of labels, within the page's own vocabulary.
