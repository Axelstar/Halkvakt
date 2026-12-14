-- Kommunnotisernas beskrivning i admin: markeringen av det som ska ses över visas rött i stället för gult (Malin 14/12: gult syntes
-- inte), så raden som förklarar markeringen säger rött. Bara admindata. Skrivs bara om ingen ändrat beskrivningen sedan sql/190.
UPDATE admin_releaser
SET prd = replace(prd, '> ==Gult== är det som måste ses över', '> ==Rött== är det som måste ses över'),
    andrad = now(), andrad_av = 'sql/191'
WHERE rubrik = 'Kommunnotiserna: halka där du står' AND andrad_av = 'sql/190';
