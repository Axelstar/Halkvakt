-- Kommunnotisernas beskrivning i admin (Releaser) får de två meningar som Malin 14/12 lade i rutan på skärmarna i Claude Design,
-- och en sjunde krock som säger var de inte stämmer i dag. Bara admindata: ingen text i appen eller i notisflödet ändras (sql/183).
-- Skrivs bara om ingen har ändrat beskrivningen på sidan sedan sql/188.
UPDATE admin_releaser
SET prd = replace(replace(prd,
      E'| Kl. 21–06, reglaget av, eller kommunen har redan fått dagens notis | Ingen notis | |\n',
      E'| Kl. 21–06, reglaget av, eller kommunen har redan fått dagens notis | Ingen notis | |\n\n'
      || E'Skärmarna lägger två meningar i rutan (Malin 14/12). Under *Varför du fick den*, på alla notiser utom SMHI:s: '
      || E'*Notiser skickas bara mellan 06-21, och max en per dag per kommun.* Under *Vad händer sen*, på alla: '
      || E'*Kommunvarningar skickas inte under körning, eftersom Halkvakt redan varnar för halka med både röst och notiser längs vägen.* '
      || E'De står inte i appen än, och båda stämmer bara delvis (krock 7).\n'),
    E'\n\n## Öppna frågor',
    E'\n7. **Rutans två nya meningar.** *Mellan 06-21* stämmer (#1116). *Max en per dag per kommun* stämmer inte när SMHI höjer nivån '
    || E'eller när telefonen kommer tillbaka samma dag (krock 6). *Skickas inte under körning*: på Android hålls notisen och visas när '
    || E'vakten stannar (Kommunnotis.kt). På iPhone stoppas den bara när appen står framme, och med appen i bakgrunden visas den under '
    || E'körning (EfterResanNotis.swift). Servern skickar oavsett. Meningarna står bara i skärmarna, inte i sql/183. '
    || E'*Servern och iPhone, eller texten, behöver ändras. Axel och Malin.*\n\n## Öppna frågor'),
    andrad = now(), andrad_av = 'sql/189'
WHERE rubrik = 'Kommunnotiserna: halka där du står' AND andrad_av = 'sql/188';
