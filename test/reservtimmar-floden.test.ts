// RESERVE HOURS IN THE WORKFLOWS (DECISIONS #1133; halkvakt-kuvos F109). The decisions that choose between the ordinary run, the reserve
// and silence live in a few workflow steps written in bash. They cannot be tried against production before they run there, so the steps
// are run here as they stand in the files, with the commands they call replaced by fakes (node, gh, psql), once per case.
// The second half reads the workflow files: the reserve steps come after everything ordinary, can never fail a job, and never write
// to the ordinary run's files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, writeFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

// On Windows a bare "bash" may be WSL's; the steps run on Linux in Actions, and locally with HV_BASH pointing at Git Bash.
const BASH = process.env.HV_BASH ?? "bash";
const hoppa = process.platform === "win32" && !process.env.HV_BASH;
const flode = (fil: string) => readFileSync(new URL(`../.github/workflows/${fil}`, import.meta.url), "utf8");

/** The run block of a named step, as the runner would get it. */
function steget(fil: string, namn: string): string {
  const rader = flode(fil).split("\n");
  const i = rader.indexOf(`      - name: ${namn}`);
  assert.ok(i >= 0, `steget "${namn}" finns i ${fil}`);
  const nasta = rader.findIndex((r, n) => n > i && r.startsWith("      - "));
  const j = rader.findIndex((r, n) => n > i && r === "        run: |");
  assert.ok(j > i && (nasta < 0 || j < nasta), `steget "${namn}" har ett run-block`);
  const ut: string[] = [];
  for (let n = j + 1; n < rader.length && (rader[n].startsWith("          ") || rader[n] === ""); n++) ut.push(rader[n].slice(10));
  return ut.join("\n");
}

const NODE = `#!/usr/bin/env bash
echo "node $*" >> "$FEJK/anrop.log"
case "$*" in
  *"ny-kandidat-db.ts ph-timme"*)
    ut="\${@: -1}"
    printf 'punkt,ph\\n1001,-1\\nv00001,-2\\nB00001,-3\\n' > "$ut"
    printf 'k\\t%s\\t%s\\t%s\\t2\\nstad\\t%s\\t%s\\t%s\\t1\\n' "$FEJK_K" "$FEJK_KK" "$FEJK_KA" "$FEJK_K" "$FEJK_KK" "$FEJK_KA" > "$ut.kalla"
    echo "ny_kandidat_ph vid timmen: 3 punkter"
    [ "$FEJK_K" = saknas ] && exit 3
    exit 0 ;;
  *"kandidat-reserv.ts"*)
    cat > /dev/null
    case "$*" in *--vanta*) ;; *) echo "utan --vanta" >> "$FEJK/anrop.log" ;; esac
    [ -n "$FEJK_BESLUT" ] || exit 1
    printf '%s\\tskälet\\n' "$FEJK_BESLUT" ;;
  *"reservtimme.ts bokfor"*) [ "$FEJK_MARKE" = fel ] && exit 1; echo "reservtimme: antecknad" ;;
  *"reservtimme.ts las k"*) [ -n "$FEJK_MARKE_K" ] || exit 3; echo "$FEJK_MARKE_K" ;;
  *"ny-kandidat-db.ts logga"*) echo "loggad" ;;
  *"kandidat-db.ts ankare"*) echo "ankarna lästa" ;;
  *kuvos_hamta*)
    namn="\${@: -2:1}"; ut="\${@: -1}"
    echo "hamta $namn" >> "$FEJK/anrop.log"
    case " $FEJK_FILER " in *" $namn "*) echo x > "$ut"; exit 0 ;; esac
    exit 3 ;;
  *"ny-kandidat-db.ts reserv-finns"*) [ "$FEJK_FINNS" = fel ] && exit 1; echo "$FEJK_FINNS" ;;
  *metnordic-live.ts*) echo "\${FEJK_STAMP:-20310201T06Z}" ;;
  *"stadskedjan.ts lagen"*) printf 'sid,lat,lon\\nB00001,59,18\\n' > "\${@: -1}"; echo "lägena skrivna" ;;
  *"ny-kandidat-db.ts skriv-live"*) echo "skriven" ;;
  *) echo "okänt anrop" >> "$FEJK/anrop.log"; exit 9 ;;
esac
`;
const GH = `#!/usr/bin/env bash
echo "gh $*" >> "$FEJK/anrop.log"
case "$1 $2" in
  "run list")
    case "$*" in
      *length*)                                    # the wait for MET asks how many runs of a workflow are not completed
        n=$(cat "$FEJK/gh-$4" 2>/dev/null || echo 0); echo $((n + 1)) > "$FEJK/gh-$4"
        if [ "$4" = "$FEJK_KOR_WF" ] && [ "$n" -lt "$FEJK_KOR" ]; then echo 1; else echo 0; fi ;;
      *) echo "[]" ;;
    esac ;;
  "release download") mkdir -p mn; printf 'station_id,lat,lon\\n1001,60,15\\n' > mn/metnordic_punkter.csv ;;
esac
exit 0
`;
const SLEEP = `#!/usr/bin/env bash
echo "sleep $*" >> "$FEJK/anrop.log"
`;
const PYTHON = `#!/usr/bin/env bash
echo "python3 $*" >> "$FEJK/anrop.log"
printf 'tid_utc,punkt,ph\\n2031,1001,-1\\n2031,B00001,-3\\n' > live-stad.csv
`;
const PSQL = `#!/usr/bin/env bash
echo "https://prov.supabase.co/functions/v1/arkivdump 0123456789abcdef0123456789abcdef0123"
`;

