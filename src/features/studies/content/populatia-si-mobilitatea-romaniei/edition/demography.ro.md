# Unde se concentrează populația și munca salariată?

În 2024, pentru a ajunge la jumătate din numărul mediu de salariați din România, era suficient să adunăm primele **19** comune și orașe după numărul de salariați. Pentru jumătate dintre rezidenții de cel puțin 75 de ani cu vârsta publicată la recensământul din 2021, a fost nevoie de **335**, în ordinea numărului de vârstnici.

| Indicator | UAT-uri | Total | Gini | Hoover | UAT-uri pentru 50% |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rezidenți 2021 | 3.181 | 19.053.815 | 0,6048 | 0,4606 | 204 |
| Salariați 2021 | 3.181 | 5.094.288 | 0,8806 | 0,7586 | 19 |
| Salariați 2024 | 3.181 | 5.453.155 | 0,8817 | 0,7574 | 19 |
| Rezidenți 75+ în 2021 | 3.179 | 1.472.913 | 0,5389 | 0,3999 | 335 |
> [source](R21)
> [source](RU30.age)
> [source](RU30.jobs)
> [source](FOM104D)
> [Indicii de concentrare](catalog/investigations/technical-demography/concentration_indices.csv)

O unitate administrativ-teritorială (UAT) înseamnă aici o comună, un oraș sau un municipiu. Bucureștiul intră o singură dată. Două UAT-uri nu au valori publicate pentru grupa 75+. Le excludem din clasamentul acestei grupe și din totalul ei. INS numără salariații la locul raportat de angajator, care poate fi în altă localitate decât cea în care locuiesc. Folosim media anuală. Rămân în afara ei cei care lucrează exclusiv pe cont propriu.

### Cum se citește curba Lorenz?

Pentru fiecare serie ordonăm separat localitățile, de la cele cu valorile cele mai mici la cele cu valorile cele mai mari. La jumătatea axei orizontale, curba salariaților abia trece de 3%, în timp ce curba celor de cel puțin 75 de ani ajunge la aproape 19%. Cu cât curba coboară mai mult sub diagonală, cu atât distribuția este mai concentrată. Graficul unește punctele calculate la fiecare procent din numărul de UAT-uri, cu interpolare liniară. Pentru indici folosim toate valorile.

**Gini** este de două ori aria dintre diagonală și curbă, pe axe de la 0 la 1. **Hoover** este distanța verticală maximă dintre ele. Îl calculăm adunând diferențele absolute față de media pe UAT și împărțind suma la dublul totalului. Ambii indici ar fi zero dacă toate UAT-urile ar avea același efectiv. Ei depind de felul în care împărțim teritoriul. Nu măsoară inegalitatea veniturilor între oameni.

### Ce valori găsim pe primele locuri din clasament?

În clasamentul după mărime (rank-size) citim în sens invers, de la valoarea cea mai mare. Fiecare coloană are propria ordine. Pe același rând putem găsi localități diferite.

| Loc | Rezidenți 2021 | Salariați 2024 | Rezidenți 75+ în 2021 |
| --- | ---: | ---: | ---: |
| 1 | 1.716.961 | 1.053.348 | 127.124 |
| 19 | 93.151 | 52.023 | 6.645 |
| 204 | 10.236 | 2.743 | 680 |
| 335 | 7.564 | 1.417 | 542 |
| 1.591 | 2.894 | 197 | 260 |
> [source](R21)
> [source](RU30.age)
> [source](FOM104D)

### Ce se întâmplă dacă păstrăm aceleași localități?

Fixăm ordinea după numărul de rezidenți din 2021. Cele 204 localități care cuprindeau jumătate din populație concentrau aproape patru cincimi din salariați în ambii ani. Chiar și fără Capitală, ponderea rămâne aproape de trei sferturi.

| Indicator | Primele 204 | 203 fără Capitală | Cele mai mici 1.590 |
| --- | ---: | ---: | ---: |
| Rezidenți 2021 | 50,01% | 45,06% | 15,37% |
| Salariați 2021 | 79,73% | 74,97% | 4,73% |
| Salariați 2024 | 79,68% | 74,82% | 4,66% |
| Rezidenți 75+ în 2021 | 44,03% | 38,74% | 20,96% |
> [Comparația pe grupuri fixe](catalog/investigations/technical-demography/same_uat_comparison.csv)
> [source](R21)
> [source](RU30.jobs)
> [source](FOM104D)
> [source](RU30.age)

