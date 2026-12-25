import { imageLocale } from './locale'
import { templates } from './registry'
import { shareImages, staticImage } from './service'
import type { InsPlaceShareData } from './templates/ins-place'
import type { ShareTemplate } from './types'

type InsPlaceLoad = ShareTemplate<{ readonly siruta: string }, InsPlaceShareData>['load']

/** `/ins/teritorii/$siruta/share-image.png`. Anything that is no SIRUTA code, a zero before it included, gets the static image without a read. */
export async function handleInsPlaceShareImageRequest(request: Request, siruta: string, load: InsPlaceLoad = templates['ins-place'].load) {
  if (!/^[1-9]\d{0,5}$/u.test(siruta)) return staticImage(request, templates['ins-place'])
  return shareImages.serve({ request, params: { siruta }, locale: imageLocale(new URL(request.url).searchParams), seconds: 86400, template: { ...templates['ins-place'], load } })
}
