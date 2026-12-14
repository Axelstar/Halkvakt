-- Kommunnotisernas beskrivning i admin (Releaser) får rubriken Notiserna (Malin 14/12): varje notis med rubrik, text, det som syns
-- på iPhone och på en hopfälld Android-notis, och en länk till bilden av låsskärmen och rutan (bilderna ligger i halkvakt-admin,
-- bilder/kommunnotiser/). Den får också rutans två nya meningar ur skärmarna och krock 7, som säger var de inte stämmer i dag.
-- Bara admindata: ingen text i appen eller i notisflödet ändras (sql/183). Skrivs bara om ingen ändrat beskrivningen sedan sql/188.
UPDATE admin_releaser
SET prd = replace(replace(prd,
      E'\n## Mål\n',
      $n$## Notiserna

Varje notis som kan komma, med det som syns innan föraren trycker. Rubriken och texten är exempel för Lund, Eslöv och Göteborg ur sql/183 och sql/157. Bilden visar låsskärmen och rutan som öppnas när föraren trycker på notisen, samma som skärmarna i Claude Design.

Hur mycket som syns beror på telefonen och hur stor texten är, så kolumnerna är uppskattningar. På iPhone får rubriken en rad, ungefär 35 tecken, och texten upp till fyra rader, ungefär 150 tecken. På Android får en hopfälld notis en rad rubrik, ungefär 39 tecken, och en rad text, ungefär 43 tecken. Drar föraren ut notisen syns allt.

| Notisen | Rubrik (tecken) | Text (tecken) | Syns på iPhone | Syns på Android, hopfälld | Bild |
| --- | --- | --- | --- | --- | --- |
| N1 Halka, ingen halkperiod | Halka i Lund (12) | Trafikverket rapporterar halt väglag på vägar i kommunen i dag. Ta det lugnt, Halkvakt säger till var. (102) | Allt | **Halka i Lund** Trafikverket rapporterar halt väglag på… | [N1](https://admin.halkvakt.se/bilder/kommunnotiser/N1.jpg) |
| N2 Halkperioden börjar | Halkperioden har börjat i Lund (30) | Det har varit halt minst 10 av de senaste 30 dagarna. Från nu får du en påminnelse i veckan i stället för varje dag. (116) | Allt | **Halkperioden har börjat i Lund** Det har varit halt minst 10 av de senaste… | [N2](https://admin.halkvakt.se/bilder/kommunnotiser/N2.jpg) |
| N3 Påminnelse på måndag | Halka råder i Lund (18) | Halkperioden fortsätter. Kör säkert, Halkvakt varnar på vägen. (62) | Allt | **Halka råder i Lund** Halkperioden fortsätter. Kör säkert… | [N3](https://admin.halkvakt.se/bilder/kommunnotiser/N3.jpg) |
| N4 Frysrisk, ingen halkperiod | Det kan frysa på i Lund (23) | Vägen är blöt och nära noll vid mätstationer i kommunen, så det kan frysa på. Ta det lugnt, Halkvakt säger till var. (116) | Allt | **Det kan frysa på i Lund** Vägen är blöt och nära noll vid… | [N4](https://admin.halkvakt.se/bilder/kommunnotiser/N4.jpg) |
| N5 Frysrisk i en halkperiod | Det kan frysa på i Lund (23) | Vägen är blöt och nära noll vid mätstationer i kommunen, så det kan frysa på. Ta det lugnt, Halkvakt säger till var. (116) | Allt | **Det kan frysa på i Lund** Vägen är blöt och nära noll vid… | [N5](https://admin.halkvakt.se/bilder/kommunnotiser/N5.jpg) |
| N6 Halkperioden är över | Halkperioden är över i Lund (27) | Ingen halka rapporterad på 7 dagar. Du får en notis nästa gång det blir halt. (77) | Allt | **Halkperioden är över i Lund** Ingen halka rapporterad på 7 dagar. Du får… | [N6](https://admin.halkvakt.se/bilder/kommunnotiser/N6.jpg) |
| N7 Ny kommun, efter dagens notis där | Halka i Eslöv (13) | Trafikverket rapporterar halt väglag på vägar i kommunen i dag. Ta det lugnt, Halkvakt säger till var. (102) | Allt | **Halka i Eslöv** Trafikverket rapporterar halt väglag på… | [N7](https://admin.halkvakt.se/bilder/kommunnotiser/N7.jpg) |
| N8 Ny kommun med halkperiod | Halkperiod i Eslöv (18) | Det är halkperiod här. Kör säkert, Halkvakt varnar på vägen. (60) | Allt | **Halkperiod i Eslöv** Det är halkperiod här. Kör säkert… | [N8](https://admin.halkvakt.se/bilder/kommunnotiser/N8.jpg) |
| N9 Varning från SMHI | Gul varning för blixthalka i Göteborg (37) | Gäller nu och till omkring tis 15/12 kl. 18, enligt SMHI. (57) | **Gul varning för blixthalka i…** Gäller nu och till omkring tis 15/12 kl. 18, enligt SMHI. | **Gul varning för blixthalka i Göteborg** Gäller nu och till omkring tis 15/12 kl… | [N9](https://admin.halkvakt.se/bilder/kommunnotiser/N9.jpg) |

Det här betyder:

- **iPhone** visar hela notisen i åtta av nio. SMHI:s rubrik kan klippas redan i Göteborg (37 tecken), och med ett långt kommunnamn kan fler rubriker klippas, till exempel *Halkperioden har börjat i Upplands Väsby* (40 tecken).
- **Android** klipper texten i alla nio, men rubriken bär oftast beskedet. Undantaget är **N2 Halkperioden har börjat**: det viktiga, att föraren från nu får en påminnelse i veckan i stället för varje dag, syns inte förrän notisen dras ut. *Att se över, Malin och Axel.*
- I **rutan** står två meningar som Malin lade till 14/12, men bara i skärmarna och inte i sql/183. Under *Varför du fick den*, på alla notiser utom SMHI:s: *Notiser skickas bara mellan 06-21, och max en per dag per kommun.* Under *Vad händer sen*, på alla: *Kommunvarningar skickas inte under körning, eftersom Halkvakt redan varnar för halka med både röst och notiser längs vägen.* Båda stämmer bara delvis (krock 7).
$n$ || E'\n## Mål\n'),
    E'\n\n## Öppna frågor',
    $n$
7. **Rutans två nya meningar.** *Mellan 06-21* stämmer (#1116). *Max en per dag per kommun* stämmer inte när SMHI höjer nivån eller när telefonen kommer tillbaka samma dag (krock 6). *Skickas inte under körning*: på Android hålls notisen och visas när vakten stannar (Kommunnotis.kt). På iPhone stoppas den bara när appen står framme, och med appen i bakgrunden visas den under körning (EfterResanNotis.swift). Servern skickar oavsett. Meningarna står bara i skärmarna, inte i sql/183. *Servern och iPhone, eller texten, behöver ändras. Axel och Malin.*
$n$ || E'\n## Öppna frågor'),
    andrad = now(), andrad_av = 'sql/189'
WHERE rubrik = 'Kommunnotiserna: halka där du står' AND andrad_av = 'sql/188';
