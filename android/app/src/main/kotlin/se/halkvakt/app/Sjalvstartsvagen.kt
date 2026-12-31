// THE WAY TO THE SELF-START FROM THE BUTTON "Slå på självstart" (DECISIONS #1184): which of Android's dialogs or pages comes
// next, and when the self-start turns on by itself. Pure rules without Android, tested in SjalvstartsvagenTest. The dialogs are
// requested in MainActivity (sjalvstartAtgard), and the button's label follows the same rule (sjalvstartDirekt).
package se.halkvakt.app

object Sjalvstartsvagen {
    enum class Steg { SLA_PA, FRAGA_RORELSE, FRAGA_ALLTID, INSTALLNINGAR }

    /**
     * Movement first and Alltid last: the explanation before Alltid says "Sista steget", and a self-start that turns on when
     * the driver comes back needs nothing more even if Android closed the app behind its own page. INSTALLNINGAR (the phone's
     * page for the app) only where Android no longer asks, and for the exact location, which has its own way in the app.
     */
    fun nasta(exakt: Boolean, rorelse: Boolean, rorelseFragas: Boolean, alltid: Boolean, alltidFragas: Boolean): Steg = when {
        !exakt -> Steg.INSTALLNINGAR
        !rorelse -> if (rorelseFragas) Steg.FRAGA_RORELSE else Steg.INSTALLNINGAR
        !alltid -> if (alltidFragas) Steg.FRAGA_ALLTID else Steg.INSTALLNINGAR
        else -> Steg.SLA_PA
    }

    /** The car's Bluetooth is an extra way in, not a requirement (DECISIONS #1162): the toggle asks about it once. Asked every
     *  time, a no brought the same dialog back at every press, and the self-start could not be turned on (0.4.6). */
    fun vippanFragarBluetooth(beviljad: Boolean, krav: Boolean, fragad: Boolean): Boolean = !beviljad && (krav || !fragad)

    /** The button in the box behind a kommun notice (KommunRuta, DECISIONS #1200): when the guard cannot start by itself, and the
     *  driver has not turned the self-start off by hand. */
    fun rutansKnapp(pa: Boolean, saknas: Boolean, avslagenForHand: Boolean): Boolean = (!pa || saknas) && !avslagenForHand

    /** Back in the app with everything given: on, if the driver has pressed the button and the self-start is still off. */
    fun slasPaVidAterkomst(onskad: Boolean, saknas: Boolean, pa: Boolean): Boolean = onskad && !saknas && !pa
}
