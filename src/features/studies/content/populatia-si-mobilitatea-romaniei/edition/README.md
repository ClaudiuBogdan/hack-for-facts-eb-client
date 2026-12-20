# România dincolo de granițele administrative

Ediția web din 12 decembrie 2026 este în lucru. Pornește clientul cu `yarn dev` și deschide `/studii/populatia-si-mobilitatea-romaniei`. Adresele de mai jos pornesc de la această pagină.

## Trasee de lectură

- Articolul păstrează introducerea, cele opt capitole în patru părți și concluziile. Numerele mici deschid sursele. Cele două grafice scurte explică alegerea numitorului și diferența dintre cele mai mari centre și celelalte.
- `/demografie` prezintă concentrarea, vârstele, domiciliul și generațiile. Textul și tabelele sunt în [anexa demografică](demography.ro.md).
- `/sinteza#d09` deschide un grafic din sinteză. Fiecare grafic are tabel, adresă, capitol și metodă.
- `/play` deschide jocul de la nivel național. Exemple de selecții sunt `?loc=judet-cluj`, `?loc=57706` și `?loc=zona-54975`. Codul SIRUTA identifică localitatea. Satele se regăsesc prin comuna sau orașul de care aparțin.
- `/metodologie` include sursele principale, calcule și verificări. Fișierele fără adresă publică apar ca referințe de arhivă.
- `/editii` prezintă doar corecturile făcute după publicarea studiului. La prima corectură și la fiecare dintre cele următoare, adaugă în [erată](../errata.ro.md) o înregistrare datată, cu valoarea veche și cea nouă, explicația, efectul asupra concluziilor, capitolul și sursa. Păstrează istoricul.

## Actualizarea datelor

Rulează din rădăcina clientului, după verificarea ediției în proiectul de cercetare.

```sh
python3 src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/check-demography.py ../hack-for-facts-eb-scrapper/experimental/romania-commuting-study
python3 src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/build.py ../hack-for-facts-eb-scrapper/experimental/romania-commuting-study .
python3 src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/synthesis/extract.py ../hack-for-facts-eb-scrapper/experimental/romania-commuting-study
node_modules/.bin/vitest run src/features/studies/content/populatia-si-mobilitatea-romaniei/edition/edition.test.ts src/development/prototypes/studies/population.test.tsx src/features/studies/content/populatia-si-mobilitatea-romaniei
```

Pentru sinteza vizuală, `synthesis/extract.py` necesită `xlrd` și generează `synthesis/data.json` din sursele de cercetare și coordonatele UAT din client.

`check-demography.py` recalculează tabelele teritoriale și indicii din fișierele pe UAT. Cu `--write` reface numai punctele curbelor Lorenz, după verificarea tabelelor. Redactarea se face în Markdown.

Scriptul principal reface datele locale și cele două comparații din articol. Citește datele naționale v1, listele metropolitane, vecinătățile din v5 și geometria din client. `fingerprints.json` păstrează amprentele fișierelor de cercetare folosite la acest pas. Fișierele editoriale se actualizează separat.

Pentru fiecare vecinătate folosim o porțiune comună de hotar, inclusiv între județe. Am păstrat toate cele 9.280 de perechi din v5, inclusiv Bixad și Băile Tușnad. Limitele simplificate ale clientului sunt doar pentru desen. Cele șase sectoare trimit la aceeași înregistrare pentru București. Cele 100 de teritorii legale se pot suprapune. Nu însuma populațiile lor pentru a obține un total național.

## Verificarea ediției

Urmează [procedura editorială](../AGENTS.md). Editează direct [capitolele](../chapters), [metodologia](../methodology) și [textele graficelor](../visuals). PDF-ul din 12 decembrie precedă [corecturile din etapa de redactare](../../../../../../docs/studies/population-draft-corrections.ro.md).

Înainte de publicare, verifică drepturile de reutilizare și referințele de arhivă. Publicarea cere o decizie editorială separată.
