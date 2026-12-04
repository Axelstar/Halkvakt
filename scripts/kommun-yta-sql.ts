// Skriver sql/156_kommun_yta.sql ur data/kommuner/kommuner.json (DECISIONS #1054): kommunernas ytor i databasen, samma förenklade
// gränser som appens Kommunkarta (DECISIONS #917), så att en SMHI-varnings yta kan läggas mot kommunerna med PostGIS.
// Appen räknar jämnt-udda över alla ringar (öar och hål); ST_BuildArea gör samma sak av ringarna i databasen.
// sql/156 är GENERERAD — ändra källan och kör:
//   node --experimental-strip-types scripts/kommun-yta-sql.ts
// --check (ci) fäller om sql/156 inte matchar källan.
import { readFileSync, writeFileSync } from "node:fs";

type Kommun = { k: string; n: string; c: number[]; p: number[][][] };
const kommuner = JSON.parse(readFileSync(new URL("../data/kommuner/kommuner.json", import.meta.url), "utf8")).kommuner as Kommun[];
const ut: string[] = [];
for (const m of kommuner) {
  if (!/^[0-9]{4}$/.test(m.k) || !m.n || !m.p.length) throw new Error(`kommun utan kod, namn eller ringar: ${JSON.stringify(m).slice(0, 80)}`);
  const ringar = m.p.filter((r) => r.length >= 3).map((r) => {
    const slut = r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1] ? r : [...r, r[0]];
    return `(${slut.map(([x, y]) => `${x} ${y}`).join(",")})`;
  });
  ut.push(`('${m.k}','${m.n.replace(/'/g, "''")}','MULTILINESTRING(${ringar.join(",")})')`);
}

const sql = `-- 156: KOMMUNERNAS YTOR (DECISIONS #1054) — GENERERAD av scripts/kommun-yta-sql.ts ur data/kommuner/kommuner.json. ÄNDRA INTE HÄR.
-- Samma förenklade gränser som appens Kommunkarta (data/kommuner/kommuner.json, DECISIONS #917; källa och licens i data/KALLOR.json).
-- Kommunvarningarna (sql/157) lägger SMHI:s varningsytor mot dem. ${ut.length} kommuner. Idempotent.
CREATE TABLE IF NOT EXISTS kommun_yta (
  kommun text PRIMARY KEY CHECK (kommun ~ '^[0-9]{4}$'),
  namn text NOT NULL,
  geom geometry(MultiPolygon, 4326) NOT NULL,
  yta double precision NOT NULL   -- ST_Area i grader², bara för andelen i samma kommun
);
CREATE INDEX IF NOT EXISTS kommun_yta_geom_idx ON kommun_yta USING gist (geom);
ALTER TABLE kommun_yta ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE kommun_yta FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN REVOKE ALL ON TABLE kommun_yta FROM anon; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN REVOKE ALL ON TABLE kommun_yta FROM authenticated; END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN GRANT ALL ON TABLE kommun_yta TO service_role; END IF;
END $$;
INSERT INTO kommun_yta (kommun, namn, geom, yta)
SELECT k, n, g, ST_Area(g) FROM (
  SELECT k, n, ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_BuildArea(ST_GeomFromText(w, 4326))), 3)) AS g
  FROM (VALUES
${ut.join(",\n")}
  ) AS v(k, n, w)
) x
ON CONFLICT (kommun) DO UPDATE SET namn = EXCLUDED.namn, geom = EXCLUDED.geom, yta = EXCLUDED.yta;
`;

const mal = new URL("../sql/156_kommun_yta.sql", import.meta.url);
if (process.argv.includes("--check")) {
  if (readFileSync(mal, "utf8") !== sql) { console.error("sql/156_kommun_yta.sql matchar inte kommuner.json — kör scripts/kommun-yta-sql.ts"); process.exit(1); }
  console.log(`sql/156_kommun_yta.sql i synk (${ut.length} kommuner)`);
} else {
  writeFileSync(mal, sql);
  console.log(`skrev sql/156_kommun_yta.sql (${ut.length} kommuner, ${sql.length} tecken)`);
}
