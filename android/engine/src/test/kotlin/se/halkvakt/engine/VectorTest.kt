// THE cross-platform contract test: replays every shared vector from /engine/vectors/
// plus the real Skåne fixture, and requires the Kotlin engine to produce the SAME
// alert log as the frozen TypeScript output — field for field. If this is green,
// the two implementations are behaviourally identical.
package se.halkvakt.engine

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

class VectorTest {

    private fun repoRoot(): File {
        var d = File(System.getProperty("user.dir")).absoluteFile
        while (!File(d, "engine/vectors").isDirectory) {
            d = d.parentFile ?: error("engine/vectors not found above ${System.getProperty("user.dir")}")
        }
        return d
    }

    private fun parseHazard(o: JSONObject): Hazard {
        val kind = HazardKind.of(o.getString("kind"))
        if (kind == HazardKind.KANDIDAT) {
            // K (DECISIONS #577): one stretch with its warning points.
            val points = o.getJSONArray("points").let { arr ->
                (0 until arr.length()).map { i ->
                    val p = arr.getJSONArray(i)
                    doubleArrayOf(p.getDouble(0), p.getDouble(1))
                }
            }
            return KandidatHazard(id = o.getString("id"), points = points,
                segmentHazardId = if (o.has("segmentHazardId") && !o.isNull("segmentHazardId")) o.getString("segmentHazardId") else null)
        }
        if (kind == HazardKind.SMAVAG) {
            // S (DECISIONS #844): one small road with its points in order and the indices that warn.
            val points = o.getJSONArray("points").let { arr ->
                (0 until arr.length()).map { i ->
                    val p = arr.getJSONArray(i)
                    doubleArrayOf(p.getDouble(0), p.getDouble(1))
                }
            }
            val warn = o.getJSONArray("warn").let { arr -> (0 until arr.length()).map { arr.getInt(it) } }
            return SmavagHazard(id = o.getString("id"), points = points, warn = warn,
                road = if (o.has("road") && !o.isNull("road")) o.getString("road") else null)
        }
        if (kind == HazardKind.VILTSTRACKA) {
            // V (DECISIONS #1190): one wildlife stretch, its road and its line.
            val line = o.getJSONArray("line").let { arr ->
                (0 until arr.length()).map { i -> arr.getJSONArray(i).let { p -> doubleArrayOf(p.getDouble(0), p.getDouble(1)) } }
            }
            return ViltstrackaHazard(id = o.getString("id"), road = o.getString("road"), line = line)
        }
        if (kind == HazardKind.SLIPPERY_SEGMENT) {
            val line = o.getJSONArray("line").let { arr ->
                (0 until arr.length()).map { i ->
                    val p = arr.getJSONArray(i)
                    doubleArrayOf(p.getDouble(0), p.getDouble(1))
                }
            }
            val m = o.optJSONObject("meta")
            return SegmentHazard(
                id = o.getString("id"), line = line,
                meta = SegmentMeta(
                    code = m?.let { if (it.has("code") && !it.isNull("code")) it.getInt("code") else null },
                    info = m?.optJSONArray("info")?.let { a -> (0 until a.length()).map { a.getString(it) } } ?: emptyList(),
                    road = m?.let { if (it.has("road") && !it.isNull("road")) it.getString("road") else null },
                ),
            )
        }
        val m = o.optJSONObject("meta")
        return PointHazard(
            id = o.getString("id"), kind = kind,
            lon = o.getDouble("lon"), lat = o.getDouble("lat"),
            bearing = if (o.has("bearing") && !o.isNull("bearing")) o.getDouble("bearing") else null,
            meta = PointMeta(
                surfaceTempC = m?.let { if (it.has("surfaceTempC") && !it.isNull("surfaceTempC")) it.getDouble("surfaceTempC") else null },
                moisture = m?.optBoolean("moisture", false) ?: false,
                active = m?.optBoolean("active", true) ?: true,
                speedLimitKmh = m?.let { if (it.has("speedLimitKmh") && !it.isNull("speedLimitKmh")) it.getInt("speedLimitKmh") else null },
                severityCode = m?.let { if (it.has("severityCode") && !it.isNull("severityCode")) it.getInt("severityCode") else null },
                bridge = m?.optBoolean("bridge", false) ?: false,
                rainH = m?.let { if (it.has("rainH") && !it.isNull("rainH")) it.getDouble("rainH") else null },
                fall30C = m?.let { if (it.has("fall30C") && !it.isNull("fall30C")) it.getDouble("fall30C") else null },
                road = m?.let { if (it.has("road") && !it.isNull("road")) it.getString("road") else null },
                endTimeLocal = m?.let { if (it.has("endTimeLocal") && !it.isNull("endTimeLocal")) it.getString("endTimeLocal") else null },
                station = m?.let { if (it.has("station") && !it.isNull("station")) it.getString("station") else null },
                lines = m?.optJSONArray("lines")?.let { ls ->
                    (0 until ls.length()).map { i ->
                        val l = ls.getJSONArray(i)
                        (0 until l.length()).map { j -> l.getJSONArray(j).let { q -> doubleArrayOf(q.getDouble(0), q.getDouble(1)) } }
                    }
                } ?: emptyList(),
                art = m?.let { if (it.has("art") && !it.isNull("art")) it.getString("art") else null },
            ),
        )
    }

