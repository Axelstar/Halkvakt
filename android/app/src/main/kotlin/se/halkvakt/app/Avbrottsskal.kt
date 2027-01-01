// WHY A GUARD PASS WAS INTERRUPTED (DECISIONS #1201, Bengt 31/12). The counter has known since #787 that a pass never got its end
// (resa_slut ...:avbruten): the app's process died under it. It never knew why. Android 11 and later keep the reason
// (ApplicationExitInfo), so the start that finds the unfinished pass asks for it and counts ONE word. The words:
//   minne          Android needed the memory for something else
//   minne_trolig   the process was killed the way a memory kill looks, on a phone that cannot tell the two apart
//   signal         the process was killed from outside, and the phone says it was not for the memory
//   krasch         the app crashed, or could not be initialized
//   anr            the app stopped answering
//   resurser       Android found that the app used too much
//   tvangsstopp    force stop, by the driver in the phone's settings or by something else in the phone that may do it
//   uppdaterad     the app was updated while the guard was on
//   beroende       another app that ours was using died and took ours with it
//   behorighet     a permission was changed while the guard was on
//   frys           Android had frozen the app and it was woken in a way that is not allowed
//   system         Android's own reason, without a word of its own
//   annat          a reason that is not in this list
//   telefonen      the phone started again after the pass began and no reason is left: it was switched off, restarted or ran out of
//                  battery. Android forgets the latest reasons at a restart (measured on Android 14, 31/12: all of the last two
//                  minutes'), so a pass that died of something else shortly before the restart gets this word too
//   dubbelstart    nothing died: the guard was started again before the pass had got its end
//   saknas         Android 10 or older keeps no reason
//   okand          Android has no reason for the time of the pass
// After the reason stands how long the guard was gone (DECISIONS #1211), from the death to the start that found it: under1 | 1-5 | 5-30 |
// over30 minutes, or okand when no death is left to count from (telefonen, dubbelstart, saknas, okand). A long time may be a parked
// car: if Android did not restart the guard, the next start is the driver's next trip.
// One word per interrupted pass, so the sum of avbrott is the sum of resa_slut ...:avbruten in every version that has the word.
//
// Only the word leaves the phone. Android's own text about the death, its time and how the app was seen just then stay here.
package se.halkvakt.app

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import android.os.SystemClock

object Avbrottsskal {
    // The words stand in app-raknare's whitelist as well (test/avbrott-ord.test.ts).
    const val MINNE = "minne"
    const val MINNE_TROLIG = "minne_trolig"
    const val SIGNAL = "signal"
    const val KRASCH = "krasch"
    const val ANR = "anr"
    const val RESURSER = "resurser"
    const val TVANGSSTOPP = "tvangsstopp"
    const val UPPDATERAD = "uppdaterad"
    const val BEROENDE = "beroende"
    const val BEHORIGHET = "behorighet"
    const val FRYS = "frys"
    const val SYSTEM = "system"
    const val ANNAT = "annat"
    const val TELEFONEN = "telefonen"
    const val DUBBELSTART = "dubbelstart"
    const val SAKNAS = "saknas"
    const val OKAND = "okand"

    /** One death as Android wrote it: when (epoch ms), the reason and, for a signal, which one. */
    data class Post(val tid: Long, val skal: Int, val status: Int = 0)

    private const val SIGKILL = 9
    /** Before Android 14 an update is written as a force stop. The app dies first and is updated within a minute; a stop that comes
     *  after the update, soon or late, is a stop. */
    private val UPPDATERING_MS = -10_000L..60_000L

    /**
     * The death that took the pass that began at [t0]: the OLDEST after it began. Android restarts the guard, or wakes the app for
     * something else, and that process can die too before the next pass begins. A death after the phone started again
     * ([telefonStart]) is never the pass's own.
     */
    fun doden(t0: Long, poster: List<Post>, telefonStart: Long): Post? =
        poster.filter { it.tid >= t0 && (telefonStart <= t0 || it.tid < telefonStart) }.minByOrNull { it.tid }

    /** How long the guard was gone: from the death at [dod] to now, in four groups (DECISIONS #1211). */
    fun borta(dod: Long?, nu: Long): String = when {
        dod == null || nu < dod -> OKAND
        nu - dod < 60_000L -> "under1"
        nu - dod < 5 * 60_000L -> "1-5"
        nu - dod < 30 * 60_000L -> "5-30"
        else -> "over30"
    }

    /**
     * The word for the reason. [uppdaterad]: when the app was last updated, or null on a phone that writes an update as a reason of
     * its own. [minneSkiljs]: the phone reports memory kills as such.
     */
    fun ord(t0: Long, poster: List<Post>, telefonStart: Long, uppdaterad: Long?, minneSkiljs: Boolean): String {
        val p = doden(t0, poster, telefonStart) ?: return if (telefonStart > t0) TELEFONEN else OKAND
        return when (p.skal) {
            ApplicationExitInfo.REASON_LOW_MEMORY, 17 -> MINNE   // 17 = MEMORY_LIMITER, not in the SDK we build with
            ApplicationExitInfo.REASON_SIGNALED -> if (p.status == SIGKILL && !minneSkiljs) MINNE_TROLIG else SIGNAL
            ApplicationExitInfo.REASON_CRASH, ApplicationExitInfo.REASON_CRASH_NATIVE,
            ApplicationExitInfo.REASON_INITIALIZATION_FAILURE -> KRASCH
            ApplicationExitInfo.REASON_ANR -> ANR
            ApplicationExitInfo.REASON_EXCESSIVE_RESOURCE_USAGE, 18 -> RESURSER   // 18 = ANOMALY, as above
            ApplicationExitInfo.REASON_USER_REQUESTED ->
                if (uppdaterad != null && uppdaterad - p.tid in UPPDATERING_MS) UPPDATERAD else TVANGSSTOPP
            ApplicationExitInfo.REASON_PACKAGE_UPDATED -> UPPDATERAD
            ApplicationExitInfo.REASON_DEPENDENCY_DIED -> BEROENDE
            ApplicationExitInfo.REASON_PERMISSION_CHANGE -> BEHORIGHET
            ApplicationExitInfo.REASON_FREEZER -> FRYS
            ApplicationExitInfo.REASON_OTHER -> SYSTEM
            else -> ANNAT
        }
    }

    /** Asks Android about the pass that began at [t0]: the reason, and how long the guard was gone. No permission is needed for the
     *  app's own deaths. */
    fun las(ctx: Context, t0: Long): Pair<String, String> {
        if (Build.VERSION.SDK_INT < 30) return SAKNAS to OKAND
        return runCatching {
            val poster = ctx.getSystemService(ActivityManager::class.java).getHistoricalProcessExitReasons(ctx.packageName, 0, 0)
                .filter { it.processName == ctx.packageName }.map { Post(it.timestamp, it.reason, it.status) }
            val nu = System.currentTimeMillis()
            val telefonStart = nu - SystemClock.elapsedRealtime()
            ord(t0, poster, telefonStart,
                if (Build.VERSION.SDK_INT >= 34) null else ctx.packageManager.getPackageInfo(ctx.packageName, 0).lastUpdateTime,
                ActivityManager.isLowMemoryKillReportSupported()) to borta(doden(t0, poster, telefonStart)?.tid, nu)
        }.getOrDefault(OKAND to OKAND)
    }
}
