// EFTERHALKANS UNDERLAG INFÖR JANUARIDOMEN (Bengt 14/12 2026: "räkna hur många nätter och halktillfällen vi har").
// Räknar bara det KB-C kräver (TROSKLAR-KOMBINATIONEN §4): nätter med regn följt av frost (KB-C1) och halktillfällen inom
// räckvidd (KB-C2), med räckvidden i DECISIONS #1122: 5 km från stationen, regn inom 2 h + 90 min före tillfället.
// LÄSER ALDRIG UTFALLET: regelns fyrningar (trend_kandidater, uppspelning_efterhalka) rörs inte, och ingen rad jämför ett
// tillfälle med en fyrning. Helt läsande mot grindarnas tillfälliga databas. Bara summor skrivs ut.
// Run: DATABASE_URL=... node --experimental-strip-types scripts/matningar/efterhalkans-underlag-2026-12-14.ts [från=2026-10-05]
import { RADVAKT_SQL, brottSql, givarfelSql, KARANTAN_BROTT } from "../../publish/snapshot-core.ts";

const FACIT_KM = 5, N_MIN = 120, UTFALL_MIN = 90, RACKVIDD_MIN = N_MIN + UTFALL_MIN;
const FRAN = process.argv.slice(2).find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a)) ?? "2026-10-05";
const BETA = "2026-10-12";   // natten efter att S3 lades in i bygget (DECISIONS #526, 11/10)
// Halkorden är sql/028:s, efterhalkans egna; modd (DECISIONS #915) redovisas bredvid.
const halk = (kol: string, modd = false) => `EXISTS (SELECT 1 FROM unnest(${kol}) i WHERE
  i ~* '(^|[^a-zåäö])(is|halka|halkrisk|halkig|halt|mycket besvärligt${modd ? "|modd" : ""})' OR i ~* '(snö|frost)')`;
const natt = (t: string) => `((${t} AT TIME ZONE 'Europe/Stockholm') - interval '12 hours')::date`;

const url = process.env.DATABASE_URL;
if (!url) { console.error("DATABASE_URL saknas"); process.exit(1); }
const pg = (await import("pg")).default;
const db = new pg.Client({ connectionString: url });
await db.connect();
const q = async (sql: string, p: unknown[] = []) => (await db.query(sql, p)).rows as any[];
await q("SET TimeZone = 'UTC'");
await q("SET statement_timeout = '900s'");

const [a] = await q(`SELECT min(sample_time)::text AS fran, max(sample_time)::text AS till, count(DISTINCT sample_time::date) FILTER (WHERE sample_time >= $1) AS dygn,
  count(DISTINCT station_id) AS st FROM weather_observations`, [FRAN]);
const [h] = await q(`SELECT min(modified_time)::text AS fran, count(*) FILTER (WHERE modified_time >= $1) AS n,
  count(*) FILTER (WHERE modified_time >= $1 AND NOT EXISTS (SELECT 1 FROM road_conditions c WHERE c.segment_id = h.segment_id AND c.geom IS NOT NULL)) AS utan_geom
  FROM road_condition_history h`, [FRAN]);
console.log(`EFTERHALKANS UNDERLAG från ${FRAN} (räkningar, inget utfall läst)`);
console.log(`väderarkivet ${a.fran} – ${a.till}: ${a.dygn} dygn i fönstret, ${a.st} stationer`);
console.log(`väglagshistoriken från ${h.fran}: ${h.n} rader i fönstret, ${h.utan_geom} utan sträckans läge (räknas inte)\n`);

// Regnet och de trasiga givarnas brott en gång var, så att frågorna nedan slår i små tabeller.
await q(`CREATE TEMP TABLE regn AS SELECT station_id, sample_time AS t, surface_temp_c AS y FROM weather_observations
  WHERE sample_time >= $1::timestamptz - interval '1 day' AND rain_sum_mm > 0`, [FRAN]);
await q("CREATE INDEX ON regn (station_id, t)");
await q(`CREATE TEMP TABLE brott AS SELECT station_id, sample_time, air_temp_c, surface_temp_c FROM weather_observations
  WHERE air_temp_c IS NOT NULL AND surface_temp_c < air_temp_c - 12`);
