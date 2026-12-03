# Page language from the URL only — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** a page is English only when its URL says so (`?lang=en`, or the `/en/…` prefix); the `user-locale` cookie and storage are never read for the language.

**Architecture:** one resolution rule (`resolveLocale`, URL only) used by the root route, the browser bootstrap, `getUserLocale` and the preload check; a client navigation that changes the language reloads the document; the toggle switches by address; stale cookie and storage are deleted.

**Tech stack:** TanStack Start (SSR), Lingui, Vitest, Playwright.

**Spec:** docs/superpowers/specs/2026-12-03-url-language-design.md

## Global constraints

- Owner: "remember default language is romanian, we show english if the url has the english language"; "URL only, no link carrying".
- Romanian is the default; English only from `?lang=en` or the `/en/` prefix; never cookie, storage or Accept-Language.
- No link starts carrying `lang` (non-goal).
- `yarn run check` and CI's Build step (build, build:validate, check-built-cookie-render, check-built-page-cache-headers) green before any push; heavy runs under `flock -x /home/sysadmin/projects/agent-sessions/client-heavy.lock`.
- Astra-high (gpt-6.2-astra, high, read-only, no network) reviews the branch; the owner sees the result before any push.

## Review focus

1. A first load in the browser must not reload itself (the redirect is for client navigations only): an English URL's first load stays put.
2. Hydration: server and browser resolve the same language for the same URL, cookie or not.
3. The hover preload of a plain link from an English page is skipped (it would switch the language), and clicking it loads a full Romanian document.
4. A stale `user-locale=en` cookie with a bare URL renders Romanian on the server, in the browser, and in the markdown twin.
5. The toggle on a `/en/learning/...` path swaps the prefix, not `lang`.

---

### Task 1: One URL-only rule

**Files:** src/lib/i18n.tsx, src/lib/utils.ts, src/lib/user-preferences.ts; tests src/lib/i18n.test.ts, src/lib/utils.test.ts, src/lib/user-preferences.test.ts.

**Interfaces — produces:** `resolveLocale({ pathname, searchStr }): SupportedLocale`; `browserLocaleFor(location)` (URL only); `getUserLocale(): Locale` (active i18n locale, then the URL's `lang`, then the path prefix, then `ro`); `forgetStoredLocale(): void` (deletes the `user-locale` cookie and storage key). Removed: `setUserLocale`, the cookie/storage inputs of `resolveLocale`.

- [ ] Failing tests: `resolveLocale` ignores a cookie and storage (`{ pathname: '/', searchStr: '' }` with a cookie `en` set → `ro`); `?lang=en` → `en`; `/en/learning` → `en`. `getUserLocale` with `user-locale=en` cookie and storage and a bare URL → `ro`; with `?lang=en` → `en`. `forgetStoredLocale` deletes both.
- [ ] Run → FAIL. Implement. Run → PASS. Commit `feat(i18n): Language from the address only`.

### Task 2: Root, toggle and stale preferences

**Files:** src/routes/__root.tsx, src/components/theme/language-toggle.tsx, src/components/app/app-shell.tsx; tests for the root's beforeLoad, the toggle, src/hooks/use-warm-route-code.router.test.tsx.

- [ ] Failing tests:
  - the root's `beforeLoad` resolves the language without reading the cookie (server and browser);
  - in the browser, a client navigation whose URL resolves another language than the active one is redirected to the same href with `reloadDocument`; the first load is not;
  - the toggle to English navigates with `lang: 'en'`, to Romanian with no `lang`, both `replace` and `reloadDocument`, and writes neither cookie nor storage; on `/en/learning/x` it swaps the prefix;
  - the app shell calls `forgetStoredLocale` on mount;
  - the warm-route test's language switch comes from the URL, not a cookie.
- [ ] Run → FAIL. Implement. Run → PASS. Commit `feat(i18n): Switch language by address only`.

### Task 3: Build check, specs and the rest of the suite

**Files:** scripts/check-built-cookie-render.mjs; tests/integration specs that set `user-locale` (ins-native-saved-chart, ins-native-entity, statistics-ins-native-outcomes, statistics-dataset-detail, statistics-comparisons, malformed-cookies); any unit test the full suite shows still pinning the cookie (e.g. markdown-response, public-html-cache).

- [ ] The build check: `?lang=en` renders `lang="en"`; a `user-locale=en` cookie on a bare URL renders `lang="ro"`; `ui-theme=dark` renders `class="dark"` (the CACHE-001 guard, kept with a cookie that still renders).
- [ ] Specs that set the cookie to get English use `?lang=en` instead; `malformed-cookies` keeps its malformed cookie and expects Romanian.
- [ ] Full vitest, `yarn run check`, CI's Build step → PASS. Commit `test(i18n): Pin the address-only language`.

### Task 4: Review and hand-over

- [ ] Astra-high review of the branch; one fix pass, each fix with a failing test first.
- [ ] Merge origin/dev, gates, 13-digit scan; report to the owner with the result before any push.
