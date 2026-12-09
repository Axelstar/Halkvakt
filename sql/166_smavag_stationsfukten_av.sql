-- 166: SMÅVÄGSRÖSTENS STATIONSFUKT AV (DECISIONS #1079, kort #714; brytaren i sql/163).
-- Slår av brytaren smavag_stationsbrytare. Från nästa publicering räknar småvägsrösten fukten som före påslaget: den strängare N3
-- eller radarn i punktens bit (sql/105). Paren, regeln, gruppernas brytare och olycksfacit rörs inte.
-- KÖRS MED DB-KNAPPEN när villkoren i DECISIONS #1079 säger av: takten över avbrottsgränsen i avbrottskontrollen, eller V8 faller i
-- sin kontrolläsning 22/12. Varje körning ger en rad i STATUS och ett besked till Bengt.
-- TILLBAKA: sql/165, med sina vakter. Idempotent.

UPDATE smavag_stationsbrytare SET pa = false, andrad_at = now(), skal = 'av med sql/166 (DECISIONS #1079)' WHERE pa;
