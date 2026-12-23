# JUST-002: The ECHR figures lack the judgments loaded since they were read

**Status:** open. **Priority:** P2.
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

The figures are true of the day they were read, and the front door says that day beside them. Both pages still describe 2009 as captured
in part, which it no longer is.

## What to do

Refresh both pages together, or the front door would count judgments its own link does not list. `/justice/echr` needs every document
(date, applications, languages), not the counts alone, and `scripts/generate-justice-echr-snapshot.mjs` pages through the whole list:
past its first page the API now asks for a sign-in, so the read needs an approved way first.

Then: check the years before 2009 against HUDOC before calling them whole, move `ECHR_FIRST_WHOLE_YEAR`, and drop the note on 2009.
