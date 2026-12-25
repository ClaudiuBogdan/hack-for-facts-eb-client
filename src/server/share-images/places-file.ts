import { readPublicAsset } from './assets'
import { readPlaces, type Places, type PlacesFile } from './templates/kit/places'

/** The country's shapes (`yarn share:places`). Only cards that draw a place need them, so only those suffer without them. */
export const readPlacesFile = async (): Promise<Places> => readPlaces(JSON.parse((await readPublicAsset('assets/share/places.json')).toString()) as PlacesFile)

let known: Promise<boolean> | undefined
let said = false

/**
 * Whether the shapes can be read. The server asks for it, since the drawing process has no output: without them a place's card is
 * drawn plain and kept by nobody, and the operator reads one line. A read that failed is tried again by the next card.
 */
export function placesReadable(): Promise<boolean> {
  known ??= readPlacesFile().then(
    () => true,
    () => {
      known = undefined
      if (!said) process.stderr.write(`${JSON.stringify({ event: 'transparenta.share-image.places-unreadable' })}\n`)
      said = true
      return false
    },
  )
  return known
}