type Utfall = { kod: number; env: Record<string, string>; ut: Record<string, string>; anrop: string[]; text: string };

/** Runs the step in an empty folder with the fakes first in PATH. `uttryck` replaces the workflow expressions the block holds. */
function kor(skript: string, fejk: Record<string, string>, uttryck: Record<string, string> = {}): Utfall {
  const rot = mkdtempSync(join(tmpdir(), "reservfloden-"));
  try {
    mkdirSync(join(rot, "bin"));
    for (const [namn, text] of [["node", NODE], ["gh", GH], ["psql", PSQL], ["sleep", SLEEP], ["python3", PYTHON]]) writeFileSync(join(rot, "bin", namn), text, { mode: 0o755 });
    let s = skript;
    for (const [k, v] of Object.entries(uttryck)) s = s.split(`\${{ ${k} }}`).join(v);
    assert.ok(!s.includes("${{"), "varje uttryck i steget har ett värde i provet");
    writeFileSync(join(rot, "steg.sh"), `export PATH="$(cd "$(dirname "$0")/bin" && pwd):$PATH"\nexport FEJK="$(cd "$(dirname "$0")" && pwd)"\n${s}\n`);
    for (const f of ["env", "summary", "output", "anrop.log"]) writeFileSync(join(rot, f), "");
    const r = spawnSync(BASH, ["--noprofile", "--norc", "-eo", "pipefail", "steg.sh"], { cwd: rot, encoding: "utf8",
      env: { ...process.env, GITHUB_ENV: "env", GITHUB_STEP_SUMMARY: "summary", GITHUB_OUTPUT: "output", DATABASE_URL: "prov", HINK: "hink",
        FEJK_K: "ordinarie", FEJK_KK: "2031-02-01T06:00:00Z", FEJK_KA: "2031-02-01T06:00:00Z", FEJK_BESLUT: "", FEJK_MARKE: "", FEJK_MARKE_K: "", FEJK_FILER: "",
        FEJK_FINNS: "nej", FEJK_STAMP: "", FEJK_KOR_WF: "", FEJK_KOR: "0", ...fejk } });
    const par = (f: string) => Object.fromEntries(readFileSync(join(rot, f), "utf8").trim().split("\n").filter(Boolean).map((x) => x.split("=") as [string, string]));
    return { kod: r.status ?? -1, env: par("env"), ut: par("output"), anrop: readFileSync(join(rot, "anrop.log"), "utf8").trim().split("\n"), text: `${r.stdout}${r.stderr}${readFileSync(join(rot, "summary"), "utf8")}` };
  } finally { rmSync(rot, { recursive: true, force: true }); }
}

const R1 = "2031-02-01T00:00:00Z", R2 = "2031-01-31T18:00:00Z";
const reserv = { FEJK_K: "reserv", FEJK_KK: R1, FEJK_KA: R1 };
const har = (u: Utfall, del: string) => u.anrop.some((a) => a.includes(del));
const fore = (u: Utfall, a: string, b: string) => u.anrop.findIndex((x) => x.includes(a)) >= 0 && u.anrop.findIndex((x) => x.includes(a)) < u.anrop.findIndex((x) => x.includes(b));

