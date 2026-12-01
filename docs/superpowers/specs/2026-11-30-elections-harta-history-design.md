# Hartă: older elections on the Putere switch — design

Date: 2026-11-30 · Page: `/alegeri/analize?tip=harta&dupa=putere` · Status: for the owner's approval

## Intent

The owner opened the analysis page to the elections the API serves before 2020 (question tool,
30 November 2026), in the order: Hartă's election switch → referendums → Curse's year switch. This is
the first piece: Putere maps a party's (or a presidential candidate's) share of the valid votes by
county for every election the API serves **by county**, not only 2012–2024.

## What the API serves by county (dev probe, 30 November 2026)

| Kind | Elections | Read |
|---|---|---|
| Camera | 2012, 2020, 2024 (today: 2012, 2024) | the 42 county contests (unchanged) |
| Europarlamentare | 2007, 2009, 2014, 2019, 2024 (unchanged) | county scopes in the national contest |
| Consilii județene | 2004, 2012, 2016, 2020, 2024 (new) | the 41 county contests + Bucharest's General Council (`uat:179132`), aliased in one request (95–197 KB); 2004 misses CT and IS |
| Consilii locale | 2024 (unchanged) | county aggregates |
| Președinte | 2000 t2, 2014 t1/t2, 2019 t1/t2, 2024 t1 (annulled), 2025 t1/t2 (new) | county scopes in the national contest (17–112 KB) |

Not served by county: the Chamber 1990–2008 and 2016, the presidential rounds 1990–1996, 2004, 2009 and
the 2000 first round. They stay off the switch; the notes say so.

## Owner's decisions (question tool, 30 November 2026)

- **Picker: kind, then year.** A row of kinds (Camera · Europarlamentare · Consilii județene ·
  Consilii locale · Președinte), then the chosen kind's years as chips (presidential: year and round,
  „t1"/„t2"). The address keeps one key, `alegere=<key>`.
- **Presidential candidates as on the front door:** a party's candidate by the party's short name, an
  independent by the ballot name, read in the browser only (never in the server's HTML or a fixture's
  name: fixtures keep `~independent`).

## Design

- `alegere` keys: `c2012 c2020 c2024`, `eu2007 … eu2024`, `cj2004 cj2012 cj2016 cj2020 cj2024`,
  `lc2024`, `p2000b p2014a p2014b p2019a p2019b p2024a p2025a p2025b`. One list, in
  `src/schemas/elections-search.ts` (the light module), which `party-map.ts` imports: today's two copies
  become one. Default stays `c2024`; a kind chip opens its newest year.
- Parties (`partid`) as today: lines by actor key, older lists by ballot name (`lib/lines.ts`). The
  county councils' lists carry no key before 2024; they join their party's line by name as the older
  Parliament lists do.
- Presidential: the picker is „Candidatul", one entry per candidate of that round, ordered by national
  votes (read in the same request; the county sums alone would swap places 2 and 3 of 2025 t1, decided
  by votes abroad); the address carries that place
  (`candidat=<n>`, 1 = most voted) so no name enters a URL. Default: the most voted. The annulled 24 November 2024 round is on the switch,
  its chip and map title marked „tur anulat" (owner, 29 November 2026).
- Same map, table, steps, notes and dashed „missing" counties as today; „fără listă" where a party ran
  no list of its own in a served county.
- A chosen county (`judet`) still draws localities only for the Chamber 2024; other elections keep the
  county map and say so (unchanged).
- Reads: one browser request per election, the same query-key cache as today; nothing new on the server
  render (`?tip=harta` stays noindex).

## My calls (owner can override)

- Lines: add `PRO România`, `AUR` and `ALDE` ballot names to their lines (2020 county lists carry no
  key); add a `pur` line for the Partidul Umanist din România (6.4% of 2004 county-council votes),
  following the „≥ 3% in some election gets a line" rule.
- County alliances („PSD+ALDE Dolj", „Alianța PSD-PRO Buzău", „Alianța PNL USR PLUS") stay in „Alte
  partide"; a note says that in such a county the party has no list of its own, so its map shows
  „fără listă" there.
- Schimbare stays Chamber 2020 → 2024; Prezență and Diferențe are unchanged.

## Non-goals

Localities for the older elections; Schimbare over other years; Primării/Fluxuri (server ask S11;
root: never infer a winner); referendums and Curse (the next two pieces).

## Checks

Unit: the key list, the kind/year split, the presidential candidate order and `candidat` parsing, the
new line names. Integration (recorded fixtures, no names): a county-council year and a presidential
round render their maps; the server HTML has no candidate name. Sol review, owner's word, pre-push note.
