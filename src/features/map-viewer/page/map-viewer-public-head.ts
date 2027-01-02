import { SHARE_IMAGE_VERSIONS } from '@/lib/share-image-version'
import { msg } from '@lingui/core/macro'
import type { I18n } from '@lingui/core'
import { buildRouteHead, clampDescription, type SeoLocale } from '@/lib/page-head'
import { generateHash } from '@/lib/utils'
import { flattenMarkdownLine } from '../components/map-viewer-markdown-line'

/**
 * The public map page's head (ME-02): its own title, a plain-text description and the canonical address. The route
 * file imports this module, which every page loads: it reads the decoded map by shape and imports no schema.
 *
 * - Title: the map's name as the viewer shows it (its title, which a rename in the hub changes, else the saved state's
 *   name; the server's „Untitled map” is no title), then the site's.
 * - Description: the map's Markdown description flattened to one plain line (`flattenMarkdownLine`), cut at a word
 *   before 155 characters. With none, a sentence of ours.
 * - Canonical: the page's address without any search parameter (`?lang=en` for English, the repo's language rule).
 */

export interface PublicMapHead {
  readonly snapshotId?: string
  readonly title: string
  readonly description: string
  /** False while the map opens with a series the API refuses: the route's server loader decides it at each request. */
  readonly indexable?: false
}

/** Where the description is cut (spec: about 155 characters, under a search engine's 160). */
export const PUBLIC_MAP_DESCRIPTION_MAX_LENGTH = 155

const SITE_NAME = 'Transparenta.eu'

type Shape = {
  readonly snapshotId?: unknown
  readonly title?: unknown
  readonly description?: unknown
  /** The decoded map's saved state. */
  readonly lastSnapshot?: { readonly snapshotId?: unknown; readonly config?: { readonly mapName?: unknown } }
  /** The API's answer before decoding (the browser's loader reads it so, its decoder arriving with the page). */
  readonly snapshot?: { readonly state?: { readonly mapName?: unknown } }
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
/** The server's name for a map nobody named (as `isUntitledMap`, not imported: this module loads on every page). */
const titleOf = (value: unknown) => (text(value) === 'Untitled map' ? '' : text(value))

/** The head's texts from a public map, decoded or as the API answered it; undefined for anything else (no map). */
export function publicMapHeadOf(map: unknown): PublicMapHead | undefined {
  if (typeof map !== 'object' || map === null) return undefined
  const shape = map as Shape
  const title = titleOf(shape.title) || titleOf(shape.lastSnapshot?.config?.mapName) || titleOf(shape.snapshot?.state?.mapName)
  const description = clampDescription(flattenMarkdownLine(text(shape.description)).text, PUBLIC_MAP_DESCRIPTION_MAX_LENGTH)
  const snapshotId = text(shape.lastSnapshot?.snapshotId) || text(shape.snapshotId)
  return { title, description, ...(snapshotId ? { snapshotId } : {}) }
}

export function publicMapPath(publicId: string): string {
  return `/maps/public/${encodeURIComponent(publicId)}`
}

/** The tab's title for a map's name, the same on the server's head and after a client navigation. */
export function publicMapDocumentTitle(title: string, translator: I18n): string {
  return `${title || translator._(msg`Public map`)} — ${SITE_NAME}`
}

export function buildPublicMapHead({
  head,
  siteUrl,
  publicId,
  locale,
  translator,
}: {
  readonly head: PublicMapHead
  readonly siteUrl: string
  readonly publicId: string
  readonly locale: SeoLocale
  readonly translator: I18n
}) {
  const image = new URL(`${publicMapPath(publicId)}/share-image`, siteUrl)
  if (locale === 'en') image.searchParams.set('lang', 'en')
  // What the picture shows: the saved version, and the title, which a rename changes without a new version.
  if (head.snapshotId) image.searchParams.set('v', `${head.snapshotId}.${generateHash(head.title)}`)
  image.searchParams.set('iv', String(SHARE_IMAGE_VERSIONS.map))
  return buildRouteHead({
    image: { url: image.href, alt: publicMapDocumentTitle(head.title, translator), width: 1200, height: 630 },
    siteUrl,
    path: publicMapPath(publicId),
    locale,
    // A string, never markup: the framework escapes it.
    title: publicMapDocumentTitle(head.title, translator),
    description: head.description || translator._(msg`A public map on Transparenta.eu.`),
    indexable: head.indexable ?? true,
  })
}
