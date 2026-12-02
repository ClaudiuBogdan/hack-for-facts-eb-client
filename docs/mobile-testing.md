# Mobile testing: what to simulate, what to check

How to test and optimise a page for phones before it ships: the viewports and
settings to emulate, the edge cases to check, the traps of the test setup, and
what only a real device can tell. Use it for any new page, any shared component
that renders on a phone (search, filters, dialogs, charts), and any fix of a
mobile bug. It complements [`e2e-testing-spec.md`](e2e-testing-spec.md) and
[`e2e-reliability-guide.md`](e2e-reliability-guide.md).

## 1. Viewports

Check every page at the first four; add the others when the change touches
layout, overlays, sticky parts or anything sized from the viewport.

| Viewport | Why |
|---|---|
| 390×844 | Main phone (iPhone 13/14/15). Screenshots and integration checks use it. |
| 360×800 | Common Android width. Long words, units and buttons wrap first here. |
| 1280×800 | Desktop: a mobile fix must leave it unchanged (compare screenshots). |
| 1440×900 | Wide desktop. |
| 320×568 | Narrowest still in use (small iPhone SE). Nothing may scroll sideways. |
| 412×915 | Large Android (Pixel). |
| 844×390, 932×430 | Phone in landscape: wide but short. Anything sized or offset by a width breakpoint alone breaks here (DESIGN.md, "Trigger geometry"). |
| 768×1024 | Tablet: coarse pointer at a desktop-like width. |
| 1440×520 | Short desktop window: height-based logic must not mistake it for a phone. |

## 2. Emulation settings

- Playwright `devices['iPhone 13']` or `devices['Pixel 7']`, or by hand:
  `isMobile: true`, `hasTouch: true`, `deviceScaleFactor: 2–3`.
- **Use a normal Chrome user agent.** The default `HeadlessChrome` UA is treated
  as a bot, so the server renders everything before sending and streaming never
  shows.
- Both languages: the `user-locale` cookie set to `ro` and to `en`. English
  labels are often longer.
- Light and dark (`colorScheme`), and `reducedMotion: 'reduce'` once.
- Drive touch with `tap()`, not `click()`. Headless Chrome reports no hover, so
  `hover:` styles never apply.
- For speed: CPU throttling ×4 and a slow-4G network profile. Judge a speed
  change on repeated runs of the same build: one run varies by about ±100 ms TBT.

## 3. Simulating the on-screen keyboard

Emulation has no on-screen keyboard. Simulate the space it takes:

1. Focus the field and wait until the page is hydrated (section 6).
2. Shrink the viewport to what a keyboard leaves, e.g. 390×844 → 390×315
   (`page.setViewportSize`). This fires `visualViewport` `resize`, as a keyboard
   does.
3. **Also open it in steps** (e.g. four shrinks of 70 px). Android keyboards
   animate, so code that only reacts to one large jump misses them.
4. Close it by restoring the size: a closing keyboard resizes the window too.

Check with the keyboard open:

- The field stays visible, near the top, not under a sticky header or the
  address bar.
- A results panel or list fits in the room above the keyboard. It shows several
  rows (at least three when the room allows) and scrolls inside itself. It never
  shrinks to a sliver, never reaches behind the keyboard, and never sits under
  the content that follows it.
- Each visible row can be tapped: `document.elementFromPoint` at the row's
  centre is inside the row, and the row is not `aria-disabled`.
- Closing the keyboard does not close a list the reader is using (Radix Select
  closes on any `resize`; on a coarse pointer use the native picker, as
  `ChoiceSelect` does).
- A desktop window made shorter by the same amount does not scroll the page.
  Keyboard logic must also require a coarse pointer.

## 4. Edge cases by area

**Layout**
- No sideways scroll: `document.documentElement.scrollWidth <= innerWidth`.
  Watch `sr-only` tables (they do not narrow; wrap them in a clipped box), long
  names, unbroken codes, units beside large figures, and wide charts.
- Sticky headers, the bottom dock and fixed buttons never cover a field, a row
  or a link that is in use.
- Safe areas: content clears the notch and the home indicator (`env(safe-area-inset-*)`).
- Offsets and heights tied to the viewport are bounded by its height, not only
  its width.

