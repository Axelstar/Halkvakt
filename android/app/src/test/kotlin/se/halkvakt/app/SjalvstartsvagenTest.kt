// DECISIONS #1184: the way from "Slå på självstart" to a self-start that is on. The faults were found on an emulator 25/12 with 0.4.6.
package se.halkvakt.app

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import se.halkvakt.app.Sjalvstartsvagen.Steg

class SjalvstartsvagenTest {
    private fun nasta(exakt: Boolean = true, rorelse: Boolean = true, rorelseFragas: Boolean = true, alltid: Boolean = true, alltidFragas: Boolean = true) =
        Sjalvstartsvagen.nasta(exakt, rorelse, rorelseFragas, alltid, alltidFragas)

    /** The driver who chose "När du använder appen" and presses the notice: Android's own page, not the phone's settings. */
    @Test fun utanAlltidOppnasAndroidsEgetVal() {
        assertEquals(Steg.FRAGA_ALLTID, nasta(alltid = false))
        assertEquals(Steg.INSTALLNINGAR, nasta(alltid = false, alltidFragas = false), "Android has stopped asking after two no")
    }

    @Test fun rorelsenForstOchAlltidSist() {
        assertEquals(Steg.FRAGA_RORELSE, nasta(rorelse = false, alltid = false))
        assertEquals(Steg.FRAGA_RORELSE, nasta(rorelse = false), "as before: Alltid given, movement never asked")
        assertEquals(Steg.INSTALLNINGAR, nasta(rorelse = false, rorelseFragas = false, alltid = false))
        assertEquals(Steg.INSTALLNINGAR, nasta(rorelse = false, rorelseFragas = false))
    }

    @Test fun alltGivetSlarPa() = assertEquals(Steg.SLA_PA, nasta())

    @Test fun utanExaktPlatsGarVagenGenomInstallningarna() {
        assertEquals(Steg.INSTALLNINGAR, nasta(exakt = false))
        assertEquals(Steg.INSTALLNINGAR, nasta(exakt = false, rorelse = false, alltid = false))
    }

    /** 0.4.6: with a no to Nearby devices the toggle asked again at every press and never turned on. */
    @Test fun vippanFragarOmBluetoothHogstEnGang() {
        assertTrue(Sjalvstartsvagen.vippanFragarBluetooth(beviljad = false, krav = false, fragad = false), "never asked")
        assertFalse(Sjalvstartsvagen.vippanFragarBluetooth(beviljad = false, krav = false, fragad = true), "a no goes on")
        assertFalse(Sjalvstartsvagen.vippanFragarBluetooth(beviljad = true, krav = false, fragad = false))
        assertTrue(Sjalvstartsvagen.vippanFragarBluetooth(beviljad = false, krav = true, fragad = true), "the switch enheter_ej_krav off: required, as before #1162")
        assertFalse(Sjalvstartsvagen.vippanFragarBluetooth(beviljad = true, krav = true, fragad = true))
    }

    @Test fun slasPaVidAterkomstBaraNarForarenTrycktOchAlltArGivet() {
        assertTrue(Sjalvstartsvagen.slasPaVidAterkomst(onskad = true, saknas = false, pa = false))
        assertFalse(Sjalvstartsvagen.slasPaVidAterkomst(onskad = false, saknas = false, pa = false), "never pressed, or turned off by hand")
        assertFalse(Sjalvstartsvagen.slasPaVidAterkomst(onskad = true, saknas = true, pa = false), "came back without choosing")
        assertFalse(Sjalvstartsvagen.slasPaVidAterkomst(onskad = true, saknas = false, pa = true))
    }
}