test("#1133 modellens timjobb: den ordinarie körningen går som förut, reserven talar när del A har fallit, och en sen del A väntas in", { skip: hoppa }, () => {
  const steg = steget("ny-kandidat-timme.yml", "Timmen, PH och ankarna");
  const k = (fejk: Record<string, string>, tid = "") => kor(steg, fejk, { "inputs.tid": tid });

  const ord = k({});
  assert.equal(ord.kod, 0, ord.text);
  assert.ok(!ord.env.HOPPAD && !ord.env.RESERVTIMME && !ord.env.TRASIG && har(ord, "kandidat-db.ts ankare"), "den ordinarie körningen: timmen räknas, inget märke");
  assert.ok(!har(ord, "kandidat-reserv.ts") && !har(ord, "reservtimme.ts") && !har(ord, "workflow run"), "den ordinarie körningen frågar inte efter del A och rör inte märket");

  const saknas = k({ FEJK_K: "saknas", FEJK_BESLUT: "starta" });
  assert.ok(saknas.kod === 0 && saknas.env.HOPPAD === "1" && har(saknas, "ny-kandidat-db.ts logga") && har(saknas, "workflow run ny-kandidat-fysik.yml") && !har(saknas, "ankare"),
    `ingen PH och ingen reserv: timmen loggas som tyst och del A startas igen, som förut: ${saknas.text}`);
  assert.equal(k({ FEJK_K: "saknas", FEJK_BESLUT: "trasig" }).kod, 1, "ingen PH fast del A lyckades: rött, som förut");
  const pagar = k({ FEJK_K: "saknas", FEJK_BESLUT: "vanta" });
  assert.ok(pagar.kod === 0 && pagar.env.HOPPAD === "1" && !har(pagar, "workflow run"), "ingen PH medan del A pågår: timmen hoppas, som förut");

  const fallen = k({ ...reserv, FEJK_BESLUT: "starta" });
  assert.equal(fallen.kod, 0, fallen.text);
  assert.ok(fallen.env.RESERVTIMME === "1" && !fallen.env.HOPPAD && !fallen.env.TRASIG && har(fallen, "workflow run ny-kandidat-fysik.yml") && har(fallen, "kandidat-db.ts ankare"),
    "del A har fallit: timmen räknas på reserven och del A startas igen");
  assert.ok(fore(fallen, "reservtimme.ts bokfor k", "kandidat-db.ts ankare") && !har(fallen, "ny-kandidat-db.ts logga") && !har(fallen, "utan --vanta"),
    "märket skrivs före värdena, och timmen loggas inte som tyst");

  const sen = k({ ...reserv, FEJK_BESLUT: "vanta" });
  assert.ok(sen.kod === 0 && sen.env.HOPPAD === "1" && !sen.env.RESERVTIMME && !har(sen, "reservtimme.ts") && !har(sen, "workflow run") && !har(sen, "ankare") && har(sen, "ny-kandidat-db.ts logga"),
    `del A pågår: timmen väntar på den, reserven talar inte och inget märke skrivs: ${sen.text}`);

  const uppgiven = k({ ...reserv, FEJK_BESLUT: "hoppa" });
  assert.ok(uppgiven.kod === 0 && uppgiven.env.RESERVTIMME === "1" && !har(uppgiven, "workflow run") && har(uppgiven, "ankare"), "del A har gett upp: reserven talar, ingenting startas");

  const trasig = k({ ...reserv, FEJK_BESLUT: "trasig" });
  assert.ok(trasig.kod === 0 && trasig.env.RESERVTIMME === "1" && trasig.env.TRASIG === "1" && har(trasig, "ankare"), "en trasig kedja: timmen räknas på reserven, och jobbet blir rött i sitt sista steg");
  const sist = flode("ny-kandidat-timme.yml").trimEnd().split("\n").slice(-3).join("\n");
  assert.match(sist, /- name: Kedjan är trasig[^\n]*\n\s+if: env\.TRASIG == '1'\n\s+run: exit 1$/, "jobbets sista steg fäller en trasig kedja");

  const omarkt = k({ ...reserv, FEJK_BESLUT: "starta", FEJK_MARKE: "fel" });
  assert.ok(omarkt.kod === 0 && omarkt.env.HOPPAD === "1" && !omarkt.env.RESERVTIMME && !har(omarkt, "ankare") && har(omarkt, "workflow run ny-kandidat-fysik.yml"),
    `märket går inte att skriva: timmen räknas inte på reserven, men del A startas igen: ${omarkt.text}`);

  const forHand = k({ ...reserv, FEJK_BESLUT: "starta" }, "2031-02-01T12:00:00Z");
  assert.ok(forHand.kod === 0 && forHand.env.TID === "2031-02-01T12:00:00Z" && forHand.env.RESERVTIMME === "1" && !har(forHand, "kandidat-reserv.ts") && !har(forHand, "workflow run"),
    "en angiven timme: reserven talar, men del A:s läge läses inte och ingenting startas");
  const stum = k({ ...reserv });
  assert.ok(stum.kod === 0 && stum.env.RESERVTIMME === "1" && !har(stum, "workflow run"), "gh svarar inte: reserven talar, ingenting startas");
});

