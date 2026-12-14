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
  const { chromium } = await import("playwright");
  const browser = await chromium.launch(process.env.HV_CHROMIUM ? { executablePath: process.env.HV_CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(HAR, "tipsfilm", "film.html")).href);
  await page.evaluate(([f, b]) => window.visa(f, b), [film, BAS]);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => {}))]));
  const tyst = ut + ".tyst.mp4";
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p", tyst], { stdio: ["pipe", "inherit", "inherit"] });
  for (let i = Math.round(START * FPS), n = Math.round(langd(film) * FPS); i < n; i++) {
    await page.evaluate(t => window.seek(t), i / FPS);
    if (!ff.stdin.write(await page.screenshot({ type: "jpeg", quality: 92 }))) await new Promise(r => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  const kod = await new Promise(r => ff.on("close", r));
  await browser.close();
  if (kod !== 0) throw new Error(`ffmpeg föll med ${kod}`);
  // The cover as its own picture, for Facebook (reels.mjs facebook): the frame at the film's omslagTid (filmer.mjs).
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-ss", String(film.omslagTid ?? 0), "-i", tyst, "-frames:v", "1", "-q:v", "2", omslagFil(ut)], { stdio: "inherit" });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", tyst, "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", ut + ".part.mp4"], { stdio: "inherit" });
  renameSync(ut + ".part.mp4", ut);
  return ut;
}

// A carousel post (DECISIONS #1130): the film cut into its parts (film.html `delar`), each one its own slide that the viewer swipes
// to, so that every part can be read at the viewer's own pace. Instagram's API takes carousel slides no taller than 4:5, so each
// 1080 × 1920 part is shrunk into a 1080 × 1350 slide on the film's own background. A part where nothing moves is a picture
// (<ut>-NN.jpg); a part that moves is a film (<ut>-NN.mp4) that holds its last frame HALL seconds so that the text can be read, and
// lasts at least the 3 seconds Instagram asks of a carousel video. Returns [{ typ: "bild" | "film", fil, stilla }], `stilla` being a
// picture of the part's last frame for Facebook and X, which take only pictures in a post with several.
const HALL = 1.5, MINST = 3;
const RUTA = "scale=-2:1350:flags=lanczos,pad=1080:1350:(ow-iw)/2:0:color=0x080B0D,setsar=1";
export const delFil = (ut, i, ext) => `${ut}-${String(i + 1).padStart(2, "0")}.${ext}`;

export async function filmaDelar(nyckel, ut) {
  const film = FILMER[nyckel];
  if (!film) throw new Error(`Ingen film som heter ${nyckel}`);
  const { chromium } = await import("playwright");
  const { createHash } = await import("node:crypto");
  const browser = await chromium.launch(process.env.HV_CHROMIUM ? { executablePath: process.env.HV_CHROMIUM } : {});
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(join(HAR, "tipsfilm", "film.html")).href);
  await page.evaluate(([f, b]) => window.visa(f, b), [film, BAS]);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(i => i.decode().catch(() => {}))]));
  const delar = await page.evaluate(() => window.delar());
  const ut_ = [];
  for (const [i, [fran, till]] of delar.entries()) {
    const bilder = [];
    for (let n = Math.round(fran * FPS); n < Math.round(till * FPS); n++) {
      await page.evaluate(t => window.seek(t), n / FPS);
      bilder.push(await page.screenshot({ type: "jpeg", quality: 92 }));
    }
    const sista = bilder.at(-1), stilla = delFil(ut, i, "jpg");
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-i", "-", "-frames:v", "1", "-vf", RUTA, "-q:v", "2", stilla], { input: sista });
    if (new Set(bilder.map(b => createHash("sha1").update(b).digest("hex"))).size === 1) { ut_.push({ typ: "bild", fil: stilla, stilla }); continue; }
    const fil = delFil(ut, i, "mp4"), hall = Math.max(HALL, MINST - bilder.length / FPS);
    execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-",
      "-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
      "-vf", `${RUTA},tpad=stop_mode=clone:stop_duration=${hall}`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", fil], { input: Buffer.concat(bilder), maxBuffer: 1 << 30 });
    ut_.push({ typ: "film", fil, stilla });
  }
  await browser.close();
  return ut_;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const delar = process.argv.includes("--delar"), [nyckel, ut] = process.argv.slice(2).filter(a => a !== "--delar");
  if (!nyckel || !ut) { console.error(`Använd: node marknadsforing/tipsfilm.mjs [--delar] <${Object.keys(FILMER).join("|")}> <ut.mp4 | ut>`); process.exit(2); }
  console.log(delar ? (await filmaDelar(nyckel, ut)).map(d => `${d.typ} ${d.fil}`).join("\n") : await filma(nyckel, ut));
}
