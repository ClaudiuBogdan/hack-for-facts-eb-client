# Orașe și licee

### Ce măsoară admiterea din iulie 2026?

Articolul 2 din Ordinul 6.060/2025 menține pentru anul școlar 2026–2027 metodologia aprobată în 2010, cu regulile suplimentare din ordinul actual. În etapa de repartizare computerizată au primit loc 119.484 dintre cei 119.610 candidați care au completat opțiuni. La medii egale se aplică regulile de departajare din ordinul pentru 2026. Un elev poate rămâne fără loc dacă se epuizează toate opțiunile sale valabile. Nu includem admiterile din etapele speciale și nici etapa ulterioară. Depunerea dosarului se face după repartizare.
> [Ministerul Educației și Cercetării, rezultatele din 22 iulie](https://www.edu.ro/press_rel_54_26_rezultate_repartizare_computerizata_liceu)
> [Ordinul 6.060/2025 pentru admiterea 2026–2027, art. 2](https://www.edu.ro/sites/default/files/_fi%C8%99iere/Legislatie/2025/Anexa-OMEC-6060-Calendar-Admitere-Liceu-2026-2027.pdf)
> [Regulile de repartizare, art. 50 alin. (3)](https://admitere.edu.ro/2021/metodologie/metodologie.pdf#page=21)

### Unde au primit loc absolvenții școlilor din comune?

Numitorul tabelului este de 46.785 de repartizări de la școli din toate comunele țării, inclusiv cele din teritoriile metropolitane. Folosim localitatea școlii de proveniență, indiferent de domiciliul elevului. Clasificăm separat comuna, orașul sau municipiul liceului, după statutul administrativ și populația rezidentă din 2021. Numărăm Bucureștiul o singură dată, cu toate cele șase sectoare.

În rândul „communes”, 6.828 de locuri au fost atribuite la licee din comune, inclusiv 3.956 în aceeași comună cu școala de proveniență. Cele 11.310 din orașe sub 20.000 de locuitori și 8.853 din orașe cu 20.000–49.999 dau împreună 20.163. Alte 19.794 sunt în orașe cu cel puțin 50.000 de locuitori. Împărțim fiecare total la 46.785 și rotunjim la o zecimală. Pragul de 50.000 este ales pentru comparația cu accesul rutier.
> [Repartizări, iulie 2026](https://static.admitere.edu.ro/2026/repartizare/index.html)
> [INS, recensământul 2021, tabelul 1.22](https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.22.xlsx)
> [Totalurile pe grupe](rural-access/followup/allocations-2026.csv)
> [Calculul și verificările](editorial/lectura-2026/licee.py)

### Orașele din afara teritoriilor metropolitane

Am verificat în două moduri rapoartele Ministerului Educației și Cercetării din iulie 2026. Am recitit la 12 și la 16 decembrie 2026 cele 42 de rapoarte de repartizare, câte unul pentru fiecare județ și pentru București. Conținutul a coincis de fiecare dată cu amprentele fișierelor din prima analiză. Datele individuale au fost procesate în memorie. Am păstrat numai totalurile.
> [rapoartele Ministerului Educației și Cercetării](https://static.admitere.edu.ro/2026/repartizare/index.html)
> [amprentele fișierelor din prima analiză](releases/v2/county-2026.csv)
> [numai totalurile](editorial/lectura-2026/admiteri.csv)

- Pentru fiecare repartizare, am legat codul școlii de proveniență și perechea județ–cod de admitere de localitatea administrativă a instituției, folosind rețeaua școlară și verificările de identitate. Am verificat fiecare dintre cele 5.201 programe față de numărul locurilor ocupate. Universul etapei este confirmat și în comunicatul ministerului.
- În afara teritoriilor legale sunt 1.788 de comune și 138 de orașe. Toate cele 138 au valori comparabile la ambele recensăminte. Din cele 120 cu scădere, 112 au avut cel puțin un loc în oferta inițială din 2026. Între acestea, 70 raportau în 2025 și paturi de internare continuă în spitale sau centre de sănătate cu paturi, publice sau private, conform INS, SAN102C. Nu interpretăm lipsa valorii ca absență a paturilor.
- Am numărat 27.437 de repartizări de la școli din cele 1.788 de comune. Dintre ele, 7.012 au mers spre cele 138 de orașe, inclusiv 6.230 spre grupul celor 120. Aceste 6.230 reprezintă 22,71% din 27.437. Dacă schimbăm perspectiva și luăm toate cele 12.689 de repartizări la licee din cele 120 de orașe, același numărător înseamnă 49,10%.
- Dintre cele 120 de orașe în declin, 112 aveau locuri în această rundă. În 110 din cele 112 am găsit cel puțin o astfel de legătură. Ridicând minimul la zece repartizări, rămân 96. În 45 dintre cele 112 cu ofertă, numărul repartizărilor de la școli din comunele selectate depășește strict jumătate din repartizările la liceele orașului respectiv. Aceasta este o numărătoare de orașe. Nu am măsurat ce proporție din întreaga populație școlară face naveta.
- Prima implementare pornește de la tipul și rolul legal din registrul național și numără repartizările. Controlul separat reconstruiește teritoriile din antetele și rândurile anexei legii, identifică scăderea în tabelul din afara listelor și reface totalul destinațiilor din locurile ocupate publicate în cataloage. Ambele refac aceeași intersecție. Folosesc aceeași rețea de școli și aceleași rapoarte ministeriale. O eroare comună de localizare a unei școli ar putea afecta ambele calcule.
- Pentru refacerea cu acces la internet, din rădăcina studiului se poate rula separat `python3 -B editorial/lectura-2026/admiteri.py --online`, apoi `python3 -B reviews/lectura-1211/check_towns.py --online`. Fiecare comandă citește pe rând 42 de rapoarte prin curl și se oprește la o neconcordanță de amprentă. Fără parametrul online, prima verifică doar geografia și oferta locală.
> [rețeaua școlară și verificările de identitate](releases/v2/METHOD.md)
> [comunicatul ministerului](https://www.edu.ro/press_rel_54_26_rezultate_repartizare_computerizata_liceu)
> [cele 120 cu scădere](outside/local.csv)
> [INS, SAN102C](http://statistici.insse.ro/tempoins/index.jsp?ind=SAN102C&lang=ro&page=tempo3)
> [Prima implementare](editorial/lectura-2026/admiteri.py)
> [Controlul separat](reviews/lectura-1211/check_towns.py)

### Ce programe oferea orașul la care se ajunge cel mai repede?

Am putut lega 46.193 dintre cele 46.785 de repartizări de un sat cu populație publicată și estimări rutiere complete. Cele 592 de cazuri rămase intră în tabelul național, dar sunt excluse din comparația rutieră. Dintr-un punct de referință al satului, estimăm cu OSRM timpul minim cu mașina până la 16 orașe din apropiere și, separat, până la toate cele 41 de orașe cu cel puțin 50.000 de locuitori. Modelul folosește rețeaua rutieră din 2026. Un oraș din afara primei liste ar putea fi mai rapid de atins. Nu măsurăm drumul de acasă la liceu, traficul sau transportul public.
> [Traseele și pragurile](rural-access/followup/METODA.md)
> [Date rutiere © contribuitorii OpenStreetMap, ODbL](https://www.openstreetmap.org/copyright)
> [Cazurile fără legătură completă](rural-access/followup/gaps-2026.csv)

Din cele 4.632 de sate aflate la cel mult 30 de minute de un oraș și la peste 45 de minute de un oraș de cel puțin 50.000 de locuitori, 4.431 aparțin de comune. În 1.455 am identificat școli de proveniență pentru 17.567 de repartizări. În 10.163 de cazuri (57,9%), liceul era în orașul cu cel mai mic timp estimat. Celelalte 7.404 repartizări sunt baza comparației de mai jos. Dintre ele, 1.320 sunt la un liceu din aceeași comună cu școala de proveniență (coloana „same_uat” din rândul „focus”).
> [Satele și orașele comparate](rural-access/followup/town-links.csv)
> [Totalurile din 2026, grupul focus](rural-access/followup/allocations-2026.csv)

În 428 de cazuri, orașul de referință nu oferea niciun loc în această etapă. În alte 4.663 avea locuri, dar lipsea combinația de specializare, profil, filieră, formă de învățământ, limbă de predare, regim bilingv și regim dual. În total, 5.091 din 7.404 (68,8%). Dacă ne limităm la orașele cu locuri, proporția este de 4.663 din 6.976 (66,8%). Dacă verificăm doar denumirea specializării, indiferent de celelalte condiții, ea lipsea în 4.504 dintre aceste 6.976 de cazuri (64,6%). În 2.313 dintre cele 6.976 de cazuri se potriveau toate cele șapte caracteristici. Nu știm dacă mai erau locuri când i-a venit rândul elevului, dacă îndeplinea condițiile sau ce și-a dorit.
> [Recalcularea pe cele 42 de rapoarte, inclusiv după denumirea specializării](editorial/lectura-2026/licee.py)
> [Comparația programelor](rural-access/followup/admissions.py)
> [Rezultatele pentru fiecare grup](rural-access/followup/allocations-2026.csv)

În oferta inițială din Suceava, codurile 106, 117 și 153 corespund specializării filologie la trei licee distincte din Rădăuți. La Vicovu de Sus nu apare această specializare. Dintre cele 18 repartizări de la școala din Voitinel la licee din Rădăuți, 16 au fost la programe care lipseau din oferta inițială de la Vicovu de Sus. Filologia este doar un exemplu din catalog. Din cele 18 repartizări la Rădăuți, numai cinci erau la filiera teoretică, din care face parte filologia.
> [Traseele din Voitinel, OSRM și Valhalla](rural-access/suceava-case/roads.csv)
> [Repartizările din Voitinel](rural-access/suceava-case/admissions-2026.csv)
> [Catalogul Suceava, iulie 2026](https://static.admitere.edu.ro/2026/repartizare/SV/data/specialization.json)
> [Voitinel, comparația programelor](rural-access/suceava-case/offers.csv)

### Ce rol ar putea avea un oraș pentru satele din jur?

Din 319 orașe și municipii am selectat cele 138 din afara listelor metropolitane și, dintre ele, cele 120 cu mai puțini rezidenți în 2021 decât în 2011. Pentru fiecare sat cu populație publicată și calcul complet în OSRM am păstrat orașul cu timpul auto cel mai mic dintre cele testate. Dacă satul aparține administrativ de acel oraș, nu îl numărăm în populația din afară și nu îl atribuim următorului oraș.

În comparația națională au rămas 11.907 sate cu 8.998.736 de locuitori. Pentru 2.881.627 de locuitori ai satelor, destinația este în grupul celor 120 de orașe (953.169 de rezidenți în 2021). În calculul pentru întregul grup păstrăm inclusiv cele patru orașe cărora modelul nu le atribuie niciun sat extern. Raportul este 3,02 la 1. Dintre cei 2.881.627, modelul plasează 2.397.980 la cel mult 30 de minute și 457.413 în alt județ decât orașul. Categoriile se pot suprapune. În 108 orașe populația satelor depășește strict populația proprie, iar într-un caz cele două sunt egale.
> [source](LAW)
> [source](R11)
> [source](R21)
> [source](OSM)
> [source](OSRM)
> [Datele pentru toate cele 319 orașe](catalog/investigations/urban-service-centres/urban319.csv)

### Cum comparăm oferta și accesul la servicii?

În 70 de orașe se întâlnesc toate cele trei criterii. Verificăm împreună oferta de liceu la repartizarea din iulie 2026, paturile de spitalizare continuă raportate în 2025 și ghișeele pentru cartea electronică de identitate în 2026. În opt orașe lipsește oferta în acea rundă de admitere. În 49 lipsesc valorile INS pentru paturi. O celulă goală nu dovedește absența spitalului. Dintre cele 112 orașe cu ofertă, în 45 mai mult de jumătate dintre cei repartizați acolo provin de la școli din comune din afara listelor metropolitane. Numărăm elevii după școala absolvită. Repartizarea nu confirmă înscrierea sau naveta.
> [source](ADM26)
> [source](SAN102C)
> [source](MAI)
> [Indicatorii celor 120 de orașe](catalog/investigations/urban-service-centres/declining_outside_120.csv)

Pentru spitale reluăm calculul din sat, independent de destinația urbană. Folosim toate punctele GISCO din inventarul pentru România, păstrăm traseele complete către un spital din alt UAT și însumăm populația satelor după orașul de destinație. În toată țara, acest calcul cuprinde 10.408 sate cu 7.851.612 locuitori și destinație într-un alt UAT urban. În grupul celor 120, 56 de orașe primesc astfel cel puțin un sat. Împărțim 1.704.982 la 536.567, populația acestor 56 de orașe. Cele două calcule pot cuprinde aceiași oameni și nu se adună.
<br />
În 15 dintre cele 71 de orașe cu paturi raportate la INS, niciun sat extern nu are ca destinație un spital din oraș în acest calcul. Un exemplu este Videle, cu 235 de paturi raportate. Inventarele, anii și criteriile diferă. Timpul estimat până la punctul de pe hartă nu măsoară timpul de intervenție, specialitățile, locurile libere sau utilizarea efectivă.
> [source](ADM.sites)
> [source](SAN102C)
> [source](OSM)
> [source](OSRM)
> [Calculele pe oraș și pe tip de destinație](catalog/investigations/urban-service-centres/analyze.py)
