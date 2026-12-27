// Mirror of engine/src/viltstrackfil.ts — keep 1:1 (docs/TROSKLAR-VILT.md, DECISIONS #1190). Held to
// engine/fixtures/viltstrackprov.json by ViltstrackFilTest, like the TS and Swift readers. `linje` is [lon, lat] of the first point and
// then the step to each next one, in whole 1e-5 degrees. Silence is a feature: an unknown schema, a name used twice, a road number the
// voice cannot say, or a line that is not whole numbers inside Sweden gives no stretches at all, never a guess.
// Nothing downloads the file yet: the voice is off until it has its own switch.
package se.halkvakt.app

import org.json.JSONObject
import se.halkvakt.engine.ViltstrackaHazard

object ViltstrackFil {
    /** The declared range of the coordinates, in 1e-5 degrees: Sweden with a margin — samma tal som VILT_LON och VILT_LAT i viltstrackfil.ts. */
    private val VILT_LON = 1_000_000L..2_500_000L
    private val VILT_LAT = 5_500_000L..7_000_000L
    private val VAGNUMMER = Regex("^(E[1-9][0-9]{0,2}|[1-9][0-9]{0,3})$")

    fun hazards(doc: JSONObject?): List<ViltstrackaHazard> {
        if (doc == null || (doc.opt("schema") as? Number)?.toDouble() != 1.0) return emptyList()
        val a = doc.optJSONArray("strackor") ?: return emptyList()
        val ut = ArrayList<ViltstrackaHazard>()
        val namn = HashSet<String>()
        for (i in 0 until a.length()) {
            val s = a.optJSONObject(i) ?: return emptyList()
            val id = s.opt("id") as? String ?: return emptyList()
            val vag = s.opt("vag") as? String ?: return emptyList()
            val l = s.optJSONArray("linje") ?: return emptyList()
            if (id.isEmpty() || !namn.add(id) || !VAGNUMMER.matches(vag) || l.length() < 4 || l.length() % 2 != 0) return emptyList()
            val line = ArrayList<DoubleArray>(l.length() / 2)
            var x = 0L
            var y = 0L
            for (j in 0 until l.length() step 2) {
                x += heltal(l.opt(j)) ?: return emptyList()
                y += heltal(l.opt(j + 1)) ?: return emptyList()
                if (x !in VILT_LON || y !in VILT_LAT) return emptyList()
                line.add(doubleArrayOf(x / 1e5, y / 1e5))
            }
            ut.add(ViltstrackaHazard(id = "vst:$id", road = vag, line = line))
        }
        return ut
    }

    /** A whole number, or null (a fraction, a word, a boolean or null). JVM tests run json-java, Android its own org.json (#289). */
    private fun heltal(v: Any?): Long? {
        val d = (v as? Number)?.toDouble() ?: return null
        return if (d.isFinite() && d == Math.floor(d)) d.toLong() else null
    }
}
