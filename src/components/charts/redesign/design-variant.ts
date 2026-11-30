import { useSyncExternalStore } from 'react'

/**
 * Which design of the charts pages this browser shows while the redesign is under review.
 * Development only: a production build always renders today's pages, before any storage is read.
 * The choice is kept per browser and never goes into a chart's link.
 */
export type ChartsDesign = 'current' | 'a' | 'b'

const DESIGN_KEY = 'charts-redesign-variant'
const CHANGE_EVENT = 'charts-redesign-change'

const isDesign = (value: unknown): value is ChartsDesign => value === 'current' || value === 'a' || value === 'b'

let hashAdopted = false

/** `#design=a|b|current` picks the design once, on load, so a review link can open one directly. */
function adoptHash(): void {
  if (hashAdopted) return
  hashAdopted = true
  const fromHash = /(?:^#|&)design=(current|a|b)\b/.exec(window.location.hash)?.[1]
  if (!isDesign(fromHash)) return
  try {
    localStorage.setItem(DESIGN_KEY, fromHash)
  } catch {
    // No storage: the default design stays.
  }
}

function readDesign(): ChartsDesign {
  if (!import.meta.env.DEV) return 'current'
  adoptHash()
  try {
    const stored = localStorage.getItem(DESIGN_KEY)
    return isDesign(stored) ? stored : 'current'
  } catch {
    return 'current'
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // No storage: the choice lasts until the page reloads.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export function setChartsDesign(design: ChartsDesign): void {
  write(DESIGN_KEY, design)
}

export function useChartsDesign(): ChartsDesign {
  return useSyncExternalStore(subscribe, readDesign, () => 'current')
}
