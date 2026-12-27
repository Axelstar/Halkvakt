// "I NÄRHETEN" — REN Kotlin (JVM-testbar). Människorader ur snapshotens maskindata:
// frysrisk "+0,4° och vått", kameror "80 km/h", halka Trafikverkets infotext.
// API-form enligt UI-kontraktet i ui/App.kt (nearest/distM/secondary/distText).
package se.halkvakt.app

import se.halkvakt.engine.Geo
import se.halkvakt.engine.Hazard
import se.halkvakt.engine.HazardKind
import se.halkvakt.engine.KandidatHazard
import se.halkvakt.engine.PointHazard
import se.halkvakt.engine.SegmentHazard
import se.halkvakt.engine.SmavagHazard
import se.halkvakt.engine.ViltstrackaHazard
import se.halkvakt.engine.frysriskGaller
import kotlin.math.roundToInt

/** `halkrisk`: a stretch whose report names no ice, snow, frost, slush or slipperiness (SegmentMeta.halkaRapporterad) — the list
 *  says Halkrisk, like the warning card. */
data class NearbyItem(val kind: HazardKind, val distM: Double, val secondary: String?, val halkrisk: Boolean = false)

object Nearby {
    /** Radie för "omkring dig" — sex mil. */
    const val MAX_M = 60_000.0

    fun nearest(hazards: List<Hazard>, lon: Double, lat: Double, n: Int = 6): List<NearbyItem> =
        hazards.asSequence()
            .mapNotNull { h ->
                // Kandidaten (#577) står inte i listan: den är en modells punkter, och rösten och kortet bär den.
                if (h is KandidatHazard) return@mapNotNull null
                // Småvägsrösten (#828) inte heller: en modell på vägar utan mätning, som K.
                if (h is SmavagHazard) return@mapNotNull null
                // Viltrösten (#1190) inte heller: olyckor under fem år, inte ett läge.
                if (h is ViltstrackaHazard) return@mapNotNull null
                // Frysrisken står bara när den uppfyller röstens regel (DECISIONS #922): filen bär varje station på +3 eller kallare.
                if (h is PointHazard && h.kind == HazardKind.ICING_POINT && !h.meta.frysriskGaller()) return@mapNotNull null
                val d = distanceM(h, lon, lat)
                if (d > MAX_M) null else NearbyItem(h.kind, d, secondary(h), h is SegmentHazard && !h.meta.halkaRapporterad)
            }
            .sortedBy { it.distM }
            .take(n)
            .toList()

    /** Det kartan på startsidan ritar (DECISIONS #1000): punkter som [lon, lat] och utsnittets kanter i grader. */
    class Kartbild(val halka: List<DoubleArray>, val frysrisk: List<DoubleArray>, val ovrigt: List<DoubleArray>,
                   val syd: Double, val vast: Double, val nord: Double, val ost: Double)

    /** Hur långt kartan når från föraren, som på iPhone (DECISIONS #919): en och en halv gång så långt som den närmaste faran,
     *  minst en mil och högst sex, i steg om fem kilometer. Utan en fara inom sex mil en och en halv mil. */
    fun kartradieM(narmastM: Double?): Double {
        if (narmastM == null || narmastM > MAX_M) return 15_000.0
        return (Math.ceil(1.5 * narmastM / 5_000.0) * 5_000.0).coerceIn(10_000.0, MAX_M)
    }

    /** Kartan på startsidan utan plats (Axel 4/12, DECISIONS #1045): ett fast utsnitt över hela landet, samma som iPhone
     *  (mitt 62,5° N 16,5° Ö, 16 grader åt varje håll), och bara halksträckorna. Ingen position och inget utsnitt som räknas ur
     *  telefonen: argumentet är bara läget som alla får. */
    fun landetsKartbild(hazards: List<Hazard>): Kartbild {
        val halka = hazards.filterIsInstance<SegmentHazard>().filter { it.kind == HazardKind.SLIPPERY_SEGMENT && it.line.isNotEmpty() }
            .take(400).map { it.line[it.line.size / 2] }
        return Kartbild(halka, emptyList(), emptyList(), LANDET_SYD, LANDET_VAST, LANDET_NORD, LANDET_OST)
    }
    const val LANDET_SYD = 54.5; const val LANDET_NORD = 70.5; const val LANDET_VAST = 8.5; const val LANDET_OST = 24.5

