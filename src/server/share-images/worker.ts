import { parentPort } from 'node:worker_threads'
import { templates, type CardId, type CardData } from './registry'
import { drawPng } from './render'
import { readPublicAsset } from './assets'
import type { ShareImageAssets, ShareImageLocale } from './types'

export type RenderMessage<Id extends CardId = CardId> = {
  readonly id: Id
  readonly data: CardData<Id>
  readonly locale: ShareImageLocale
}

const port = parentPort
if (!port) throw new Error('Share image worker requires a parent port')

let assets: Promise<ShareImageAssets> | undefined

port.on('message', async ({ id, data, locale }: RenderMessage) => {
  try {
    // The parent pairs each loader with its renderer via the typed registry.
    assets ??= readPublicAsset('logo.png')
      .then(logo => ({ logo: 'data:image/png;base64,' + logo.toString('base64') }))
      .catch(error => { assets = undefined; throw error })
    const render = templates[id].render as (input: { data: typeof data; locale: ShareImageLocale; assets: ShareImageAssets }) => ReturnType<(typeof templates)[CardId]['render']>
    const bytes = await drawPng(render({ data, locale, assets: await assets }), id)
    port.postMessage(bytes, [bytes.buffer])
  } catch {
    // No model, rendered text or identifier crosses back in an error.
    port.postMessage(null)
  }
})
