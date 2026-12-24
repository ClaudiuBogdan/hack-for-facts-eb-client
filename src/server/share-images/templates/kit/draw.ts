import type { ReactElement } from 'react'
import { Resvg } from '@resvg/resvg-js'
import type { Font, SatoriNode } from 'satori'
import { readPublicAsset } from '../../assets'
import { checkedTree } from '../../render'
import { CARD_HEIGHT, CARD_WIDTH } from './kit'

/**
 * Draws a card of the kit with the site's own engine: `render.ts`'s text guard, satori and resvg. It differs from
 * `drawPng` in one thing, the faces: the kit is set in Inter's 28pt cut up to Black, and `drawPng` loads the 18pt cut up
 * to ExtraBold, which would silently stand in for it with other widths.
 */

const FACES = [[600, 'SemiBold'], [700, 'Bold'], [800, 'ExtraBold'], [900, 'Black']] as const
let faces: Promise<Font[]> | undefined

function loadFaces(): Promise<Font[]> {
  return Promise.all(
    FACES.map(async ([weight, face]) => ({ name: 'Inter', weight, style: 'normal' as const, data: await readPublicAsset(`fonts/Inter/static/Inter_28pt-${face}.ttf`) })),
  )
}

/** A box the layout gave an element, in card coordinates, with the words it holds. */
export type LaidOut = Pick<SatoriNode, 'left' | 'top' | 'width' | 'height' | 'type' | 'textContent'>

/** The card as SVG. `onBox` hears of every box laid out. */
export async function layOut(element: ReactElement, onBox?: (box: LaidOut) => void): Promise<string> {
  const tree = checkedTree(element)
  faces ??= loadFaces().catch((error) => {
    faces = undefined
    throw error
  })
  const { default: satori } = await import('satori')
  return satori(tree, { width: CARD_WIDTH, height: CARD_HEIGHT, fonts: await faces, ...(onBox ? { onNodeDetected: onBox } : {}) })
}

/** The card as pixels: `pixels` in RGBA, `png` the file. */
export async function drawCard(element: ReactElement): Promise<{ readonly pixels: Uint8Array; readonly png: Uint8Array }> {
  const image = new Resvg(await layOut(element), { font: { loadSystemFonts: false } }).render()
  return { pixels: image.pixels, png: image.asPng() }
}
