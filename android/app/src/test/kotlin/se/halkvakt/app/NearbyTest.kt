package se.halkvakt.app

import se.halkvakt.engine.HazardKind
import se.halkvakt.engine.PointHazard
import se.halkvakt.engine.PointMeta
import se.halkvakt.engine.SegmentHazard
import se.halkvakt.engine.SegmentMeta
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class NearbyTest {
    private val cam = PointHazard("c1", HazardKind.CAMERA, 18.06, 59.33, meta = PointMeta(speedLimitKmh = 80))
    private val ice = PointHazard("i1", HazardKind.ICING_POINT, 18.10, 59.36, meta = PointMeta(surfaceTempC = 0.4, moisture = true))
    private val seg = SegmentHazard("s1", listOf(doubleArrayOf(17.9, 59.5), doubleArrayOf(17.95, 59.52)),
        meta = SegmentMeta(info = listOf("Risk för frost och is")))
    private val far = PointHazard("f1", HazardKind.CAMERA, 12.0, 57.7) // Göteborg — utanför sex mil

    @Test fun sortsByDistanceAndCapsAtSixtyKm() {
        val l = Nearby.nearest(listOf(seg, far, ice, cam), lon = 18.06, lat = 59.33)
        assertEquals(3, l.size) // Göteborg utsållad
        assertEquals(HazardKind.CAMERA, l[0].kind)
        assertTrue(l[0].distM < 100.0)
        assertEquals(HazardKind.ICING_POINT, l[1].kind)
    }
    @Test fun dryOrWarmStationIsNotListed() {
        // Axels startsida 20/11 (DECISIONS #922): Oxie +2,4 och Svedala +1,2, båda torra, stod som frysrisk.
        val torr = PointHazard("i2", HazardKind.ICING_POINT, 18.07, 59.33, meta = PointMeta(surfaceTempC = 2.4, moisture = false))
        val kallTorr = PointHazard("i3", HazardKind.ICING_POINT, 18.07, 59.33, meta = PointMeta(surfaceTempC = -2.0, moisture = false))
        val l = Nearby.nearest(listOf(torr, kallTorr, ice), lon = 18.06, lat = 59.33)
        assertEquals(1, l.size)
        assertEquals("+0,4° och vått", l[0].secondary)
    }
    @Test fun riskOnlyStretchIsListedAsHalkrisk() {
        // Axel 24/11: Besvärligt (risk för), kod 2, with only "Våt" stood as Halka. An ice word, or class 3, is reported halka.
        fun strack(code: Int, vararg info: String) = SegmentHazard("s", listOf(doubleArrayOf(18.06, 59.33), doubleArrayOf(18.07, 59.33)),
            meta = SegmentMeta(code = code, info = info.toList()))
        fun risk(h: SegmentHazard) = Nearby.nearest(listOf(h), lon = 18.06, lat = 59.33).single().halkrisk
        assertTrue(risk(strack(2, "Våt")))
        assertTrue(risk(strack(2, "fläckvis Våt")))
        assertTrue(!risk(strack(2, "Våt", "fläckvis Is")))
        assertTrue(!risk(strack(3)))
        assertTrue(!Nearby.nearest(listOf(ice), lon = 18.06, lat = 59.33).single().halkrisk)
    }
    @Test fun humanSecondaries() {
        assertEquals("+0,4° och vått", Nearby.secondary(ice))
        assertEquals("80 km/h", Nearby.secondary(cam))
        assertEquals("Risk för frost och is", Nearby.secondary(seg))
        assertNull(Nearby.secondary(PointHazard("w", HazardKind.WILDLIFE, 18.0, 59.0)))
    }
    @Test fun distanceFormatting() {
        assertEquals("50 m", Nearby.distText(10.0))
        assertEquals("800 m", Nearby.distText(812.0))
        assertEquals("1,2 km", Nearby.distText(1234.0))
        assertEquals("9,9 km", Nearby.distText(9940.0))
        assertEquals("40 km", Nearby.distText(40000.0))
    }
    /** DECISIONS #1000: kartans utsnitt på startsidan, samma regel som iPhone (#919). */
    @Test fun mapRadiusFollowsTheNearestHazard() {
        assertEquals(15_000.0, Nearby.kartradieM(null))          // inget inom sex mil
        assertEquals(15_000.0, Nearby.kartradieM(70_000.0))
        assertEquals(10_000.0, Nearby.kartradieM(1_200.0))       // minst en mil
        assertEquals(15_000.0, Nearby.kartradieM(9_000.0))       // en och en halv gång, uppåt till nästa fem kilometer
        assertEquals(50_000.0, Nearby.kartradieM(33_000.0))
        assertEquals(60_000.0, Nearby.kartradieM(55_000.0))      // högst sex mil
    }
    @Test fun mapLeavesOutCamerasAndKeepsTheDriverInside() {
        val faror = listOf(
            PointHazard("cam", HazardKind.CAMERA, 13.01, 55.61),
            PointHazard("w", HazardKind.WILDLIFE, 13.05, 55.65),
            SegmentHazard("s", listOf(doubleArrayOf(13.1, 55.7), doubleArrayOf(13.2, 55.8), doubleArrayOf(13.3, 55.9))),
            PointHazard("far", HazardKind.ACCIDENT, 18.0, 59.3))   // utanför sex mil
        val b = Nearby.kartbild(faror, 13.0, 55.6)
        assertEquals(1, b.halka.size); assertEquals(13.2, b.halka[0][0])   // mitt på sträckan
        assertEquals(1, b.ovrigt.size); assertEquals(0, b.frysrisk.size)
        assertTrue(b.syd < 55.6 && 55.6 < b.nord && b.vast < 13.0 && 13.0 < b.ost)
        assertTrue(55.65 in b.syd..b.nord && 13.05 in b.vast..b.ost)       // den närmaste faran ligger i bild
    }

    /** Startsidan utan plats (DECISIONS #1045): landets fasta utsnitt, bara halkan, och inget som beror på var telefonen är. */
    @Test fun landetsKartaArFastOchBaraHalka() {
        val b = Nearby.landetsKartbild(listOf(cam, ice, seg, far))
        assertEquals(listOf(Nearby.LANDET_SYD, Nearby.LANDET_VAST, Nearby.LANDET_NORD, Nearby.LANDET_OST), listOf(b.syd, b.vast, b.nord, b.ost))
        assertEquals(1, b.halka.size, "bara halksträckan"); assertTrue(b.frysrisk.isEmpty() && b.ovrigt.isEmpty())
        val tom = Nearby.landetsKartbild(emptyList())
        assertEquals(listOf(b.syd, b.vast, b.nord, b.ost), listOf(tom.syd, tom.vast, tom.nord, tom.ost), "utsnittet beror inte på läget")
    }
}