await q("CREATE INDEX ON brott (station_id, sample_time)");
await q("ANALYZE regn"); await q("ANALYZE brott");

// KB-C1: regn på en yta över +1 °C, och samma station på eller under +1 °C (T-A:s frost) inom räckviddens tid.
await q(`CREATE TEMP TABLE frostnatt AS
  SELECT w.station_id, ${natt("w.sample_time")} AS natt, min(w.surface_temp_c) AS y
  FROM weather_observations w
  WHERE w.sample_time >= $1 AND w.surface_temp_c <= 1
    AND EXISTS (SELECT 1 FROM regn r WHERE r.station_id = w.station_id AND r.y > 1 AND r.t < w.sample_time
                AND r.t >= w.sample_time - ${RACKVIDD_MIN} * interval '1 minute')
    AND w.air_temp_c IS NOT NULL AND w.surface_temp_c >= w.air_temp_c - 12 AND ${RADVAKT_SQL}
    AND ${brottSql("w", "brott")} < ${KARANTAN_BROTT} AND NOT ${givarfelSql("w")}
  GROUP BY 1, 2`, [FRAN]);

// KB-C2: omklassningar till halka inom 5 km från en station, och om stationen mätte regn inom räckviddens tid före.
await q(`CREATE TEMP TABLE tillf AS
  WITH hist AS (
    SELECT segment_id, modified_time AS t, ${halk("condition_info")} AS halt, ${halk("condition_info", true)} AS halt_modd
    FROM road_condition_history WHERE NOT deleted),
  f AS (SELECT *, lag(halt) OVER (PARTITION BY segment_id ORDER BY t) AS fore FROM hist),
  par AS MATERIALIZED (
    SELECT c.segment_id, wl.station_id, c.county_nos[1] AS lan FROM road_conditions c
    JOIN weather_latest wl ON wl.geom IS NOT NULL AND ST_DWithin(c.geom::geography, wl.geom::geography, ${FACIT_KM} * 1000)
    WHERE c.geom IS NOT NULL)
  SELECT f.segment_id, f.t, p.station_id, p.lan, ${natt("f.t")} AS natt, floor(extract(epoch FROM f.t) / 1800)::bigint AS hink,
    f.halt, NOT coalesce(f.fore, false) AS ny,
    EXISTS (SELECT 1 FROM regn r WHERE r.station_id = p.station_id AND r.t <= f.t AND r.t > f.t - ${RACKVIDD_MIN} * interval '1 minute') AS inom,
    EXISTS (SELECT 1 FROM regn r WHERE r.station_id = p.station_id AND r.t <= f.t AND r.t > f.t - ${N_MIN} * interval '1 minute') AS inom_n
  FROM f JOIN par p USING (segment_id)
  WHERE f.halt_modd AND f.t >= $1`, [FRAN]);

const rad = (namn: string, r: any) => console.log(`  ${namn.padEnd(58)} ${String(r.omk).padStart(7)} ${String(r.halvt).padStart(8)} ${String(r.stn).padStart(8)} ` +
  `${String(r.natter).padStart(7)} ${String(r.st).padStart(9)} ${String(r.lan).padStart(4)} ${String(r.storst ?? "–").padStart(8)}`);
const tillf = async (villkor: string) => (await q(`WITH v AS (SELECT * FROM tillf WHERE ${villkor}),
  s AS (SELECT station_id, count(DISTINCT hink) AS n FROM v GROUP BY 1)
  SELECT count(DISTINCT (segment_id, t)) AS omk, count(DISTINCT (station_id, hink)) AS halvt, count(DISTINCT (station_id, natt)) AS stn,
    count(DISTINCT natt) AS natter, count(DISTINCT station_id) AS st, count(DISTINCT lan) AS lan,
    (SELECT round(100.0 * max(n) / nullif(sum(n), 0), 1) || ' %' FROM s) AS storst FROM v`))[0];
const natter = async (villkor: string) => (await q(`SELECT count(DISTINCT natt) AS natter, count(*) AS stn, count(DISTINCT station_id) AS st FROM frostnatt WHERE ${villkor}`))[0];

