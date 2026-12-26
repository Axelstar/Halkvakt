// THE SELF-START'S FIRST WEEK (DECISIONS #1193, Bengt 26/12). A phone whose self-start is on but never notices the car was
// invisible in the counter: the guard never starts, so nothing is counted. Once per phone, seven days after the self-start was
// turned on, one word says what those days gave:
//   startad  the guard started by itself at least once (the transition, a reading, the car's Bluetooth or the start ring)
//   signal   the phone noticed the car, but the guard never started by itself
//   ingen    neither. The phone never noticed a car, or was never in one: the word cannot tell the two apart
// and ny | tidigare says whether the self-start was turned on for the first time, or had been on before the week began (every
// phone that had it on when this version came). Turned off during the week: nothing is counted, and the week begins again
// when it is turned on.
//
// A SILENT PHONE NEVER SENDS. The counter's queue leaves the phone when the app opens or the car stands still with the guard on,
// and a silent phone does neither. Android therefore runs one job (JobScheduler, no new dependency) when the week is over and
// there is a network. The job counts the word and sends the queue, unless the guard is running: then the guard sends it when the
// car stands still. It runs once per phone and is not a timer. What the week gave is written when it happens and closes after
// seven days, so a late job counts the same thing. Only the word leaves the phone: the times below stay in it.
package se.halkvakt.app

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

object Sjalvstartsveckan {
    const val VECKA_MS = 7 * 86_400_000L
    // The words stand in app-raknare's whitelist as well (test/sjalvstartsveckan-ord.test.ts).
    const val SLAG_NY = "ny"
    const val SLAG_TIDIGARE = "tidigare"
    const val UTFALL_STARTAD = "startad"
    const val UTFALL_SIGNAL = "signal"
    const val UTFALL_INGEN = "ingen"

    private const val JOBB = 1193
    private const val PREFS = "sjalvstartsveckan"
    private const val BORJAN = "borjan"     // epoch ms, stays on the phone
    private const val NY = "ny"
    private const val SIGNAL = "signal"
    private const val STARTAD = "startad"
    private const val RAKNAD = "raknad"

    // Pure rules, tested in SjalvstartsveckanTest.
    fun iVeckan(borjan: Long, nu: Long): Boolean = borjan > 0L && nu - borjan < VECKA_MS
    fun over(borjan: Long, nu: Long): Boolean = borjan > 0L && nu - borjan >= VECKA_MS
    fun egenStart(vag: String?): Boolean = vag in Raknare.NEJ_VAGAR
    fun ord(ny: Boolean, signal: Boolean, startad: Boolean): String =
        "${if (ny) SLAG_NY else SLAG_TIDIGARE}_" + when { startad -> UTFALL_STARTAD; signal -> UTFALL_SIGNAL; else -> UTFALL_INGEN }

    /** The self-start is on (AutostartManager.registerTransitions: turned on, app opened, phone restarted, app updated). Begins the
     *  week once, and puts the job back if Android has dropped it. Without Alltid the self-start cannot work and no week begins. */
    fun borja(ctx: Context, ny: Boolean) {
        val p = ctx.getSharedPreferences(PREFS, 0)
        if (p.getBoolean(RAKNAD, false) || !AutostartManager.bakgrundsplatsOk(ctx)) return
        val nu = System.currentTimeMillis()
        if (p.getLong(BORJAN, 0L) == 0L) p.edit().putLong(BORJAN, nu).putBoolean(NY, ny).apply()
        val js = ctx.getSystemService(JobScheduler::class.java)
        if (js.getPendingJob(JOBB) != null) return
        js.schedule(JobInfo.Builder(JOBB, ComponentName(ctx, SjalvstartsveckanJobb::class.java))
            .setMinimumLatency((p.getLong(BORJAN, nu) + VECKA_MS - nu).coerceAtLeast(0L))
            .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
            .setPersisted(true)   // survives a restart of the phone
            .build())
    }

    /** The driver turned the self-start off: that week says nothing. */
    fun avbryt(ctx: Context) {
        val p = ctx.getSharedPreferences(PREFS, 0)
        if (p.getBoolean(RAKNAD, false)) return
        p.edit().clear().apply()
        ctx.getSystemService(JobScheduler::class.java).cancel(JOBB)
    }

    fun signal(ctx: Context) = skriv(ctx, SIGNAL)
    fun startad(ctx: Context) = skriv(ctx, STARTAD)
    private fun skriv(ctx: Context, vad: String) {
        val p = ctx.getSharedPreferences(PREFS, 0)
        if (!p.getBoolean(vad, false) && iVeckan(p.getLong(BORJAN, 0L), System.currentTimeMillis())) p.edit().putBoolean(vad, true).apply()
    }

    /** The job. True = Android should try again later: the queue did not get away, or the phone's clock has been set back. */
    suspend fun rakna(ctx: Context): Boolean {
        val p = ctx.getSharedPreferences(PREFS, 0)
        if (!p.getBoolean(RAKNAD, false)) {
            val borjan = p.getLong(BORJAN, 0L)
            if (borjan == 0L) return false
            if (!over(borjan, System.currentTimeMillis())) return true
            p.edit().putBoolean(RAKNAD, true).commit()   // before the word: once per phone, also if the process dies here
            Raknare.sjalvstartsvecka(ctx, ord(p.getBoolean(NY, false), p.getBoolean(SIGNAL, false), p.getBoolean(STARTAD, false)))
        }
        if (GuardService.running) return false   // never while driving; the guard sends the queue when the car stands still
        Raknare.flush(ctx)
        return Prefs.raknareKo(ctx).first().isNotEmpty()
    }
}

class SjalvstartsveckanJobb : JobService() {
    private var arbete: Job? = null

    override fun onStartJob(params: JobParameters): Boolean {
        arbete = CoroutineScope(Dispatchers.IO).launch {
            val igen = runCatching { Sjalvstartsveckan.rakna(applicationContext) }.getOrDefault(true)
            jobFinished(params, igen)
        }
        return true
    }

    /** Android takes the job back (the network went away): try again later. */
    override fun onStopJob(params: JobParameters): Boolean { arbete?.cancel(); return true }
}
