// The drawing program: runs in a process of its own (pool.ts), given on stdin. It says it is ready once everything a
// drawing needs is loaded, then answers each job with its picture, or with none when the job gives no picture.
import { Socket } from 'node:net'
import { templates, type CardId, type CardData } from './registry'
import { drawPng, loadDrawingTools } from './render'
import { readPublicAsset } from './assets'
import { readPlacesFile } from './places-file'
import { NO_PLACES } from './templates/kit/places'
import type { DrawingAssets, ShareImageLocale } from './types'

export type RenderMessage<Id extends CardId = CardId> = {
  readonly id: Id
  readonly data: CardData<Id>
  readonly locale: ShareImageLocale
}

/** The pool's end of this channel closes when the server ends, however it ends. */
const channel = new Socket({ fd: 3 })
channel.on('error', () => process.exit()).on('close', () => process.exit())

/** Three numbers of four bytes, then the picture: the job, this process's memory in MB, the picture's length. Job 0: ready. */
function answer(job: number, png?: Uint8Array) {
  const head = Buffer.alloc(12)
  head.writeUInt32LE(job, 0)
  head.writeUInt32LE(process.memoryUsage.rss() >>> 20, 4)
  head.writeUInt32LE(png?.length ?? 0, 8)
  channel.write(png ? Buffer.concat([head, png]) : head)
}

async function draw({ id, data, locale }: RenderMessage, assets: DrawingAssets) {
  // The parent pairs each loader with its renderer via the typed registry.
  const render = templates[id].render as (input: { data: typeof data; locale: ShareImageLocale; assets: DrawingAssets }) => ReturnType<(typeof templates)[CardId]['render']>
  return drawPng(render({ data, locale, assets }))
}

const placesOrNone = () => readPlacesFile().catch(() => NO_PLACES)

// A font or logo that cannot be read ends the program before it is ready: the server counts it as a failed start. Without the
// country's shapes every other card can still be drawn, and a place's own without its map; the next place's card tries them again.
void Promise.all([readPublicAsset('logo.png'), placesOrNone(), loadDrawingTools()]).then(([logo, read]) => {
  let assets: DrawingAssets = { logo: 'data:image/png;base64,' + logo.toString('base64'), places: read }
  const ready = async (id: CardId) => {
    if (id === 'entity' && assets.places === NO_PLACES) assets = { ...assets, places: await placesOrNone() }
    return assets
  }
  let text = ''
  channel.setEncoding('utf8').on('data', (part: string) => {
    text += part
    if (!text.endsWith('\n')) return
    const { job, input } = JSON.parse(text) as { job: number; input: RenderMessage }
    text = ''
    // No model, rendered text or identifier goes back in an error.
    ready(input.id).then(all => draw(input, all)).then(png => answer(job, png), () => answer(job))
  })
  answer(0)
})
