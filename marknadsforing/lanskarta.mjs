// The county map in the morning report (DECISIONS #1142): the county's outline and Trafikverket's road sections as SVG paths, the
// sections with reported slipperiness apart from the rest. Pure functions without Node.
const AR_HALT = f => f.properties.code !== 1;   // the same rule as lan.json's `halt` and the map on halkvakt.se

/** {w, h, kontur, vagar, halka} in pixels, fitted in maxB × maxH. `konturer` is svep-mall/lanskonturer.json. */
export function lanskarta(kod, konturer, vaglag, maxB, maxH) {
  const ringar = konturer[kod], alla = ringar.flat();
  const lon = alla.map(p => p[0]), lat = alla.map(p => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...lon), Math.max(...lon), Math.min(...lat), Math.max(...lat)];
  const cos = Math.cos((y0 + y1) / 2 * Math.PI / 180);
  const s = Math.min(maxB / ((x1 - x0) * cos), maxH / (y1 - y0));
  const px = ([x, y]) => [Math.round((x - x0) * cos * s * 10) / 10, Math.round((y1 - y) * s * 10) / 10];
  const bana = linje => {
    const p = [];
    linje.map(px).forEach((q, i) => {
      const f = p.at(-1);
      if (!f || i === linje.length - 1 || Math.hypot(q[0] - f[0], q[1] - f[1]) >= 1.5) p.push(q);
    });
    return "M" + p.map(q => q.join(" ")).join("L");
  };
  const linjer = f => f.geometry.type === "MultiLineString" ? f.geometry.coordinates : [f.geometry.coordinates];
  const vagar = vaglag.features.filter(f => f.properties.lan === Number(kod));
  return {
    w: Math.round((x1 - x0) * cos * s), h: Math.round((y1 - y0) * s),
    kontur: ringar.map(r => bana(r) + "Z").join(""),
    vagar: vagar.filter(f => !AR_HALT(f)).flatMap(linjer).map(bana).join(""),
    halka: vagar.filter(AR_HALT).flatMap(linjer).map(bana).join(""),
  };
}