    private fun parseFix(o: JSONObject) = Fix(
        t = o.getDouble("t"), lon = o.getDouble("lon"), lat = o.getDouble("lat"),
        speedKmh = if (o.has("speedKmh") && !o.isNull("speedKmh")) o.getDouble("speedKmh") else null,
        headingDeg = if (o.has("headingDeg") && !o.isNull("headingDeg")) o.getDouble("headingDeg") else null,
        altitudeM = if (o.has("altitudeM") && !o.isNull("altitudeM")) o.getDouble("altitudeM") else null,
        accuracyM = if (o.has("accuracyM") && !o.isNull("accuracyM")) o.getDouble("accuracyM") else null,
        utcS = if (o.has("utcS") && !o.isNull("utcS")) o.getDouble("utcS") else null,
    )

    private fun runFile(f: File): Pair<List<Alert>, JSONArray> {
        val doc = JSONObject(f.readText())
        val hazards = doc.getJSONArray("hazards").let { a -> (0 until a.length()).map { parseHazard(a.getJSONObject(it)) } }
        val trace = doc.getJSONArray("trace").let { a -> (0 until a.length()).map { parseFix(a.getJSONObject(it)) } }
        val updates = doc.optJSONArray("updates")?.let { a ->
            (0 until a.length()).map { i ->
                val o = a.getJSONObject(i)
                o.getDouble("atT") to o.getJSONArray("hazards").let { h -> (0 until h.length()).map { parseHazard(h.getJSONObject(it)) } }
            }
        } ?: emptyList()
        val engine = AlertEngine(hazards)
        var u = 0
        val got = ArrayList<Alert>()
        for (fix in trace) {
            while (u < updates.size && fix.t >= updates[u].first) engine.updateHazards(updates[u++].second)
            engine.step(fix)?.let { got.add(it) }
        }
        return got to doc.getJSONArray("expected")
    }

    private fun assertLogEquals(name: String, got: List<Alert>, expected: JSONArray) {
        assertEquals(expected.length(), got.size, "$name: alert count")
        for (i in got.indices) {
            val e = expected.getJSONObject(i)
            val g = got[i]
            assertEquals(e.getDouble("t"), g.t, 1e-9, "$name[$i].t")
            assertEquals(e.getString("hazardId"), g.hazardId, "$name[$i].hazardId")
            assertEquals(e.getString("kind"), g.kind.wire, "$name[$i].kind")
            assertEquals(e.getLong("distanceM"), g.distanceM, "$name[$i].distanceM")
            assertEquals(e.getString("text"), g.text, "$name[$i].text")
            assertEquals(if (e.has("step")) e.getString("step") else null, g.step?.wire, "$name[$i].step")
            assertEquals(e.optBoolean("beta", false), g.beta, "$name[$i].beta")
        }
    }

    @Test
    fun allSharedVectorsProduceIdenticalLogs() {
        val dir = File(repoRoot(), "engine/vectors")
        val files = dir.listFiles { f -> f.name.endsWith(".json") }!!.sortedBy { it.name }
        assertTrue(files.size >= 17, "expected the full vector suite, found ${files.size}")
        for (f in files) {
            val (got, expected) = runFile(f)
            assertLogEquals(f.name, got, expected)
        }
    }

    @Test
    fun realSkaneFixtureIdentical() {
        val f = File(repoRoot(), "engine/fixtures/skane_vag108.json")
        val (got, expected) = runFile(f)
        assertLogEquals(f.name, got, expected)
        assertTrue(got.all { it.kind == HazardKind.CAMERA }, "August drive must be cameras-only")
    }

    @Test
    fun determinismAcrossFreshEngines() {
        val f = File(repoRoot(), "engine/vectors/v04_priority_drop.json")
        val (a, _) = runFile(f)
        val (b, _) = runFile(f)
        assertEquals(a, b)
    }
}
