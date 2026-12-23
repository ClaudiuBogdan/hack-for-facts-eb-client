import flakesUrl from './art/christmas-flakes.avif?no-inline'
import type { MotionAnswer, MotionMessage, Size } from './christmas-frames'

/**
 * The page's side of the header's motion: it lays out the two canvases and
 * tells whoever draws on them (`christmas-frames.ts`) what they need to know —
 * the pictures, the theme, the size, and what is on screen.
 *
 * The drawing is done in a worker. On the page's own thread it is not much
 * either, but each of its frames would have the browser look again at every
 * other animation of the header, and on a phone that adds up to a quarter of
 * the thread. A browser that cannot draw in a worker does it on the page.
 */

type Teller = { readonly tell: (message: MotionMessage, hand?: readonly Transferable[]) => void; readonly end: () => void }

const canHandOver = () => typeof Worker === 'function' && typeof OffscreenCanvas === 'function' && 'transferControlToOffscreen' in HTMLCanvasElement.prototype

async function tellerOf(answer: (what: MotionAnswer) => void): Promise<Teller> {
  if (canHandOver()) {
    const worker = new Worker(new URL('./christmas-motion.worker.ts', import.meta.url), { type: 'module' })
    worker.addEventListener('message', (event: MessageEvent<MotionAnswer>) => answer(event.data))
    return { tell: (message, hand = []) => worker.postMessage(message, [...hand]), end: () => worker.terminate() }
  }
  const { createMotion } = await import('./christmas-frames')
  return { tell: createMotion(answer), end: () => undefined }
}

const loaded = (image: HTMLImageElement) => (image.complete && image.naturalWidth > 0 ? Promise.resolve() : new Promise<void>((done) => image.addEventListener('load', () => done(), { once: true })))
/** A band can be night in either theme: `data-christmas-snow="night"`. */
const isDark = (sky: HTMLElement | null) => sky?.dataset.christmasSnow === 'night' || document.documentElement.classList.contains('dark')
/** As it is laid out, not as it is seen: the window turns the scarf in perspective. */
const sizeOf = (host: HTMLElement): Size => ({ width: host.offsetWidth, height: host.offsetHeight, ratio: window.devicePixelRatio || 1 })

export function startChristmasMotion(hero: HTMLElement): () => void {
  const sky = hero.querySelector<HTMLElement>('[data-christmas-snow]')
  const cloth = hero.querySelector<HTMLElement>('[data-christmas-scarf]')
  const undo: (() => void)[] = []
  let stopped = false

  const canvasIn = (host: HTMLElement) => {
    const canvas = document.createElement('canvas')
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%'
    host.append(canvas)
    undo.push(() => canvas.remove())
    return canHandOver() ? canvas.transferControlToOffscreen() : canvas
  }

  const begin = async () => {
    const teller = await tellerOf((what) => cloth?.parentElement?.toggleAttribute('data-moving', what === 'scarf-moving'))
    undo.push(() => {
      teller.tell({ type: 'stop' })
      teller.end()
      cloth?.parentElement?.removeAttribute('data-moving')
    })
    if (stopped) return finish()

    const nameOf = (host: Element) => (host === sky ? 'snow' : 'scarf')
    const sizes = new ResizeObserver((entries) => {
      for (const { target } of entries) teller.tell({ type: 'size', of: nameOf(target), size: sizeOf(target as HTMLElement) })
    })
    const views = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) teller.tell({ type: 'seen', of: nameOf(target), seen: isIntersecting })
    })
    const theme = new MutationObserver(() => teller.tell({ type: 'theme', dark: isDark(sky) }))
    theme.observe(document.documentElement, { attributeFilter: ['class'] })
    undo.push(() => [sizes, views, theme].forEach((observer) => observer.disconnect()))
    const present = (host: HTMLElement, message: MotionMessage, hand: readonly Transferable[]) => {
      teller.tell(message, hand)
      sizes.observe(host)
      views.observe(host)
    }

    const snowfall = async () => {
      if (!sky) return
      const picture = new Image()
      picture.src = flakesUrl
      await picture.decode()
      const crystals = await createImageBitmap(picture)
      if (stopped) return
      const canvas = canvasIn(sky)
      present(sky, { type: 'snow', canvas, crystals, dark: isDark(sky), size: sizeOf(sky) }, canvas instanceof HTMLCanvasElement ? [] : [canvas, crystals])
      sky.style.opacity = '1'
    }
    const sway = async () => {
      const images = ['shadow', 'back', 'front'].map((part) => hero.querySelector<HTMLImageElement>(`[data-christmas-piece="${part}"]`)).filter((image) => image !== null)
      if (!cloth || images.length < 3) return
      await Promise.all(images.map(loaded))
      // Premultiplied here: a texture made from a bitmap takes it as it is.
      const pieces = await Promise.all(images.map((image) => createImageBitmap(image, { premultiplyAlpha: 'premultiply' })))
      if (stopped) return
      const canvas = canvasIn(cloth)
      present(cloth, { type: 'scarf', canvas, pieces, size: sizeOf(cloth) }, canvas instanceof HTMLCanvasElement ? [] : [canvas, ...pieces])
    }
    // Decoration: what does not arrive leaves the still scene, and is nobody's error.
    await Promise.allSettled([snowfall(), sway()])
  }

  const finish = () => {
    stopped = true
    for (const step of undo.splice(0).reverse()) step()
  }
  begin().catch(() => undefined)
  return finish
}