for (const [namn, fran] of [["HELA FÖNSTRET", FRAN], ["FRÅN BETANS FÖRSTA NATT", BETA]] as const) {
  const p = `natt >= '${fran}'`;
  const [m] = await q(`SELECT ('${fran}'::date + ((${natt("now()")} - '${fran}'::date) / 2))::text AS d`);
  console.log(`${namn} (nätter från ${fran}; halvorna delas ${m.d})`);
  console.log("  KB-C1 · regn på yta över +1 °C, frost inom 3 h 30 min      nätter  stationsnätter  stationer");
  for (const [n, v] of [["frost = på eller under +1 °C (T-A:s mått)", "true"], ["frost = på eller under 0 °C", "y <= 0"],
    ["  första halvan", `natt < '${m.d}'`], ["  andra halvan", `natt >= '${m.d}'`]]) {
    const r = await natter(`${p} AND ${v}`);
    console.log(`  ${n.padEnd(58)} ${String(r.natter).padStart(6)} ${String(r.stn).padStart(15)} ${String(r.st).padStart(10)}`);
  }
  console.log("  KB-C2 · halktillfällen                                     omklass. halvtim. stnätter  nätter stationer  län  störst");
  for (const [n, v] of [["alla inom 5 km från en station", "halt"], ["INOM RÄCKVIDD (regn inom 3 h 30 min)", "halt AND inom"],
    ["  varav nyss ohalkad sträcka", "halt AND inom AND ny"], ["  första halvan", `halt AND inom AND natt < '${m.d}'`],
    ["  andra halvan", `halt AND inom AND natt >= '${m.d}'`], ["  känslighet: regn inom 2 h", "halt AND inom_n"],
    ["  känslighet: med ordet modd", "inom"]]) rad(n, await tillf(`${p} AND ${v}`));
  console.log("");
}

console.log("VECKA FÖR VECKA (nätter från måndag)   KB-C1 nätter  stationsnätter   tillfällen inom räckvidd: halvtimmar  stationsnätter");
for (const r of await q(`WITH v AS (SELECT generate_series(date_trunc('week', $1::date), now(), '7 days')::date AS v)
  SELECT v.v::text AS v, (SELECT count(DISTINCT natt) FROM frostnatt f WHERE f.natt >= v.v AND f.natt < v.v + 7) AS n,
    (SELECT count(*) FROM frostnatt f WHERE f.natt >= v.v AND f.natt < v.v + 7) AS s,
    (SELECT count(DISTINCT (station_id, hink)) FROM tillf t WHERE halt AND inom AND t.natt >= v.v AND t.natt < v.v + 7) AS h,
    (SELECT count(DISTINCT (station_id, natt)) FROM tillf t WHERE halt AND inom AND t.natt >= v.v AND t.natt < v.v + 7) AS tn
  FROM v ORDER BY 1`, [FRAN]))
  console.log(`  ${r.v} ${String(r.n).padStart(31)} ${String(r.s).padStart(15)} ${String(r.h).padStart(38)} ${String(r.tn).padStart(15)}`);

const [o] = await q(`SELECT count(*) AS alla, count(*) FILTER (WHERE inom) AS inom FROM (
  SELECT sa.ctid, bool_or(EXISTS (SELECT 1 FROM regn r WHERE r.station_id = wl.station_id AND r.t <= sa.start_time AND r.t > sa.start_time - ${RACKVIDD_MIN} * interval '1 minute')) AS inom
  FROM situation_archive sa JOIN weather_latest wl ON wl.geom IS NOT NULL AND ST_DWithin(sa.geom::geography, wl.geom::geography, ${FACIT_KM} * 1000)
  WHERE sa.message_type_value = 'Accident' AND sa.geom IS NOT NULL AND sa.start_time >= $1 GROUP BY sa.ctid) x`, [FRAN]);
console.log(`\nolyckor inom 5 km från en station: ${o.alla}, varav med regn inom 3 h 30 min före: ${o.inom} (räknas separat, aldrig i grundtalet)`);
await db.end();
