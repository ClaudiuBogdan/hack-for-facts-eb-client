import type { DotsModule } from './d01.morph-painter'

let dotsRequest: Promise<DotsModule> | null = null

/** The 3,181 dots, loaded once for every map that draws them. */
export function loadDots(): Promise<DotsModule> {
  dotsRequest ??= import('./d01.morph.dots').catch((error: unknown) => {
    dotsRequest = null
    throw error
  })
  return dotsRequest
}
