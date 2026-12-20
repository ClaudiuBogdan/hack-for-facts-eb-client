# Școală, sănătate și transport

- INS, Ministerul Educației și Cercetării, rețelele școlare, efectivele și oferta la admitere. Rețele și evidențe ministeriale publicate sub CC BY 4.0, prelucrate și agregate. Pentru iulie 2026, 119.610 candidați cu opțiuni minus 126 nerepartizați dau 119.484 repartizări. Dintre cele 48.485 între unități administrative, 39.729 provin dintr-o unitate fără ofertă în runda analizată. Oferta și procedurile diferă între ani. Comparațiile între orașe se fac în fiecare rundă.
- Spitalul Municipal Târnăveni, rapoartele 2022 și 2023, și Școala Gimnazială Tureni, documentul pentru 2021–2022, sunt inventariate în sursele oficiale pe județe. La Târnăveni folosim baza geografică de 7.574 numai pentru distribuția pe origini. Nu estimăm cota spitalului între furnizorii folosiți de locuitori.
- Călătorii feroviare din 2024 pe coridorul din Mureș. Teodor Sebastian Cosma și Daniel Georgian Pîslaru, coordonator Iosif Szenteș, studiu din noiembrie 2025 pe date ARF, tabelele 5-9 și 7-1. Dinspre exterior în Târgu Mureș, 86.470 de călătorii din stații din comune și 117.447 din stații urbane. Excluderea stațiilor la mai puțin de 500 m de o limită administrativă schimbă ponderea primelor de la 42,40% la 36,05%. Verificare
- Pentru 9 decembrie 2026 am verificat 30 de arhive GTFS. Am identificat autobuze directe în ambele sensuri pentru 6.157 din 42.829 de repartizări de la școli din comune către licee din alte unități administrative. Ferestrele de sosire și de plecare sunt 06:00–07:45 și 14:00–16:00 pentru dimineață, 12:00–13:45 și 19:10–21:00 pentru după-amiază. La fiecare capăt cerem cel mult 500 m în linie dreaptă între stațiile de dus și de întoarcere.
- Din cele 5.740 de cazuri compatibile dimineața, 4.373 se potriveau și după-amiaza. Diferența de 1.367 reprezintă 23,8% din 5.740. Alte 58 se potriveau doar după-amiaza, de unde totalul de 4.431. Nu generalizăm la elevii pentru care nu am identificat curse directe.
- Dintre cele 200 de drumuri cu același cod în 2015 și 2022, 144 au aceeași lungime publicată. Aceasta nu garantează un traseu identic. Storia măsoară fluiditatea pe rutele urmărite. Un scor mai mic indică o circulație mai dificilă. Comparăm mediile lunilor martie–noiembrie din 2025 și 2026 pentru 29 dintre cele 41 de centre urmărite.
> [Date, licențe și documente](services-delivered/surse.tsv)
> [Verificarea repartizărilor](releases/v2/METHOD.md)
> [Fișa Voitinel](rural-access/suceava-case/METODA.md)
> [sursele oficiale pe județe](journeys-official/sources.tsv)
> [tabelele 5-9 și 7-1](round2/register.tsv)
> [Verificare](releases/v6/README.md)
> [Ore, perechi și scenarii alternative](services-delivered/METODE.md)
> [Sursele rutiere și autorii indicilor](releases/v6/sources.tsv)
> [Limitele verificărilor pe teren](verification/field-check/SURSE.md)
> [Ministerul Educației, admiterea din iulie 2026](https://static.admitere.edu.ro/2026/repartizare/index.html)
> [GTFS.zone](https://sites.gtfs.zone/countries/ro/)
> [Numărătorile rutiere](releases/v6/road-comparisons.csv)
> [Scorurile pe orașe](releases/v6/traffic.csv)
> [Sursele și modul de calcul](releases/v6/METHOD.md)
> [2015](https://www.cestrin.ro/assets/pdf/recensamant%202015.pdf)
> [2022](https://cestrin.ro/assets/pdf/recensamant%202022.pdf)
> [Storia / OLX și Google Traffic, scoruri de trafic](https://index.storia.ro/index-storia.php)

Pentru fiecare centru am raportat locuințele terminate în împrejurimile legale în 2022–2024 la stocul de la sfârșitul lui 2021. Excludem toate centrele. Avem 1.472 din 1.848 de valori anuale pentru cele 616 localități distincte din împrejurimile celor 29 de centre. Păstrăm întregul stoc la numitor, ceea ce poate subestima construcțiile. Scorul de trafic s-a înrăutățit în cinci din primele zece orașe după intensitatea construcțiilor și în nouă din ultimele zece. Mărimea centrului și alegerea perioadei pot influența comparația. Nu deducem un efect cauzal.
> [INS, LOC104B](https://statistici.insse.ro/tempoins/index.jsp?ind=LOC104B&lang=ro&page=tempo3)
> [INS, LOC101B](https://statistici.insse.ro/tempoins/index.jsp?ind=LOC101B&lang=ro&page=tempo3)
> [Verificarea pe grupuri de orașe](editorial/lectura-2026/DRUMURI.md)
> [Eurostat, autoturisme la mia de locuitori](https://ec.europa.eu/eurostat/databrowser/view/road_eqs_carhab/default/table?lang=en)

În registrul școlii din Tureni, 127 de copii veneau din alte sate ale comunei și 14 din comuna Aiton. Fără preșcolari, raportul pentru deplasările interne este 116 din 130. Este o evidență locală din anul școlar 2021–2022.
> [Școala Gimnazială Tureni, pagina 10](https://comunatureni.ro/wp-content/uploads/2015/04/HCL-nr.-86-din-02.12.2021.pdf#page=10)

Pentru combinația de programe școlare cerem două sate diferite în aceeași comună. În rețelele anuale, 196 de comune îndeplinesc condițiile în 2024–2025 și 163 în 2025–2026. Intersecția de 143 privește comunele, nu neapărat aceleași școli. În varianta mai strictă, cu două clase identificate în grupa simultană și cel puțin zece înscrieri în fiecare dintre cele două situații, rămân 135 în ambii ani. Diferențele de raportare între ani limitează comparația.
> [Rezultate pe ani](services-delivered/two-years.csv)
> [Rețele, efective și verificări](services-delivered/METODE.md)

### Destinații dincolo de granița județului

Folosim punctul reprezentativ al fiecărui sat cu populație publicată în 2021 și rute auto OSRM complete în 2026 pentru categoria analizată. Alegem timpul minim dintre destinațiile testate. Adunăm populația satelor în care destinația este în alt județ și împărțim la toți locuitorii satelor eligibile pe acel rând. Un sat poate aparține unei comune sau unui oraș. Numărăm toți rezidenții, fără selecție după vârstă sau ocupație.

| Destinație | Sate incluse | Rezidenți cu destinația în alt județ | Rezidenți incluși |
| --- | --- | --- | --- |
| Școală primară | 10.953 | 75.179 | 8.215.698 |
| Gimnaziu | 11.199 | 78.705 | 8.178.618 |
| Liceu cu ofertă în iulie 2026 | 11.870 | 752.222 | 9.036.191 |
| Oraș | 12.328 | 957.994 | 9.239.788 |
| Spital GISCO | 12.063 | 1.243.599 | 8.868.579 |
| Unul dintre primele 50 de centre urbane după salariați | 12.381 | 1.651.194 | 9.287.450 |
| Oraș cu cel puțin 50.000 de rezidenți | 12.381 | 2.091.882 | 9.287.450 |
> [source](R21)
> [source](OSM)
> [source](OSRM)
> [source](GISCO.edu)
> [source](ADM.sites)
> [source](FOM104D)
> [Acoperirea pe destinații și calculul fără Ilfov](catalog/investigations/cross-border-access/village_cross_county_ladder.csv)
> [Trasee și criterii de selecție](rural-access/villages/METODA.md)

În iulie 2026 am comparat județul școlii de proveniență și cel al liceului la repartizare. Dintre cele 119.484 de repartizări, 48.485 au legat UAT-uri diferite și 5.091 județe diferite. Proporțiile interjudețene au ca numitor toate repartizările din grup, inclusiv cele locale. Din comunele din afara listelor metropolitane sunt 2.377 din 27.437, iar din subgrupul care are graniță comună cu un oraș, 1.150 din 11.194. Repartizările măsoară o legătură între școli, pe când tabelul estimează accesul auto pentru toți locuitorii.
> [source](ADM26)
> [source](LAW)
> [source](ADM.border)
> [Repartizări pe grupuri](catalog/investigations/cross-border-access/observed_cross_county_placements_2026.csv)

Pentru cartea electronică de identitate, inventarul din 2026 cuprinde 651 de UAT-uri cu ghișeu activ. Dintre celelalte 2.530, reținem cazurile cu cel puțin un vecin cu ghișeu și fără niciun astfel de vecin în județul propriu. Cerem un segment comun de graniță. Obținem 132 din 2.530 de UAT-uri și 357.083 din 7.409.071 rezidenți. Fără perechea București–Ilfov rămân 131 de UAT-uri cu 354.223 de rezidenți. Vecinătatea nu garantează drum direct, loc disponibil sau solicitare depusă.
> [source](MAI)
> [source](MAI.rule)
> [source](ADM.border)
> [Vecinătățile cu ghișee](catalog/investigations/cross-border-access/cei_cross_county.csv)

### Ce știm despre legătura Brăila–Galați?

În profilurile istorice publicate de Banca Mondială, cu date de navetă din recensământul din 2011, Brăila era prima origine din afara centrului pentru regiunea Galați (1.576 de persoane), iar Galați pentru regiunea Brăila (747). Destinația este regiunea definită de autori. Pe DN22B, CESTRIN raporta în 2022 o medie de 10.240 de vehicule pe zi, inclusiv traficul de tranzit. Din aceste două surse nu putem calcula câți oameni fac astăzi naveta zilnic între municipii.
> [Cristea și colaboratorii, Banca Mondială, 2017, CC BY 3.0 IGO](https://documents1.worldbank.org/curated/en/327451497949480572/pdf/116400-WP-P158178-PUBLIC-MagneticCities-Jun18-v4.pdf)
> [Adaptare, pagini și origini](round5/historical-origins.csv)
> [Atribuire și limitele adaptării](round5/README.md)
> [CNAIR și CESTRIN, recensământ rutier 2022, rândul 97](https://cestrin.ro/assets/pdf/recensamant%202022.pdf)
