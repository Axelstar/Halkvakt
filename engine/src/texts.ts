// Spoken Swedish copy (PLAN §1 taxonomy). Phrasing rule, hard:
// segment sources may claim "på vägen framför dig"; point sources only "framöver".
import type { HazardKind, PointHazard } from "./types.ts";

/**
 * Which utterance of a serious accident this is (DECISIONS #28, "Olyckslyftet").
 *   "early"    — the first call, made far out while exits still remain. Carries the
 *                routing decision ("Överväg annan väg") because this is the only
 *                moment the driver can still act on it.
 *   "reminder" — the second call at close range, AFTER an early call was spoken.
 *                Short by design: the decision is already made, this is just speed.
 *   "late"     — close range with NO early call (driver joined the road inside the
 *                early horizon). Must still say WHAT it is — otherwise this driver
 *                gets strictly less information than one who came from further away.
 * Mild accidents and every other hazard kind ignore this.
 */
export type AccidentStep = "early" | "reminder" | "late";

/** " på E18" / " på väg 25" / "" — tomt när vägnumret saknas. */
export function roadPhrase(road?: string | null): string {
  const r = (road ?? "").trim();
  if (!r) return "";
  return /^[A-Za-zÅÄÖåäö]/.test(r) ? ` på ${r}` : ` på väg ${r}`;
}

/** S3, efterhalkan som märkt beta (DECISIONS #222, #524, TROSKLAR-KOMBINATIONEN §7). "Halkvakt tror" säger att det är en
 *  gissning ur regn och fall, inte en uppmätt frysning; punktkälla ⇒ "framöver". */
export const EFTERHALKA_TEXT = "Halkvakt tror: frysrisk framöver.";

/** K, kandidatens betavarning (DECISIONS #562, #573: texten godkänd av Bengt 15/10). Modellerad, aldrig uppmätt — därför
 *  "Halkvakt tror" och "framöver", aldrig ett avstånd. */
export const KANDIDAT_TEXT = "Halkvakt tror: halka framöver.";

/** S, småvägsröstens betavarning (DECISIONS #828: texten beställd av Bengt och signerad med Axel 10/11; utan "Betavarning:" sedan
 *  Bengt 25/11, DECISIONS #966). Modellerad på vägar utan
 *  mätning, en punktkälla — därför "framöver" och aldrig ett avstånd. */
export const SMAVAG_TEXT = "Risk för halka på småvägarna framöver.";

/** A1 when the report names no ice, snow, frost, slush or slipperiness: Trafikverket's class 2 is "Besvärligt (risk för)", and
 *  "halka rapporterad" overstated a wet road (Axel 24/11). Which line a stretch gets is halkaRapporterad in engine.ts. Segment
 *  source ⇒ "på vägen framför dig". */
export const HALKRISK_TEXT = "Risk för halka på vägen framför dig.";

/** A1 and S with the road's number when the data has one (Bengt 25/11, DECISIONS #965; kort #660, #661): "Varning: halka rapporterad
 *  på väg 40 framför dig.", "Risk för halka på E4 framför dig.", "Risk för halka på väg 1052 framöver." Without a number
 *  the lines are the ones above. */
export function halkaText(rapporterad: boolean, road?: string | null): string {
  const on = roadPhrase(road);
  if (!on) return rapporterad ? "Varning: halka rapporterad på vägen framför dig." : HALKRISK_TEXT;
  return rapporterad ? `Varning: halka rapporterad${on} framför dig.` : `Risk för halka${on} framför dig.`;
}
export function smavagText(road?: string | null): string {
  const on = roadPhrase(road);
  return on ? `Risk för halka${on} framöver.` : SMAVAG_TEXT;
}

/** V, the wildlife stretches (docs/TROSKLAR-VILT.md §1, DECISIONS #1190; Axel's text). A line source knows its own length, so it
 *  may say it: the whole kilometres left in the driving direction. "Många viltolyckor", never a raised risk: the stretches are
 *  chosen by accidents per kilometre of road, not per car (DECISIONS #1131). */
export function viltstrackaText(road: string, kvarM: number): string {
  return `Många viltolyckor${roadPhrase(road)} de närmaste ${Math.round(kvarM / 1000)} kilometerna.`;
}

export function alertText(
  kind: HazardKind,
  distanceM: number,
  hazard?: PointHazard,
  step?: AccidentStep,
): string {
  switch (kind) {
    case "accident": {
      const km = Math.max(1, Math.round(distanceM / 1000));
      // VAR, inte bara hur långt (Bengt+Axel 2/9). "E18" läses "E arton" av talsyntesen,
      // men ett blott nummer blir "olycka på 25" — därför "väg 25" när numret saknar bokstav.
      const on = roadPhrase(hazard?.meta?.road);
      switch (step) {
        case "early": {
          const clearedAt = hazard?.meta?.endTimeLocal;
          const base =
            `Allvarlig olycka${on} ${km} kilometer framför dig — stor påverkan på trafiken. ` +
            `Överväg annan väg.`;
          return clearedAt ? `${base} Beräknas röjd vid ${clearedAt}.` : base;
        }
        case "reminder":
          return "Sakta ner — olycksplats strax framför dig.";
        case "late":
          return `Allvarlig olycka${on} ${km} kilometer framför dig — stor påverkan. Sakta ner.`;
        default:
          return `Olycka rapporterad${on} ${km} kilometer framför dig.`;
      }
    }
    case "slippery_segment":
      return "Varning: halka rapporterad på vägen framför dig.";
    case "icing_point":
      if (hazard?.meta?.bridge) {
        // Bridge (#38): say WHAT and roughly WHERE — the driver looks for the bridge.
        const m = Math.max(100, Math.round(distanceM / 100) * 100);
        return `Frysrisk framöver — bro om ${m} meter.`;
      }
      return "Isrisk framöver — vägbanan nära noll grader.";
    case "wildlife": {
      // An animal reported right now (DECISIONS #318), by its name when the report has one (Axel, DECISIONS #1190; before that
      // "Viltrisk framöver.", #266). Point source ⇒ "framöver".
      const art = (hazard?.meta?.art ?? "").trim() || "djur";
      return `${art[0].toUpperCase()}${art.slice(1)} vid vägen framöver.`;
    }
    case "camera": {
      const limit = hazard?.meta?.speedLimitKmh;
      return limit != null
        ? `Fartkamera om 500 meter. Gränsen är ${limit}.`
        : "Fartkamera om 500 meter.";
    }
    case "kandidat":
      return KANDIDAT_TEXT;
    case "smavag":
      return SMAVAG_TEXT;
    case "viltstracka":
      return "";   // needs the road and what is left: viltstrackaText, called by the engine
  }
}
