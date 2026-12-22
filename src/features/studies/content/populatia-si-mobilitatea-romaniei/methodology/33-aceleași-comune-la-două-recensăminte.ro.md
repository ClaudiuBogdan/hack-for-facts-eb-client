# Aceleași comune la două recensăminte

### Care sunt cele 30 de comune și cum le-am ales?

Am ordonat cele 1.074 de comune din teritoriile metropolitane după numărul de locuitori câștigați între recensămintele din 2011 și 2021. Folosim aceleași liste din anexa 1 a Legii nr. 246/2022 pentru ambele date și numărăm fiecare comună o singură dată. Comparăm comune întregi, cu toate satele lor.

| Comună (județ) | 2011 | 2021 | În plus |
|---|---:|---:|---:|
| Florești (Cluj) | 22.813 | 52.735 | 29.922 |
| Chiajna (Ilfov) | 14.259 | 43.588 | 29.329 |
| Miroslava (Iași) | 11.958 | 28.534 | 16.576 |
| Giroc (Timiș) | 8.388 | 22.270 | 13.882 |
| Dumbrăvița (Timiș) | 7.522 | 20.014 | 12.492 |
| Șelimbăr (Sibiu) | 7.028 | 17.492 | 10.464 |
| Moșnița Nouă (Timiș) | 6.203 | 16.424 | 10.221 |
| Valea Lupului (Iași) | 4.982 | 14.510 | 9.528 |
| Berceni (Ilfov) | 5.942 | 13.766 | 7.824 |
| Dobroești (Ilfov) | 9.325 | 16.875 | 7.550 |
| Sânpetru (Brașov) | 4.819 | 11.794 | 6.975 |
| Apahida (Cluj) | 10.685 | 17.239 | 6.554 |
| Ciurea (Iași) | 11.640 | 17.254 | 5.614 |
| Ștefăneștii de Jos (Ilfov) | 5.775 | 10.588 | 4.813 |
| Corbeanca (Ilfov) | 7.072 | 11.412 | 4.340 |
| Tunari (Ilfov) | 5.336 | 9.617 | 4.281 |
| Valu lui Traian (Constanța) | 12.376 | 16.617 | 4.241 |
| Domnești (Ilfov) | 8.682 | 12.861 | 4.179 |
| Sântandrei (Bihor) | 4.912 | 9.025 | 4.113 |
| Malu Mare (Dolj) | 3.780 | 7.548 | 3.768 |
| Tărlungeni (Brașov) | 8.320 | 12.067 | 3.747 |
| Rediu (Iași) | 4.577 | 8.295 | 3.718 |
| Ipotești (Suceava) | 5.635 | 9.346 | 3.711 |
| Baciu (Cluj) | 10.317 | 13.922 | 3.605 |
| Șcheia (Suceava) | 9.577 | 12.792 | 3.215 |
| Sâncraiu de Mureș (Mureș) | 7.489 | 10.403 | 2.914 |
| Bradu (Argeș) | 7.130 | 10.032 | 2.902 |
| Balotești (Ilfov) | 8.314 | 11.210 | 2.896 |
| Sânmartin (Bihor) | 9.572 | 12.448 | 2.876 |
| Clinceni (Ilfov) | 6.808 | 9.480 | 2.672 |
> [source](R11)
> [source](R21)
> [source](LAW)
> [Datele celor 30 de comune](istorie/comune30/primele30.csv)
> [Toate cele 1.074 de comune](istorie/comune30/comparatie.csv)

### De ce ne-am oprit la 30?

În cele 416 comune care au crescut erau cu 405.763 de rezidenți mai mulți în 2021. Cele 655 care au scăzut au pierdut 177.216 rezidenți. În trei comune populația a rămas aceeași. Diferența pentru întregul grup este de 228.547 de persoane.
<br />
Cele 30 de comune au trecut împreună de la 251.236 la 480.158 de rezidenți. Primele 29 de comune au câștigat 226.250 de locuitori. Cu a 30-a ajungem la 228.922, prima dată când depășim creșterea netă a grupului. Câștigul celor 30 reprezintă 56,4% din totalul câștigurilor celor 416 comune. În celelalte 1.044, câștigul celor 386 care au crescut (176.841) aproape a compensat pierderea celor 655 care au scăzut (177.216).
> [source](R11)
> [source](R21)
> [Calculul pe grupuri](istorie/comune30/calcul.py)

