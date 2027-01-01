# What was recorded for a law since a day

**Status:** built on 31 December 2026, not published: the page and its words are shown to the owner first.

## Why

A reader comes back to a law they know: a civil servant, a journalist, a lawyer. Their question is not „what is the whole
history" but „what has happened since I last looked". The history stands at the foot of the page, after the whole text, and
answers it only by counting lines.

## What it is

Right under the act's head: one question, a field for a day, and the answer. The day is in the address (`?de=2026-01-01`), so
the answer can be sent, Back takes it away, and the server's page holds it.

- From the chosen day through today in Bucharest, both included, newest first; twelve lines, then fifty at a time.
- Each line is the event as served, with its day, whose record it is where that is known, and a way to the act that made it
  where the data names one.
- Changes still ahead and changes with no known day stand apart, under names of their own: a repeal is sometimes recorded
  without its day.

## What it never says

- What was in force on that day, or how the words read then. It lists RECORDED events.
- A bare „none": beside it stands the day after which changes may be missing (`LEGAL_CHANGES_KNOWN_UNTIL`), and, when the
  server cut the list or cannot vouch for it, that too.
- That a change applies from the day beside it. That day is, as a rule, the one the act that made the change came into
  force; some provisions apply from another date. A sentence under the answer says so (owner, 1 January 2027).

## Decisions

| Decision | Why |
|---|---|
| Near the head, not in „Fișa actului" | Behind a long text it is hard to find. The whole record stays where it was. The way past it to the text („Sari la textul actului") comes before it. |
| No question on an act with no recorded event, or whose facts the API leaves out | An empty question helps nobody. An address with a day still gets an answer where one can be given. |
| The day stays when the reader changes the text's version, and goes with no link to another act | It is the act's. |
| Such a view is noindex | Like `?doc=` and `?nod=` (D1). |
| The loader reads today's date for the first render; then the clock does, also when the reader comes back to the page | The server's render and the browser's first one must say the same, and a page left open must not call yesterday today once the reader is back on it. |
| No new data, no new request | `timeline` is already read with the act. |
| A plain GET form that keeps the rest of the address, and „Șterge data" as a link | Both work before the scripts run. |
| Every line is printed | A sheet of paper has no „Arată încă". |

## Left out for now

The same answer for assistants (`get_legal_act`), a period with an end, a notice by email, a comparison of the words.