test("#1133 storstädernas timme: reservens märke skrivs före värdena, utan märke räknas de inte, och fuktskuggan hoppas", { skip: hoppa }, () => {
  const steg = steget("ny-kandidat-timme.yml", "Storstädernas punkter — del B och ny_kandidat_live");
  // What the step above leaves: the hour's PH, its source file and the point file. `stad` is the cities' source in the source file.
  const forbered = (stad: string, ph = "1001,-1\\nv00001,-2\\nB00001,-3\\n") => ["export TID=2031-02-01T12:00:00Z", `printf 'punkt,ph\\n${ph}' > ph.csv`,
    `printf 'k\\treserv\\t${R1}\\t${R1}\\t2\\nstad\\t${stad}\\t${R1}\\t${R1}\\t1\\n' > ph.csv.kalla`, "printf 'sid,lat,lon\\n1001,60,15\\nv00001,60,15\\n' > punkter.csv", ""].join("\n");
  const k = (stad: string, fejk: Record<string, string> = {}, ph?: string) => kor(forbered(stad, ph) + steg, fejk);
  const marken = (u: Utfall) => u.anrop.filter((a) => a.includes("reservtimme.ts bokfor stad")).length;

  const ord = k("ordinarie");
  assert.equal(ord.kod, 0, ord.text);
  assert.ok(ord.env.STADSLOGG === "1" && !ord.env.STAD_RESERV && har(ord, "python3") && har(ord, "ny-kandidat-db.ts skriv-live"), "de ordinarie raderna: storstäderna räknas som förut");
  assert.ok(marken(ord) === 1 && fore(ord, "ny-kandidat-db.ts logga-stad", "reservtimme.ts bokfor stad"), "de ordinarie raderna: ett äldre märke stängs först efter att värdena är skrivna");

  const res = k("reserv");
  assert.equal(res.kod, 0, res.text);
  assert.ok(res.env.STAD_RESERV === "1" && res.env.STADSLOGG === "1" && har(res, "ny-kandidat-db.ts skriv-live"), "reservens rader: storstäderna räknas, och timmen bär STAD_RESERV");
  assert.ok(marken(res) === 1 && fore(res, "reservtimme.ts bokfor stad", "python3") && fore(res, "reservtimme.ts bokfor stad", "ny-kandidat-db.ts skriv-live"),
    "reservens rader: märket skrivs en gång, före räkningen och före värdena");

  const omarkt = k("reserv", { FEJK_MARKE: "fel" });
  assert.ok(omarkt.kod === 0 && !omarkt.env.STAD_RESERV && !omarkt.env.STADSLOGG && !har(omarkt, "python3") && !har(omarkt, "skriv-live") && /räknas inte på reserven/.test(omarkt.text),
    `märket går inte att skriva: storstäderna räknas inte på reserven: ${omarkt.text}`);

  // Without city rows in the hour's PH (the city chain is late, and the cities follow the model: reservtimme.ts valj) nothing is computed.
  const utan = k("saknas", {}, "1001,-1\\nv00001,-2\\n");
  assert.ok(utan.kod === 0 && !utan.env.STADSLOGG && !utan.env.STAD_RESERV && !har(utan, "python3") && marken(utan) === 0 && /ingen PH för/.test(utan.text),
    "inga stadsrader: timmen går utan storstäderna, som förut");

  // The moisture shadow never runs in an hour the cities computed from the reserve.
  const f = flode("ny-kandidat-timme.yml"), i = f.indexOf("      - name: Storstädernas fuktskugga");
  assert.ok(i > 0 && /^[^\n]*\n\s+if: [^\n]*env\.STADSLOGG == '1' && env\.STAD_RESERV != '1'\n/u.test(f.slice(i)), "fuktskuggan hoppas på en reservtimme");
});

