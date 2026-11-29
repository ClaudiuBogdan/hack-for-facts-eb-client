# I18N-003: A language kept only in the browser's storage makes React throw the server's page away

**Status:** open (filed 29 November 2026 13:09 UTC). **Owner:** unassigned; whoever owns locale resolution (root assigns).
**Priority:** medium after launch; no wrong figure, nothing changes for crawlers or for a reader without a stored
language, but every page load of an affected reader is rendered twice and flashes Romanian first. **Related:**
`src/client.tsx`, `src/lib/utils.ts` (`getUserLocale`, `setUserLocale`), `src/lib/i18n.tsx` (`resolveLocale`,
`browserLocaleFor`), `src/routes/__root.tsx` (`readLocaleCookie`), `src/lib/sentry.ts` (`getReactRootErrorHandlers`).
Raised by the Codex review of SEO-037 (29 November 2026) and named as an app-wide residual; root asked for it to be
filed, not fixed, that day.

## What happens

The server picks the page's language from the address (`?lang=`, `/en/…`), then the `user-locale` cookie, then
Romanian. It cannot see the browser's storage. The browser, before it hydrates, activates `getUserLocale()`: the
address, the cookie, then **`localStorage['user-locale']`**; the root route's `beforeLoad` reads storage the same way
in the browser. With English in storage and no cookie, the server sends a
Romanian page and the browser hydrates it as English. Every translated string differs, React gives up on the server's
HTML and renders the whole page again on the client.

Measured on Chronos dev (`https://dev-chronos.transparenta.eu`, 29 November 2026): the page's `h1`–`h3`, links, buttons
and paragraphs are tagged as the HTML is parsed, before any script runs, and counted after hydration.

| Browser state | Server language | Page language after load | Server nodes kept |
|---|---|---|---|
| nothing stored | ro | ro | `/primarie/4267117` 153 of 158 · `/entities/4267117` 79 of 82 |
| `localStorage` en, no cookie | **ro** | **en** | **0 of 158 · 0 of 82** |
| cookie en | en | en | 153 of 158 · 79 of 82 |
| `localStorage` ro, cookie en | en | en | 153 of 158 · 79 of 82 |

The page also never writes the cookie from storage (it stays absent after the load), so the next load repeats it.

## Who has a language only in storage

- Anyone who chose English before 10 January 2026 and has not used the language toggle since: until 0a1899ff3
  `setUserLocale` wrote only `localStorage`.
- Anyone whose cookie expired (it lives 365 days, storage does not expire) or was cleared while storage was kept.

## Why nobody saw it

`getReactRootErrorHandlers` sends `onRecoverableError` to Sentry only, so a hydration mismatch prints nothing in the
console, not even in `yarn dev`. A "no hydration warnings" check in a browser therefore proves nothing; Sentry should
hold these as React error 418 from affected readers. The tagging probe above is a check that does see it.

## What a fix needs

For the owner to choose; the shape that keeps both rules:

- hydrate in the language the server rendered (it is in `<html lang>`), so hydration never mismatches. Two places read
  storage in the browser today and both need it: the bootstrap's `getUserLocale()` in `client.tsx`, and the root
  route's `beforeLoad` (`readBrowserStoredLocale()` into `resolveLocale`), which runs again in the browser;
- after hydration, if the stored language differs and neither the address nor a cookie chose one, write the cookie
  (`setUserLocale`) and switch, so the reader keeps their choice and the next load is rendered right by the server;
- in development, also print recoverable errors to the console, so a mismatch is seen where it is made.

## Closing it

- The four states above, on `/primarie/4267117` and one other page: the server's nodes are kept in every state, and
  the page ends in the reader's language.
- After one load with English only in storage, the cookie holds `en` and the next server render is English.
- A unit test for the language the client hydrates with.
