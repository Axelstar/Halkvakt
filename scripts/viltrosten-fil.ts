// The wildlife voice's stretch file (kort #689; docs/TROSKLAR-VILT.md §2, DECISIONS #1190). Reads the links and hotspots that
// scripts/vilt-strackfil.ts wrote and writes the file the phone reads. The rule is publish/viltrosten-fil.ts.
// Nothing is fetched, nothing is sent and nothing is published.
//
//   node --experimental-strip-types scripts/viltrosten-fil.ts <vilt-strackor_<period>.json> <ut.json>
import { createHash } from "node:crypto";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import type { Strackfil } from "../publish/vilt-strackor.ts";
import { byggRost } from "../publish/viltrosten-fil.ts";

const [in_, ut] = process.argv.slice(2);
if (!in_ || !ut) { console.error("Kör: viltrosten-fil.ts <vilt-strackor_<period>.json> <ut.json>"); process.exit(2); }

const d = JSON.parse(readFileSync(in_, "utf8")) as Strackfil;
const { fil, utfall } = byggRost(d.lankar, d.hotspots, d.period);
const text = JSON.stringify(fil);
writeFileSync(ut + ".tmp", text, "utf8");
renameSync(ut + ".tmp", ut);

const n = (x: number) => Math.round(x).toLocaleString("sv-SE");
console.log(`period: ${fil.period[0]}–${fil.period[1]}`);
console.log(`utmärkta länkar med vägnummer: ${n(utfall.lankar)}; hopslagna: ${n(utfall.hopslagna)}, varav under 2 km och utelämnade: ${n(utfall.korta)}`);
console.log(`sträckor: ${n(utfall.strackor)} på ${n(utfall.vagar)} vägar, ${n(utfall.km)} km längs vägen med mellanrum`);
console.log(`största skillnaden mellan linjens längd och vägens: ${n(utfall.storstaFelM)} m`);
console.log(`vägar intill, som aldrig sägs: ${n(fil.tysta.length)} linjer, ${n(utfall.tystaKm)} km, ${n(fil.tysta.reduce((s, x) => s + x.length / 2, 0))} punkter`);
console.log(`punkter i sträckorna: ${n(fil.strackor.reduce((s, x) => s + x.linje.length / 2, 0))}; ${n(Buffer.byteLength(text) / 1000)} kB, packad ${n(gzipSync(text).length / 1000)} kB`);
console.log(`sha256: ${createHash("sha256").update(text).digest("hex")}`);
