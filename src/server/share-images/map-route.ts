import { imageLocale } from './locale'
import { templates } from './registry'
import { shareImages, staticImage } from './service'

export function handleMapShareImage(request: Request, publicId: string) {
  if (!/^[\w-]{12}$/.test(publicId)) return staticImage(request, templates.map)
  // Recheck public visibility before every memory hit. Never cache a user-controlled map at the edge.
  return shareImages.serve({
    request, params: { publicId }, template: templates.map, locale: imageLocale(new URL(request.url).searchParams),
    seconds: 0, memorySeconds: 600, validateBeforeHit: true,
  })
}
