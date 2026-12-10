-- 179: KOMMUNERNAS HALKDAGAR BAKÅT UR TRAFIKVERKETS VÄGLAGSHISTORIK (Axel 10/12, DECISIONS #1103). Idempotent. Kräver sql/156 och sql/178.
--
-- Gränsen för vanlig halka (sql/178, minst 10 av de senaste 30 dagarna) behöver 30 dagars historik, och kommun_halkdag började
-- fyllas först 10/12. Utan historik räknades varje kommun som "ovanlig halka" i flera veckor, också Norrbotten. Den här filen
-- fyller i halkan för de senaste 45 dagarna ur road_condition_history (Trafikverkets RoadCondition, sparad sedan februari):
-- väglaget så som det stod kl. 07.00 (fönster 1) och 15.30 (fönster 2) svensk tid, med röstens regel för en halkig sträcka
-- (segmentTalar i engine/src/kommunfara.ts: klass Besvärligt eller sämre, eller ett halkord i ConditionInfo).
-- Sträckans kommun tas med PostGIS mot kommun_yta i stället för röstens punkter var tusende meter; skillnaden är bara strimlor
-- längs kommungränserna. Frysrisken fylls inte i: den jämförs bara med dagen före, och den raden skriver funktionen själv.
-- En rad som funktionen redan skrivit behålls och får halka = sant bara om historiken säger det (samma OR som main.ts).

INSERT INTO kommun_halkdag (kommun, dag, fonster, halka, frys)
WITH tider AS (
  SELECT d::date AS dag, f.fonster,
         ((d::date + f.kl) AT TIME ZONE 'Europe/Stockholm') AS t
  FROM generate_series(current_date - 45, current_date - 1, interval '1 day') d
  CROSS JOIN (VALUES (1::smallint, time '07:00'), (2::smallint, time '15:30')) f(fonster, kl)
),
seg AS (
  SELECT DISTINCT segment_id FROM road_condition_history WHERE modified_time > current_date - 90
),
lage AS (
  SELECT ti.dag, ti.fonster, s.segment_id, x.condition_code, x.condition_info, x.deleted
  FROM tider ti CROSS JOIN seg s
  CROSS JOIN LATERAL (
    SELECT h.condition_code, h.condition_info, h.deleted FROM road_condition_history h
    WHERE h.segment_id = s.segment_id AND h.modified_time <= ti.t
    ORDER BY h.modified_time DESC LIMIT 1
  ) x
),
halt AS (
  SELECT dag, fonster, segment_id FROM lage
  WHERE NOT coalesce(deleted, false)
    AND (condition_code >= 2 OR EXISTS (
      SELECT 1 FROM unnest(condition_info) i
      WHERE i ~* '(^|[^a-zåäö])(is|halka|halkrisk|halkig|halt|mycket besvärligt|modd)' OR i ~* '(snö|frost)'))
)
SELECT DISTINCT k.kommun, h.dag, h.fonster, true, false
FROM halt h
JOIN road_conditions r USING (segment_id)
JOIN kommun_yta k ON st_intersects(k.geom, r.geom)
ON CONFLICT (kommun, dag, fonster) DO UPDATE SET halka = kommun_halkdag.halka OR EXCLUDED.halka;
