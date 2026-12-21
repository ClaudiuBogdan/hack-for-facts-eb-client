# TEL-001: Keep party codes out of telemetry

**Status:** closed (2026-12-11): PostHog is back on in production with consent, and every page address it sends is a route template,
except a public institution's budget page, which keeps its code (see *PostHog back on*; 797a06363, live 11 December 2026 19:39Z, checked
then by the image's digest proof and a live consented run). Sentry has sent no page address since 2 December. The residuals listed below
stay open at P3. When this line was written (21 December 2026), only `main` and the `TELEMETRY_OFF` flag were checked again, with no new
capture on production. **Priority:** was P2. **Related:** PRJ-HX7G (scrapper docs: personal codes in stored share links). First fixed on
2026-11-20 on `dev`. Found by the D6 leak reviews (12–14, gpt-6.2-sol xhigh); ruled by root on 19 November 2026. Separate from the
direct-acquisitions release so it can be reviewed and reverted on its own.

## Reopened (25 November 2026)

**What broke.** The contract-award winner list (`/procurement/contract-awards/winners/$cui`, branch
`feat/procurement-ca-awards-20261125`) put a new party path in URLs, and the reviews of that branch tested the scrub hard. Three runs
(gpt-6.2-sol xhigh, local only) found 26 spellings of a party address that kept the code:
- 199be7c4 round 2: an escaped delimiter (`/winners/%23<code>`) ended the code's segment once read;
- confirmation 1 on 199be7c4, 16 inputs: a fourth escape layer, an escaped path word (`supplier%73`), backslashes, doubled slashes,
  `.` and `..` segments, `;` parameters, `[` before `/companies/`, quotes inside the segment;
- confirmation 2 on c2ce1501, 10 inputs (still open):
  - a raw tab, newline or CR inside the address, which browsers strip but the scrub splits words on (`/procurement/suppli<TAB>ers/<code>`);
  - an escaped tab inside a path word (`%2Fprocurement%2Fsuppli%09ers%2F<code>` in a redirect, nested too);
  - an escaped `?` or `#` setting off the hub exception (`/companies/analytics%3F<code>`, `/companies/search%23<code>`, and under
    `/procurement/procedures/companies/`).

A deny-list over raw URLs can only chase encodings (root).

**Interim, shipping with the contract-award push (c2ce1501).** Each word is read through every escape layer (a chain over twelve is
masked whole), with backslashes read as slashes. After its first party marker (`suppliers`, `institutions`, `companies`, `winners` as a
word of their own, or a party filter followed by `=`), every run of letters and digits holding a digit becomes `_`. Numbers after the
marker go too (`?year=2025` → `?year=_`). `/companies/analytics` and `/companies/search` are no marker when only a query or fragment with
no further path follows.

It is no regression: dev at 8f4fc5c1 is weaker on every one of the 26 inputs. It covers every address ordinary navigation produces. The
10 open inputs need a hand-crafted URL with control characters or escaped delimiters.

**The fix (approved by root, 25 November 2026; built by procurement-da-client after the contract-award push, on its own branch off `dev`).**
- One function, `telemetryAddress(url)`, is the only way an address leaves for PostHog or Sentry. It never throws: on any error it returns
  the origin plus `/(error)`.
- A same-origin URL becomes its origin, the router's matched route template (for example `/procurement/suppliers/$cui`; an unmatched path
  is `/(unmatched)`), and an allowlisted query. A foreign URL becomes its origin only. No raw path, fragment or unlisted parameter passes.
- The query allowlist is name plus value shape (for example `year` as four digits). A parameter that doesn't fit is dropped. It starts as
  the smallest list, and names are added when someone asks for one.
- Wiring: PostHog `before_send` and the request guard (`$current_url`, `$pathname`, the referrer, every `$initial_*` and previous-page
  field); Sentry `beforeSend`, `beforeSendTransaction`, `beforeBreadcrumb` and the transport (request URL, navigation from/to, transaction
  names, fetch and xhr breadcrumb URLs).
- The scrubs below stay only as a second layer, for free text (error messages, titles).
- Test: a property test. A party code is placed anywhere in a URL under every encoding class found so far (the 26 inputs, plus generated
  ones), and the output never contains the code's digits.
- Shared files (`src/lib/analytics.ts`, the Sentry setup, `src/lib/privacy`): the file list goes to root and every client session before
  the first commit. At most two Sol rounds.
