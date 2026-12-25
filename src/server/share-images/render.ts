import { Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import type Satori from 'satori'
import type { Font, SatoriNode } from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { readPublicAsset } from './assets'
import { KIT_FONT } from './templates/kit/metrics'

function loadFonts(): Promise<Font[]> {
  const regular = [600, 700, 800] as const
  const names = { 400: 'Regular', 500: 'Medium', 600: 'SemiBold', 700: 'Bold', 800: 'ExtraBold', 900: 'Black' } as const
  const faces = [
    ...([400, 500, ...regular] as const).map(weight => ({ name: 'Inter', cut: '18pt', weight })),
    ...([...regular, 900] as const).map(weight => ({ name: KIT_FONT, cut: '28pt', weight })),
  ]
  return Promise.all(faces.map(async ({ name, cut, weight }) => ({
    name, weight, style: 'normal' as const,
    data: await readPublicAsset(`fonts/Inter/static/Inter_${cut}-${names[weight]}.ttf`),
  })))
}

let tools: Promise<{ readonly fonts: Font[]; readonly satori: typeof Satori }> | undefined

/** The fonts and the layout engine, loaded once. A load that fails is tried again by the next call. */
export function loadDrawingTools() {
  tools ??= Promise.all([loadFonts(), import('satori')])
    .then(([fonts, { default: satori }]) => ({ fonts, satori }))
    .catch(error => { tools = undefined; throw error })
  return tools
}

/** Resolve the same pure tree we will draw, including text manufactured by nested components. */
export function checkedTree(element: ReactElement): ReactNode {
  let trailingDigits = ''
  function visit(node: ReactNode): ReactNode {
    if (node == null || typeof node === 'boolean') return null
    if (['string', 'number', 'bigint'].includes(typeof node)) {
      const text = trailingDigits + String(node).replace(/\p{Cf}/gu, '')
      if (/\p{Nd}{11}/u.test(text)) throw new Error('Share image text withheld')
      trailingDigits = text.match(/\p{Nd}+$/u)?.[0] ?? ''
      return String(node)
    }
    if (Array.isArray(node)) return node.map(visit)
    if (!isValidElement<{ children?: ReactNode }>(node)) throw new Error('Unsupported share image node')
    if (node.type === Fragment) return visit(node.props.children)
    if (typeof node.type === 'function') {
      const props = node.props
      const component = node.type as (input: typeof props) => ReactElement
      return visit(component(props))
    }
    if (typeof node.type !== 'string') throw new Error('Unsupported share image component')
    // Separate block-level labels, while checking text split across inline spans as a single string.
    const block = node.type === 'div' || node.type === 'p'
    if (block) trailingDigits = ''
    const children = visit(node.props.children)
    if (block) trailingDigits = ''
    return cloneElement(node, undefined, children)
  }
  return visit(element)
}

/** A box the layout gave an element, in card coordinates, with the words it holds. */
export type LaidOut = Pick<SatoriNode, 'left' | 'top' | 'width' | 'height' | 'type' | 'props' | 'textContent'>

/** The card as SVG. `onBox` hears of every box laid out. */
export async function layOut(element: ReactElement, onBox?: (box: LaidOut) => void): Promise<string> {
  const tree = checkedTree(element)
  const { fonts, satori } = await loadDrawingTools()
  return satori(tree, { width: 1200, height: 630, fonts, ...(onBox ? { onNodeDetected: onBox } : {}) })
}

const raster = async (element: ReactElement) => new Resvg(await layOut(element), { font: { loadSystemFonts: false } }).render()

/** The card as pixels: `pixels` in RGBA, `png` the file. */
export async function drawCard(element: ReactElement): Promise<{ readonly pixels: Uint8Array; readonly png: Uint8Array }> {
  const image = await raster(element)
  return { pixels: image.pixels, png: image.asPng() }
}

export async function drawPng(element: ReactElement): Promise<Uint8Array<ArrayBuffer>> {
  return Uint8Array.from((await raster(element)).asPng())
}