Pragul rezultă din această comparație. Doar șase persoane despart Clinceni de Ghiroda, comuna de pe locul 31. Primele 20 au câștigat 196.666 de locuitori, iar primele 50 au câștigat 269.712. Clasamentul în persoane favorizează comunele care erau deja mari. Dacă ordonăm după creșterea procentuală față de 2011, regăsim 22 dintre cele 30 în primele 30 de poziții.
> [Clasamentul și datele inițiale](istorie/comune30/comparatie.csv)

### Ce le deosebește de celelalte comune metropolitane?

Comparăm cele 30 cu restul de 1.044 și, separat, cu cele 386 din acest rest care au crescut și ele. În fiecare coloană numărăm comunele care îndeplinesc condiția, dintre cele cu date complete pentru indicatorul respectiv.

| Indicator | Primele 30 | Restul | Din rest, cele care au crescut |
|---|---:|---:|---:|
| În jurul unuia dintre cele mai mari 20 de orașe | 28/30 | 364/1.044 | 181/386 |
| Hotar comun cu centrul metropolitan | 23/30 | 567/1.044 | 242/386 |
| Număr de locuințe cel puțin dublu în 2021 față de 2011 | 17/30 | 3/1.044 | 3/386 |
| Mai mulți salariați în medie în 2021 decât în 2011 | 29/30 | 754/1.044 | 311/386 |
| Mai mulți copii sub 15 ani decât persoane de cel puțin 65 de ani în 2021 | 30/30 | 309/1.042 | 197/385 |
| Mai multe stabiliri de domiciliu decât plecări în fiecare an din 2012 până în 2025 | 30/30 | 170/1.042 | 142/386 |
> [Calcul și surse pe indicator](istorie/comune30/METODA.md)

