# Transportul public local

La nivel național, în 2025, INS, GOS114B însumează 521.478 + 1.167.869 + 247.620 + 153.271 mii de pasageri raportați la tramvaie, autobuze și microbuze, troleibuze și metrou. INS, TLZ1132 publică 12.516 milioane de pasageri-kilometri. Raportul 12.516 × 1.000 / 2.090.238 este 5,99 km. Folosim totalul național. Diferența de un milion față de suma județelor este compatibilă cu rotunjirea la milioane.
> [INS, GOS114B](http://statistici.insse.ro/tempoins/index.jsp?ind=GOS114B&lang=ro&page=tempo3)
> [INS, TLZ1132](http://statistici.insse.ro/tempoins/index.jsp?ind=TLZ1132&lang=ro&page=tempo3)
> [Date pe moduri](journeys-official/local-modes.csv)
> [Metoda și acoperirea](journeys-official/METHOD.md)

Un pasager transportat un kilometru înseamnă un pasager-kilometru. Biletele și estimările pe bază de abonamente nu disting persoanele unice sau călătoriile complete cu schimbări de vehicul. Nu deducem scopul, timpul, traseul sau distanța medie a navetei. Exporturile publice parțiale permit verificarea componentelor disponibile, fără a reproduce independent totalul național.

În 2025, raportul dintre pasageri-kilometri și pasageri era de 5,4 km la autobuze și microbuze și 12,8 km la metrou. Între 2024 și 2025, România a înregistrat cu 15,804 milioane de pasageri mai puțin, iar Bucureștiul cu 20,919 milioane mai puțin. În celelalte 41 de județe, inclusiv Ilfov, totalul a crescut cu 5,115 milioane, deși în 21 a scăzut. Dolj și Iași însumează o creștere de 31,306 milioane. În celelalte 39 de județe, scăderea cumulată este de 26,191 milioane. În Dolj, numărul pasagerilor raportați a crescut cu 23,1%, iar parcursul total cu doar 1,0%. Datele agregate nu ne spun cât ține de lungimea drumurilor și cât de modul de numărare.
> [Date pe județe](journeys-official/local-totals.csv)

Eurostat a măsurat separat două lucruri în ancheta EU-SILC din 2025. Dintre cei de 16–64 de ani care lucrau sau studiau, 85,4% în România și 82,4% în zonele rurale din România declarau că puteau ajunge la destinație în cel mult o oră pe jos, cu bicicleta sau cu transportul public. Indicatorul nu spune dacă exista o cursă de întoarcere.
> [Definiția populației de referință](https://data.europa.eu/data/datasets/pujlizqajolcpdyhawq3hg?locale=en)
> [Eurostat, ilc_enevt_02a](https://ec.europa.eu/eurostat/databrowser/view/ilc_enevt_02a/default/table?lang=en)

La întrebarea despre modul principal de deplasare din ultimele 12 luni, populația de referință cuprinde toate persoanele de cel puțin 16 ani din gospodării private. Transportul public a fost indicat de 35,2% în România, 50,6% în zonele dens populate și 26,5% în cele rurale, față de 19,4% în ansamblul UE. Sunt ponderi ale persoanelor, pentru toate scopurile de deplasare. Categoriile după densitate nu coincid cu mediile administrative INS.
> [Eurostat, ilc_enevt_01a](https://ec.europa.eu/eurostat/databrowser/view/ilc_enevt_01a/default/table?lang=en)

### O zi de lucru cu întoarcere acasă

Pentru miercuri, 9 decembrie 2026, am cerut plecare din comună de la 05:00, sosire în oraș până la 08:00, plecare din același oraș între 16:00 și 19:00 inclusiv și sosire înapoi până la 22:00. Ambele curse trebuie să fie directe, cu același mijloc de transport. La tren cerem aceleași două stații. Pentru autobuz acceptăm stații de sens opus din aceeași arhivă și același UAT, la cel mult 500 m în linie dreaptă. Aplicăm calendarul și excepțiile zilei, fără a presupune curse la ore lipsă. Varianta cu marjă cere sosire până la 07:45 și întoarcere de la 16:15.

| Orare | Comune cu dus | Comune cu dus și întors | Cu dus, întors și marjă |
| --- | --- | --- | --- |
| Tren, șapte operatori | 596 | 516 | 489 |
| Autobuz, 30 de arhive | 303 | 280 | 271 |
| Cel puțin unul dintre cele două | 819 | 732 | 699 |
> [Orare, versiuni și surse](catalog/investigations/transport-access/sources.tsv)
> [Calcul pe moduri](catalog/investigations/transport-access/schedule.csv)
> [Stații și reguli de verificare](catalog/investigations/transport-access/README.md)

Numărăm fiecare comună o singură dată pe celulă, indiferent câte stații sau orașe îndeplinesc condițiile. În 64 de comune ambele moduri permit dus și întors, în 216 numai autobuzul. Dintre cele 80 cu tren de dus fără retur eligibil, 11 au o pereche de autobuze în orarele noastre. Destinația poate diferi. Nu acoperim toate autobuzele din țară, drumul până la stație, întârzierile sau numărul de pasageri.
> [Acoperire pe arhivă](catalog/investigations/transport-access/bus_summary.csv)

### Test exploratoriu pentru aeroporturi și autostrăzi

La fiecare UAT folosim un singur reper, nu o medie a timpilor tuturor locuitorilor. Avem 319 puncte urbane, 2.847 de sate de reședință și 15 centre ale celulelor cu populația cea mai mare. Șapte origini, între care Sulina, nu trec filtrul de apropiere de drum. Pentru celelalte 3.174 testăm 17 aeroporturi și 220 de posibile intrări pe autostradă, pe rețeaua OpenStreetMap din mai 2026. Acceptăm cel mult 500 m până la rețea la plecare, 150 m la terminal și 100 m la bretea.
> [source](AIR)
> [source](OSM)
> [source](OSRM)
> [Origini](catalog/investigations/transport-access/origins.csv)
> [Repere testate](catalog/investigations/transport-access/sites.csv)

Din 3.174 de origini, 992 sunt la cel mult o oră cu mașina de un reper de terminal și 175 de cel puțin două aeroporturi diferite. Un filtru mai strict elimină reperul Cluj și scade valorile la 952 și 162. Pentru 743 găsim o posibilă intrare pe autostradă în cel mult 30 de minute. Nu confirmăm existența unei curse utile sau deschiderea efectivă a bretelei la data drumului.
> [Rezultatele testului rutier](catalog/investigations/transport-access/roads.csv)
> [Sensibilitatea la conectarea la rețea](catalog/investigations/transport-access/README.md)
