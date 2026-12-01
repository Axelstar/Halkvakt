// MÄTVAKTENS SCHEMA (vakthund 6a, kort #101, #160): which flows mätvakten watches, and on what cadence. A flow's schedule is its own
// cron lines and pulsklockan's jobs for it. A flow with neither that starts when another flow completes (`on: workflow_run`) inherits
// that flow's schedule, since it runs once per run of the flow it follows. Until 1/12 such flows were outside mätvakten: kuvos-stad
// (after ny-kandidat-fysik, every six hours) and kuvos-smavag-timme (after ny-kandidat-timme, every hour) could fail or stop coming
// without anyone being told. One level only: a flow that follows a flow without a schedule of its own stays unwatched (synk-ihop,
// which follows ci and md-vakt on pushes and pull requests).
// Kept apart from index.ts so that the rule can be tested in Node (index.ts imports postgres over https and starts a server).

/** A pulsklockan job as vakthunden reads it from cron.job: its schedule and the workflow file its command dispatches. */
export type Puls = { schedule: unknown; fil: unknown };

const CRON = /^\s*-\s*cron:\s*["']([^"']+)["']/gm;

/** The flows a flow starts after: the names under `on: workflow_run: workflows: [...]`, as in those flows' `name:`. */
export function startarEfter(yaml: string): string[] {
  const block = yaml.match(/^( *)workflow_run:[ \t]*\r?\n((?:\1 +\S.*(?:\n|$))+)/m)?.[2] ?? "";
  const lista = block.match(/^\s*workflows:\s*\[([^\]]*)\]/m)?.[1] ?? "";
  return lista.split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
}

/** Every watched flow with its cron expressions. `efter` names the flows a workflow_run flow inherits them from (empty when the
 *  schedule is the flow's own). A flow without any schedule is left out, as before. */
export function scheman<W extends { name: unknown; path: unknown }>(filer: { w: W; yaml: string }[], puls: Puls[]):
  { w: W; crons: string[]; efter: string[] }[] {
  const egna = filer.map(({ w, yaml }) => ({ w, yaml, crons: [
    ...[...yaml.matchAll(CRON)].map((m) => m[1]),
    ...puls.filter((p) => String(w.path).endsWith(`/${p.fil}`)).map((p) => String(p.schedule)),
  ] }));
  return egna.map(({ w, yaml, crons }) => {
    if (crons.length) return { w, crons, efter: [] };
    const efter = startarEfter(yaml);
    return { w, crons: egna.filter((u) => efter.includes(String(u.w.name))).flatMap((u) => u.crons), efter };
  }).filter((x) => x.crons.length);
}

/** A step with `continue-on-error: true` that fails leaves its run green, and the jobs API reports the step as a success; only the job's
 *  failure-level annotation ("Process completed with exit code 1.") carries it (read on reels 46585272902, 1/12). Mätvakten reads those
 *  annotations in the latest green run of every watched flow that has such a step (Bengt 1/12, DECISIONS #1015 d): the cities' steps in
 *  ny-kandidat-fysik and ny-kandidat-timme stay non-blocking, so that stadsmiljön, P-II and the small roads' hour keep running, but a
 *  step that fell is no longer silent. */
export const harFortsattVidFel = (yaml: string) => /^\s*continue-on-error:\s*true\b/m.test(yaml);

/** The failure-level annotations among a job's annotations. Warnings (a deprecated Node, a step's own ::warning::) do not count. */
export const fallnaSteg = (annoteringar: { annotation_level?: unknown }[]) =>
  annoteringar.filter((a) => a.annotation_level === "failure").length;