test("#1133 småvägsröstens timme: paret kommer ur samma körning, och utan par tiger rösten som förut", { skip: hoppa }, () => {
  const steg = steget("kuvos-smavag-timme.yml", "Timmen och timfilen ur hinken");
  const k = (fejk: Record<string, string>) => kor(steg, { INTID: "2031-02-01T12:00:00Z", STARTAD: "", ...fejk });
  const ORD = "hink/timmar_20310201T06Z.csv.gz", RES = "hink/timmar_reserv_20310201T00Z.csv.gz";

  const ord = k({ FEJK_FILER: ORD });
  assert.ok(ord.kod === 0 && ord.ut.klar === "ja" && !ord.ut.reserv && har(ord, `hamta ${ORD}`) && !har(ord, "timmar_reserv") && !har(ord, "reservtimme.ts"), `det ordinarie paret: ${ord.text}`);
  const utan = k({});
  assert.ok(utan.kod === 1 && /timfilen för timmen saknas i hinken/.test(utan.text), "den ordinarie timfilen saknas: ett fel, som förut");

  const par = k({ ...reserv, FEJK_MARKE_K: R1, FEJK_FILER: `${ORD} ${RES}` });
  assert.ok(par.kod === 0 && par.ut.klar === "ja" && par.ut.reserv === R1 && har(par, `hamta ${RES}`) && !har(par, `hamta ${ORD}`), `reservens par: K:s märke och reservfilen ur samma körning: ${par.text}`);

  const vantar = k({ ...reserv, FEJK_FILER: `${ORD} ${RES}` });
  assert.ok(vantar.kod === 0 && vantar.ut.klar === "nej" && !vantar.ut.reserv && !har(vantar, "timmar_reserv"), "K väntar på del A (inget märke): rösten räknar inte på reserven");
  const annan = k({ ...reserv, FEJK_MARKE_K: R2, FEJK_FILER: `${ORD} ${RES}` });
  assert.ok(annan.kod === 0 && annan.ut.klar === "nej" && !har(annan, "timmar_reserv"), "K:s märke gäller en annan körning än raderna: inget par");
  const blandat = k({ ...reserv, FEJK_KA: R2, FEJK_MARKE_K: R1, FEJK_FILER: `${ORD} ${RES}` });
  assert.ok(blandat.kod === 0 && blandat.ut.klar === "nej" && !har(blandat, "timmar_reserv"), "stationernas rader ur två körningar: inget par");

  const ingenFil = k({ ...reserv, FEJK_MARKE_K: R1, FEJK_FILER: ORD });
  assert.ok(ingenFil.kod === 0 && ingenFil.ut.klar === "nej" && har(ingenFil, `hamta ${RES}`) && har(ingenFil, `hamta ${ORD}`), "reservfilen saknas men den ordinarie finns: timmen hoppas grönt");
  assert.equal(k({ ...reserv, FEJK_MARKE_K: R1 }).kod, 1, "varken reservfilen eller den ordinarie timfilen: ett fel, som förut");

  const ingenPh = k({ FEJK_K: "saknas", FEJK_FILER: ORD });
  assert.ok(ingenPh.kod === 0 && ingenPh.ut.klar === "nej" && /ingen PH för timmen/.test(ingenPh.text), "ingen PH alls: timmen hoppas grönt, som förut");
});

