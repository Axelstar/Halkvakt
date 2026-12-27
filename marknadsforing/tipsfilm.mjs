// Records a tip's film (filmer.mjs, tipsfilm/film.html) frame by frame to an mp4, as reels.mjs does (DECISIONS #1087).
//   node marknadsforing/tipsfilm.mjs <nyckel> <ut.mp4>     e.g. rosten /tmp/rosten.mp4
// The film is recorded from its first frame, which is the cover Instagram and Facebook show in the feed (filmer.mjs `omslag`).
// A silent sound track goes with it: the film has no voice of its own, and a reel without sound is a gamble on the platforms.
import { renameSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn, execFileSync } from "node:child_process";
import { FILMER, langd } from "./filmer.mjs";

const HAR = dirname(fileURLToPath(import.meta.url));
const FPS = 30, START = 0;   // from frame 0: the first frame is the cover (Malin 9/12)
const BAS = pathToFileURL(join(HAR, "..", "docs", "produktbok")).href + "/";

export const omslagFil = ut => ut.replace(/\.mp4$/, "") + "-omslag.jpg";

export async function filma(nyckel, ut) {
  const film = FILMER[nyckel];
  if (!film) throw new Error(`Ingen film som heter ${nyckel}`);
  if (film.fil) {
    // A finished film is encoded as a recorded one is, picture and silent track (48 kHz): Instagram refused i1 and j1 as they lie
    // in the repo (21/12 and 26/12), and took every recorded film (DECISIONS #1192).
    const kalla = join(HAR, "tipsfilm", film.fil), tyst = ut + ".tyst.mp4";
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", kalla, "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
      "-color_primaries", "unknown", "-color_trc", "unknown", "-colorspace", "unknown", "-color_range", "unknown", tyst], { stdio: "inherit" });
    omslag(tyst, film.omslagTid ?? 0, ut);
    tystSpar(tyst, ut);
    return ut;
  }
  const { chromium } = await import("playwright");
  const browser = await chromium.launch(process.env.HV_CHROMIUM ? { executablePath: process.env.HV_CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(HAR, "tipsfilm", "film.html")).href);
  await page.evaluate(([f, b]) => window.visa(f, b), [film, BAS]);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => {}))]));
  await spelaIn(page, langd(film), film.omslagTid ?? 0, ut);
  await browser.close();
  return ut;
}

// The cover as its own picture, for Facebook (reels.mjs facebook): the frame at omslagTid (filmer.mjs).
const omslag = (film, sekund, ut) =>
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(sekund), "-i", film, "-frames:v", "1", "-q:v", "2", omslagFil(ut)], { stdio: "inherit" });

/** Records a page that has seek(t), frame by frame, to `ut`, with the cover beside it. Also the SMHI reel's (DECISIONS #1147). */
export async function spelaIn(page, sekunder, omslagTid, ut) {
  const tyst = ut + ".tyst.mp4";
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", tyst], { stdio: ["pipe", "inherit", "inherit"] });
  for (let i = Math.round(START * FPS), n = Math.round(sekunder * FPS); i < n; i++) {
    await page.evaluate(t => window.seek(t), i / FPS);
    if (!ff.stdin.write(await page.screenshot({ type: "jpeg", quality: 92 }))) await new Promise(r => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  const kod = await new Promise(r => ff.on("close", r));
  if (kod !== 0) throw new Error(`ffmpeg föll med ${kod}`);
  omslag(tyst, omslagTid, ut);
  tystSpar(tyst, ut);
}

// The video as it is, with a silent stereo track at 48 kHz and 128 kbit/s in place of any sound it had.
function tystSpar(film, ut) {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", film, "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
    "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", ut + ".part.mp4"], { stdio: "inherit" });
  renameSync(ut + ".part.mp4", ut);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [nyckel, ut] = process.argv.slice(2);
  if (!nyckel || !ut) { console.error(`Använd: node marknadsforing/tipsfilm.mjs <${Object.keys(FILMER).join("|")}> <ut.mp4>`); process.exit(2); }
  console.log(await filma(nyckel, ut));
}
