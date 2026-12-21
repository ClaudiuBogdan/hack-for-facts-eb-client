# Fișiere noi și reproducere

Fișierele păstrate în această ediție sunt copii de lucru pentru verificare. URL-urile pot livra ulterior revizuiri. Amprentele celor patru fișiere identifică versiunile folosite.
> [Amprentele celor patru fișiere](editorial/lectura-2026/surse/sha256.txt)

| Producător și sursă | Copie locală | Folosire |
|---|---|---|
| INS, tabelul 1.01 | XLS | Seria istorică și București–Ilfov |
| Eurostat, ilc_peps13n, România | JSON-stat | Unitatea PC, trei categorii DEGURBA, 2015–2025, ediția 6 octombrie 2026 |
| Eurostat, tec00114, România | JSON-stat | VI_PPS_EU27_2020_HAB, GDP, date disponibile din 2014, ediția 9 iulie 2026 |
| Notă de fundamentare, proiectul din noiembrie 2026, copie publicată de Edupedu | PDF | Paginile 1–3, criteriu, dată și total declarat |
> [INS, tabelul 1.01](https://www.recensamantromania.ro/wp-content/uploads/2023/05/Tabel-1.01.xls)
> [XLS](editorial/lectura-2026/surse/Tabel-1.01.xls)
> [Eurostat, ilc_peps13n, România](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/ilc_peps13n?lang=en&geo=RO&sinceTimePeriod=2015)
> [JSON-stat](editorial/lectura-2026/surse/ilc_peps13n.json)
> [Eurostat, tec00114, România](https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/tec00114?lang=en&geo=RO&sinceTimePeriod=2007)
> [JSON-stat](editorial/lectura-2026/surse/tec00114.json)
> [Notă de fundamentare, proiectul din noiembrie 2026, copie publicată de Edupedu](https://cdn.edupedu.ro/wp-content/uploads/2026/11/6b002865676af825873510.pdf)
> [PDF](editorial/lectura-2026/surse/nota-fundamentare.pdf)

Testele istorice verifică separat seriile din 1968 până astăzi și comparațiile locale. Sunt incluse în verificarea ediției.
> [Testele istorice](istorie/verifica.py)

Am verificat amprentele documentelor, corespondența dintre codurile administrative și totalurile folosite în text. Verificarea integrală necesită arhivele locale ale studiului. Cifrele pot fi refăcute din fișierele indicate acolo unde acestea sunt publice.
> [STUDIU.md](?v=studiu#inceput)
> [script](editorial/lectura-2026/verificare.py)
> [verificările transversale](verification/replay_study.py)

Am cerut o lectură critică separată a exemplelor și o recalculare independentă a pragurilor, numărului de sate, grupelor de vârstă și locului de muncă. Cifrele provin din tabelele indicate. Verificarea nu acoperă fiecare celulă a fiecărei surse și nu validează pe teren rutele sau folosirea serviciilor.
> [Întrebări care rămân deschise](ISSUES.md)
