// SUPABASES EGNA JOBB (halkvakt-* i pg_cron) — mätvaktens körningar (6a), andra halvan. Ren logik utan Deno eller databas, prövad i
// test/vakthund-cronjobb.test.ts.
//
// Mätvakten läste pulsklockans jobb (puls-%, som startar flöden i Actions) och livemotorns status (9d), men inte jobben som gör
// arbetet i databasen själv: olycksfacits fångst, kandidatens domlogg, ärendena ut till en människa, gallringen och exporten. Stod ett
// sådant jobb stilla syntes det ingenstans. För FÅNGSTJOBBEN är det som passerat horisonten borta för gott: kandidatens tal gallras
// efter FANGST_HORISONT_H timmar, och olycksfacits driftprövning och småvägslager tar bara olyckor fångade inom lika många.
//
// Läget läses ur cron.job_run_details: den senaste körningens status och den senaste starttiden, aldrig kommandot (cron.job.command
// och körningens command bär nyckeln). För ett jobb som anropar en funktion betyder "succeeded" bara att pg_net lade anropet i kö;
// svaret med felet ligger i public.anrop (sql/051).
import { GALLRING_DYGN } from "./frosttryck.ts";

/** Kadens i timmar ur ett 5-fälts cron-uttryck. null = går inte att tolka, och DET är ett larm
 *  i sig — en vakt som inte förstår schemat kan inte se när schemat missas. */
export function kadensTimmar(cron: string): number | null {
  const f = cron.trim().split(/\s+/);
  if (f.length !== 5) return null;
  const [, tim, dom, , dow] = f;
  const varje = tim.match(/^\*\/(\d+)$/);
  if (varje) return Number(varje[1]);   // "23 */2 * * *" ⇒ varannan timme
  if (tim === "*") return 1;
  if (!/^\d+$/.test(tim)) return null;  // listor och intervall finns inte i repot i dag
  if (dow !== "*") return 24 * 7;       // veckovis
  if (dom !== "*") return 24 * 28;
  return 24;                            // dagligen
}

/** Fångstjobbens horisont i timmar: kandidatens tal gallras efter så många (kandidat_live sql/052, ny_kandidat_live sql/068), och
 *  olycksfacits driftprövning och småvägslager tar bara olyckor fångade inom lika många (sql/108, sql/110, sql/150). Kontraktsgrinden
 *  vaktar kopiorna. */
export const FANGST_HORISONT_H = 6;

/** Jobben vars fall är borta för gott när de stått stilla längre än horisonten. halkvakt-olycksfacit tar olyckor upp till tolv timmar
 *  gamla, men kandidatens tal vid olyckan finns bara inom horisonten (sql/084). Ett fångstjobb som inte finns bland de aktiva larmar:
 *  avaktiverat eller borttaget står det stilla utan att någon körning blir sen. */
export const FANGSTJOBB = ["halkvakt-olycksfacit", "halkvakt-olycksfacit-drift", "halkvakt-olycksfacit-smavag",
  "halkvakt-olycksfacit-smavag-grund", "halkvakt-kandidat-logg"];

/** Körloggen gallras av samma nattjobb och med samma dygn som väderarkivet (gallra_arkiv, sql/031, sql/072). Ett jobb som körs mer
 *  sällan än så saknas i loggen mellan körningarna, och för det syns bara en misslyckad körning. */
const LOGG_H = GALLRING_DYGN * 24;

/** En rad ur vakthundens fråga: jobbets namn och schema, den senaste körningens status och den senaste starttiden (null = ingen
 *  körning i körloggen). */
export type CronJobb = { jobname: string; schedule: string; status: string | null; start_time: Date | string | null };

/** Gränsen i timmar för jobbets senaste start, eller null när schemat inte går att tolka: kadensen plus mätvaktens frist, som för
 *  pulsjobben, men för ett fångstjobb högst halva horisonten. Vakthunden går en gång i timmen, så larmet kommer då senast en timme
 *  efter gränsen, före horisonten. */
export function gransTimmar(j: { jobname: string; schedule: string }, fristH: number): number | null {
  const k = kadensTimmar(j.schedule);
  if (k === null) return null;
  return FANGSTJOBB.includes(j.jobname) ? Math.min(k + fristH, FANGST_HORISONT_H / 2) : k + fristH;
}

/** Mätvaktens rader om jobben, i samma form som flödenas, och vakthundens rad. */
export function cronLage(jobb: CronJobb[], nu: number, fristH: number): { sena: string[]; rad: string } {
  const sena: string[] = [];
  const sallan: string[] = [];
  for (const n of FANGSTJOBB)
    if (!jobb.some((j) => j.jobname === n))
      sena.push(`**${n}** (pg_cron): fångstjobbet finns inte bland de aktiva jobben — det står stilla, och dess fall gallras efter ${FANGST_HORISONT_H} h`);
  for (const j of jobb) {
    const namn = `**${j.jobname}** (pg_cron)`;
    const grans = gransTimmar(j, fristH);
    if (grans === null) { sena.push(`${namn}: cron-uttrycket går inte att tolka — kadensen okänd, vakten blind`); continue; }
    if (grans > LOGG_H) sallan.push(j.jobname);
    const start = j.start_time === null ? null : new Date(j.start_time);
    if (j.status === "failed") {
      sena.push(`${namn}: senaste körningen failed${start ? ` (senaste start ${start.toISOString().slice(0, 16)})` : ""}`);
      continue;
    }
    if (start === null) {
      if (grans <= LOGG_H) sena.push(`${namn}: ingen körning i körloggen (sparas ${GALLRING_DYGN} dygn)`);
      continue;
    }
    const alderH = (nu - start.getTime()) / 3600000;
    if (alderH <= grans) continue;
    const fangst = FANGSTJOBB.includes(j.jobname) ? ` — fallen gallras efter ${FANGST_HORISONT_H} h` : "";
    sena.push(j.status === "succeeded"
      ? `${namn}: ${alderH.toFixed(0)} h sedan senaste körning, gräns ${grans} h${fangst}`
      : `${namn}: körningen hänger — startad ${alderH.toFixed(0)} h sedan utan utfall (${j.status ?? "okänd status"}), gräns ${grans} h${fangst}`);
  }
  const rad = `pg_cron: ${jobb.length} aktiva halkvakt-jobb, ${sena.length} med problem (fångstjobbens gräns ${FANGST_HORISONT_H / 2} h)` +
    (sallan.length ? ` · bara en misslyckad körning syns för ${sallan.join(", ")}: körs mer sällan än körloggens ${GALLRING_DYGN} dygn` : "");
  return { sena, rad };
}
