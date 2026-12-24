import { Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import type Satori from 'satori'
import type { Font } from 'satori'
import { Resvg } from '@resvg/resvg-js'
import { readPublicAsset } from './assets'

function loadFonts(): Promise<Font[]> {
  const weights = [[400, 'Regular'], [500, 'Medium'], [600, 'SemiBold'], [700, 'Bold'], [800, 'ExtraBold']] as const
  return Promise.all(weights.map(async ([weight, face]) => ({
    name: 'Inter', weight, style: 'normal' as const,
    data: await readPublicAsset(`fonts/Inter/static/Inter_18pt-${face}.ttf`),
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

export async function drawPng(element: ReactElement): Promise<Uint8Array<ArrayBuffer>> {
  const tree = checkedTree(element)
  const { fonts, satori } = await loadDrawingTools()
  const svg = await satori(tree, { width: 1200, height: 630, fonts })
  const raster = new Resvg(svg, { font: { loadSystemFonts: false } }).render()
  return Uint8Array.from(raster.asPng())
}