    /** Kartans innehåll och utsnitt omkring [lon], [lat]. Samma urval som listan: inte kandidaten, inte småvägsrösten, inte
     *  fartkamerorna, och frysrisken bara när den uppfyller röstens regel. Högst 60 märken av varje slag. Mitten flyttas en bit
     *  mot landets mitt, så att Sverige fyller bilden (DECISIONS #981 punkt 2). */
    fun kartbild(hazards: List<Hazard>, lon: Double, lat: Double): Kartbild {
        val halka = ArrayList<DoubleArray>(); val frysrisk = ArrayList<DoubleArray>(); val ovrigt = ArrayList<DoubleArray>()
        var narmast: Double? = null
        for (h in hazards) {
            if (h is KandidatHazard || h is SmavagHazard || h is ViltstrackaHazard || h.kind == HazardKind.CAMERA) continue
            if (h is PointHazard && h.kind == HazardKind.ICING_POINT && !h.meta.frysriskGaller()) continue
            val d = distanceM(h, lon, lat)
            if (d > MAX_M) continue
            if (narmast == null || d < narmast) narmast = d
            when (h) {
                is SegmentHazard -> if (h.line.isNotEmpty() && halka.size < 60) halka.add(h.line[h.line.size / 2])
                is PointHazard -> (if (h.kind == HazardKind.ICING_POINT) frysrisk else ovrigt).let { if (it.size < 60) it.add(doubleArrayOf(h.lon, h.lat)) }
                else -> {}
            }
        }
        val radie = kartradieM(narmast)
        val mPerLon = 111_320.0 * Math.cos(Math.toRadians(lat))
        val dLat = (62.5 - lat) * 111_320.0; val dLon = (16.5 - lon) * mPerLon
        val langd = Math.max(1.0, Math.hypot(dLat, dLon))
        val flytt = Math.min(0.4 * radie, langd)
        val mittLat = lat + flytt * dLat / langd / 111_320.0; val mittLon = lon + flytt * dLon / langd / mPerLon
        val halv = 1.15 * radie
        return Kartbild(halka, frysrisk, ovrigt, mittLat - halv / 111_320.0, mittLon - halv / mPerLon,
            mittLat + halv / 111_320.0, mittLon + halv / mPerLon)
    }

    fun distanceM(h: Hazard, lon: Double, lat: Double): Double = when (h) {
        is PointHazard -> Geo.haversineM(lon, lat, h.lon, h.lat)
        is SegmentHazard -> h.line.minOf { Geo.haversineM(lon, lat, it[0], it[1]) }
        is KandidatHazard -> h.points.minOf { Geo.haversineM(lon, lat, it[0], it[1]) }
        is SmavagHazard -> h.warn.mapNotNull { h.points.getOrNull(it) }.minOfOrNull { Geo.haversineM(lon, lat, it[0], it[1]) }
            ?: Double.POSITIVE_INFINITY
        is ViltstrackaHazard -> h.line.minOfOrNull { Geo.haversineM(lon, lat, it[0], it[1]) } ?: Double.POSITIVE_INFINITY
    }

    /** Detaljrad, eller null när källraden räcker (vilt/olycka). */
    fun secondary(h: Hazard): String? = when (h) {
        is SegmentHazard -> h.meta.info.firstOrNull()
        is KandidatHazard -> null
        is SmavagHazard -> null
        is ViltstrackaHazard -> null
        is PointHazard -> when (h.kind) {
            HazardKind.ICING_POINT -> buildString {
                val t = h.meta.surfaceTempC
                if (t != null) append(("%.1f°".format(t)).let { if (t >= 0) "+$it" else it }.replace('.', ','))
                else append("Nära noll")
                if (h.meta.moisture) append(" och vått")
            }
            HazardKind.CAMERA -> h.meta.speedLimitKmh?.let { "$it km/h" }
            else -> null
        }
    }

    fun distText(m: Double): String =
        if (m < 950) "${((m / 50).roundToInt() * 50).coerceAtLeast(50)} m"
        else if (m >= 9950) "%.0f km".format(m / 1000)   // from 10 km without a decimal, as on iPhone
        else "%.1f km".format(m / 1000).replace('.', ',')
}
