import { useSyncExternalStore } from 'react'

/**
 * What a canvas has to be drawn again for, besides its data and size: the device's pixel ratio (a browser zoom fires
 * `resize`) and the theme (the `dark` class on `<html>`, which changes the colour tokens it paints with).
 */

function subscribeToPixelRatio(onChange: () => void): () => void {
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** The device's pixel ratio; 1 on the server. */
export function useDevicePixelRatio(): number {
  return useSyncExternalStore(
    subscribeToPixelRatio,
    () => window.devicePixelRatio || 1,
    () => 1,
  )
}

function subscribeToTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] })
  return () => observer.disconnect()
}

/** Whether the page wears the dark theme; false on the server and in the hydration pass. */
export function useDarkTheme(): boolean {
  return useSyncExternalStore(
    subscribeToTheme,
    () => document.documentElement.classList.contains('dark'),
    () => false,
  )
}
