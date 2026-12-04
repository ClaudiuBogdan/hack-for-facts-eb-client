# Page language from the URL only — design

**Date:** 3 Dec 2026. **Owner's decisions (quoted):**
- "remember default language is romanian, we show english if the url has the english language"
- Design 1 answer: "URL only, no link carrying" (ignore the cookie; links stay as they are)
- Next step: "Plan and build" (test-first, Astra-high reviews, back to the owner before any push)

## Intent

A page's language comes from its address alone: English when the URL has `?lang=en` (or the existing `/en/…` learning prefix), Romanian otherwise. A shared link shows every reader the same page; a crawler, which has no cookies, sees what a reader sees. The `user-locale` cookie, the `user-locale` localStorage key and the browser's language are never read for the language again, on the server or in the browser.

## Goals

- One rule everywhere: the root route's resolution, the browser's bootstrap before hydration, `getUserLocale`, the hover-preload check, heads (canonical, alternates), markdown twins and the API calls that pass a language all follow the URL.
- The language toggle switches by address only: English adds `lang=en`, Romanian removes `lang`. It no longer writes the cookie or storage.
- Stale preferences are forgotten: a browser that still holds a `user-locale` cookie or storage key has them deleted on its next visit.
- A client navigation that changes the language (an English page's plain link to a page without `lang`) loads the new page as a full document, as the toggle already does, so no component is left half-translated.

## Non-goals

- Links do not carry `lang` (the owner chose "no link carrying"): an English reader who follows a plain link reads the next page in Romanian.
- No change to the CDN's preference-cookie list (`config/cloudflare-public-html.json`) or to Cloudflare's cache rules: the cookie is deleted on the next visit, after which those readers' pages are cacheable again.
- No change to other preferences (theme, currency, inflation adjustment).

## Approaches considered

1. **URL only with links carrying `lang`** (a root search rule keeping `lang`): English readers stay in English. Not chosen by the owner.
2. **URL only, no link carrying** — chosen.
3. **Keep the cookie in the browser only**: the server and the browser would disagree on the language and hydration would mismatch. Rejected.

## Design

- `resolveLocale({ pathname, searchStr })` (src/lib/i18n.tsx): `?lang`, then the `/en|/ro` path prefix, then Romanian. Its cookie and storage inputs go; `browserLocaleFor` and `getUserLocale` use the same rule.
- Root `beforeLoad`: no cookie read for the language. In the browser, when the resolved language differs from the active one on a client navigation, it redirects to the same address with `reloadDocument` (the hover preload already skips addresses in another language, `switchesLanguage`).
- `client.tsx` hydration bootstrap: unchanged code, now URL-only through `getUserLocale`.
- Toggle: navigate to the same path with `lang=en` (English) or without `lang` (Romanian), `replace`, `reloadDocument`; the `/en|/ro` prefix swap stays. `setUserLocale` goes.
- `forgetStoredLocale()` (src/lib/user-preferences.ts): deletes the `user-locale` cookie and storage key; the app shell calls it once on mount.
- Tests, specs and the CI build check that pin the cookie are changed to the new rule. `scripts/check-built-cookie-render.mjs` keeps its CACHE-001 purpose with the theme cookie (`ui-theme=dark` renders `class="dark"`), and checks that `?lang=en` renders English while a `user-locale=en` cookie on a bare URL renders Romanian.

## Left to the builder

The exact names of helpers and tests; how the browser-only redirect detects a client navigation (not the first load).
