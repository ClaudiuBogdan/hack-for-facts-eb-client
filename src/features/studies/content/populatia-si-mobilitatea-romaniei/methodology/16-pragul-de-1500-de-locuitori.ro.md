# Pragul de 1.500 de locuitori

În analiza reorganizării separăm propunerea ministerului, criteriile grupului Benea și scenariile Funky Citizens. Acolo verificăm toate cele 3.181 de coduri, vecinii, accesul din sate și bugetele celor 323 de grupări simulate.
> [analiza reorganizării](?v=metoda#cum-am-comparat-propunerile-de-reorganizare)

Pagina 2 din nota de fundamentare descrie situația la 1 ianuarie 2023. Pagina 3 descrie prioritatea propusă și data de referință care ar depinde de momentul inițierii. Folosim prima pagină de date pentru o fotografie statistică. Nu stabilim eligibilitatea vreunei comune sau stadiul juridic al proiectului.
> [nota de fundamentare](editorial/lectura-2026/surse/nota-fundamentare.pdf#page=2)

| Populație cel mult 1.500 | Comune | Orașe | Persoane în grup |
|---|---:|---:|---:|
| Recensământ, 1 decembrie 2021 | 465 | 1 | 514.761 |
| Domiciliu, 1 ianuarie 2022 | 416 | 0 | 465.944 |
| Domiciliu, 1 ianuarie 2023 | 429 | 0 | 479.789 |
| Domiciliu, 1 ianuarie 2026 | 437 | 0 | 481.990 |

Orașul este Băile Tușnad. La 1 ianuarie 2023 sunt exact două comune cu 1.500 de persoane. Un prag strict mai mic ar produce 427 și 476.789. Nu explică suma de 479.290 din nota proiectului. Am confruntat POP107D din seria de lucru cu extracția de control și cu două arhive ale aceleiași surse din proiectele despre PNRR și reorganizare. Toate cele 3.181 de valori din 2023 coincid. Nu avem lista care a stat la baza notei sau ediția exactă utilizată de autorii ei. Consemnăm diferența fără a o atribui unei erori a autorilor sau unei revizuiri INS.
> [POP107D](http://statistici.insse.ro/tempoins/index.jsp?ind=POP107D&lang=ro&page=tempo3)
> [extracția de control](registration/inputs/popcontrol.csv.gz)

Am fixat cele 429 de coduri din ianuarie 2023. Pentru acces, ponderile sunt cele ale celor 465.263 de rezidenți recenzați în 2021 în aceleași comune. Matricea rutieră din 2026 testează de la un reper pe sat 16 destinații urbane apropiate pentru pragul de 30 de minute și toate cele 41 de centre urbane cu cel puțin 50.000 de rezidenți în 2021 pentru pragul de 45. Acest ultim test este o adaptare la nivel local, inspirată de tipologia regională Eurostat. Pragurile descriu scenarii. Niciunul nu definește oficial izolarea.
> [Matricea rutieră din 2026](rural-access/villages/METODA.md)
> [tipologia regională Eurostat](https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Urban-rural_Europe_-_introduction)

Pentru fiecare comună, însumăm populația publicată a satelor cu rezultat complet de fiecare parte a pragului. Folosim jumătate din populația integrală a comunei ca reper, inclusiv când lipsesc rute. Peste jumătate trebuie să fie pe aceeași parte. Valorile de exact 30 de minute intră în grupul apropiat. Din cele 1.800 de sate, 932 sunt în interval, 742 dincolo și 126 au rezultat necunoscut. În controlul pe grilă se schimbă punctele de plecare, lista destinațiilor și condiția de acceptare. Cerem acordul dintre OSRM și Valhalla pentru majoritatea populației reprezentate pe grilă.
> [controlul pe grilă](rural-access/isolation/README.md)

| Rezultat pe sate | Grilă ≤30 minute | Grilă >30 minute | Grilă neconcludentă | Total comune |
|---|---:|---:|---:|---:|
| ≤30 minute | 208 | 4 | 55 | 267 |
| >30 minute | 0 | 139 | 11 | 150 |
| Neconcludent | 2 | 1 | 9 | 12 |
| Total | 210 | 144 | 75 | 429 |

Sunt patru clasificări direct opuse. Acordul celor două metode în 139 de comune îndepărtate descrie robustețea rezultatului față de aceste ipoteze. Testele folosesc informații rutiere comune. Nu avem înregistrări ale timpilor efectivi pentru toate drumurile. Date rutiere © contribuitorii OpenStreetMap, ODbL. Grila populației GISCO 2021, © Uniunea Europeană. Originea limitelor și prelucrarea grilei.
> [contribuitorii OpenStreetMap](https://www.openstreetmap.org/copyright)
> [Originea limitelor și prelucrarea grilei](rural-access/README.md)
