# Bugete

Conturi de execuție publicate prin ANAF și documente de finanțare. Folosim plățile anuale la 31 decembrie, sectorul bugetelor locale, în lei nominali, cu recuperările înregistrate cu semnul publicat. Metoda și verificările pe documente. Impozitele pe clădiri ale persoanelor juridice și fizice sunt două poziții distincte, cu 2.854 de comune cu sume strict pozitive la ambele. Ponderea agregată este raportul dintre încasările de la persoane juridice și totalul celor două poziții însumate în grup.
> [Conturi de execuție publicate prin ANAF și documente de finanțare](economy-budget/sources.tsv)
> [Metoda și verificările pe documente](economy-budget/METODE.md)

În testul distanței până la reședința comunei, timpul mediu este ponderat cu populația satelor, iar pentru satul de reședință reperul are timp zero. Cerem acoperirea a minimum 90% din comună. Comparăm 158 de comune cu 65, în 50 de grupuri definite prin județ, intervale de 500 de persoane după domiciliu și accesul la centre urbane mari. Rezultatul este exploratoriu. Restricția la cel puțin trei sate conservă diferența, dar nu înlătură toate diferențele între comunități. Cheltuielile pe persoană sunt sensibile la alegerea numitorului.
> [testul distanței până la reședința comunei](rural-access/regional-centres/METODA.md)

În exemplul Baia de Criș am confruntat execuțiile 2024 și 2025 cu documentul de finanțare. Linia de plăți nu identifică fiecare contract. Separăm plățile, scopul aprobat și utilizarea efectivă.
> [2024](https://static.anaf.ro/rapfxb/LOT539/20241231_FXB-EXB-901_TREZ369_4374008_4374008_02_87772100.xml)
> [2025](https://static.anaf.ro/rapfxb/LOT660/20251231_FXB-EXB-901_TREZ369_4374008_4374008_02_110401667.xml)
> [documentul de finanțare](https://www.senat.ro/legis/PDF/2025/25L054OG.pdf#page=15)

### Cât de mult variază plățile de la un an la altul?

Separăm plățile nominale ale celor 2.862 de comune (187 de dublări ale totalului în 2025) de comparația în lei din 2025. În cea din urmă ajustăm totalurile din 2024 cu raportul 160,06 / 149,91, fără a le împărți la populație. Cerem plăți pozitive în ambii ani. Săcelu, Gorj, are o valoare netă negativă la dezvoltare în 2025 și rămâne în evidență, dar în afara comparației. Din aceleași 2.861 de comune, la dezvoltare avem 617 cu un raport de cel puțin 2 și 669 cu un raport de cel mult 0,5. La funcționare avem zero și respectiv una.
> [source](FXB)
> [source](HICP)
> [Aceleași comune](catalog/investigations/fiscal-capacity/same_communes.csv)
> [Toate secțiunile](catalog/investigations/fiscal-capacity/volatility.csv)

Dintre cele 1.286 de cazuri cu variații mari, după scăderea titlurilor PNRR 60 și 61, Chețani și Săceni ajung la zero în 2025. Dintre cele 1.284 încă pozitive, 1.138 depășesc sau ating același prag în același sens. Testul schimbă doar ce includem în sumă. Nu izolează efectul economic al programului.
> [Calcul pe comune](catalog/investigations/fiscal-capacity/development.csv)

Pentru personalul autorităților executive folosim strict codul 51.01.03, titlul 10. Aplicăm calculul anual pe persoană cu domiciliu din 2023–2025, apoi luăm mediana între comune. Cele 123 sub 1.000 de persoane și cele 815 cu cel puțin 3.000 și sub 5.000 pot avea atribuții, teritorii și structuri de personal diferite.
> [Cum ajustăm prețurile și populația](?v=metoda#cine-contribuie-la-veniturile-locale)
> [Distribuțiile plăților](catalog/investigations/fiscal-capacity/distribution.csv)

### Plățile pentru gaze și primele volume raportate

Adunăm plățile nominale de la 70.07.00 pentru toate comunele. Din 2021 până în 2025 obținem 3.375.240.991 lei, rotunjit la leu. Raportul dintre 2025 și 2021 folosește 1.579.605.340,75 și 127.068.438,88 lei. La Baldovinești, Olt, totalul celor cinci ani este de 131.560.798,47 lei. Codul bugetar nu identifică gospodăria sau proiectul. Pentru Baia de Criș avem și documentul de finanțare al proiectului comun.
> [source](FXB.history)
> [Sume pe ani](catalog/investigations/utilities-access/gas_annual_spend_and_coverage.csv)
> [Cumul pe UAT](catalog/investigations/utilities-access/uat_utilities.csv)

Identificăm primul an din 2021–2025 cu cel puțin un milion de lei plătit. Pentru a lăsa cel puțin doi ani de observație, alegem comunele care au trecut pragul în 2021–2023. Excludem orice comună cu volum casnic raportat din 2019 până în anul pragului inclusiv. Din 54 rămase, 17 au o observație ulterioară până în 2025, iar 37 nu au. Separat, din cele 272 de comune care au plătit cumulat cel puțin un milion de lei în cinci ani, 153 nu raportează în 2025 nici lungimea rețelei, nici volumul casnic. Aici se schimbă atât pragul, cât și indicatorii verificați.
> [source](GOS116A)
> [source](GOS118A)
> [Anul pragului și prima raportare](catalog/investigations/utilities-access/gas_cohort_delivery_lag.csv)
> [Calculul pe rețele și plăți](catalog/investigations/utilities-access/README.md)
