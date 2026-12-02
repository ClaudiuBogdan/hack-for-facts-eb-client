import { ServerResponse } from 'node:http'
import { definePlugin } from 'nitro'
import { reserveTdmOnNodeResponses } from './tdm-reservation'

/**
 * `tdm-reservation: 1` on every response the server writes, `public/` files included (they never reach `server.ts`).
 * Always on, in every environment. See `tdm-reservation.ts`.
 */
export default definePlugin(() => {
  reserveTdmOnNodeResponses(ServerResponse.prototype as never)
})
