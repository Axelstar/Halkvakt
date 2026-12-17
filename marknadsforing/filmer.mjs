// The tips' films (DECISIONS #1087): short animated films of the app's own screens, for the "Om appen" tips. Pure ESM with no
// imports, like bildmall.mjs, so that the admin plays the same film in the browser that posta.mjs records as a reel.
// A film is scenes: a screenshot from docs/produktbok (the app as it is), a caption, and what happens on the screen — a ring
// around what the caption points at (x, y, w, h as fractions of the screenshot), the voice saying a warning, or a notification.
// A `bild` that starts with ./ lies next to the player in tipsfilm/ instead of in docs/produktbok.
// The voice and notification texts are the app's own: engine/src/texts.ts and the title of the municipality notice (sql/161).
// `las` shows the phone's lock screen at that time instead of a screenshot, for a notice that comes while the app is closed.
// `dolj` covers the screenshot from that fraction down (the iPhone keyboard's English hint in ios-1050-sok-are).
// The film ends with SLUT seconds of the mark and where to get the app, or `slut` seconds: 0 for a film with its own last scene.
// The first scene is the cover (`omslag`, Malin 9/12): Instagram and Facebook show the film's first frame in the feed, so it is a
// finished picture — a headline over the app's start page, and for some films a list beside it — never a black frame. The feed
// shows the frame at `omslagTid` seconds (0 if not set): for a list that comes in row by row, the moment the whole list is in.

export const SLUT = 2.5;

export const FILMER = {
  // From 14/12 (Malin, DECISIONS #1127) the four films are the ones on the design canvas *Videos about Halkvakt*: each scene is a
  // whole picture drawn there, converted by tipsfilm/konvertera.py into the templates in tipsfilm/film.html (`dc`). `text` is the
  // scene's caption as the canvas has it, for reading here; `takt` is the canvas clock's steps a second, `fran` where a scene's
  // own animation starts. Göteborg replaces Malmö in the trip's pictures, since the repo is public (Malin 10/12).
  rosten: {
    namn: "Rösten och notisen",
    scener: [
      { omslag: true, dc: "rosten-0", tid: 2.0, rubrik: "Halkvakt säger till. Du håller blicken på vägen." },
      { dc: "rosten-1s", tid: 5.0, takt: 8, text: "Välj självstart, så slipper du komma ihåg att starta vakten varje körning." },
      { dc: "rosten-2", tid: 5.5, takt: 10, text: "Rösten säger till när något väntar på vägen framför dig." },
      { dc: "rosten-3", tid: 2.6, fran: 1.2, text: "En notis visar samma varning, så att du kan se varningar i kartappen." },
      { dc: "rosten-1", tid: 2.4, text: "Dubbelkolla att självstart är på i inställningarna." },
    ],
  },
  varningar: {
    namn: "Du väljer varningarna",
    omslagTid: 3.2,
    slut: 0,
    scener: [
      { omslag: true, dc: "varningar-0", tid: 4.2, rubrik: "Du väljer vad Halkvakt varnar för" },
      { dc: "varningar-1", tid: 3.2, text: "Under Inställningar väljer du vad Halkvakt varnar för." },
      { dc: "varningar-2", tid: 3.8, text: "Alla varningar är på för första körningen, stäng av om du vill begränsa" },
      { dc: "varningar-3", tid: 3.6, text: "Du väljer även hur tidigt rösten säger till: 400 m, 800 m eller 1,2 km före." },
      { dc: "varningar-slut", tid: 5.0, text: "Dela med någon du bryr dig om" },
    ],
  },
  planera: {
    namn: "Planera resa",
    scener: [
      { omslag: true, dc: "planera-0", tid: 2.6, rubrik: "Kolla vägen innan du åker" },
      { dc: "planera-1", tid: 3.2, text: "Innan du åker: tryck på Planera resa." },
      { dc: "planera-2", tid: 3.4, text: "Sök upp målet." },
      { dc: "planera-4", tid: 3.8, text: "Sträcka för sträcka, i den ordning du kör." },
      { dc: "planera-5", tid: 3.8, text: "Starta därefter vakten med ett tryck, så säger rösten till längs vägen." },
    ],
  },
  kommun: {
    namn: "Varningar inom kommunen",
    slut: 0,
    scener: [
      { omslag: true, dc: "kommun-0", tid: 3.2, rubrik: "Nu varnar Halkvakt innan du kör" },
      { dc: "kommun-1a", tid: 5.0, text: "En notis när det är risk för halka i din kommun, också när du inte kör." },
      { dc: "kommun-1b", tid: 4.5, text: "Varna för halka där du är? Dela kommun, aldrig din exakta position." },
      { dc: "kommun-1", tid: 4.0, text: "För att slå på: godkänn att kommunen delas." },
      { dc: "kommun-2", tid: 3.8, text: "Eller slå på Varningar inom kommunen under Inställningar." },
      { dc: "varningar-slut", tid: 5.0, text: "Dela med någon du bryr dig om" },   // the same end picture as in the canvas's 23.6
    ],
  },
  // Finished on the canvas (Malin 17/12, DECISIONS #1148): `fil` is a recorded film in tipsfilm/, posted as it is. `bilder` is a swipe
  // post instead of a film: the pictures in foton/ go to Facebook and Instagram, and X gets the tip's own picture.
  i1: { namn: "Hur många olika sorters halka finns det?", fil: "i1.mp4", tid: 36, omslagTid: 2.8 },
  m1r: { namn: "Myt: fyrhjulsdriften", fil: "m1r.mp4", tid: 19.2 },
  m2r: { namn: "Myt: plusgraderna", fil: "m2r.mp4", tid: 19.2 },
  m3r: { namn: "Myt: saltet", fil: "m3r.mp4", tid: 19.2 },
  r2: { namn: "Du kör i 50 och bromsar", fil: "r2.mp4", tid: 17.7 },
  j1: { namn: "Hem till jul (svep, sex bilder)", bilder: [1, 2, 3, 4, 5, 6].map(i => `j1-svep-${i}.jpg`) },
};

/** The film's length in seconds. */
export const langd = f => f.fil ? f.tid : f.scener.reduce((s, x) => s + x.tid, 0) + (f.slut ?? SLUT);