test("#1133 reservens flöde: körningen väljs, en reserv som finns hämtas inte igen, och flödet väntar tills ingen kedja hämtar ur MET", { skip: hoppa }, () => {
  const val = steget("ny-kandidat-reserv.yml", "Körningen, och om dess reservtimmar redan är skrivna");
  const v = (fejk: Record<string, string>) => kor(val, { FLAGGA: "på", GIVEN: "", ...fejk });

  const ny = v({});
  assert.ok(ny.kod === 0 && ny.ut.gors === "ja" && ny.env.STAMP === "20310201T06Z" && har(ny, "ny-kandidat-db.ts reserv-finns 20310201T06Z"), `reserven saknas: den räknas, ur den körning som gäller nu: ${ny.text}`);
  const finns = v({ FEJK_FINNS: "ja" });
  assert.ok(finns.kod === 0 && finns.ut.gors === "nej" && /redan skrivna/u.test(finns.text), "reserven finns: ingenting hämtas en gång till");
  const given = v({ FEJK_FINNS: "ja", GIVEN: "20310131T18Z" });
  assert.ok(given.kod === 0 && given.ut.gors === "ja" && given.env.STAMP === "20310131T18Z" && !har(given, "metnordic-live.ts"), "en angiven körning räknas om också när reserven finns");
  const av = v({ FLAGGA: "av" });
  assert.ok(av.kod === 0 && av.ut.gors === "nej" && !har(av, "reserv-finns"), "flaggan av: ingenting räknas och databasen frågas inte");
  assert.equal(v({ FEJK_FINNS: "fel" }).kod, 1, "frågan till databasen faller: rött, hellre än en hämtning i onödan");
  assert.equal(v({ FEJK_FINNS: "kanske" }).kod, 1, "ett svar som varken är ja eller nej: rött");
  assert.equal(v({ FEJK_STAMP: "skräp" }).kod, 1, "en stämpel som inte är en körning: rött");
  assert.equal(v({ GIVEN: "20310201T05Z" }).kod, 1, "en angiven stämpel som inte är en av MET:s fyra körningar: rött");

  const vanta = steget("ny-kandidat-reserv.yml", "Väntan på MET (ingen av kedjorna hämtar)");
  const KEDJOR = ["kandidat-fysik.yml", "ny-kandidat-fysik.yml", "kuvos-stad.yml", "kuvos-smavag.yml", "kuvos-pilot.yml"];
  const tyst = kor(vanta, {});
  assert.ok(tyst.kod === 0 && KEDJOR.every((wf) => har(tyst, `--workflow ${wf} `)) && !har(tyst, "sleep"), `ingen kedja kör: vidare direkt, efter att var och en har frågats: ${tyst.text}`);
  for (const wf of KEDJOR) {
    const kor2 = kor(vanta, { FEJK_KOR_WF: wf, FEJK_KOR: "2" });
    assert.ok(kor2.kod === 0 && kor2.anrop.filter((a) => a === "sleep 30").length === 2, `${wf} kör i två varv: flödet väntar två gånger och går sedan vidare`);
  }
  const fast = kor(vanta, { FEJK_KOR_WF: "kuvos-stad.yml", FEJK_KOR: "9999" });
  assert.ok(fast.kod === 1 && fast.anrop.filter((a) => a === "sleep 30").length === 60 && /::error::/u.test(fast.text), "en kedja som kör i en halvtimme: rött, ingenting hämtas");
});

