# Cum am comparat propunerile de reorganizare

Analiză din 12 decembrie 2026, revizuită la 16 decembrie. În articol și în sinteza vizuală folosim grupul din 2025 pentru vecinătăți, simulare și acces la servicii. Păstrăm separat grupul din 2023 pentru verificarea notei ministerului.
> [Capitolul 10](?v=studiu#10-ce-ne-spun-datele-despre-comasarea-comunelor)
> [Calcul](editorial/lectura-2026/reorganizare.py)
> [2.862 de comune](editorial/lectura-2026/comune-reforma.csv)
> [323 de grupări simulate](editorial/lectura-2026/grupari-reforma.csv)

### Ce anume numărăm în fiecare comparație?

Grupul din ianuarie 2025 cuprinde 441 de comune. Cele 102 cu cel puțin un vecin mic eligibil, 326 cu numai vecini eligibili mai mari și 13 fără vecin eligibil sunt categorii exclusive. Eligibil în acest calcul înseamnă că două localități vecine din același județ ating împreună 2.500 de persoane. Numărăm fiecare comună o singură dată, inclusiv atunci când același vecin apare în mai multe calcule. Testul nu generează o împărțire simultană a țării.
> [source](POP107D)
> [Calcul pe comune](editorial/lectura-2026/comune-reforma.csv)

În scenariul Funky Citizens unitatea de numărare este gruparea simulată. Din 323 de grupări, 317 ajung la prag, iar dintre acestea 34 trec și testul veniturilor. Pentru durata drumului luăm satul ca punct de plecare. Pentru accesul la spital comparăm majoritățile din aceleași 276 de comune apropiate de oraș din grupul anului 2025. Pentru pierderile demografice numitorul este suma scăderilor din comunele care au pierdut rezidenți din 2011 până în 2021. Grupăm după populația de la începutul intervalului, fără să scădem câștigurile altor comune.
> [Grupările simulate](editorial/lectura-2026/grupari-reforma.csv)
> [Definiția cheltuielilor](?v=metoda#ce-înseamnă-acoperirea-cheltuielilor)
> [Acces din sate](?v=metoda#de-unde-începe-drumul)
> [Spitale](?v=metoda#ce-am-verificat-despre-spitale)
