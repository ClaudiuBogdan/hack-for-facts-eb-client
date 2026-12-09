/**
 * Writes to `<html>` that keep their value still cost: Chromium restyles the
 * whole document for a `lang` set again (every `:lang` match is invalidated),
 * 117ms at 4x CPU on the landing, right after hydration, where the first
 * clicks land. The server already writes both, so hydration writes nothing.
 */

/** The theme `<html>` carries as a class (`ResolvedTheme` in the theme provider). */
type ResolvedTheme = 'light' | 'dark'

/** Sets `<html lang>` when it differs. */
export function setRootLang(lang: string): void {
  const root = document.documentElement
  if (root.getAttribute('lang') !== lang) root.setAttribute('lang', lang)
}

/** Puts the theme's class on `<html>`, and takes the other one off, unless that is how it already is. */
export function setRootTheme(theme: ResolvedTheme): void {
  const { classList } = document.documentElement
  const other: ResolvedTheme = theme === 'dark' ? 'light' : 'dark'
  if (classList.contains(theme) && !classList.contains(other)) return
  classList.remove('light', 'dark')
  classList.add(theme)
}