În coloana cu 203 localități scoatem Bucureștiul și din totalul țării. În celelalte două coloane raportăm fiecare sumă la totalul național disponibil pentru indicatorul respectiv. Cele două UAT-uri fără efective publicate la 75+ se află între cele mai mici 1.590.

# Vârstele în cinci tipuri de comunități

În comunele din afara teritoriilor metropolitane, 9,31% dintre rezidenți aveau cel puțin 75 de ani. În comunele din teritoriile metropolitane, proporția era de 7,52%. Tabelul folosește populația rezidentă la 1 decembrie 2021 și listele metropolitane din lege. Cele cinci grupe se exclud reciproc.

| Grup | UAT-uri | Rezidenți | Sub 15 ani | 65+ | 75+ |
| --- | ---: | ---: | ---: | ---: | ---: |
| Centre metropolitane | 100 | 7.779.780 | 15,32% | 20,25% | 7,15% |
| Alte orașe din teritorii | 81 | 1.015.016 | 17,16% | 16,54% | 5,91% |
| Orașe din afara lor | 138 | 1.144.306 | 16,51% | 19,12% | 7,32% |
| Comune din teritorii | 1.074 | 4.237.797 | 17,04% | 18,04% | 7,52% |
| Comune din afara lor | 1.788 | 4.876.916 | 16,34% | 20,49% | 9,31% |
| România | 3.181 | 19.053.815 | 16,13% | 19,56% | 7,73% |
> [source](LAW)
> [source](R21)
> [source](RU30.age)
> [Efective și ponderi](catalog/investigations/technical-demography/age_structure_by_territory.csv)

Grupa 75+ este inclusă în 65+. Împărțim efectivele publicate la toți rezidenții grupei teritoriale. La nivelul țării lipsesc patru valori locale pentru copiii sub 15 ani și câte două pentru 65+ și 75+. Nu am estimat efectivele lipsă. La nivel de UAT avem totaluri separate după sex și grupe de vârstă. Din ele nu putem reconstrui câte femei și câți bărbați sunt la fiecare vârstă.

La nivel național avem această împărțire. La 1 ianuarie 2026, dintre cei 420.320 de rezidenți de cel puțin 85 de ani, 289.702 erau femei, adică aproape șapte din zece. Estimarea este provizorie.
> [source](POP105A)

### Când au devenit vârstnicii mai numeroși decât copiii?

