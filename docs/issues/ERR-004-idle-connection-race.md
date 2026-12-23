# ERR-004: A request on a connection the server is closing gets a 503

**Status:** open, no change planned (filed 22 December 2026). **Owner:** client (the server's start), if it is ever changed.
**Priority:** P3; about 1 request in 60,000 on production, a reload helps. **Related:** `vite.config.ts` (`nitro({ preset: 'node_server' })`),
`Dockerfile` (`CMD ["node", ".output/server/index.mjs"]`), `k8s/base/virtual-service.yaml` (a retry the chronos overlays
leave out). Found during the live check of the contest page on dev. It is older than that release: the page's changes do
not touch the server's start, and every address shows it.

## What happens

The site's Node server closes a connection that has been idle for 6 seconds: Node's `keepAliveTimeout` of 5 seconds plus
its 1 second buffer. Nothing in our build sets another value. The gateway keeps connections open for reuse. When it sends
a request at the moment the server closes, the server drops the request and the visitor gets a plain text page:

> upstream connect error or disconnect/reset before headers. reset reason: connection termination

## What was measured, 22 December 2026

The built server directly, without a gateway (Node 24.22.1). One request, a pause, a second request on the same connection:

| Address | Pause of 4.9 or 5.5 s (10 tries) | Pause of 5.99 to 6.005 s (40 tries) |
|---|---|---|
| `/legislation` | 0 dropped | 17 dropped |
| `/alegeri/analize?tip=harta` | 0 | 12 |
| `/alegeri/contest/…:mayor:uat:54975` | 0 | 9 |
| `/robots.txt` | 0 | 2 |

About 3,700 requests on reused connections, sent without a pause: 0 dropped.

Through the gateway:

- Dev, 16:41 to 16:51 UTC, five addresses every 2 seconds, 1,490 requests: 2 answers of 503, both with the text above.
- Production, 17:01 to 17:06 UTC, four addresses, six requests at once and then a pause of 5.8 to 6.0 seconds, 288 requests:
  no failure.
- The same on dev, 288 requests: 25 answers of 503 on the three pages, 7 of them with the text above. Dev's site was being
  replaced in those minutes, so these prove nothing either way.

## Just after a release on dev, 23 December 2026

Two failures seen after releases on dev.transparenta.eu. Their cause is not known, and it may not be the one above. In two
live checks one page loaded and then did not respond, about 75 and 150 seconds after the new version was first served. The
second had answers of 503 on shared scripts; the first kept no request log, so a 503 there is only likely.

According to platform-ops, that site runs as one copy and a release leaves a gap of about 16 seconds. That gap alone does not
explain failures so long after it. Production, probed during a rollout: 4,497 requests, no 503. Platform-ops is measuring dev.

## How often visitors meet it

Production, counted by platform-ops in the proxy's own figures on 22 December 2026, since the last rollout: **3 lost requests
in 181,414**, about 1 in 60,000. The proxy beside each pod already repeats a request that was not sent yet.

## What is not known

- That the gateway hit exactly this moment. It fits the text, and requests every 2 seconds do reach 6 seconds of idleness.
- The gateway's own idle timeout. Istio's usual default is one hour; it was not read from the cluster.

## What to do

Nothing now: 3 in 181,414 does not justify a change. If the server's start is ever touched for another reason, set a longer
`keepAliveTimeout` there (and `headersTimeout` above it), ideally above the gateway's idle timeout; a lower value only makes
the moment rarer. Nitro's `node_server` preset passes no such option, so it needs a small start file of our own; not tried.
No new gateway rule: the proxy's own retry already covers most cases.

## The API server

Not the same default. It runs on Fastify, which waits 72 seconds (`keepAliveTimeout: 72000`), and
`src/app/build-redesign-app.ts` sets no other value. The same moment exists there after 72 seconds of idleness. None of the
596 API requests in the dev measurement failed.

## Look at it again

If the count grows well above 1 in 10,000, or a page reports plain 503 answers without a rollout. A fix is done when the test
below shows no dropped request at any pause up to the gateway's idle timeout.

## How to repeat it

Start the built server (`PORT=3160 node .output/server/index.mjs`), then run this with Node:

```js
import net from 'node:net'
const ask = 'GET /legislation HTTP/1.1\r\nHost: 127.0.0.1\r\nUser-Agent: Mozilla/5.0\r\n\r\n'
const once = (pause) => new Promise((done) => {
  let asked = false, timer
  const socket = net.connect(3160, '127.0.0.1', () => socket.write(ask))
  const again = () => (socket.destroyed ? done('closed before asking') : ((asked = true), socket.write(ask)))
  socket.on('data', () => (asked ? (done('answered'), socket.destroy()) : (clearTimeout(timer), (timer = setTimeout(again, pause)))))
  socket.on('error', () => undefined)
  socket.on('close', () => done(asked ? 'DROPPED' : 'closed before asking'))
})
for (const pause of [4900, 5998, 6000, 6002, 6500]) console.log(pause, await Promise.all(Array.from({ length: 8 }, () => once(pause))))
```
