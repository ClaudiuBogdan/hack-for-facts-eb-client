import { Fragment, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react'
import type { Font } from 'satori'
import { Resvg } from '@resvg/resvg-js'
import type { CardId } from './registry'
import { boundEntityFrameShadow } from './existing/entity-raster'
import { readPublicAsset } from './assets'

let fonts: Promise<Font[]> | undefined

function loadFonts(): Promise<Font[]> {
  const weights = [[400, 'Regular'], [500, 'Medium'], [600, 'SemiBold'], [700, 'Bold'], [800, 'ExtraBold']] as const
  return Promise.all(weights.map(async ([weight, face]) => ({
    name: 'Inter', weight, style: 'normal' as const,
    data: await readPublicAsset(`fonts/Inter/static/Inter_18pt-${face}.ttf`),
  })))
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

export async function drawPng(element: ReactElement, family?: CardId): Promise<Uint8Array<ArrayBuffer>> {
  const tree = checkedTree(element)
  fonts ??= loadFonts().catch(error => { fonts = undefined; throw error })
  const { default: satori } = await import('satori')
  const svg = await satori(tree, { width: 1200, height: 630, fonts: await fonts })
  const source = family === 'entity' ? boundEntityFrameShadow(svg) : svg
  const raster = new Resvg(source, { font: { loadSystemFonts: false } }).render()
  return Uint8Array.from(raster.asPng())
}