**Touch**
- Details shown on hover also open on tap and on keyboard focus (chart tooltips,
  marks, info icons).
- Hit targets are at least 44×44 px and larger than the mark they belong to.
- Nothing works only by hover.
- Fields are at least 16 px (`text-base`), or iOS zooms the page on focus.

**Overlays (dropdowns, dialogs, sheets)**
- A dropdown inside a sheet or dialog: the close tap lands where expected, and
  the list stays above the keyboard.
- Page scroll is locked while a dialog is open and restored after.
- The overlay's stacking order puts it above everything after it in the page.

**Search and comboboxes**
- Section 3, plus: arrow keys, Enter, Escape, and the `combobox`/`listbox`/
  `option` roles keep working; typing before hydration is not lost.

**Charts**
- Readable at 390 with one y-axis; labels never collide; the picked or largest
  figure is the one printed when space is short.
- Tooltip on tap; a table or list fallback exists; any wrapper used for clipping
  does not cut the last bar's label.

**Data states**
- Loading, empty, error with retry, a partial (current) year, very long entity
  names, very large and very small amounts. Units stay attached to their amount.
- Changing a period or year never blanks the page: the previous content stays,
  dimmed, until the new one arrives.

**Language and theme**
- RO and EN at 360: no clipped labels or buttons.
- Dark mode: contrast of muted text, warning marks and chart colours.

## 5. Performance on a phone

- Throttled as in section 2: first contentful paint, largest contentful paint,
  total blocking time, and the size of the JavaScript sent.
- Heavy parts below the fold load lazily. Their code is carried by the route
  that shows them (see `docs/performance/`).
- Measure a production build, not the dev server.

## 6. Test-setup traps

- **Type only after hydration.** Text typed before React hydrates an input shows
  in the box but never reaches state. Use the shared `waitForHydration` /
  `waitForPageReady` helpers in `tests/utils/test-helpers.ts`.
- **Hydration mismatches don't print** to the console: they go to the error
  reporter only. To check, record server nodes before the app runs and count how
  many are still connected after hydration. Compare with `dev` at the same
  width, since some parts (the side menu at 360) are rebuilt on the client by
  design.
- **Network bursts on a busy host** abort a page's requests
  (`net::ERR_NETWORK_CHANGED`): the page never hydrates and looks broken. Read
  the failure's "what the page reported" before suspecting the code; CI does not
  show it.
- **WebGL may be missing** in a memory-capped runner, so maps show their
  "cannot be displayed" message. Probe WebGL on `about:blank` before blaming the
  map.
- **Time inside the page**, not from the test: `click()` resolves only once the
  main thread is free, so a "50 ms after" sample may really come seconds later.
  Use a `MutationObserver` or `performance.now()` in the page.
- **Parts shown a frame later** (`aria-hidden` until a `requestAnimationFrame`)
  have no accessible name before that: wait for the shown state before
  `getByRole`.
- **Mocks resolve from the spec's file name.** A probe spec under a new name gets
  no fixtures and reads the live API.

## 7. What needs a real device

Emulation can't show these. Check them on a real Android phone (Chrome and one
other browser, e.g. Brave or Samsung Internet) and an iPhone (Safari) before
calling a mobile fix done:

- The real keyboard: how far the browser scrolls a focused field, the animation,
  and whether `visualViewport.offsetTop` is counted (iOS Safari pans the visual
  viewport instead of resizing the page).
- The collapsing address bar, overscroll bounce on iOS, and the safe areas.
- Native pickers (`<select>`, date) and autofill bars above the keyboard.
- Text size changed in the phone's accessibility settings.

A short pass for each device: open the landing page; search for a town and pick
a result with the keyboard open; open a filter panel and pick from a list; tap a
chart mark; change the year; rotate to landscape and repeat the search.

## 8. Recording results

- Screenshots in the worktree's `.tmp/<task>-shots/` (not committed), named
  `<page>-<width>-<theme>-<lang>[-keyboard].png`. A fix gets before and after,
  and the 1280 pair must match.
- A mobile bug fix comes with an integration check at 390 that reproduces it,
  fails on the old code and passes on the new one.
