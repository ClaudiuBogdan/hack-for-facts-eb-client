# JUST-002: The ECHR figures lack the judgments loaded since they were read

**Status:** fixed (23 December 2026) by the commit that changes this line. **Priority:** P2.
**Found:** 22 December 2026, comparing the front door's figures with production.

## What happens

The front door's ECHR series was read on 7 October 2026 and `/justice/echr` on 13 October: 1,442 judgments in cases against Romania,
from 2009. A load on 19 October added 495 older ones, which the API serves. Production holds 1,937 on 22 December 2026, from 1998:

| Year | Judgments | Year | Judgments |
|---|---|---|---|
| 1998 | 2 | 2004 | 19 |
| 1999 | 2 | 2005 | 33 |
| 2000 | 3 | 2006 | 73 |
| 2001 | 1 | 2007 | 93 |
| 2002 | 27 | 2008 | 199 |
| 2003 | 28 | 2009 | 168 (the pages have 153) |

The years 2010 to 2026 did not change, and neither did the Constitutional Court's series.

The figures were true of the day they were read, and the front door said that day beside them. Both pages still described 2009 as captured
in part, which it no longer was.

## The fix

`scripts/generate-justice-echr-snapshot.mjs` reads the documents from the production database, read-only, and writes what both pages
draw, so they cannot disagree. Every year from 1998 to 2025 was then checked against HUDOC's public search: the same judgments, ECLI
for ECLI. See `docs/design/justice/design.md` §20.

Run it again after each HUDOC load. The nine judgments HUDOC published from 20 October 2026 on wait for the next one.