La 1 iulie 1968, la fiecare 100 de copii sub 15 ani reveneau 32 de persoane de cel puțin 65 de ani. La 1 iulie 2026, reveneau 139. În această statistică, vârstnicii au devenit mai numeroși decât copiii în 2014.
> Metodă: generații
> [INS, seria veche, POP112A](http://statistici.insse.ro/tempoins/index.jsp?ind=POP112A&lang=ro&page=tempo3)
> [Seria din 1992, POP108B](http://statistici.insse.ro/tempoins/index.jsp?ind=POP108B&lang=ro&page=tempo3)

O parte din schimbare vine din faptul că sunt mai puțini copii. În evidența domiciliilor, numărul lor a coborât de la <Claim id="W03.04.1" display="5,1 milioane" /> în 1968 la <Claim id="W03.04.2" display="2,9 milioane" /> în 2026. În același timp, numărul celor care au împlinit 65 de ani a crescut de la <Claim id="W03.04.3" display="1,6" /> la <Claim id="W03.04.4" display="4,1 milioane" />. Metoda prin care INS a stabilit populația după domiciliu s-a schimbat în 1992.
> Metodă: generații
> [Efectivele pe vârste](istorie/varste.csv)
> [INS, TEMPO POP112A](http://statistici.insse.ro/tempoins/index.jsp?ind=POP112A&lang=ro&page=tempo3)
> [INS, TEMPO POP108B](http://statistici.insse.ro/tempoins/index.jsp?ind=POP108B&lang=ro&page=tempo3)

De ce apar două cifre pentru 2026? La 1 ianuarie, între cei care locuiau de obicei în România, erau 136 de persoane de cel puțin 65 de ani la 100 de copii sub 15 ani. La 1 iulie, între cei cu domiciliul în țară, raportul era de 139 la 100. Se schimbă atât populația pe care o numărăm, cât și data. Nu putem atribui diferența doar uneia dintre ele. În seria rezidenților, vârstnicii au devenit mai numeroși decât copiii în 2009.
> Metodă: generații
> [Cele două calcule, an cu an](istorie/METODA.md#generațiile)
> [source](POP105A)

# Ce diferență este între domiciliu și reședința obișnuită?

Recensământul numără oamenii acolo unde locuiesc de obicei. Evidența domiciliilor îi numără la adresa din acte. Comparăm două date aflate la o lună distanță. Diferența dintre efective poate include persoane plecate în străinătate, oameni care trăiesc în altă localitate din țară și schimbări între datele de referință.

| Grup | Rezidenți 1 dec. 2021 | Domicilii 1 ian. 2022 | Diferență | Față de rezidenți | Domicilii 1 ian. 2026 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Centre metropolitane | 7.779.780 | 9.916.093 | +2.136.313 | +27,46% | 9.485.021 |
| Alte orașe din teritorii | 1.015.016 | 1.134.129 | +119.113 | +11,74% | 1.152.932 |
| Orașe din afara lor | 1.144.306 | 1.348.764 | +204.458 | +17,87% | 1.310.774 |
| Comune din teritorii | 4.237.797 | 4.401.705 | +163.908 | +3,87% | 4.564.335 |
| Comune din afara lor | 4.876.916 | 5.227.795 | +350.879 | +7,19% | 5.133.158 |
| România | 19.053.815 | 22.028.486 | +2.974.671 | +15,61% | 21.646.220 |
> [source](POP107D)
> [source](R21)
> [source](LAW)
> [Comparațiile teritoriale](catalog/investigations/technical-demography/resident_vs_domicile_gap.csv)

Cele 100 de municipii centrale însumează 2.136.313 din diferența națională de 2.974.671, adică 71,82%. În comunele metropolitane, diferența de 163.908 raportată la cei 4.237.797 de rezidenți reprezintă 3,87%. Cele două procente răspund unor întrebări diferite. Ultima coloană permite urmărirea domiciliilor în timp. Nu putem deduce din ea câți oameni s-au mutat.

# Primul copil și comparația între generații

| Născuți-vii după reședința mamei | 2022 | 2025, provizoriu | Diferență |
|---|---:|---:|---:|
| Primul copil | 95.422 | 65.103 | −30.319 |
| Al doilea copil | 55.109 | 40.735 | −14.374 |
| Al treilea copil sau următorii | 32.359 | 28.400 | −3.959 |
| Toți copiii | 182.890 | 134.238 | −48.652 |
> [source](POP201K)
> [source](POP201J)

Ordinea nașterilor se referă la copiii născuți vii de aceeași mamă. Din scăderea totală de 48.652 de nașteri între 2022 și 2025, 30.319 au fost la primul copil (62,32%). Când comparăm ratele pe vârste, restrângem calculul la 15–49 de ani. În acest interval scăderea observată a fost de 30.055, de la 94.668 la 64.613. Datele pentru 2025 sunt provizorii.

Dacă la fiecare grupă de vârstă păstrăm frecvența primelor nașteri din 2022 și o aplicăm populației feminine din 2025, obținem aproximativ 93.795 de nașteri. Față de 2022 ar fi cu 873 mai puține. Folosind ratele din 2025 pentru ambii ani, diferența ar fi de circa 842. Schimbarea numărului de persoane din fiecare grupă de vârstă explică doar o mică parte din scădere în acest calcul. Restul diferenței nu ne spune câte familii au amânat o naștere.
> [source](POP201J)
> [source](POP106A)
> [Calculul pe grupe de vârstă](?v=metoda#generații)

### Câți copii s-au născut până la aceeași vârstă?

Estimăm numărul cumulat de copii născuți la 100 de femei din fiecare generație, indiferent de ordinea nașterii. O persoană născută în 1980 poate avea 30 de ani atât în 2010, cât și în 2011. De aceea, pentru fiecare vârstă luăm media ratelor din cei doi ani și apoi însumăm aceste medii începând de la 15 ani. Linia indică o vârstă la care generația nu a ajuns încă în seria observată.

| Anii nașterii femeilor | Până la 30 de ani | Până la 35 | Până la 40 | Până la 50 |
|---|---:|---:|---:|---:|
| 1960–1964 | 183 | 198 | 204 | 206 |
| 1970–1974 | 123 | 146 | 159 | 162 |
| 1980–1984 | 103 | 140 | 160 | — |
> [source](FRATE)
> [Cum diferă estimarea de recensământ](?v=metoda#generații)

La 30 de ani, între generațiile 1970–1974 și 1980–1984 erau circa 20 de nașteri diferență la 100 de femei. La 40 de ani estimările aproape coincid. Comparația cu generația 1960–1964 arată că alte diferențe au persistat până la 50 de ani. Urmărim rate agregate, iar componența populației se poate schimba prin migrație. Pentru generațiile tinere, numărul final de copii rămâne necunoscut.
