# I18N-004: The bill AI summary's warning is Romanian on the English page

**Status:** open (filed 13 December 2026). **Owner:** server (wording), client-parliament (rendering). **Priority:** P3;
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

## What to do

Recommended (root, 13 December 2026): **an English text from the server**, so that the server stays the single owner of
that wording.

- Server: add the English wording next to `AI_DISCLAIMER` and let the field answer in the page's language, for example
  `disclaimer(lang: EN)` with Romanian as the default, so older clients don't change. The same applies to the
  control-item metadata, which carries the same field.
- Client: pass the page language in both query selections, and keep printing the field verbatim.
- Tests: the server field per language; on the client, an English render test of the card that uses the English text.
- Check both languages on bill 17605 on dev, then on prod.

The other way is a client-side Lingui text chosen by `trustClass` (`inference_only_label`). It needs no server change,
but the wording would then live in two places, and a change on the server would no longer reach the page.
