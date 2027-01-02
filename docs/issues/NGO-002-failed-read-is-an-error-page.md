# NGO-002: An NGO's page is an error page when the server cannot read it

**Status:** changed for dev on 2 January 2027, not yet on production. **Type:** defect. **Priority:** P2. **Related:**
`src/routes/ngos.$cui.tsx`, `src/routes/ngos.registry.$number.tsx`, `src/lib/ssr/page-response.ts` (`markRecordUnread`).

## Problem

When the API refused or failed the profile's read while the server drew the page, the loader passed the error on: the visitor got the error page
and a robot a 500. A read that was only late already answered 503, and the page read the profile again in the browser. Read in the code, not seen
on a public site.

## Fix

On the server a failed read is now answered as a late one: a 503, and the browser reads the profile itself. In the browser a failed read stays the
error page, which offers to read again; answered as a late one there, the page would ask without end.

## Closure

On production, both pages answer 503 and not 500 when the server's read fails; the browser then reads the profile once more, and offers to try
again if that fails too.
