package se.halkvakt.app

import android.app.ApplicationExitInfo
import org.junit.Assert.assertEquals
import org.junit.Test

/** DECISIONS #1201: the word for why a guard pass was interrupted, out of what Android wrote about the app's deaths. */
class AvbrottsskalTest {
    private val t0 = 1_800_000_000_000L
    private val minut = 60_000L
    private val dygn = 86_400_000L

    /** A phone that started a day before the pass, with an app last updated a week before it. */
    private fun ord(vararg p: Avbrottsskal.Post, telefonStart: Long = t0 - dygn, uppdaterad: Long? = t0 - 7 * dygn, minneSkiljs: Boolean = true) =
        Avbrottsskal.ord(t0, p.toList(), telefonStart, uppdaterad, minneSkiljs)
    private fun dod(skal: Int, efter: Long = 10 * minut, status: Int = 0) = Avbrottsskal.Post(t0 + efter, skal, status)

    /** Every reason Android has, by its number, so that a word cannot move to another reason unseen. */
    @Test fun everyReasonHasItsWord() {
        val vantat = mapOf(
            0 to "annat", 1 to "annat", 2 to "signal", 3 to "minne", 4 to "krasch", 5 to "krasch", 6 to "anr", 7 to "krasch",
            8 to "behorighet", 9 to "resurser", 10 to "tvangsstopp", 11 to "annat", 12 to "beroende", 13 to "system", 14 to "frys",
            15 to "annat", 16 to "uppdaterad", 17 to "minne", 18 to "resurser", 99 to "annat",
        )
        for ((skal, o) in vantat) assertEquals("skäl $skal", o, ord(dod(skal)))
    }

    /** A phone that cannot report a memory kill writes it as signal 9. Another signal is never memory. */
    @Test fun aKillThatMayBeMemoryIsKeptApart() {
        assertEquals("minne_trolig", ord(dod(ApplicationExitInfo.REASON_SIGNALED, status = 9), minneSkiljs = false))
        assertEquals("signal", ord(dod(ApplicationExitInfo.REASON_SIGNALED, status = 9), minneSkiljs = true))
        assertEquals("signal", ord(dod(ApplicationExitInfo.REASON_SIGNALED, status = 15), minneSkiljs = false))
    }

    /** Before Android 14 an update is written as a force stop: the app dies, and is updated within a minute. */
    @Test fun anUpdateIsNotAForceStop() {
        val stopp = dod(ApplicationExitInfo.REASON_USER_REQUESTED)
        assertEquals("uppdaterad", ord(stopp, uppdaterad = stopp.tid))
        assertEquals("uppdaterad", ord(stopp, uppdaterad = stopp.tid + minut))
        assertEquals("uppdaterad", ord(stopp, uppdaterad = stopp.tid - 10_000))
        assertEquals("en uppdatering senare samma dag", "tvangsstopp", ord(stopp, uppdaterad = stopp.tid + minut + 1))
    }
    /** The emulator test found it on 31/12: a stop two minutes after the installation was counted as an update. */
    @Test fun aForceStopSoonAfterAnUpdateIsAForceStop() {
        val stopp = dod(ApplicationExitInfo.REASON_USER_REQUESTED)
        assertEquals("tvangsstopp", ord(stopp, uppdaterad = stopp.tid - 10_001))
        assertEquals("tvangsstopp", ord(stopp, uppdaterad = stopp.tid - 2 * minut))
        assertEquals("Android 14 skiljer dem själv", "tvangsstopp", ord(stopp, uppdaterad = null))
    }

    /** Android gives the newest first. The pass died with the oldest death after it began, not with what came later. */
    @Test fun theOldestDeathAfterTheStartIsThePass() = assertEquals("minne", ord(
        dod(ApplicationExitInfo.REASON_OTHER, 90 * minut), dod(ApplicationExitInfo.REASON_CRASH, 40 * minut),
        dod(ApplicationExitInfo.REASON_LOW_MEMORY, 12 * minut), dod(ApplicationExitInfo.REASON_ANR, -1)))
    @Test fun aDeathBeforeThePassSaysNothing() = assertEquals("okand", ord(dod(ApplicationExitInfo.REASON_CRASH, -1)))
    @Test fun aDeathInTheSameMillisecondCounts() = assertEquals("krasch", ord(dod(ApplicationExitInfo.REASON_CRASH, 0)))
    @Test fun noDeathAtAllIsUnknown() = assertEquals("okand", ord())

    /** The phone started again after the pass began. What died after that was not the pass. */
    @Test fun aPhoneThatStartedAgain() {
        val start = t0 + 60 * minut
        assertEquals("telefonen", ord(telefonStart = start))
        assertEquals("telefonen", ord(dod(ApplicationExitInfo.REASON_OTHER, 61 * minut), telefonStart = start))
        assertEquals("död före omstarten", "minne", ord(dod(ApplicationExitInfo.REASON_OTHER, 61 * minut),
            dod(ApplicationExitInfo.REASON_LOW_MEMORY, 30 * minut), telefonStart = start))
        assertEquals("omstart före passet", "okand", ord(telefonStart = t0))
    }

    /** DECISIONS #1211: how long the guard was gone, from the death to the start that found it. */
    @Test fun howLongTheGuardWasGone() {
        val vantat = mapOf(0L to "under1", minut - 1 to "under1", minut to "1-5", 5 * minut - 1 to "1-5", 5 * minut to "5-30",
            30 * minut - 1 to "5-30", 30 * minut to "over30", 3 * dygn to "over30")
        for ((ms, o) in vantat) assertEquals("$ms ms", o, Avbrottsskal.borta(t0, t0 + ms))
        assertEquals("ingen död att räkna från", "okand", Avbrottsskal.borta(null, t0))
        assertEquals("klockan ställd bakåt", "okand", Avbrottsskal.borta(t0, t0 - 1))
    }

    /** The time is counted from the death that took the pass, not from a later one. */
    @Test fun theTimeIsCountedFromTheDeathThatTookThePass() {
        val poster = listOf(dod(ApplicationExitInfo.REASON_OTHER, 90 * minut), dod(ApplicationExitInfo.REASON_LOW_MEMORY, 12 * minut),
            dod(ApplicationExitInfo.REASON_ANR, -1))
        assertEquals(t0 + 12 * minut, Avbrottsskal.doden(t0, poster, t0 - dygn)?.tid)
        assertEquals("en död efter telefonens omstart är inte passets", null, Avbrottsskal.doden(t0, poster, t0 + 5 * minut))
    }
}
