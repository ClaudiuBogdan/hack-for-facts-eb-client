# Locuințe și muncă

### Unde au crescut împreună numărul locuințelor și populația după domiciliu?

Pentru aceiași patru ani comparăm populația după domiciliu la 1 ianuarie 2022 și 1 ianuarie 2026 cu numărul de locuințe existente la sfârșitul lui 2021 și la sfârșitul lui 2025. De aceea, diferența de populație poate fi alta decât pentru intervalul ianuarie 2021 – ianuarie 2026 folosit în analiza metropolitană. Pentru fiecare indicator împărțim diferența la valoarea inițială. Aplicăm pragul înainte de rotunjire.
<br />
În tabelul pe localități păstrăm rândurile cu rolul „Împrejurimi” și cu un centru în coloana „lege”. Smârdan, Tutova și Săbăoani apar doar pe lista Eurostat. Dintre cele 1.155 de localități din împrejurimile legale, 445 au crescut la ambii indicatori. Dacă cerem cel puțin 5% la fiecare, rămân 95. La 10% rămân 49, iar la 20% rămân 13. Am ales aceste praguri pentru comparație. Lista celor 13 este diferită de clasamentul după locuințe terminate într-un singur an.
> [source](LAW)
> [source](POP107D)
> [source](H7.stock)
> [Datele pe localități](istorie/metro-uat/localitati.csv)
> [Rezultatele după prag](istorie/metro-uat/comparatii.csv)

În cele 13 comune, numărul locuințelor existente a crescut de la 92.408 la 122.971, cu 30.563. Separat, însumăm locuințele terminate în fiecare an din 2022 până în 2025. Toate cele 13 au valori publicate în fiecare an. Cele 30.586 de locuințe terminate reprezintă 11,57% din totalul național INS de 264.335. Schimbarea fondului include și ieșiri sau revizuiri. Pe hartă, lipsa unei valori publicate rămâne distinctă de zero. Înscrierile la primar și gimnaziu se referă la localitatea școlii. Nu știm cine locuiește în casele noi.
> [source](H7.stock)
> [source](H7.build)
> [source](SCL103D)
> [Cele 13 comune](istorie/metro-uat/crestere_20pct.csv)
> [Calculul reproductibil](istorie/metro_uat.py)

### Cum am ales cele 20 de localități

Din listele Legii 246/2022 am eliminat toate cele 100 de centre, inclusiv cele cinci aflate și pe lista altui centru. Fiecare cod SIRUTA apare o singură dată. Rămân 1.155 de localități în împrejurimi, dintre care 1.074 de comune, 78 de orașe și trei municipii (Sebeș, Săcele și Hunedoara). Am ordonat descrescător cele 837 cu valori publicate în 2025, dintre care cinci au zero explicit. Pe locul 20 sunt 308 locuințe terminate, pe locul 21 sunt 249.
> [source](LAW)
> [source](H7.build)

Primele 20 cuprind 14 comune și șase orașe. În paranteză apare numărul locuințelor terminate în 2025.
<br />
Brașov — Sânpetru (711).
<br />
Cluj — Florești (1.503), Apahida (365).
<br />
Constanța — Năvodari (2.063).
<br />
Iași — Ciurea (387), Bârnova (374), Miroslava (355).
<br />
Ilfov — Chiajna (1.143), Voluntari (862), Popești-Leordeni (832), Tunari (751), Bragadiru (637), Dobroești (488), Berceni (457), Pantelimon (361), Ștefăneștii de Jos (346), Otopeni (308).
<br />
Sibiu — Șelimbăr (899).
<br />
Timiș — Giroc (1.244), Moșnița Nouă (901).
> [source](H7.build)
> [Datele pe localități](istorie/cap7/primele20.csv)

Împreună însumează 14.987 de locuințe, adică 25,38% din cele 59.062 terminate în România și 50,56% din cele 29.643 terminate în împrejurimi. În restul împrejurimilor s-au terminat 14.656. Dacă excludem Ilfovul și refacem clasamentul, primele 20 însumează 10.666 din 21.711 (49,13%). În comparațiile între ani păstrăm lista din 2025. Alegerea favorizează localitățile în care s-a construit mult recent.
> [source](H7.build)
> [source](LAW)

### Locuințe, domiciliu și turism

În cele 20, fondul de locuințe a crescut de la 280.014 la 339.251 între sfârșitul lui 2021 și sfârșitul lui 2025. Între 1 ianuarie 2022 și 1 ianuarie 2026 populația după domiciliu a crescut de la 460.576 la 567.018. A crescut în toate cele 20. În restul împrejurimilor creșterea totală a fost de 1,5%, față de 23,1% în primele 20.
> [source](H7.stock)
> [source](POP107D)
> [Comparația pe grupe](istorie/cap7/comparatii.csv)

