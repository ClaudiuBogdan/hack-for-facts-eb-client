import type { Drawing } from './pool'

/** The eight bytes every PNG begins with. */
const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]

/**
 * What a small test program needs to speak with the pool as `worker.ts` does: `picture(text)` makes bytes the pool takes
 * for a PNG, `answer(job, png, memoryMb)` sends them, and `serve((job, title) => …)` says it is ready and hands over the jobs.
 */
export const TALK = `
  const channel = new (require('node:net').Socket)({ fd: 3 })
  channel.on('close', () => process.exit())
  const picture = text => Buffer.concat([Buffer.from([${SIGNATURE.join()}]), Buffer.from(text)])
  const answer = (job, png, memoryMb = 50) => {
    const head = Buffer.alloc(12)
    head.writeUInt32LE(job, 0); head.writeUInt32LE(memoryMb, 4); head.writeUInt32LE(png ? png.length : 0, 8)
    channel.write(png ? Buffer.concat([head, png]) : head)
  }
  const serve = draw => {
    let text = ''
    channel.setEncoding('utf8').on('data', part => {
      text += part
      if (!text.endsWith('\\n')) return
      const { job, input } = JSON.parse(text)
      text = ''
      draw(job, input.data.title)
    })
    answer(0)
  }
`

/** The text of a `picture(text)`; the pool's own word when there is no picture. */
export const textOf = (drawing: Drawing) => (typeof drawing === 'string' || drawing === null ? drawing : Buffer.from(drawing).subarray(SIGNATURE.length).toString())
