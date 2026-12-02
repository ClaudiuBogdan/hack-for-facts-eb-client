# Text-and-data-mining reservation (TDMRep) — client

The site's AI policy (owner, 28 Nov 2026) is search yes, AI answers yes, training no. It is stated as Content Signals in robots.txt and on SSR responses. This change adds the EU opt-out from commercial text-and-data mining: Directive (EU) 2019/790 Art. 4(3), "expressly reserved by their rightholders in an appropriate manner, such as machine-readable means in the case of content made publicly available online".

## Decision

Root relayed the request on 1 Dec 2026, ~13:3xZ. The owner approved this exact build on 1 Dec 2026 by the question tool: "Build as listed (Recommended)".

1. **`tdm-reservation: 1` on every response** the client's server writes: pages, markdown, 404s, redirects and `public/` files (robots.txt, llms.txt, sitemap.xml, assets).
   - `server.ts` sets Content-Signal only on what passes through the Start handler, and static files bypass it.
   - So the header is put on by a Nitro plugin that wraps `ServerResponse.writeHead`, the mechanism the crawl guard's noindex header already uses on Chronos dev (`src/server/crawl-guard`).
   - Generalised once: `headerOnNodeResponses(prototype, name, value)` in `src/server/node-response-header.ts`. The crawl guard's `noindexNodeResponses` keeps its behaviour on top of it.
2. **`/.well-known/tdmrep.json`** reserves the whole site: `[{"location":"/*","tdm-reservation":1}]`.
   - It has no `tdm-policy`: TDMRep wants a machine-readable (ODRL) policy there, and none exists.
3. **robots.txt training block:** eight more names get `Disallow: /`.
   - Vendor-documented as collecting for model training: `Applebot-Extended`, `Meta-ExternalAgent`, `Amazonbot`, `AI2Bot`.
   - Named by root, with no vendor page found: `Bytespider`, `cohere-ai`, `cohere-training-data-crawler`, `Diffbot`.
4. **Search and answer bots stay allowed** through `User-agent: *` or their own Allow groups. Their vendors document them as search or user-triggered:
   - Applebot;
   - Meta-WebIndexer and Meta-ExternalFetcher;
   - Amzn-SearchBot and Amzn-User;
   - OAI-SearchBot and ChatGPT-User;
   - PerplexityBot;
   - Claude-SearchBot and Claude-User.

## Cloudflare's managed robots.txt (found 1 Dec 2026)

- Cloudflare prepends its own managed block to robots.txt on both dev-chronos.transparenta.eu and transparenta.eu.
  - It is a catch-all `User-agent: *` group with `Content-Signal: search=yes,ai-train=no,use=reference`, followed by about 31 named crawlers disallowed.
  - It already names 6 of the 8 above: Amazonbot, Applebot-Extended, Bytespider, Diffbot, cohere-ai, meta-externalagent.
  - It does not name AI2Bot or cohere-training-data-crawler.
  - It also disallows Baiduspider and PetalBot, which are search-engine crawlers.
- Root relayed a decision to keep Cloudflare's block and leave the client's file unchanged. Asked directly, the owner chose **"Keep all 8 as built"**: the client's file stays complete on its own, and repeating six names does no harm.
- The client's file follows Cloudflare's block, so the site serves two `User-agent: *` groups and two Content-Signal lines (Cloudflare's and the site's).

## Trade-off the owner accepted

- TDMRep's flag is binary, with no exceptions. So `tdm-reservation: 1` sits beside `Content-Signal: … ai-input=yes` on llms.txt and the markdown.
- The permitted uses (search, AI answers that link to the source) are carried by Content-Signal and by the Terms clause.

## Not in this change

- **The Terms clause** (RO + EN) is a draft with root, waiting for the owner's approval of its wording. Its "machine-readable" bullet becomes true only once this change is live.
- **The API host** (dev-chronos-api / production API) is served by the server repo and gets neither the header nor the file.
- **Chronos dev's crawl guard** replaces robots.txt with `Disallow: /`. The robots change is visible only where the guard is off (production, local builds), while the header and tdmrep.json show everywhere.

## Sources read (1 Dec 2026)

- TDMRep, W3C Community Group Final Report (10 May 2024): https://www.w3.org/community/reports/tdmrep/CG-FINAL-tdmrep-20240510/
- Apple: https://support.apple.com/en-us/119829
- Meta: https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/
- Amazon: https://developer.amazon.com/amazonbot
- Ai2: https://allenai.org/crawler
- OpenAI: https://developers.openai.com/api/docs/bots
- Anthropic: https://support.claude.com/en/articles/8896518
- Google: https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers
- Directive 2019/790 Art. 3, 4 and 7: https://www.legislation.gov.uk/eudr/2019/790/contents. EUR-Lex returned empty pages to the fetcher.