Cele 30 apar pe listele a 12 centre. Pentru clasamentul orașelor folosim populația rezidentă din 2021. Pentru vecinătate cerem o linie de hotar de lungime pozitivă cu cel puțin un centru pe a cărui listă apare comuna. Am folosit limitele din 2025. Șase dintre cele șapte comune fără hotar comun cu centrul sunt în Ilfov. Un hotar comun nu garantează o legătură rutieră directă.
> [source](LAW)
> [source](R21)
> [geo-spatial.org, date ANCPI, 26 martie 2025, CC BY 4.0](https://services.geo-spatial.org/data/administrative_boundaries/lau/ro_admin_lau_polygon.parquet)
> [Hotarele comune](releases/v5/borders.csv)

Numărul locuințelor existente la sfârșitul anului a crescut de la 105.364 la 243.470 în cele 30 de comune. Folosim totalul tuturor formelor de proprietate din LOC101B. INS a recalculat valorile din 2021 după definitivarea recensământului. Diferența dintre stocuri nu măsoară direct construcțiile noi sau câte locuințe sunt ocupate.
<br />
Numărul mediu anual de salariați a crescut de la 44.759 la 104.714. FOM104D măsoară salariații la locul activității raportate. Nu aflăm câți locuiau în comună sau câți făceau naveta. În Rediu, județul Iași, populația a crescut, deși numărul mediu de salariați a scăzut de la 720 la 531.
> [source](RU30.housing)
> [source](RU30.jobs)
> [Seriile locale](istorie/local.csv)

### Ce știm despre mutări, nașteri și vârstă?

Pentru fiecare an scădem plecările cu domiciliul (POP308A) din stabiliri (POP307A). Ambele serii includ migrația internațională. În fiecare dintre cei nouă ani calendaristici cuprinși integral între recensăminte (2012–2020), diferența a fost pozitivă în fiecare dintre cele 30 de comune. Am verificat separat că tiparul s-a păstrat în 2021–2025. Metadatele INS din 17 iunie 2026 nu precizează dacă valorile pentru 2025 sunt definitive. Chiar și în 28 de comune care nu au câștigat rezidenți între recensăminte au fost mai multe stabiliri de domiciliu decât plecări în toți cei 14 ani. Pentru Bătrâna și Bărăganu lipsesc unele valori. Le-am exclus din comparația pe 14 ani, fără a înlocui lipsurile cu zero.
> [source](POP307A)
> [source](POP308A)
> [Extrasele și amprentele fișierelor](istorie/comune30/sources.tsv)

Pentru nașteri și decese folosim anii 2014–2020. Din 2014 INS repartizează aceste evenimente după reședința obișnuită. În cele 30 de comune au fost 33.084 de născuți-vii și 18.693 de decese. În Berceni (Ilfov), Malu Mare, Sâncraiu de Mureș, Balotești și Clinceni au fost mai multe decese decât nașteri în acest interval. Perioadele și definițiile diferă. Nu adunăm aceste valori cu schimbările de domiciliu pentru a explica diferența dintre recensăminte.
> [INS, născuți-vii, POP201K](https://api-ins.gov2.ro/api/datasets/POP201K)
> [INS, decese, POP206J](https://api-ins.gov2.ro/api/datasets/POP206J)

În tabelul 1.03.2 al recensământului din 2021 am adunat grupele de vârstă 0–14 ani și, separat, grupele de la 65 de ani în sus. În cele 30 de comune erau 100.354 de copii și 50.114 persoane de cel puțin 65 de ani. În comparația pe vârste lipsesc Brebu Nou (Caraș-Severin) și Bătrâna (Hunedoara), pentru care unele valori nu sunt publicate. Structura pe vârste descrie populația la recensământ. Nu ne arată câți copii s-au născut în comună sau câți s-au mutat acolo.
> [source](RU30.age)
> [Grupele de vârstă pe comune](demography/census2021.csv)

### Cum am comparat aceleași comune la două recensăminte?

Am confruntat județul, numele și populația din INS, localități 2011 și vol. I, tabelul 50 cu SIRUTA 2013, SIRUTA 2021 și INS, 1.22. Fișa fiecărui caz păstrează rândurile și codurile satelor. În zece cazuri diferă grafia. În Bihor, Ciuhoi corespunde comunei Sâniob. În Ialomița, Brazii corespunde comunei Radulești. Există și o comună Brazii în Arad. Am identificat comuna prin județ și sate, fără o înlocuire generală de nume.
> [INS, localități 2011](https://www.recensamantromania.ro/wp-content/uploads/2021/11/rpl_2011_populatia-pe-categorii-de-localitati.xls)
> [vol. I, tabelul 50](https://www.recensamantromania.ro/wp-content/uploads/2021/11/vol1_t50.xls)
> [SIRUTA 2013](https://data.gov.ro/storage/f/2013-11-01T11%3A49%3A59.808Z/siruta.csv)
> [SIRUTA 2021](https://data.gov.ro/dataset/26e9db4c-2afe-4d86-8a8f-caa879cae7ea/resource/1f023137-96d7-498c-a90f-75c13253615c/download/siruta.csv)
> [INS, 1.22](https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.22.xlsx)
> [Fișa fiecărui caz](istorie/revizie/identitate.csv)

La Acâș, satul Ganaș figurează în ambele nomenclatoare, dar lipsește din lista de sate publicată în 2011. Cele trei rânduri publicate însumează 1.934 + 485 + 408 = 2.827, exact totalul comunei din ambele tabele. Am inclus totalul comunei fără a atribui populație satului lipsă. Verificarea confirmă continuitatea unităților comparate, fără să excludă modificări cadastrale mici.

Cele 12 comune au pierdut împreună 2.030 de rezidenți. În afara listelor metropolitane trecem de la −380.039 pentru 1.776 de comune la −382.069 pentru toate cele 1.788. Cu +228.547 în cele 1.074 din interior, obținem −153.522 la nivelul celor 2.862 de comune din 2021.
> [Băneasa și diferența față de ruralul din 2011](istorie/METODA.md#cum-se-schimbă-încadrarea-localităților)

Am refăcut și comparația după accesul auto la un oraș de cel puțin 50.000 de locuitori. Păstrăm clasificarea din modelul rutier și folosim noile corespondențe pentru populație. Sunt 1.261 aproape, 1.585 departe și 16 fără încadrare sigură. În primul grup 809 pierd rezidenți. Cele 12 cazuri rezolvate la nivel de comună nu completează automat înregistrările la nivel de sat.
> [comparația după accesul auto la un oraș de cel puțin 50.000 de locuitori](istorie/revizie/populatie.csv)
> [modelul rutier](rural-access/villages/communes.csv)

În fișierul rutier communes.csv, coloana `resident11_checked` este goală pentru 12 comune. Un zero afișat la import ar fi o eroare de interpretare. Am recuperat populația din 2011 pentru aceleași 12 coduri SIRUTA, dintre care trei în grupa apropiată, șapte în cea îndepărtată și două fără încadrare. Pentru variația populației folosim totalurile corectate din istorie/revizie/populatie.csv.
> [Verificarea celor 12 identități](istorie/revizie/identitate.csv)
> [Populația recalculată](istorie/revizie/populatie.csv)