test("#1133 flödena: reserven räknas i ett eget flöde med den ordinarie kedjans förberedelser, och rör aldrig det ordinarie", () => {
  // The steps of a workflow, each with the comment lines above it. The file's head, before the first step, is left out.
  const delaSteg = (text: string) => {
    const rader = text.split("\n"), start: number[] = [];
    rader.forEach((r, i) => {
      if (!/^      - (?:name|uses|run): /u.test(r)) return;
      let j = i;
      while (j > 0 && rader[j - 1].startsWith("      # ")) j--;
      start.push(j);
    });
    return start.map((a, k) => { const b = start[k + 1] ?? rader.length; return rader.slice(a, b).join("\n") + (b < rader.length ? "\n" : ""); });
  };
  const fysik = flode("ny-kandidat-fysik.yml"), reserv = flode("ny-kandidat-reserv.yml"), smavag = flode("kuvos-smavag.yml");
  const namn = (s: string) => /- name: ([^\n]+)/u.exec(s)?.[1] ?? "";
  const kropp = (s: string) => s.slice(s.indexOf("        run: |")).trimEnd();

  // The ordinary chains know nothing of the reserve: the model's flow and the frozen candidate's two.
  for (const f of ["ny-kandidat-fysik.yml", "kandidat-fysik.yml", "kandidat-timme.yml"])
    assert.ok(!/[Rr]eservtimm|reservtimme|--reservsteg|--steg|--vanta|ph-timme|ph-reserv/u.test(flode(f)), `${f}: den ordinarie kedjan rörs inte`);

  // The reserve flow prepares as the ordinary chain does, word for word: a change there must be made here too.
  const ord = new Map(delaSteg(fysik).map((s) => [namn(s), s]));
  const egna = new Map(delaSteg(reserv).map((s) => [namn(s), s]));
  for (const n of ["Självtesten, flaggan och kandidatfilen", "Historien och punkterna ur releasen (bara läsning)",
    "Indatan för alla punkter (Axels frysta indata + data/vagdata), som den frystas", "modell_alla.pkl ur hinken, kontrollsumman mot kandidatfilen"]) {
    assert.ok(ord.has(n) && egna.has(n), `steget "${n}" finns i båda flödena`);
    assert.equal(kropp(egna.get(n)!), kropp(ord.get(n)!), `reservens steg "${n}" är den ordinarie kedjans, ord för ord`);
  }
  const uppstart = (t: string) => t.slice(t.indexOf("      - uses: actions/checkout@v4"), t.indexOf("      - name: Självtesten, flaggan och kandidatfilen"));
  assert.equal(uppstart(reserv), uppstart(fysik), "koden, node och python läggs upp som i den ordinarie kedjan");
  assert.match(reserv, /\n      NYKAND_VARIANT: t4 /u, "samma modellvariant som i drift");
  // Stadspunkternas förberedelse: samma kommandon som den ordinarie kedjans steg, i samma ordning.
  const kommandon = (s: string) => [...s.matchAll(/(?:ingest\/(?:metnordic-live|stadskedjan)\.ts|smavagar_pilot\.py) (--dygn|--korning|dygn|indata)[^\n|>]*/gu)].map((m) => m[0].trim());
  assert.deepEqual(kommandon(egna.get("Storstädernas punkter — dygnen, körningens steg 0–29 och indatan")!),
    kommandon(ord.get("Storstädernas punkter — dygnen, körningen och indatan")!), "stadspunkternas dygn, körning och indata hämtas och byggs som i den ordinarie kedjan");

  // What the reserve flow may do: read, compute the later lead times, and write with the guarded statements. Nothing else.
  const delA = reserv.split("\n").map((r, i, alla) => (r.includes("levande.py --del-a") ? `${r}\n${alla[i + 1]}` : "")).filter(Boolean);
  assert.equal(delA.length, 2, "del A för stationerna och vägpunkterna, och för storstäderna");
  for (const d of delA) assert.ok(/--steg 12-29 --ut "?ut-(stad-)?reserv/u.test(d), `del A skriver bara de senare ledtiderna, i en egen mapp: ${d.trim().slice(0, 80)}`);
  assert.ok(/ny-kandidat-db\.ts skriv-ph-reserv "ut-reserv\//u.test(reserv) && /stadskedjan\.ts ph-reserv "ut-stad-reserv1\//u.test(reserv), "raderna skrivs med reservens skrivning");
  assert.ok(!/ny-kandidat-db\.ts (skriv-ph|skriv-live|logga|skriv-punkter|skriv-par|skriv-met-stad|fuktskugga)[ "]/u.test(reserv) && !/stadskedjan\.ts ph "/u.test(reserv)
    && !/stadspunkter-db|smavagspunkter-db/u.test(reserv), "flödet skriver ingenting annat till databasen");
  assert.ok(!/actions\/cache\/save|upload-artifact|release upload|gh workflow run|hinken\.ts ladda/u.test(reserv), "flödet sparar ingen cache, laddar inte upp något och startar inget flöde");
  assert.match(reserv, /\non:\n  workflow_run:\n    workflows: \[kuvos-smavag\]\n    types: \[completed\]\n/u, "flödet startar när småvägskedjan är klar");
  assert.match(reserv, /\nconcurrency: \{ group: ny-kandidat-reserv, cancel-in-progress: false \}\n/u, "flödet står utanför kedjornas kö, där en väntande körning ersätter en annan");
  for (const wf of ["kandidat-fysik.yml", "ny-kandidat-fysik.yml", "kuvos-stad.yml", "kuvos-smavag.yml", "kuvos-pilot.yml"])
    assert.ok(egna.get("Väntan på MET (ingen av kedjorna hämtar)")!.includes(wf), `flödet väntar på ${wf} innan det hämtar ur MET`);
  // Every step after the choice runs only when the reserve is to be built; the model is removed whatever happened.
  const efterVal = delaSteg(reserv).slice(delaSteg(reserv).findIndex((s) => namn(s).startsWith("Körningen, och om")) + 1);
  for (const s of efterVal.slice(0, -2)) assert.match(s, /\n        if: steps\.v\.outputs\.gors == 'ja'\n/u, `steget "${namn(s)}" går bara när reserven ska räknas`);
  assert.match(efterVal.at(-2)!, /- name: Modellen lämnar aldrig jobbet\n        if: always\(\)\n        run: rm -f modell_alla\.pkl/u, "modellen tas bort, alltid");
  assert.match(efterVal.at(-1)!, /if: env\.OFULLSTANDIG == '1'\n        run: \|\n[^\n]+\n          exit 1/u, "en ofullständig reserv blir röd sist");

  // The small-road chain: the reserve is its last step, can never fail the job and never writes to the ordinary run's files.
  const sv = delaSteg(smavag), res = sv.filter((s) => /- name: Reservtimmarna/u.test(s));
  assert.equal(res.length, 1, "småvägskedjans reservsteg");
  assert.match(res[0], /\n        continue-on-error: true\n        timeout-minutes: \d+\n/u, "reservsteget fäller aldrig jobbet och har en egen tidsgräns");
  for (const rad of res[0].split("\n").filter((r) => r.includes("--reservsteg") || r.includes("--korning ")))
    assert.match(rad, /sv-korning-reserv/u, `reserven hämtar till och läser sin egen kopia av körningsfilen: ${rad.trim().slice(0, 80)}`);
  assert.ok((res[0].match(/OFULL=1/gu) ?? []).length === 2 && /\[ -z "\$\{OFULL:-\}" \] \|\| \{ echo "::error::[^\n]+; exit 1; \}\n\s+echo "reservtimmarna: klart"/u.test(res[0])
    && res[0].indexOf("hinken.ts ladda") < res[0].indexOf('[ -z "${OFULL:-}" ]'), "en reserv på bara sex timmar laddas upp, och sedan faller steget så att mätvakten ser det");
  assert.ok(/--steg 12-29 --ut "ut-sv-reserv\$i"/u.test(res[0]) && /timmar --reserv /u.test(res[0]) && /"\$HINK\/timmar_reserv_\$STAMP\.csv\.gz" --finns-ok/u.test(res[0]),
    "reservens del A, timfil och fil i hinken är egna");
  const ordning = ["Timfilen till hinken, kontrollerad", "Stadsmiljöns reserv", "Reservtimmarna", "Modellen lämnar aldrig jobbet"].map((n) => smavag.indexOf(`- name: ${n}`));
  assert.ok(ordning.every((v, i) => v > 0 && (i === 0 || v > ordning[i - 1])), "reserven kommer efter allt det ordinarie, och modellen tas bort sist");
  assert.equal(smavag.split("rm -f modell_alla.pkl").length - 1, 1, "modellen tas bort på ett ställe");
  assert.match(sv.at(-1)!, /- name: Modellen lämnar aldrig jobbet\n        if: always\(\)\n        run: rm -f modell_alla\.pkl\n$/u, "modellen tas bort sist, alltid");
  assert.ok(sv.filter((s) => /levande\.py --del-a/u.test(s) && !/Reservtimmarna/u.test(s)).every((s) => !s.includes("--steg") && !s.includes("-reserv")), "småvägskedjans ordinarie del A är oförändrad");

  // The table's chains are the code's.
  const sql = readFileSync(new URL("../sql/194_reservtimme.sql", import.meta.url), "utf8");
  assert.match(sql, /CHECK \(kedja IN \('k', 'stad', 'smavag'\)\)/u, "tabellens kedjor är kodens (ingest/reservtimme.ts KEDJOR)");
});