- It changes what the owner sees in product analytics (route patterns instead of addresses). Root is telling the owner.

Closure: the template function wired into every path above, its property test passing, and deployed to Chronos dev before the public
switch.

## Off for the launch (29 November 2026)

The owner chose "telemetry off" for today's go-live (question tool, via root) rather than wait for `telemetryAddress`.
`TELEMETRY_OFF` (`src/lib/telemetry-switch.ts`) keeps PostHog and Sentry from starting whatever the deployment's sealed
environment says: `isAnalyticsEnabled` and PostHog's init, Sentry's loader and its SDK setup all check it
(`src/lib/telemetry-switch.test.ts`, with every switch and consent on). The scrubbing tests run with it pinned off, for
when it is turned back on. Branch `fix/proc-001-hide-legacy-pages-20261129`. Closure is unchanged: `telemetryAddress`
built and reviewed, then the switch set to false.

## Consented Sentry feedback and errors (2 December 2026)

The Sentry transport accepts only user-written feedback and browser errors after explicit Sentry consent. It checks consent again immediately before sending. Feedback carries the text and optional contact fields the user enters. Error events carry the error class and application asset stack with source-map IDs. The transport excludes page addresses, raw error messages, diagnostic context and screenshots, and suppresses the HTTP referrer.

PostHog stays off pending the route-template fix (closed by *PostHog back on*, below). Production Sentry uses `VITE_SENTRY_ENABLED`, `VITE_SENTRY_FEEDBACK_ENABLED` and the approved production browser DSN in `VITE_SENTRY_DSN`. Set `VITE_SENTRY_TRACES_SAMPLE_RATE=0` for this rollout. The production Argo project applies Deployments. Apply the [browser DSN SealedSecret](../../k8s/overlays/chronos-prod/secrets/sentry-browser-dsn.sealed.json) separately through Chronos and verify it is `Synced` before promoting the client image. After enabling, verify one synthetic feedback report and error in Sentry, then withdraw consent and verify both sends stop.

## PostHog back on (owner, 11 December 2026)

The owner asked for PostHog back on, with consent and route-safe addresses. The request came from his infrastructure chat, relayed by root, and
he decided the design with the question tool in client-seo-ssr's session. Built on its own branch from `main` and released alone.

