// The tips' films (DECISIONS #1087): short animated films of the app's own screens, for the "Om appen" tips. Pure ESM with no
// imports, like bildmall.mjs, so that the admin plays the same film in the browser that posta.mjs records as a reel.
// A film is scenes: a screenshot from docs/produktbok (the app as it is), a caption, and what happens on the screen — a ring
// around what the caption points at (x, y, w, h as fractions of the screenshot), the voice saying a warning, or a notification.
// A `bild` that starts with ./ lies next to the player in tipsfilm/ instead of in docs/produktbok.
// The voice and notification texts are the app's own: engine/src/texts.ts and the title of the municipality notice (sql/161).
// `las` shows the phone's lock screen at that time instead of a screenshot, for a notice that comes while the app is closed.
// `dolj` covers the screenshot from that fraction down (the iPhone keyboard's English hint in ios-1050-sok-are).
// The film ends with SLUT seconds of the mark and where to get the app.
// The first scene is the cover (`omslag`, Malin 9/12): Instagram and Facebook show the film's first frame in the feed, so it is a
// finished picture — a headline over the app's start page, and for some films a list beside it — never a black frame. The feed
// shows the frame at `omslagTid` seconds (0 if not set): for a list that comes in row by row, the moment the whole list is in.

export const SLUT = 2.5;

export const FILMER = {
  rosten: {
    namn: "Rösten och notisen",
    scener: [
      { omslag: true, bild: "ios-1046-startsidan-rutan.png", tid: 2.6, rubrik: "Halkvakt säger till. Du håller blicken på vägen." },
      { bild: "ios-1049-start-med-alltid.png", tid: 3.6, text: "Halkvakt startar av sig själv när du kör.",
        ring: [0.03, 0.245, 0.95, 0.068] },
      { bild: "ios-1046-startsidan-rutan.png", tid: 4.6, text: "Rösten säger till när något väntar på vägen framför dig.",
        rost: "Varning: halka rapporterad på vägen framför dig." },
      { bild: "ios-1046-startsidan-rutan.png", tid: 3.8, text: "En notis visar samma varning, så att du kan hålla blicken på vägen.",
        notis: { titel: "Halkvakt", text: "Varning: halka rapporterad på vägen framför dig." } },
    ],
  },
  varningar: {
    namn: "Du väljer varningarna",
    omslagTid: 3.2,
    scener: [
      // The start page with everything allowed (Malin's own screenshot 10/12, DECISIONS #1099): an accident 5.5 km away on the
      // map, the guard starting by itself, no box. The driver's own position (the white dot) is painted out, since the repo is
      // public. The list beside it with halkvakt.se's icons, row by row. The feed's cover is taken when the whole list is in.
      { omslag: true, bild: "./startsida-olycka.png", tid: 4.2, rubrik: "Du väljer vad Halkvakt varnar för",
        lista: [{ ikon: "olycka", text: "Olyckor och hinder" }, { ikon: "halka", text: "Halt väglag" }, { ikon: "frys", text: "Frysrisk" },
          { ikon: "vilt", text: "Vilt" }, { ikon: "kamera", text: "Fartkameror" }] },
      { bild: "ios-1041-installningar.png", tid: 3.2, text: "Under Inställningar väljer du vad Halkvakt varnar för.",
        ring: [0.05, 0.255, 0.87, 0.055] },
      { bild: "shot-3-varna-for.png", tid: 3.8, text: "Halka, frysrisk, olyckor, vilt och fartkameror.",
        ring: [0.05, 0.27, 0.9, 0.62] },
      { bild: "shot-4-forvarning.png", tid: 3.6, text: "Du väljer även hur tidigt rösten säger till: 400 m, 800 m eller 1,2 km före.",
        ring: [0.05, 0.385, 0.9, 0.28] },
    ],
  },
  planera: {
    namn: "Planera resa",
    scener: [
      { omslag: true, bild: "ios-1046-startsidan-rutan.png", tid: 2.6, rubrik: "Kolla vägen innan du åker" },
      { bild: "ios-1046-startsidan-rutan.png", tid: 3.2, text: "Innan du åker: tryck på Planera resa.",
        ring: [0.52, 0.262, 0.45, 0.072] },
      { bild: "ios-1050-sok-are.png", tid: 3.4, text: "Sök upp målet.", ring: [0.05, 0.205, 0.9, 0.058], dolj: 0.62 },
      { bild: "shot-12-rapporten.png", tid: 4.2, text: "Se halka och allt annat som är rapporterat längs vägen.",
        ring: [0.05, 0.4, 0.9, 0.45] },
    ],
  },
  kommun: {
    namn: "Varningar inom kommunen",
    scener: [
      { omslag: true, las: "06:42", tid: 3.2, rubrik: "Nu varnar Halkvakt innan du kör",
        notis: { titel: "Halkvakt", text: "Risk för halka i Umeå" } },
      { bild: "ios-1049-kommunbladet.png", tid: 4.0, text: "En notis när det är risk för halka i din kommun, också när appen inte är igång.",
        ring: [0.04, 0.11, 0.66, 0.085] },
      { bild: "ios-1041-installningar.png", tid: 3.8, text: "Slå på Varningar inom kommunen och tipsa familjen.",
        ring: [0.05, 0.593, 0.87, 0.088] },
    ],
  },
};

/** The film's length in seconds. */
export const langd = f => f.scener.reduce((s, x) => s + x.tid, 0) + SLUT;
