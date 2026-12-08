-- 165: SMÅVÄGSRÖSTENS STATIONSFUKT PÅ (DECISIONS #1075, kort #714; brytaren i sql/163).
-- Slår på brytaren smavag_stationsbrytare. Från nästa publicering varnar småvägsrösten också där regel D säger fryser och en
-- väderstation inom 15 km från punkten har haft regn eller snö de senaste sex timmarna. Gruppernas brytare (sql/103) rörs inte.
-- KÖRS MED DB-KNAPPEN PÅ BENGTS OCH AXELS ORD, aldrig av ett flöde, och inte före bakåttestets utfall (#1075). Varje körning ger en
-- rad i STATUS.
-- VAKTERNA. Filen vägrar och ändrar ingenting:
--   * om stationsparen saknas. Utan par ger brytaren ingenting, och påslaget hade sett ut att gälla;
--   * om regeln inte läser stationsfukten (sql/163 är inte körd, eller sql/105 är körd om efter den);
--   * om olycksfacits lager och grundnivå inte räknar stationsfukten (sql/164). Utan dem bokförs en olycka där bara stationen
--     väckte rösten som en tystnad.
-- TILLBAKA: sql/166 slår av. Idempotent.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM smavag_stationspar) THEN
    RAISE EXCEPTION 'stationsfukten slås inte på: stationsparen saknas (sql/163, smavag_stationspar_bygg)';
  END IF;
  IF position('smavag_stationsfukt()' in pg_get_functiondef('smavag_regel()'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'stationsfukten slås inte på: regeln läser inte stationsfukten (sql/163)';
  END IF;
  IF position('smavag_stationspar' in pg_get_functiondef('olycksfacit_smavag()'::regprocedure)) = 0
     OR position('smavag_stationspar' in pg_get_functiondef('olycksfacit_smavag_grund()'::regprocedure)) = 0 THEN
    RAISE EXCEPTION 'stationsfukten slås inte på: olycksfacits lager räknar inte stationsfukten (sql/164)';
  END IF;
END $$;

UPDATE smavag_stationsbrytare SET pa = true, andrad_at = now(), skal = 'på med sql/165 (DECISIONS #1075)' WHERE NOT pa;
