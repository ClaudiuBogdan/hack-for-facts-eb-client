# Ce am numărat la granița comunelor

Folosim granițele geo-spatial.org pe baza ANCPI, CC BY 4.0, prelucrate în versiunea 5. Din perechile de vecini păstrăm numai frontieră de lungime pozitivă și același județ. Eliminăm contactele într-un punct. Folosim aceeași geometrie pentru toți anii. Nu reconstituim hotarele istorice.
> [granițele geo-spatial.org pe baza ANCPI](https://services.geo-spatial.org/data/administrative_boundaries/lau/ro_admin_lau_polygon.parquet)
> [versiunea 5](releases/v5/METHOD.md)
> [perechile de vecini](releases/v5/borders.csv)

Pentru fiecare comună cu cel mult 1.500 adunăm, pe rând, populația ei cu a fiecărui vecin, inclusiv orașe. Toate valorile unei comparații sunt din aceeași zi. Păstrăm sumele de cel puțin 2.500. În fișierul comunelor, filtrăm jan25_mic egal cu 1 pentru articol și sinteza vizuală și jan23_mic egal cu 1 pentru comparația cu nota ministerului. Numărăm o singură dată comuna de plecare.
> [fișierul comunelor](editorial/lectura-2026/comune-reforma.csv)

| Criteriu în ianuarie 2023 | Comune |
|---|---:|
| jan23_vecini_mici pozitiv | 87 |
| jan23_vecini_mici zero, jan23_vecini_total pozitiv | 329 |
| jan23_vecini_total zero | 13 |

Coloana siruta_vecini23 enumeră codurile vecinilor care trec testul sumei. Nu propunem perechi exclusive. Dacă cerem peste 100 m de graniță comună rămân 87 în prima categorie. La peste un kilometru rămân 85. Repetând calculul de la zero cu pragul inițial de lungime, obținem 102 din 441 în 2025 și 94 din 437 în 2026. Nu testăm clasa drumului, trecerea directă, acordul local, continuitatea între trei sau mai multe unități ori accesul iarna.

În 2025, dintre cele 441 de comune cu cel mult 1.500 de persoane cu domiciliul în comună, 102 au cel puțin un vecin care este comună de cel mult 1.500 cu care ar atinge 2.500. Alte 326 ajung la prag numai cu un vecin mai mare, iar 13 nu au niciun vecin suficient de mare. Citim în ordine coloanele jan25_vecini_mici și jan25_vecini_total. Un vecin comun mai multor comune poate fi luat în calcul pentru fiecare.
> [Datele pe comune](editorial/lectura-2026/comune-reforma.csv)
> [Vecinii cu graniță comună](releases/v5/borders.csv)
