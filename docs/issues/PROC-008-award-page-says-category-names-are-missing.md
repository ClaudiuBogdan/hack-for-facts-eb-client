# PROC-008: A contract award's page says that category names are missing

**Status:** fixed and live since 1 January 2027 (filed 26 December 2026). **Owner:** client. **Related:** `src/features/procurement/components/cpv-label.tsx`,
`src/features/procurement/api/procurement-contract-award-api.ts`.

The page `/procurement/contract-awards/<id>` wrote "Categorie CPV … etichetă oficială RO indisponibilă" beside most category codes. The names exist: the API
answers them on `procurementCpvCodes`, asked by the code without its check digit. The page never asked. It read a list of 9 of the 45 CPV divisions in the
client, and named only those, by the division instead of the category.

| Code | What the page said | The API's name |
|---|---|---|
| 66113000-5 | etichetă oficială RO indisponibilă | Servicii de acordare de credit |
| 43325000-7 | etichetă oficială RO indisponibilă | Echipament pentru parcuri şi terenuri de joacă |

Now the page asks once for the award's code and its lots' codes together, and shows the official name in its language. Only when the API gives none does it say
"Denumirea categoriei nu este disponibilă".

The other users of the client's list (`cpv-labels.ts`: a direct purchase, a procedure, the analysis) ask the API first and use the list only as a fallback, or
for a division's short name. They are unchanged.

## Log

- 2027-01-02 · fixed · live with the rebuilt procurement pages (13cedac64, 1 January 2027).
