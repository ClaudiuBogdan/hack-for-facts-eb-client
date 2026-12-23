// The drawing program: runs in a process of its own (pool.ts), given on stdin. It says 'ready' once everything a drawing
// needs is loaded, then answers each job with its PNG, or null when the job gives no picture.
import { templates, type CardId, type CardData } from './registry'
import { drawPng, loadDrawingTools } from './render'
import { readPublicAsset } from './assets'
import type { ShareImageAssets, ShareImageLocale } from './types'

export type RenderMessage<Id extends CardId = CardId> = {
  readonly id: Id
  readonly data: CardData<Id>
  readonly locale: ShareImageLocale
}

const answer = (message: 'ready' | Uint8Array | null) => { process.send?.(message) }

// The channel closes when the server ends, however it ends.
process.on('disconnect', () => process.exit())

async function draw({ id, data, locale }: RenderMessage, assets: ShareImageAssets) {
  // The parent pairs each loader with its renderer via the typed registry.
  const render = templates[id].render as (input: { data: typeof data; locale: ShareImageLocale; assets: ShareImageAssets }) => ReturnType<(typeof templates)[CardId]['render']>
  return drawPng(render({ data, locale, assets }))
}

// A font or logo that cannot be read ends the program before 'ready': the server counts it as a failed start.
void Promise.all([readPublicAsset('logo.png'), loadDrawingTools()]).then(([logo]) => {
  const assets = { logo: 'data:image/png;base64,' + logo.toString('base64') }
  // No model, rendered text or identifier crosses back in an error.
  process.on('message', (job: RenderMessage) => { draw(job, assets).then(answer, () => answer(null)) })
  answer('ready')
})
