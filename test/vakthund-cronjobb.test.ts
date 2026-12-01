// SUPABASES EGNA JOBB (halkvakt-* i pg_cron): mätvakten prövar varje aktivt jobb mot sitt schema, och fångstjobben mot halva
// horisonten, efter vilken deras fall är gallrade för gott. Logiken i supabase/functions/vakthund/cronjobb.ts, frågan och kopplingen
// i vakthundens index.ts; frågan prövas i en databas när TEST_DATABASE_URL finns (ci), i ett eget schema som tas bort efteråt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { FANGSTJOBB, FANGST_HORISONT_H, cronLage, gransTimmar, kadensTimmar, type CronJobb } from "../supabase/functions/vakthund/cronjobb.ts";

const las = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const FRIST = 3;   // mätvaktens MATVAKT_FRIST_H, läst ur index.ts nedan
const NU = Date.parse("2026-12-01T12:07:00Z");
const h = (timmar: number) => new Date(NU - timmar * 3600_000).toISOString();
const jobb = (jobname: string, schedule: string, status: string | null, start: string | null): CronJobb =>
  ({ jobname, schedule, status, start_time: start });
/** Fångstjobben som de står i sql/, friska. */
const FANGST: CronJobb[] = [
  jobb("halkvakt-olycksfacit", "*/15 * * * *", "succeeded", h(0.1)),
  jobb("halkvakt-olycksfacit-drift", "5-59/15 * * * *", "succeeded", h(0.05)),
  jobb("halkvakt-olycksfacit-smavag", "2-59/15 * * * *", "succeeded", h(0.1)),
  jobb("halkvakt-olycksfacit-smavag-grund", "3-59/15 * * * *", "succeeded", h(0.1)),
  jobb("halkvakt-kandidat-logg", "50 * * * *", "succeeded", h(0.3)),
];

