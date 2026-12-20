# Apa și canalizarea

Dintre cele 2.163 de comune cu pierdere de populație în 2011–2021, INS GOS106B oferă două lungimi în 1.424. Rețeaua crește în 934, cu cel puțin 1 km în 813, rămâne egală în 311 și scade în 179. Avem numai 2011 în 31 de comune, numai 2021 în 299 și niciun an în 409. Nu presupunem zero pentru valorile lipsă.
> [INS GOS106B](http://statistici.insse.ro/tempoins/index.jsp?ind=GOS106B&lang=ro&page=tempo3)

Rețele, lungimi și populații. Pentru aceleași 1.424, lungimea crește de la 26.644,3 la 35.066,4 km, iar populația scade de la 4.427.658 la 4.022.916. Împărțim suma lungimilor în metri la suma rezidenților în fiecare an. Rezultă 6,02 și 8,72 metri pe rezident, inclusiv cei fără branșament. În comunele cu populație în creștere se extinde rețeaua în 371 din 519 cu două observații. Selecția după disponibilitatea datelor poate influența comparația.
> [Rețele, lungimi și populații](istorie/revizie/retele.csv)

Pentru canalizare, GOS110A, numai 343 din cele 2.163 de comune au date la ambele repere. Rețeaua se extinde în 206. Pentru 425 avem doar 2021, 27 doar 2011 și 1.368 niciun reper. Acoperirea redusă nu justifică extinderea rezultatului la toate comunele.
> [canalizare, GOS110A](http://statistici.insse.ro/tempoins/index.jsp?ind=GOS110A&lang=ro&page=tempo3)

**Ce se întâmplă cu locuințele și apa distribuită?** În cele 934 de comune cu rețea mai lungă, recensământul din 2021 înregistrează 408.281 de locuințe convenționale neocupate din 1.420.653. Pot fi și locuințe secundare. Între sfârșitul lui 2021 și 2025, stocul de locuințe crește în 645 de comune. Pentru 909 dintre cele 934 avem și volumele distribuite pentru uz casnic în ambii ani. Totalul crește de la 76,491 la 81,185 milioane m³, deși în 245 volumul scade. Este o perioadă ulterioară. Nu cunoaștem consumul fiecărei familii și nu echivalăm locuințele ocupate cu gospodăriile racordate.
> [RPL 7.12 revizuit, D și E](https://www.recensamantromania.ro/wp-content/uploads/2026/02/RPL2021_Tabel-7.12.xlsx)
> [GOS108A, poziția 7416, mii m³](http://statistici.insse.ro/tempoins/index.jsp?ind=GOS108A&lang=ro&page=tempo3)
> [Rezultate pe grupuri](istorie/revizie/locuire.csv)

**Dar bugetele?** Pentru fiecare comună împărțim plățile secțiunii de dezvoltare la plățile totale și comparăm medianele. În 2025 rezultă 45,54% în cele 934 de comune și 45,69% în cele 490 cu lungime egală sau mai mică. În 2024 valorile erau 46,08% și 47,59%. Păstrăm semnele publicate, inclusiv valoarea negativă din 2025 pentru dezvoltare la Săcelu. Sunt cheltuieli pentru toate domeniile. Diferența mică nu ne spune cât costă rețeaua sau dacă operatorul regional suportă costurile.
> [Execuții bugetare ANAF cu link pe fiecare comună](rural-access/followup/finances.csv)
> [Rezultatele celor doi ani](istorie/revizie/bugete.csv)

### Câte rețele apar în aceeași localitate?

Am legat cele 3.181 de UAT-uri după codul SIRUTA. Pentru fiecare rețea cerem o lungime pozitivă în 2025. Numărăm populația rezidentă la recensământul din 2021 a întregului UAT o singură dată. În orașe și municipii apar trei rețele pentru 9.452.377 din 9.939.102 rezidenți. În comunele din listele metropolitane, pentru 1.837.903 din 4.237.797. În celelalte comune, pentru 621.593 din 4.876.916.
> [source](LAW)
> [source](R21)
> [source](GOS106B)
> [source](GOS110A)
> [source](GOS116A)
> [Datele fiecărui UAT](catalog/investigations/utilities-access/uat_utilities.csv)

Dintre cei 9.114.713 rezidenți ai comunelor, 2.815.810 locuiau în cele 1.063 cu apă raportată și fără canalizare raportată, indiferent de gaze. Alți 948.957 locuiau în 371 de comune fără lungimi pozitive raportate la niciuna dintre rețele. În 86 de comune apar 1.217,4 km de apă în 2025 fără observație de volum casnic în GOS108A. Păstrăm aceste cazuri distincte de consumul zero.
> [source](GOS108A)
> [Tipurile de rețele](catalog/investigations/utilities-access/summary_ladder_2025.csv)

### Extinderea din 2011 până în 2025

Separat de comparația din 2011–2021 pe aceleași comune, calculăm diferența dintre totalurile de kilometri raportate în 2025 și 2011, inclusiv intrările sau ieșirile din raportare. Cele 2.434 de UAT-uri care au pierdut rezidenți între recensăminte reprezintă 76,5% din UAT-uri și cuprind 14.879.946 dintre cei 19.053.815 rezidenți din 2021 (78,1%). Le revin 23.154,3 din 32.817,6 km la apă, 20.316,4 din 30.324,1 km la canalizare și 9.578 din 16.727,2 km la gaze. Ponderile de populație oferă context, fără a stabili ce lungime ar fi necesară.

Dacă păstrăm numai lungimile pozitive la ambele date, localitățile în declin contribuie cu 66,17% din extinderea la apă (2.265 de UAT-uri comparabile), 70,02% la canalizare (822) și 54,76% la gaze (861). O extindere netă poate include revizuiri ale evidenței.
> [source](R11)
> [source](R21)
> [Diferențe și ani de referință](catalog/investigations/utilities-access/network_expansion_by_pop.csv)
> [Metodă și verificări](catalog/investigations/utilities-access/README.md)
