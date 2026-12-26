import { subscribe } from 'node:diagnostics_channel'
import { Server } from 'node:http'
import { definePlugin } from 'nitro'

/**
 * How long the server keeps an unused connection: just above the hour the proxies in front keep theirs (their default),
 * so that they always close first. Node's own limit of 6 seconds dropped a request that arrived at that very moment,
 * and the visitor got a 503 (ERR-004). If a proxy's hour is ever raised, this goes above it.
 */
const KEEP_ALIVE_MS = 3_700_000

/** Nitro's `node_server` starts the server itself and takes no such option: it is set when a request starts, before its connection is first unused. */
export default definePlugin(() => {
  subscribe('http.server.request.start', (message) => {
    const { server } = message as { readonly server?: unknown }
    if (server instanceof Server) server.keepAliveTimeout = KEEP_ALIVE_MS
  })
})