**What PostHog may see (owner's decisions):**
- **Page addresses:** the router's route template only (`/companies/$cui`, `/procurement/suppliers/$cui`).
  - Covers every address field of every event, `$pageleave` included: `$current_url`, `$pathname`, the previous page, every
    `$initial_*` and session-entry field, the referrer, and `$initial_person_info`.
  - Exception: a public institution's budget page keeps its real code, the `cui` of `/entities/$cui`, digits only, on that exact page.
    Only public bodies are linked there (see *Not a D6 leak*).
    - The owner first asked for every code; told about D6 and sole traders, he chose institutions only.
    - Review A then found that the site also links companies (sole-trader suppliers included) and NGOs to
      `/procurement/institutions/$cui` („Vezi-l ca cumpărător", „Organizația ca cumpărător"). The owner ruled that route a template too.
  - A path no route matches is `/(unmatched)`, including a deeper path no page has (the router's fuzzy match, marked `**`).
  - Another site's address keeps its origin only; a host holding five digits or more in a row is not sent.
  - Anything that cannot be read is the origin plus `/(error)`.
- **Query:** `utm_source`, `utm_medium` and `utm_campaign` only.
  - Each value must be a short lowercase tag: `^[a-z0-9_-]{1,40}$` with at most four digits in all. A year passes; a code split by
    separators does not, and neither does `newsletter-2026-12` or `q4-2026` (the owner kept this strict rule, third ruling via root).
  - Every other parameter, the fragment and the other campaign and click-id properties PostHog derives from the address are dropped.
- **Page title:** dropped. So is a referrer's search keyword.
- **The app's own events:**
  - a search pick sends no `cui` or `entity_id` (the landing search keeps `doc_type`);
  - the budget campaign's picker (search, recent badge, map, challenge hub) sends its `source` only, with no city hall code or SIRUTA
    (owner, second ruling);
  - a chart's bulk filter replace sends the field and the count of occurrences, never the values (they can be budget-entity codes;
    owner, third ruling via root);
  - no chart or series id is sent (`chart_id`, `new_chart_id`, `series_id`). A chart made from scratch has a random id, but one built
    from a link takes a 32-bit hash of an institution's code or of a filter, which gives the code back (third review; the owner
    reversed his first choice once told). The walker drops these keys from every event; action names and counts stay;
  - alert and annotation ids stay: the server's id and `crypto.randomUUID()`;
  - a map click keeps its feature id (a UAT's SIRUTA code or a county mnemonic: public geography; owner, third ruling via root);
  - a filter change or CSV export sends the filter's shape (counts, kinds), never `filter_hash`: a 32-bit hash of the whole filter gives
    back, by brute force, a code that differs from the defaults (verify review). The walker drops any `filter_hash` too.
- **Unchanged:**
  - consent gating;
  - Sentry (it sends no page address since 2 December);
  - `person_profiles` defaults to `identified_only`. The app never identifies anyone, so no person profiles are made.

**How:**
- `telemetryAddress(url)` and `telemetryPath(pathname)` (`src/lib/privacy/telemetry-address.ts`) never throw.
  - They read the route template through the router's own matcher, registered by the browser router at creation.
  - Without a registered matcher every same-origin address is `/(unmatched)`.
  - Their output is built only from route definitions, the institution code after its checks, and the allowed campaign tags. No input
    text is copied through.
- **`routeSafeProperties`, used by PostHog's `before_send`, by the request guard and by the app's own event properties:**
  - It maps the known address fields by name, at any depth.
  - It drops the title, the keyword, and the campaign and click-id fields outside the three tags.
  - It maps an address inside other text the same way, in one pass: a URL, or a root path after a space, quote, bracket or separator.
    The text is read through up to three escape layers, with backslashes as slashes. A tab or line break followed by more of the address
    is part of it; the text around it keeps its own line breaks, which the free-text scrubs' word boundaries rely on. The free-text
    scrubs read the text before any address in it is mapped, so an address running on across a line break cannot swallow the next
    line's label („…/api/x\nCUI 14837428").
  - An address after `>`, `|`, `@` or a letter, or behind a malformed escape, is not mapped. The free-text scrubs still read it.
  - It drops a key that is an address or holds a code, and keeps a random id (uuid shape) whole.
  - Everything else goes through the justice, party-code, search-term and personal-code scrubs, which never run over a mapped value.
- **The request guard:**
  - It sends nothing without analytics consent at that moment (a page-leave on unload, or a retry, after consent was withdrawn).
  - It sends nothing to the logs and metrics endpoints, which the app does not use.
  - It reads a body sent as text as the JSON it is; text that is not JSON, or a body it cannot read, is not sent.
- **`posthog.init`:**
  - `persistence: "localStorage"`: the default cookie would carry the first page's raw address with every request to the site. A `ph_*`
    cookie the old default left behind is cleared once PostHog starts;
  - external dependencies, surveys, product tours, conversations and web vitals are off, so the project cannot switch them on remotely.
- `TELEMETRY_OFF` is set to false as the branch's last commit, after review.

**Reviews:** two Opus-high reviews, 11 December 2026 (A: against the spec; B: adversarial). Neither found a live leak. Their findings
are fixed and tested:
- the procurement institution route;
- addresses inside text, keys and text bodies;
- the cookie;
- remote-config extensions and the logs endpoint;
- split codes in campaign tags;
- fuzzy matches;
- foreign hosts holding a code;
- the long-digit mask on uuids.

A third, independent Opus-high review of the fix commit (root, 11 December 2026) found no leak and one regression. Joining line
breaks across all free text glued words together, defeating the scrubs' word boundaries ("Example SRL\nCUI 14837428"). It is fixed:
only the whole-address test joins them. Also fixed from that review: an embedded URL mapped twice, the stale cookie, and the real-SDK
tests now running with the app's own init options.

Residuals (no carrier today):
- a bare code in prose („Supplier 14837428 not found") is masked only when named (CUI/CIF) or 11+ digits long;
- a search term under a key other than `q` passes;
- a name used as a campaign tag passes; only an allowlist of the owner's real campaign tags would stop it;
- an address embedded after `>`, `|`, `@` or a letter, or behind a malformed escape, gets only the free-text scrubs.

**Tests:**
- A property test places a party code anywhere in an address under every encoding class found so far (the 26 inputs, plus generated
  ones). It covers every code-bearing route family, text around the address, and unknown keys. The output never contains the code's
  digits.
- The guard is tested against the real posthog-js instance: a hostile address and referrer, the set of property names it sends, an
  institution page, a consented page-leave, and consent withdrawn.

**Dev proof:** a throwaway container of the built image, with PostHog pointed at a private local capture stub (never the production
project), in an isolated browser. It covers landing and navigation, consent denied, and consent withdrawn. Script:
`agent-sessions/client-seo-ssr-20261128/posthog-consented-20261211/tel001-posthog-capture.mjs` (`--mode live` observes prod after
release). posthog-js drops every event from a browser it takes for a bot (`navigator.webdriver`, a HeadlessChrome user agent or
brand), so the script's browser presents as an ordinary Chrome.

## Summary

A direct-purchase supplier the API withholds (D6) may be a person. Its fiscal code reached the two third-party
processors the client uses, PostHog and Sentry, in normal operation:

- **PostHog:** the SDK's `$current_url`, `$pathname`, previous-page and referrer properties on every event,
  `$pageleave` included, held `/procurement/suppliers/<cui>`, `/procurement/institutions/<cui>`, `/companies/<cui>`
  and the analytics page's `furnizor` and `cumparator` filters, in any letter case. The page title it sends named
  the code („X SRL (CUI 14837428)", „Firma cu CUI …").
- **Sentry:**
  - error reports: request URL, breadcrumbs, the global error page's stored query, and the minimal no-consent
    event's message;
  - session replay: the replay event's `urls`, request and `Referer`, rrweb's page URL, and link `href`s in DOM
    snapshots;
  - tracing: TanStack's `cui` span attributes and fetch spans' `http.query`. A `JSON.stringify` on circular SDK
    metadata in the transaction hook threw, and the SDK then sent its own internal error with the raw URL, past
    every hook;
  - the feedback widget's `contexts.feedback.url` and `request.url`, which pass no send hook.

## Fix (root's rulings: the justice pattern, fail closed)

- **One scrub** (`src/lib/privacy/procurement-party-codes.ts`), the last pass of the shared telemetry sanitizer
  (`sanitizeJusticeTelemetryString`):
  - masks with `_` the code after `/suppliers/`, `/institutions/` or `/companies/` under `/procurement`, the company
    page's code (`/companies/<cui>`, but not `/companies/analytics` or `/companies/search`), and any `furnizor` or
    `cumparator` query value, with or without its `?`;
  - case-insensitive, after reading up to three layers of URL encoding, word by word so prose and punctuation stay.
    A word that changes is sent decoded. (Superseded on 25 November 2026 by the interim rule in *Reopened*, and to be replaced by the
    route templates.);
  - text naming a code — „CUI", „CIF", „tax ID" or „VAT ID", then digits with an optional country prefix or quotes —
    becomes `_` (`withoutNamedCodes`) in any telemetry string: page titles, and an element's label or title a click
    breadcrumb copies („Copiază CUI …"). The justice title heuristic stays PostHog's alone;
  - the legacy analytics names of the filters (`supplier_cui`, `authority_cui`) too;
  - a `URL` object is scrubbed as its address. Past the depth the sanitizer reads, a string is still scrubbed and an
    object is replaced by the redaction marker.
- **Sentry, at the transport** (`scrubbingTransport`, `scrubEnvelope`), the one point every envelope passes,
  whatever the SDK added after the event hooks (scope breadcrumbs and contexts, its own internal errors, feedback,
  standalone spans such as INP): each item and its headers are read as the serializer writes them (`toJSON`, URLs),
  and every string value in them is scrubbed. Object keys are not; no SDK producer was found putting an address
  in a key. A
  transaction or span touching a justice, procurement or company page is dropped; an item that cannot be read is
  dropped; of binary items only an image attachment (the reader's screenshot) is kept. The transport is part of the
  client's options, so it is in place from the client's creation.
- **Sentry, earlier too:** the client's `preprocessEvent` scrubs each event in place, `beforeBreadcrumb` scrubs each
  breadcrumb as it is recorded, and `beforeSend`/`beforeSendTransaction` keep their passes. These narrow what the
  SDK holds in memory; the transport is what guarantees what is sent.
- **Tracing:**
  - a transaction or span that touches a procurement or company page (not `/companies/search` or
    `/companies/analytics`) is dropped whole, as a justice one is;
  - a party page is read from the event's own route, not from earlier pages' breadcrumbs. A justice mention
    anywhere, breadcrumbs included, still drops it, as before TEL-001.
- **Session replay: off, site-wide** (root, R1). There is no replay integration, and both sample rates are 0.
  - Why: rrweb records a link's resolved address before Sentry's attribute masker runs. It writes the page URL into
    its own records, which no hook reaches. And a session refresh in flight can restart a replay after a stop. Not
    recording is the only sound option.
  - Bringing it back is a decision of its own (the owner's). It needs a Sentry/rrweb version that lets every
    recorded URL and attribute be scrubbed, with a test against the real recorder.
- **PostHog, at the request layer** (`guardPostHogRequests`), the principle of the Sentry transport. `before_send`
  is not enough on its own:
  - its logs, which the project's remote config can turn on, attach `location.href` to each record;
  - its conversations widget sends `current_url`;
  - neither meets `before_send`.

  Every request PostHog makes with page data (events, retries, `sendBeacon`, logs, widget calls; review 17 found no
  other in 1.408) goes through the instance's `_send_request`. Each request is sent `referrerPolicy: strict-origin`
  over `fetch`, so a same-origin proxy is not handed the page's address as `Referer`. XHR and `sendBeacon` follow the
  document's policy. That method is wrapped before `init`, so init's own requests pass through it too. The URL and
  the body go through the shared sanitizer; a body it cannot read is not sent. `_send_request` is posthog-js's
  internal method (1.408): if it is missing, PostHog is not started at all. Checked in posthog-js 1.408: after
  `before_send` the SDK only sets the event's `uuid`. The flags request is off (`advanced_disable_flags`).
- **Outside the guard, carrying no page data:**
  - remote config and extension script loads: token, version or cache-buster in their URLs;
  - product-tour images: configured URLs.
- **Outside the guard, operator-only (P3):** PostHog's toolbar, loaded only from a PostHog user's authorization,
  can send or save the current URL.
- **PostHog, earlier too:** `before_send` uses the same sanitizer, titles included, and `capturePageview` masks its
  own URL.

**Cost** (root, told to the owner): no session replay anywhere; no performance tracing on procurement and company
pages, the trade the justice pages already make.

**Tests and what they prove:** the transport is tested against the real Sentry client (`BrowserClient`, an
in-memory transport): an internal error and a feedback event, with raw breadcrumbs and contexts merged from the
scope, carry no code; without the scrubbing transport the same test sends it. The hooks, PostHog's `before_send`
and the scrub's rules are tested directly. PostHog's own send order was checked by reading posthog-js 1.408 and by
the reviews' in-memory runs. The PostHog guard is tested against the real posthog-js instance with no `before_send`
(`src/lib/analytics-request-guard.test.ts`): what reaches its request layer carries no code; with a pass-through
guard it does.

## Not a D6 leak (root, 19 November 2026)

- **An institution's code on its budget page.** The institution, contract and purchase pages link to the buyer's
  budget page, `/entities/<cui>`. The next page's address (PostHog's `$pathname`, Sentry's navigation `to`) therefore
  names the institution whose `/procurement/institutions/_` was masked.
  - A buyer is a public authority, never a natural person, and its code is public. `/entities/<cui>` is the budget
    product's own page, and it is not masked.
  - Institution codes are masked on procurement paths only for consistency. The case that matters stays masked: an
    analytics `cumparator` value equal to a withheld supplier's code.

## Residuals (P3, accepted by root)

- **Feedback screenshots:** an optional screenshot the reader chooses to attach can show a code.
- **PostHog's local storage:** the SDK writes the raw current URL into the reader's own browser
  (`$initial_person_info`, session props) before `before_send` runs. It is the reader's own address on their own
  device; what is sent is scrubbed.
- **Over-scrubbing:** a `/companies/<x>` path on another host, or a `furnizor` parameter on another page, is
  masked too.

## Tests

`src/lib/privacy/procurement-party-codes.test.ts`, `src/lib/sentry.test.ts` (party transactions dropped, a cyclic or
frozen event never throws, URL objects, depth, titles, every event type scrubbed in place), `src/lib/sentry-replay.test.ts`
(no replay integration and both rates 0 from any entry page, breadcrumbs scrubbed as recorded, the event hook
installed, the scrubbing transport set), `src/lib/sentry-transport.test.ts` (the real client; envelopes: standalone
spans, `toJSON`, attachments, unreadable items, inherited breadcrumbs), `src/lib/analytics.test.ts` (every PostHog URL
and title property), `src/lib/analytics-request-guard.test.ts` (the real posthog-js; URL and body; unreadable
bodies dropped; no request layer, no PostHog).
