/**
 * The landing's ⌘K / Ctrl+K before its code runs: a few lines in the head that
 * focus the server's search field, so the press is the page's from the first
 * paint, not the browser's (Chrome's Ctrl+K goes to the address bar). The
 * search field's own handlers take over once the page has hydrated.
 *
 * The rule is theirs (`deferred-landing-search.tsx`, `landing-search.tsx`):
 * Cmd on Apple platforms, Ctrl elsewhere, without Alt or Shift; never while
 * a field is being typed in — the search field included, where ⌘K stays the
 * browser's — nor during a composition.
 *
 * It listens on the window in the capture phase: React, once its root is up,
 * stops events aimed at a part of the page still hydrating, and this press
 * must still reach the field. It stands down for good:
 * - once the page's code has taken ⌘K over: its first claim
 *   (`useClaimSearchShortcut`, counted on `window.__searchShortcutClaims`)
 *   says it is running, and from then on its handlers — the field's, or the
 *   dock's where nothing claims it — answer every press;
 * - on any other page the reader goes on to (the listener outlives the
 *   landing; a client navigation back runs this script again, so it installs
 *   itself once per document).
 *
 * It also tells the search field whether a composition is open
 * (`window.__searchComposing`): an IME's word begun before hydration sent no
 * `compositionstart` the field could see, and the combobox must not replace
 * the input in the middle of it (`deferred-landing-search.tsx`).
 *
 * Plain ES5 text, not compiled: it runs before any of the page's code.
 */
declare global {
  interface Window {
    /** 1 while a composition is open, as the landing head's script saw it; undefined where no such script ran. */
    __searchComposing?: number
  }
}

export const LANDING_SEARCH_SHORTCUT_SCRIPT = [
  '(function(w,d){',
  'if(w.__landingSearchShortcut)return;w.__landingSearchShortcut=1;',
  "w.addEventListener('compositionstart',function(){w.__searchComposing=1},true);",
  "w.addEventListener('compositionend',function(){w.__searchComposing=0},true);",
  'var apple=/Mac|iPhone|iPad|iPod/i.test(navigator.userAgent);',
  "w.addEventListener('keydown',function(e){",
  "if(w.__searchShortcutClaims!==undefined||location.pathname!=='/'||e.defaultPrevented||e.isComposing||e.keyCode===229)return;",
  "if(e.code!=='KeyK'||e.altKey||e.shiftKey||!(apple?e.metaKey:e.ctrlKey))return;",
  'var i=d.querySelector(\'input[role="combobox"]\'),t=e.target;',
  'if(!i||(t&&(t.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))))return;',
  'e.preventDefault();i.focus()',
  '},true)})(window,document)',
].join('')
