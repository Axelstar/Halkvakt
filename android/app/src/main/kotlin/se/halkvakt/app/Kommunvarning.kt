// The rules for the kommun warnings (variant 2; Malin's yes 3/12 2026). Pure logic without Android, tested in KommunvarningTest.
// Three separate states, stored separately: (A) notifications allowed in the phone, (B) the kommun is shared (the consent),
// (C) the toggle Varningar inom kommunen. A kommun warning is sent only when A, B and C are true.
//   1. Approving in the sheet sets B and C.           4. Turning B off turns the warnings off: the toggle shows off.
//   2. C is never on without B: the toggle then       5. The server must not send when C is off (Platsdelning.kt: the
//      opens the sheet, never Integritet.                field varn tells the server).
//   3. C can be turned off without B.                 6. "Inte nu" changes nothing.
// The words live in Ord.kt.
package se.halkvakt.app

object Kommunvarning {
    data class Lage(val notiser: Boolean, val delar: Boolean, val reglage: Boolean) {
        /** A, B and C. */
        val skickas: Boolean get() = notiser && delar && reglage
    }

    enum class Tryck { STANG_AV, SLA_PA, BLADET, NOTISERNA }

    /** The toggle as the settings show it: on or off, the line under it (yellow when the phone's own setting is in the way) and
     *  what one tap does. NOTISERNA = Android's notification dialog when it may still be shown, otherwise the phone's settings. */
    data class Rad(val pa: Boolean, val text: String, val gul: Boolean, val tryck: Tryck)

    fun rad(l: Lage): Rad = when {
        !l.delar -> Rad(false, Ord.REGLAGE_KRAVER, true, Tryck.BLADET)
        !l.notiser -> Rad(false, Ord.AV_I_TELEFONEN, true, Tryck.NOTISERNA)
        l.reglage -> Rad(true, Ord.REGLAGE_PA, false, Tryck.STANG_AV)
        else -> Rad(false, Ord.REGLAGE_AV, false, Tryck.SLA_PA)
    }

    /** Rule 1: one tap in the sheet. */
    fun godkann(l: Lage) = l.copy(delar = true, reglage = true)
    /** Rule 4: Dela min kommun turned off. */
    fun slutaDela(l: Lage) = l.copy(delar = false, reglage = false)
    /** Rules 2 and 3: the toggle itself only changes C, and only where the kommun is shared and notifications are allowed. */
    fun tryck(l: Lage): Lage = when (rad(l).tryck) {
        Tryck.STANG_AV -> l.copy(reglage = false)
        Tryck.SLA_PA -> l.copy(reglage = true)
        Tryck.BLADET, Tryck.NOTISERNA -> l
    }

    /* ---------- The start page's box "För bästa upplevelse" and the sheets behind it ---------- */

    enum class Sak(val titel: String, val text: String) {
        ALLTID("Plats: Alltid.", "Vakten startar själv."),
        /** DECISIONS #1170: the phone has given everything and only the toggle is off; "Plats: Alltid." was untrue then. */
        SJALVSTART("Självstart på.", "Vakten startar själv."),
        NOTISER("Notiser på.", "Varningar på skärmen."),
        KOMMUN("Dela din kommun.", "Varningar inom kommunen."),
    }

    /** PLATSEN is the sheet on the start page of a phone without the location; the others follow what is missing (blad). */
    enum class Blad { KOMMUN, NOTISER, SJALVSTART, SJALVSTART_OCH_NOTISER, SJALVSTART_NOTISER_OCH_KOMMUN, SJALVSTART_OCH_KOMMUN, PLATSEN }

    /** One row per thing that is missing. delar = null where the build does not ask about the kommun. A driver who shares the
     *  kommun and has turned the toggle off has chosen that: nothing is missing. */
    fun saknas(sjalvstart: Boolean, notiser: Boolean, delar: Boolean?, behorigheterOk: Boolean = false): List<Sak> = buildList {
        if (!sjalvstart) add(if (behorigheterOk) Sak.SJALVSTART else Sak.ALLTID)
        if (!notiser) add(Sak.NOTISER)
        if (delar == false) add(Sak.KOMMUN)
    }

    /** The sheet behind the ⓘ, as the board maps them. Without the self-start it is always one of the self-start sheets.
     *  null when nothing is missing: then there is no box. */
    fun blad(saknas: List<Sak>): Blad? = when {
        saknas.isEmpty() -> null
        saknas == listOf(Sak.KOMMUN) -> Blad.KOMMUN
        Sak.ALLTID !in saknas && Sak.SJALVSTART !in saknas -> Blad.NOTISER
        Sak.NOTISER in saknas -> if (Sak.KOMMUN in saknas) Blad.SJALVSTART_NOTISER_OCH_KOMMUN else Blad.SJALVSTART_OCH_NOTISER
        Sak.KOMMUN in saknas -> Blad.SJALVSTART_OCH_KOMMUN
        else -> Blad.SJALVSTART
    }

    /** The link at the bottom of the box. */
    fun lank(saknas: List<Sak>): String = if (saknas == listOf(Sak.KOMMUN)) Ord.GODKANN else Ord.GA_TILL_INSTALLNINGAR
}
