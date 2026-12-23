# I18N-004: The bill AI summary's warning is Romanian on the English page

**Status:** fixed on the page (22 December 2026), not yet released. **Owner:** server (wording), client-parliament (rendering). **Priority:** P3;
an English reader sees one Romanian sentence, and nothing is wrong for a Romanian reader. **Related:**
server `src/modules/parliament/core/types.ts` (`AI_DISCLAIMER`), client
`src/features/parliament/components/ai-summary-card.tsx`, `src/features/parliament/api/graphql/parliament-queries.ts`
(`disclaimer` in `AI_BILL_METADATA_FIELDS` and `AI_CONTROL_ITEM_METADATA_FIELDS`). Found during the dev and prod checks
of the Parliament English sweep (1d0d32973).

## What happens

On a bill page whose details carry an AI summary, for example `/parlament/proiecte/17605?lang=en`, the card's heading
and labels are English, but the warning under the heading reads:

> Rezumat generat automat de un model AI. Nu este un document oficial și poate conține erori — verificați sursa
> oficială.

The server serves that sentence as the `disclaimer` field, from one Romanian constant (`AI_DISCLAIMER`). The client
prints it verbatim on purpose, so that the caveat is never reworded (`ai-summary-card.tsx`). The English page therefore
has no English text to show.

## What stays as served

The summary, topic, domains and keywords are generated in Romanian from Romanian sources. Like the other source texts on
the Parliament pages, they stay Romanian on the English page. Only the warning is our own wording about the data, so it
counts as interface text.

## What was done

The page prints the warning itself, in both languages, and no longer asks the API for it (owner, 22 December 2026). The
warning is one fixed sentence, the same on every summary, so it needs no server change; the Romanian text is word for
word the API's. The API keeps `AI_DISCLAIMER` for the assistant tools, so a change of the wording is made in both places.

The same change corrected the card's date. It printed `loadedAt`, the day of our last data refresh; it now says when the
summary was generated (`sourceUpdatedAt`, the moment the model's result was stored), and no day when there is none.