/** Varje halkvakt-jobb som en fil i sql/ schemalägger med namn och schema i klartext. */
function schemalagda(): Map<string, string> {
  const ut = new Map<string, string>();
  for (const f of readdirSync(new URL("../sql/", import.meta.url)).filter((f) => f.endsWith(".sql")).sort())
    for (const m of las(`sql/${f}`).matchAll(/cron\.schedule\(\s*'(halkvakt-[a-z0-9-]+)',\s*'([^']+)'/g)) ut.set(m[1], m[2]);
  return ut;
}

test("kadensTimmar läser pulsjobbens och halkvakt-jobbens scheman", () => {
  assert.equal(kadensTimmar("*/15 * * * *"), 1);
  assert.equal(kadensTimmar("4-59/5 * * * *"), 1);
  assert.equal(kadensTimmar("27,57 * * * *"), 1);
  assert.equal(kadensTimmar("23 */2 * * *"), 2);
  assert.equal(kadensTimmar("33 12 * * *"), 24);
  assert.equal(kadensTimmar("20 7 * * 1"), 24 * 7);
  assert.equal(kadensTimmar("10 4 31 5 *"), 24 * 28);
  assert.equal(kadensTimmar("0 3,15 * * *"), null);
  assert.equal(kadensTimmar("30 seconds"), null);
});

test("gränsen: kadensen plus mätvaktens frist, men ett fångstjobb högst halva horisonten", () => {
  assert.equal(gransTimmar({ jobname: "halkvakt-arkivexport", schedule: "40 * * * *" }, FRIST), 4);
  assert.equal(gransTimmar({ jobname: "halkvakt-gallring", schedule: "15 3 * * *" }, FRIST), 27);
  assert.equal(gransTimmar({ jobname: "halkvakt-olycksfacit", schedule: "*/15 * * * *" }, FRIST), FANGST_HORISONT_H / 2);
  assert.equal(gransTimmar({ jobname: "halkvakt-kandidat-logg", schedule: "50 * * * *" }, FRIST), FANGST_HORISONT_H / 2);
  assert.equal(gransTimmar({ jobname: "halkvakt-x", schedule: "0 3,15 * * *" }, FRIST), null);
});

test("inventeringen: varje halkvakt-jobb i sql/ har ett schema vakten kan läsa, och varje fångstjobb larmar före horisonten", () => {
  const s = schemalagda();
  assert.ok(s.size >= 25, `${s.size} jobb hittade i sql/`);
  for (const [namn, schema] of s) assert.notEqual(gransTimmar({ jobname: namn, schedule: schema }, FRIST), null, `${namn} '${schema}'`);
  for (const namn of FANGSTJOBB) {
    assert.ok(s.has(namn), `fångstjobbet ${namn} schemaläggs i sql/`);
    // Vakthunden går en gång i timmen: larmet kommer senast en timme efter gränsen.
    assert.ok(gransTimmar({ jobname: namn, schedule: s.get(namn)! }, FRIST)! + 1 < FANGST_HORISONT_H, `${namn} larmar före horisonten`);
  }
});

test("friska jobb larmar inte, och raden säger hur många som prövats", () => {
  const l = cronLage([...FANGST, jobb("halkvakt-gallring", "15 3 * * *", "succeeded", h(8.9)),
    jobb("halkvakt-arkivexport", "40 * * * *", "running", h(0.45))], NU, FRIST);
  assert.deepEqual(l.sena, []);
  assert.equal(l.rad, `pg_cron: 7 aktiva halkvakt-jobb, 0 med problem (fångstjobbens gräns ${FANGST_HORISONT_H / 2} h)`);
});

test("ett stillastående fångstjobb larmar efter halva horisonten, ett vanligt timjobb efter kadens plus frist", () => {
  const stilla = FANGST.map((j) => j.jobname === "halkvakt-olycksfacit" ? { ...j, start_time: h(3.6) } : j);
  const l = cronLage([...stilla, jobb("halkvakt-arkivexport", "40 * * * *", "succeeded", h(3.5))], NU, FRIST);
  assert.deepEqual(l.sena, [`**halkvakt-olycksfacit** (pg_cron): 4 h sedan senaste körning, gräns 3 h — fallen gallras efter ${FANGST_HORISONT_H} h`],
    "arkivexporten har en timme kvar till sin gräns");
  const sen = cronLage([...FANGST, jobb("halkvakt-arkivexport", "40 * * * *", "succeeded", h(4.6))], NU, FRIST);
  assert.deepEqual(sen.sena, ["**halkvakt-arkivexport** (pg_cron): 5 h sedan senaste körning, gräns 4 h"]);
});

test("en misslyckad, en hängande och en aldrig körd körning larmar; ett oläsligt schema gör vakten blind och larmar", () => {
  const l = cronLage([...FANGST,
    jobb("halkvakt-olycksfacit-arende", "17 5 * * *", "failed", "2026-12-01T05:17:00Z"),
    jobb("halkvakt-anropsfel", "27,57 * * * *", "running", h(5)),
    jobb("halkvakt-lagesfilen", "33 12 * * *", null, null),
    jobb("halkvakt-x", "0 3,15 * * *", "succeeded", h(1)),
  ], NU, FRIST);
  assert.deepEqual(l.sena, [
    "**halkvakt-olycksfacit-arende** (pg_cron): senaste körningen failed (senaste start 2026-12-01T05:17)",
    "**halkvakt-anropsfel** (pg_cron): körningen hänger — startad 5 h sedan utan utfall (running), gräns 4 h",
    "**halkvakt-lagesfilen** (pg_cron): ingen körning i körloggen (sparas 7 dygn)",
    "**halkvakt-x** (pg_cron): cron-uttrycket går inte att tolka — kadensen okänd, vakten blind",
  ]);
});

test("ett jobb som körs mer sällan än körloggen sparas larmar bara på en misslyckad körning, och raden säger det", () => {
  const ar = jobb("halkvakt-testarnas-svar", "10 4 31 5 *", null, null);
  const l = cronLage([...FANGST, ar], NU, FRIST);
  assert.deepEqual(l.sena, [], "31 maj har inte kommit: ingen körning i loggen är väntat");
  assert.match(l.rad, /bara en misslyckad körning syns för halkvakt-testarnas-svar: körs mer sällan än körloggens 7 dygn$/);
  assert.equal(cronLage([...FANGST, { ...ar, status: "failed", start_time: h(30) }], NU, FRIST).sena.length, 1);
});

test("ett fångstjobb som inte finns bland de aktiva larmar: avaktiverat står det stilla utan en sen körning", () => {
  const l = cronLage(FANGST.filter((j) => j.jobname !== "halkvakt-kandidat-logg"), NU, FRIST);
  assert.deepEqual(l.sena, [`**halkvakt-kandidat-logg** (pg_cron): fångstjobbet finns inte bland de aktiva jobben — det står stilla, och dess fall gallras efter ${FANGST_HORISONT_H} h`]);
});

/** Vakthundens fråga om jobben, ur index.ts. */
function fragan(k: string): string {
  const m = /const jobb = await sql`([\s\S]*?)`;/.exec(k);
  assert.ok(m, "vakthunden frågar efter halkvakt-jobben");
  return m![1];
}

test("vakthunden frågar efter varje aktivt halkvakt-jobb i mätvakten, utan att läsa något command", () => {
  const k = las("supabase/functions/vakthund/index.ts");
  const q = fragan(k);
  assert.match(q, /FROM cron\.job j LEFT JOIN/);
  assert.match(q, /FROM cron\.job_run_details r/);
  assert.match(q, /WHERE j\.jobname LIKE 'halkvakt-%' AND j\.active/);
  assert.match(q, /ORDER BY r\.jobid, r\.runid DESC/, "den senaste körningen efter runid");
  assert.ok(!/command|return_message/.test(q), "frågan läser aldrig ett command eller felmeddelande: de kan bära nyckeln");
  const matvakt = k.slice(k.indexOf("// 6a. GÅR MÄTNINGSKÖRNINGARNA?"), k.indexOf("// 6b. VÄXER KÄLLORNA?"));
  assert.ok(matvakt.includes(q), "frågan står i mätvaktens körningar (6a)");
  assert.match(matvakt, /cronLage\(jobb as unknown as CronJobb\[\], Date\.now\(\), MATVAKT_FRIST_H\)/);
  assert.match(matvakt, /sena\.push\(\.\.\.l\.sena\)/, "larmen går i mätvaktens ärende, som pulsjobbens");
  assert.match(matvakt, /catch \(e\) \{ sena\.push\(/, "en blind läsning larmar också");
  assert.equal(Number(/const MATVAKT_FRIST_H = (\d+);/.exec(k)?.[1]), FRIST);
  assert.ok(!/function kadensTimmar/.test(k), "kadensen läses på ett ställe, i cronjobb.ts");
});

test("vakthundens fråga i en databas: senaste körningen efter runid, senaste starttiden, bara aktiva halkvakt-jobb", { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const { default: pg } = await import("pg");
  const pool = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL, max: 1 });
  const schema = `cronprov_${process.pid}`;
  try {
    await pool.query(`CREATE SCHEMA ${schema}`);
    await pool.query(`CREATE TABLE ${schema}.job (jobid bigint PRIMARY KEY, jobname text, schedule text, command text, active boolean)`);
    await pool.query(`CREATE TABLE ${schema}.job_run_details (runid bigint PRIMARY KEY, jobid bigint, status text, start_time timestamptz,
      command text, return_message text)`);
    await pool.query(`INSERT INTO ${schema}.job VALUES (1, 'halkvakt-olycksfacit', '*/15 * * * *', 'hemligt', true),
      (2, 'halkvakt-gallring', '15 3 * * *', 'hemligt', true), (3, 'halkvakt-av', '0 * * * *', 'hemligt', false),
      (4, 'puls-x', '0 * * * *', 'hemligt', true), (5, 'halkvakt-aldrig', '0 * * * *', 'hemligt', true)`);
    // Jobb 1: den senaste körningen startar just (ingen starttid än); den senaste starttiden är körningen före. Jobb 2: misslyckad.
    await pool.query(`INSERT INTO ${schema}.job_run_details VALUES
      (10, 1, 'succeeded', now() - interval '45 minutes', 'hemligt', ''), (11, 1, 'succeeded', now() - interval '30 minutes', 'hemligt', ''),
      (12, 1, 'starting', NULL, 'hemligt', ''), (13, 2, 'succeeded', now() - interval '33 hours', 'hemligt', ''),
      (14, 2, 'failed', now() - interval '9 hours', 'hemligt', 'fel'), (15, 3, 'succeeded', now(), 'hemligt', ''),
      (16, 4, 'succeeded', now(), 'hemligt', '')`);
    const q = fragan(las("supabase/functions/vakthund/index.ts")).replace(/cron\./g, `${schema}.`);
    const r = (await pool.query(q)).rows as { jobname: string; schedule: string; status: string | null; start_time: Date | null }[];
    assert.deepEqual(r.map((x) => x.jobname), ["halkvakt-aldrig", "halkvakt-gallring", "halkvakt-olycksfacit"], "bara aktiva halkvakt-jobb");
    const [aldrig, gallring, olycksfacit] = r;
    assert.deepEqual([aldrig.status, aldrig.start_time], [null, null]);
    assert.equal(gallring.status, "failed");
    assert.equal(olycksfacit.status, "starting", "den senaste körningen efter runid");
    const min = (Date.now() - new Date(olycksfacit.start_time!).getTime()) / 60000;
    assert.ok(min > 29 && min < 32, `den senaste starttiden, inte NULL: ${min} min`);
    assert.ok(!Object.keys(r[0]).some((c) => /command|return_message/.test(c)));
  } finally {
    await pool.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    await pool.end();
  }
});
