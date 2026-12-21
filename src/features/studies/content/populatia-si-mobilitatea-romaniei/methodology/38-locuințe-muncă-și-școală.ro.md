# Locuințe, muncă și școală

### Cum se schimbă numărul de elevi

Pentru aceleași 20 de localități alese după construcțiile din 2025, seria INS pentru primar și gimnaziu trece de la 26.703 de elevi în 2021–2022 la 35.105 în 2025–2026 (+8.402). În 18 a crescut numărul elevilor. Din celelalte 1.135 de localități din împrejurimi, șapte nu au valori la ambele date. Pentru cele 1.128 comparabile, numărul elevilor trece de la 340.149 la 332.042 (−8.107). În total, în 1.148 de localități, diferența este de 295 de elevi în plus.
<br />
Cele 197 de localități comparabile din restul împrejurimilor din aceleași șapte județe au câștigat împreună 3.111 elevi. Cele 931 din alte județe au pierdut 11.218. Dacă alegem primele 20 după construcțiile din 2021, diferențele sunt +9.577 și −9.282. Numărăm elevii la școală, indiferent unde locuiesc.
> [source](SCL103D)
> [source](H7.build)
> [Lista și criteriul de selecție](?v=metoda#locuințe-și-muncă)
> [Comparațiile între ani](istorie/cap7/comparatii.csv)
> [Selecția din 2021 și comparația în aceleași județe](istorie/cap7/run.txt)
> [Datele școlare pe localități](registration/uat.csv)
> [Calculele pe grupe de localități](istorie/capitol7.py)

### Școlile cu două schimburi

În fișierul SIIIR pentru 2025–2026 legăm codul școlii din coloana G de localitatea din rețeaua școlară și de unitatea administrativă. Pentru nivelurile primar și gimnazial din coloana P însumăm efectivele din BG. Împărțim înscrierile în unități cu „Două schimburi/zi” în coloana M la toate înscrierile raportate în grup. Prelucrare proprie a datelor Ministerului Educației și Cercetării, CC BY 4.0.
<br />
În 16 dintre cele 20 de localități apare cel puțin o astfel de școală. În cele 20 găsim 31.313 din 39.790 de înscrieri (78,7%). În celelalte 1.128 găsim 98.242 din 345.478 (28,4%). Dacă restrângem comparația la restul împrejurimilor din aceleași șapte județe, găsim 41.665 din 93.269 (44,7%). Cu programul din fișierul rețelei școlare obținem 78,7% și 27,8% pentru comparația națională. Programul unității nu arată schimbul fiecărui elev sau gradul de ocupare al sălilor.
> [source](H7.edu)
> [source](H7.network)
> [Efectivele pe schimburi, inclusiv în cele șapte județe](istorie/cap7/program.txt)
> [Calculele pentru programul școlilor](istorie/cap7_scoli.py)

Lipsesc efective pe două rânduri în primele 20 și pe 68 în restul împrejurimilor. La nivel național nu am putut atribui unei localități două coduri cu 117 înscrieri. În primele 20 totalul din SIIIR depășește cu 4.685 totalul INS din același an școlar. Nu știm în ce măsură contează datele și regulile raportării. Folosim separat INS pentru evoluție și SIIIR pentru program. Diferențele dintre grupuri nu stabilesc cauza funcționării în două schimburi.
> [source](H7.edu)
> [source](SCL103D)

### Comparația între recensămintele din 2011 și 2021

Recalcularea pentru toate cele 3.181 de unități folosește seriile și verificările istorice. În cele 2.434 de unități în declin sunt raportate 301.241 dintre cele 551.546 de locuințe terminate în 2012–2021. Găsim cel puțin o raportare în 2.246 de unități și toți cei zece ani în 570. Lipsa unei raportări nu stabilește că nicio locuință nu s-a terminat acolo.
> [Recalcularea pentru toate cele 3.181 de unități](istorie/revizie/activitate.csv)
> [seriile și verificările istorice](istorie/METODA.md#ce-am-verificat-în-plus)

În 1.526 de unități crește media salariaților. Cele 271 de orașe în declin contribuie cu 442.724 din creșterea netă de 518.896. În 1.245 de unități cresc atât media salariaților, cât și stocul locuințelor între 2011 și 2021. În 1.320 cresc ambele dacă încheiem doar comparația locuințelor în 2020, înainte de recalcularea stocului. În primul grup, 1.124 din 1.245 au mai puțini elevi la primar și gimnaziu în 2021–2022 față de 2014–2015. Dintre cele 551 de comunități în care cresc populația, locuințele și media salariaților, una nu are observații școlare la ambele date. În 396 din cele 550 comparabile, numărul elevilor scade. Cele trei serii nu urmăresc aceleași persoane.
> [source](R11)
> [source](R21)
> [source](RU30.housing)
> [source](RU30.jobs)
> [source](SCL103D)