La Năvodari și Florești am însumat locuințele terminate în cei patru ani 2022–2025 și am calculat diferența dintre efectivele după domiciliu la aceleași două date. La Năvodari populația a trecut de la 43.055 la 44.076, iar la Florești de la 46.984 la 58.010. Pentru turism folosim locurile de cazare existente în 2025. La nivel național, cele 1.369 de valori locale însumează 464.346, cu opt sub totalul INS. La recensământul din 2021, 41,5% dintre locuințele convenționale din Năvodari și 22,0% din Florești erau neocupate. Recensământul precedă construcțiile analizate.
> [source](H7.build)
> [source](POP107D)
> [source](TUR102C)
> [INS, recensământul din 2021, tabelul 7.12](https://www.recensamantromania.ro/wp-content/uploads/2026/02/RPL2021_Tabel-7.12.xlsx)

La nivel național, în 2.354 de localități cu populație după domiciliu în scădere s-au terminat 147.256 din cele 264.335 de locuințe din 2022–2025 (55,7%). Scădem cele 44.825 din București din ambele totaluri și obținem 102.431 din 219.510 (46,7%). Comparăm numărul locuințelor terminate cu evoluția populației întregii localități. Nu știm cine a ocupat aceste locuințe.
> [source](H7.build)
> [source](POP107D)

INS, LOC104B numără locuințele terminate în acel an. Pentru 2024, cele 1.921 de poziții locale cu valori, dintre care 16 zero explicit, însumează 60.978, exact totalul național publicat. Pentru 2025, cele 1.930 de poziții însumează 59.062. În împrejurimi sunt 28.759 și, respectiv, 29.643. Nu transformăm absența unei observații într-un zero local. LOC101B descrie întregul fond de locuințe la sfârșitul anului.
<br />
În afara celor 100 de teritorii am comparat fondul de locuințe (LOC101B) la sfârșitul anilor 2021 și 2025. Din 1.926 de unități, 1.288 aveau mai multe locuințe. Pentru fiecare dintre acestea am comparat populația după domiciliu (POP107D) la 1 ianuarie 2022 și 1 ianuarie 2026. În 1.066 de cazuri (82,8%) ea a scăzut. Nu știm câte locuințe erau ocupate la sfârșitul perioadei.
> [INS, LOC104B](http://statistici.insse.ro/tempoins/index.jsp?ind=LOC104B&lang=ro&page=tempo3)
> [Controale](pre-v7/controls.csv)
> [Comparația pe localități](outside/local.csv)
> [source](POP107D)
> [source](H7.stock)

### Salariații după locul activității

Din 2015 până în 2024 media anuală a salariaților a crescut de la 684.411 la 926.809 în împrejurimi (+242.398, adică 35,42%) și de la 3.361.223 la 3.884.225 în centre (+523.002, adică 15,56%). În primele 20, între 2021 și 2024, media a crescut de la 143.237 la 167.134, cu creșteri în 19 localități. În 2024 comparăm ponderea împrejurimilor în locuințele terminate (28.759 din 60.978, adică 47,16%) cu ponderea în media salariaților. Cele două procente au numitori diferiți și nu măsoară naveta.
> [source](H7.staff)
> [source](H7.build)
> [Seria anuală](pre-v7/salaried.csv)

INS, FOM104D, 2024, este ultima serie locală completă verificată aici. Pentru împrejurimi, 926.809 din 5.453.155 înseamnă 17,00%. Toate teritoriile însumează 4.811.034, adică 88,22%. Nu aplicăm distribuția teritorială din 2024 totalului național din 2025.
> [INS, FOM104D](http://statistici.insse.ro/tempoins/index.jsp?ind=FOM104D&lang=ro&page=tempo3)
> [Diferențele dintre seriile de salariați](employee-check/README.md)

### Domeniul de activitate al rezidenților ocupați

Folosim recensământul din 2021 și gruparea după construcțiile din 2025. Dintre cei 282.940 de rezidenți ocupați din primele 20, în comerț și reparații auto sau moto lucrau 62.203 (22,0%), în industria prelucrătoare 36.794 (13,0%), iar în informații și comunicații 23.270 (8,2%). Dintre ceilalți 1.818.490 din împrejurimi, în aceleași domenii lucrau 281.878 (15,5%), 395.095 (21,7%) și între 28.945 și 30.058 (aproximativ 1,6%).
<br />
În ultimul domeniu, 193 de valori sunt protejate în restul împrejurimilor. La cele 28.945 de persoane din celulele publicate adăugăm, la cele două extreme, zero sau întreaga diferență națională de 1.113 persoane. Ponderea este între 1,59% și 1,65%. Am verificat totalul ocupat pe localități și suma națională de 7.689.171. Domeniul rezidenților nu identifică angajatorii care au creat locuri de muncă în localitate.
> [source](H7.jobs)
> [source](H7.sectors)
> [Control după datele armonizate de Dorin Spoaller, CC BY 4.0, grupare proprie](https://github.com/dorinspoaller/recensamant-ro-2011-2021/tree/66acf0bd5ad5ddbd89ac3cceb8a16057609e812b)

### Verificări suplimentare ale datelor economice

În bilanțurile CHEAP ENERGY COMPANY SRL, CUI 43495922, numărul mediu de salariați raportat trece de la 1 în 2024 la 122.690 în 2025. Cheltuielile anuale declarate pentru 2025 ar fi de aproximativ 32 de lei pe salariat. Cele două surse publice reproduc aceeași declarație. Efectivul real rămâne necunoscut. Am păstrat valorile inițiale și am calculat în ambele variante. Cu firma inclusă, suma mediilor anuale ale firmelor prezente în ambii ani crește cu 68.598. Fără ea, cele 874.586 de firme rămase însumează o scădere de 54.091. Diferența dintre rezultate este exact 122.690 − 1. O firmă poate avea mai multe puncte de lucru. Eșantionul nu cuprinde toate intrările și ieșirile de firme și nu acoperă integral sectorul public.
> [bilanțurile CHEAP ENERGY COMPANY SRL, CUI 43495922](?v=metoda#firma-din-bilanțuri)
> [valorile inițiale](employee-check/inputs/outlier.csv)
> [Comparația ANAF și Ministerul Finanțelor](employee-check/README.md)
> [Verificarea pe dimensiunea firmei, sector și acoperire](employment-drivers/README.md)
> [Metoda privind sediile și concentrarea](economy-budget/METODE.md)
> [ANAF 2024](https://webservicesp.anaf.ro/bilant?an=2024&cui=43495922)
> [ANAF 2025](https://webservicesp.anaf.ro/bilant?an=2025&cui=43495922)

### Cum se leagă locuințele de numărul salariaților?

Pentru 2011 și 2021 comparăm populația rezidentă la recensăminte și mediile anuale ale salariaților raportate local. Din 2.434 de UAT-uri cu mai puțini rezidenți, 1.526 au câștigat salariați, 895 au pierdut și 13 nu au avut nicio schimbare. Din 744 cu mai mulți rezidenți, 584 au câștigat salariați, 158 au pierdut și două au rămas la fel. În trei UAT-uri populația nu s-a schimbat. Păstrăm toate cele 3.181 în totalul național.
<br />
În cele 2.434 de UAT-uri cu populație în scădere, câștigul net a fost 636.823 − 117.927 = 518.896. Urbanului îi revin 442.724, inclusiv 158.271 în București. Cele mai mari opt creșteri însumează 313.723, adică 60,46% din același sold. Pentru mediana de 43 păstrăm numai cele 1.360 de comune cu mai puțini rezidenți și mai mulți salariați. În întreaga țară creșterea este de 745.549 față de 4.348.739 în 2011. Comparația recentă schimbă și perioada, și măsura populației (1.644 / 2.543 = 64,65%). Nu măsoară o accelerare.
> [source](R11)
> [source](R21)
> [source](RU30.jobs)
> [source](POP107D)
> [Datele de calcul](catalog/investigations/employment-structure/uat.csv)
> [Toate combinațiile, inclusiv egalitățile](catalog/investigations/employment-structure/matrix.csv)

În 2025, la nivel național, 1.280.577 dintre cei 5.526.392 de salariați în medie anuală erau în sectorul public, inclusiv întreprinderile cu capital majoritar de stat. Pentru celelalte forme de proprietate păstrăm clasificarea INS. Datele pe județe din FOM104B nu înlocuiesc seria locală FOM104D. Nu atribuim diferențele dintre județe doar numărului de funcționari.
> [source](FOM104B)
> [Datele pe județe](catalog/investigations/employment-structure/ownership.csv)

### Ce rămâne în afara muncii salariate?

În 2020, din 4.504.470 de persoane care lucrau regulat direct în exploatațiile agricole din România, Eurostat număra 4.419.480 de titulari individuali și membri ai familiilor lor. Sunt persoane, nu echivalente de normă întreagă. Statutul familial nu arată dacă munca era plătită. Aceste persoane nu se adună la totalul salariaților.
> [Eurostat, ef_lf_main, România, 2020](https://ec.europa.eu/eurostat/databrowser/view/ef_lf_main/default/table?lang=en)
> [Definiții și unități de măsură](catalog/investigations/employment-structure/farm-labour.csv)

Pentru fiecare UAT am comparat media șomerilor înregistrați la sfârșitul lunilor ianuarie și februarie cu media din iulie și august. În 576 de UAT-uri prima medie era mai mare în fiecare dintre anii 2023–2025. Dacă cerem cel puțin cinci persoane diferență în fiecare an, rămân 222. Șomajul înregistrat depinde și de înscrierea la agenție. Diferența nu dovedește câte locuri de muncă sunt sezoniere.
> [INS, SOM101E, date lunare ANOFM](https://statistici.insse.ro/tempoins/index.jsp?ind=SOM101E&lang=ro&page=tempo3)
> [ANOFM, controlul național pentru decembrie 2025](https://www.anofm.ro/wp-content/uploads/2026/01/Comunicat-rata-somajului-la-31-decembrie-2025.pdf)
> [Indicatorii pe UAT](catalog/investigations/employment-structure/uat.csv)
