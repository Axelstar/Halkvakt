// VILTSTRÄCKPROVET (docs/TROSKLAR-VILT.md, DECISIONS #1190) — the Kotlin side. engine/fixtures/viltstrackprov.json holds the stretch
// file for each case and the hazards every reader must give: TS (test/viltrosten.test.ts), Swift (ViltstrackFilTests.swift) and this.
package se.halkvakt.app

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class ViltstrackFilTest {

    private fun repoRoot(): File {
        var d = File(System.getProperty("user.dir")).absoluteFile
        while (!File(d, "engine/fixtures").isDirectory) {
            d = d.parentFile ?: error("engine/fixtures not found above ${System.getProperty("user.dir")}")
        }
        return d
    }

    @Test
    fun everyCaseGivesTheExpectedStretches() {
        val fall = JSONObject(File(repoRoot(), "engine/fixtures/viltstrackprov.json").readText()).getJSONArray("fall")
        assertTrue("the fixture has its cases", fall.length() >= 12)
        for (i in 0 until fall.length()) {
            val f = fall.getJSONObject(i)
            val namn = f.getString("namn")
            val got = ViltstrackFil.hazards(f.getJSONObject("fil"))
            val vantat = f.getJSONArray("vantat")
            assertEquals("$namn: count", vantat.length(), got.size)
            for (j in 0 until vantat.length()) {
                val v = vantat.getJSONObject(j)
                val h = got[j]
                assertEquals("$namn: id", v.getString("id"), h.id)
                assertEquals("$namn ${h.id}: road", v.getString("road"), h.road)
                val line = v.getJSONArray("line")
                assertEquals("$namn ${h.id}: points", line.length(), h.line.size)
                for (k in 0 until line.length()) {
                    assertEquals("$namn ${h.id}: lon $k", line.getJSONArray(k).getDouble(0), h.line[k][0], 0.0)
                    assertEquals("$namn ${h.id}: lat $k", line.getJSONArray(k).getDouble(1), h.line[k][1], 0.0)
                }
            }
        }
        assertEquals(0, ViltstrackFil.hazards(null).size)
    }
}
