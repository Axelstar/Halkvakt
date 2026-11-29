// Ej bil, ihågkommet (DECISIONS #987): samma prov som EjbilTests.swift. Motorn ensam tiger på ett läge över 160 km/h eller
// 1 500 m; proven gäller lägena däremellan, som ser ut som en bil.
package se.halkvakt.engine

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class EjbilTest {
    /** Meter norr om en punkt nära Arlanda, som latitud. */
    private fun lat(m: Double) = 59.65 + m / 111_320

    /** Kör [s] sekunder i [kmh] från [t0], ett läge i sekunden, och svarar med vad regeln sa på det sista läget. */
    private fun kor(e: Ejbil, t0: Double, s: Int, kmh: Double, franM: Double = 0.0): Boolean {
        var tyst = false
        for (i in 0 until s) tyst = e.onFix(t0 + i, 17.92, lat(franM + kmh / 3.6 * i), kmh)
        return tyst
    }

    @Test fun enBilTystasAldrig() {
        val e = Ejbil()
        for (i in 0 until 600) assertFalse(e.onFix(i.toDouble(), 17.92, lat(110 / 3.6 * i), 110.0), "sekund $i")
        assertNull(e.sedan)
    }

    @Test fun ettKastatLageIEnBilLaserInte() {
        val e = Ejbil()
        kor(e, 0.0, 60, 110.0)
        // Ett läge kastat 2 km fram, sedan är bilen tillbaka på sin väg.
        assertTrue(e.onFix(60.0, 17.92, lat(110 / 3.6 * 60 + 2000), 110.0), "det kastade läget är självt tyst")
        assertFalse(e.onFix(61.0, 17.92, lat(110 / 3.6 * 61), 110.0))
        assertNull(e.sedan)
    }

    @Test fun ettFelForstaLageEfterEnTunnelLaserInte() {
        // DECISIONS #990. Sextio sekunder i en tunnel i 110 km/h, och det första läget efteråt ligger kvar vid mynningen.
        val e = Ejbil()
        kor(e, 0.0, 61, 110.0)
        assertFalse(e.onFix(120.0, 17.92, lat(110 / 3.6 * 60), 110.0))
        for (i in 121..300) assertFalse(e.onFix(i.toDouble(), 17.92, lat(110 / 3.6 * i), 110.0), "sekund $i")
        assertNull(e.sedan)
    }

    @Test fun enUddaFartIEnBilLaserInte() {
        val e = Ejbil()
        kor(e, 0.0, 60, 110.0)
        assertTrue(e.onFix(60.0, 17.92, lat(110 / 3.6 * 60), 240.0))
        assertFalse(e.onFix(61.0, 17.92, lat(110 / 3.6 * 61), 110.0))
        assertNull(e.sedan)
    }

    // Flygningen: starten låser regeln, kabinen tappar GPS:en, och en kvart senare kommer ett läge som ser ut som en bil —
    // 90 km/h, ingen höjd. Det ska vara tyst.
    @Test fun ettBillikaLageIKabinenArTystEfterStarten() {
        val e = Ejbil()
        kor(e, 0.0, 20, 280.0)
        assertNotNull(e.sedan, "två lägen över 160 km/h låser regeln")
        assertTrue(e.onFix(900.0, 16.5, 58.4, 90.0))
        assertTrue(e.onFix(901.0, 16.5, 58.4002, 90.0))
    }

    // Samma utan någon fart över gränsen: fartfältet säger 90 hela tiden, men lägena rör sig som ett flygplan.
    @Test fun lagenSomRorSigSomEttFlygplanLaserRegelnVadFartenAnSager() {
        val e = Ejbil()
        var tyst = false
        for (i in 0 until 60) tyst = e.onFix(i.toDouble(), 17.92, lat(800 / 3.6 * i), 90.0)
        assertTrue(tyst)
        assertNotNull(e.sedan)
    }

    @Test fun glesaLagenIKabinenLaserOcksaRegeln() {
        val e = Ejbil()
        var tyst = false
        // Ett läge var 40:e sekund, 800 km/h över marken, ingen fart och ingen höjd.
        for (i in 0 until 4) tyst = e.onFix(i * 40.0, 17.92, lat(800 / 3.6 * i * 40), null)
        assertTrue(tyst)
        assertNotNull(e.sedan)
    }

    @Test fun tvaMinuterAvBillagenOppnarRegelnIgen() {
        val e = Ejbil()
        kor(e, 0.0, 20, 280.0)
        assertTrue(kor(e, 4000.0, 120, 40.0), "119 s räcker inte")
        assertFalse(e.onFix(4120.0, 17.92, lat(40 / 3.6 * 120), 40.0))
        assertNull(e.sedan)
    }

    @Test fun ettGlappBorjarOmDeTvaMinuterna() {
        val e = Ejbil()
        kor(e, 0.0, 20, 280.0)
        kor(e, 4000.0, 100, 40.0)
        // 30 s utan läge, sedan 100 s till: de första 100 s räknas inte.
        assertTrue(kor(e, 4130.0, 100, 40.0, franM = 1500.0))
        assertNotNull(e.sedan)
    }

    @Test fun lagenUtanEgenFartOppnarInteRegeln() {
        val e = Ejbil()
        kor(e, 0.0, 20, 280.0)
        var tyst = false
        for (i in 0 until 300) tyst = e.onFix(4000.0 + i, 17.92, lat(i * 10.0), null)
        assertTrue(tyst)
    }

    @Test fun regelnOppnarAvSigSjalvEfterTvaTimmar() {
        val e = Ejbil()
        kor(e, 0.0, 20, 280.0)
        assertFalse(e.onFix(19 + Ejbil.HALL_S + 1, 13.0, 55.6, 50.0))
        assertNull(e.sedan)
    }

    @Test fun appenAterstallerEnLastRegelEfterEnOmstart() {
        val e = Ejbil(sedan = 1000.0)
        assertTrue(e.onFix(1600.0, 16.5, 58.4, 90.0))
    }
}
