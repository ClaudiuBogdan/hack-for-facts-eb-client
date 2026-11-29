# ERR-003: A malformed cookie turns every page into the error page, in the browser

**Status:** fixed (29 November 2026, see *The fix*). **Owner:** client-dev-polish. **Priority:** P2: rare (a cookie the site writes is always encoded), but
the site stays broken for that browser until the cookie goes. **Related:** ERR-002 (found while looking for a root-error
trigger), `src/lib/user-preferences.ts` (`readCookieValue`), `src/lib/i18n.tsx` (`readBrowserLocaleCookie`), the root's
`beforeLoad` in `src/routes/__root.tsx`.

## What happens

In the browser the root's `beforeLoad` reads its cookies from `document.cookie` and decodes each with
`decodeURIComponent`, unguarded. A value that is not valid percent-encoding (`%E0`) throws `URIError: URI malformed`, the
root fails, and the page shows the error page. The server decodes the same cookies safely (cookie-es), so the server HTML
is right and the page breaks as the browser takes over.

Shown on a built server of `dev` (26 November 2026), each cookie set to `%E0`:

| Cookie | What the reader sees |
|---|---|
| `ui-theme` | the error page on every load, after the right page flashes |
| `page-notices-dismissed` | the error page on the first in-app navigation |
| `user-locale` | the page works; two `URI malformed` errors in the console |

A reload does not help; only clearing the cookie does.

## What to do

- Decode once, guarded: `readCookieValue` and `readBrowserLocaleCookie` return the raw value (or null) when
  `decodeURIComponent` throws, so a bad cookie reads as no preference.
- A unit test per reader with `%E0`, and the three cookies above in an integration test of the root (page renders, no
  page error).

## The fix

`readCookieValue` (`src/lib/user-preferences.ts`) decodes guarded: a value that is not valid percent-encoding is
returned as written, which no reader accepts, so it reads as no preference. It is now the only browser cookie reader:
`readBrowserLocaleCookie`, `utils.ts`'s locale read and the theme provider's `readThemeCookie`, which each decoded on
their own, call it. Tests: `src/lib/user-preferences.test.ts` (`%E0` reads as written, a locale `%E0` as no locale) and
`tests/integration/malformed-cookies.spec.ts` (the three cookies at `%E0`: `/cookies` hydrates, a footer link to
`/privacy` works, no page error). The spec fails on the old code with `URI malformed`.
