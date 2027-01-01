import flakesUrl from './art/christmas-flakes.avif?no-inline'
import type { MotionMessage, Size } from './christmas-frames'

/**
 * The page's side of the falling snow: it lays out the canvas and tells
 * whoever draws on it (`christmas-frames.ts`) what they need to know — the
 * picture of the flakes, the theme, the size, and whether it is on screen.
 *
 * The drawing is done in a worker. On the page's own thread it is not much
 * either, but each of its frames would have the browser look again at every
 * other animation of the scene, and on a phone that adds up to a quarter of
 * the thread. A browser that cannot draw in a worker does it on the page.
 */

type Teller = { readonly tell: (message: MotionMessage, hand?: readonly Transferable[]) => void; readonly end: () => void }

const canHandOver = () => typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype

async function tellerOf(): Promise<Teller> {
  if (canHandOver()) {
    const worker = new Worker(new URL('./christmas-motion.worker.ts', import.meta.url), { type: 'module' })
    return { tell: (message, hand = []) => worker.postMessage(message, [...hand]), end: () => worker.terminate() }
  }
  const { createMotion } = await import('./christmas-frames')
  return { tell: createMotion(), end: () => undefined }
}

/** A band can be night in either theme: `data-christmas-snow="night"`. */
const isDark = (sky: HTMLElement) => sky.dataset.christmasSnow === 'night' || document.documentElement.classList.contains('dark')
const sizeOf = (host: HTMLElement): Size => ({ width: host.offsetWidth, height: host.offsetHeight, ratio: window.devicePixelRatio || 1 })

export function startChristmasMotion(hero: HTMLElement): () => void {
  const sky = hero.querySelector<HTMLElement>('[data-christmas-snow]')
  const undo: (() => void)[] = []
  let stopped = false

  const begin = async () => {
    if (!sky) return
    const teller = await tellerOf()
    undo.push(() => {
      teller.tell({ type: 'stop' })
      teller.end()
    })
    if (stopped) return finish()

    const picture = new Image()
    picture.src = flakesUrl
    await picture.decode()
    const crystals = await createImageBitmap(picture)
    if (stopped) return

    const element = document.createElement('canvas')
    element.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
    sky.append(element)
    undo.push(() => element.remove())
    const canvas = canHandOver() ? element.transferControlToOffscreen() : element
    teller.tell({ type: 'snow', canvas, crystals, dark: isDark(sky), size: sizeOf(sky) }, canvas instanceof HTMLCanvasElement ? [] : [canvas, crystals])

    const size = new ResizeObserver(() => teller.tell({ type: 'size', size: sizeOf(sky) }))
    const view = new IntersectionObserver((entries) => teller.tell({ type: 'seen', seen: entries[entries.length - 1].isIntersecting }))
    const theme = new MutationObserver(() => teller.tell({ type: 'theme', dark: isDark(sky) }))
    size.observe(sky)
    view.observe(sky)
    theme.observe(document.documentElement, { attributeFilter: ['class'] })
    undo.push(() => [size, view, theme].forEach((observer) => observer.disconnect()))
    sky.style.opacity = '1'
  }

  const finish = () => {
    stopped = true
    for (const step of undo.splice(0).reverse()) step()
  }
  // Decoration: what does not arrive leaves the still scene, and is nobody's error.
  begin().catch(() => undefined)
  return finish
}
