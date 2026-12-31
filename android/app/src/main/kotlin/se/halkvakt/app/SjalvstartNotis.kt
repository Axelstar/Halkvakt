// THE SELF-START NOTICE AFTER AN UPDATE (DECISIONS #1164, Bengt's proposal 3, 19/12). At least 450 of the 1 302 phones that
// kept the app have never turned the self-start on, and they hear nothing unless the driver opens the app and presses start.
// Once, right after an update from Play (MY_PACKAGE_REPLACED, BootReceiver), a phone whose self-start is off gets one notice.
// Once more with the update to 0.4.7 (DECISIONS #1184), for the phones the notice in 0.4.6 did not lead all the way.
// And one last time, with its own words, for a driver who tapped that notice and still did not get the self-start on
// (DECISIONS #1200): the next update shows it. A driver who let the notice be gets no more.
// Its tap opens the page Start, where the toggle asks directly (DECISIONS #1162). The phone decides alone whether to show it.
// Counted since DECISIONS #1185, three words in the anonymous counter: the notice was shown, it was tapped, and the self-start
// was turned on after the tap. "visad" is queued by the receiver and leaves the phone when the app is next opened (Raknare
// never sends from the background, and on these phones the guard does not start by itself): a phone that never opens the app
// is never counted, so the word is a floor. The other two happen with the app open and are sent at once.
package se.halkvakt.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch

object SjalvstartNotis {
    /** Own id: the guard has 1 and 2, Efter resan 3, Spara resan 4, Avresan 5, Kommunnotisen 6, Volymen 7, "Kör du?" 42. */
    private const val NOTIF_ID = 8
    private const val KANAL = "sjalvstart"
    private const val PREFS = "sjalvstart_notis"
    private const val VISAD = "visad_047"   // "visad" in 0.4.6 (#1164): a new name gives every phone that is still off one more notice
    private const val VISAD_IGEN = "visad_igen"   // the last notice, to the driver who tapped and got stuck (#1200)
    const val EXTRA = "sjalvstart_notis"
    private const val EXTRA_IGEN = "sjalvstart_notis_igen"
    // The counter (DECISIONS #1185). What it has seen of this notice is saved under TRYCK; a new notice (a new name for VISAD)
    // gets a new name here too. The words stand in app-raknare's whitelist as well (test/sjalvstartnotis-ord.test.ts).
    private const val TRYCK = "tryck_047"
    private const val TRYCK_IGEN = "tryck_igen"
    const val INGET = 0    // no tap yet
    const val VANTAR = 1   // a tap that found the self-start off: the turn-on is still to count
    const val KLART = 2    // nothing more to count
    const val ORD_VISAD = "visad"
    const val ORD_TRYCKT = "tryckt"
    const val ORD_PA_EFTER = "pa_efter"
    const val RUBRIK = "Halkvakt startar inte av sig själv hos dig"
    const val TEXT = "Tryck för att slå på."
    const val RUBRIK_IGEN = "Självstarten är inte på än"
    const val TEXT_IGEN = "Tryck, så visar Halkvakt vad som är kvar."

    /** The tap sets it; Inställningar opens the page Start and clears it. */
    val visaStart = MutableStateFlow(false)

    /**
     * Pure rule, tested in SjalvstartNotisTest. Only when the self-start is off and the driver never turned it off by hand
     * (a switched-off toggle is a choice, not a miss), only once (see VISAD), and only when a notice can be seen: a phone that
     * has said no to notifications keeps its one chance for a later update.
     */
    fun skaVisas(sjalvstartPa: Boolean, avslagenForHand: Boolean, redanVisad: Boolean, notiserOk: Boolean): Boolean =
        !sjalvstartPa && !avslagenForHand && !redanVisad && notiserOk

    /** Pure rule for the last notice (#1200): the driver tapped the first one with the self-start off, and it never came on. */
    fun skaVisasIgen(sjalvstartPa: Boolean, avslagenForHand: Boolean, tryck: Int, redanVisadIgen: Boolean, notiserOk: Boolean): Boolean =
        tryck == VANTAR && skaVisas(sjalvstartPa, avslagenForHand, redanVisadIgen, notiserOk)

    /**
     * Pure rules for the counter, tested in SjalvstartNotisTest: the word to count, or null, and the state to save. One notice
     * is one tap (Android hands a recreated activity the same intent again), and the turn-on counts once, after a tap that
     * found the self-start off.
     */
    fun vidTryck(lage: Int, sjalvstartPa: Boolean): Pair<String?, Int> =
        if (lage != INGET) null to lage else ORD_TRYCKT to (if (sjalvstartPa) KLART else VANTAR)
    fun vidPaslag(lage: Int): Pair<String?, Int> = if (lage == VANTAR) ORD_PA_EFTER to KLART else null to lage

    fun efterUppdatering(ctx: Context) {
        if (!Brytare.pa(ctx, "sjalvstart_notis")) return   // DECISIONS #1168
        val p = ctx.getSharedPreferences(PREFS, 0)
        val nm = ctx.getSystemService(NotificationManager::class.java)
        val pa = AutostartManager.isEnabled(ctx); val forHand = AutostartManager.avslagenForHand(ctx); val ok = nm.areNotificationsEnabled()
        val igen = skaVisasIgen(pa, forHand, p.getInt(TRYCK, INGET), p.getBoolean(VISAD_IGEN, false), ok)
        if (!igen && !skaVisas(pa, forHand, p.getBoolean(VISAD, false), ok)) return
        nm.createNotificationChannel(   // also on a phone that has the channel: its description is written anew (#1200)
            NotificationChannel(KANAL, "Självstart", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Högst två gånger, när självstarten är av."
                setShowBadge(false)
            })
        val oppna = PendingIntent.getActivity(ctx, 8,
            Intent(ctx, MainActivity::class.java).putExtra(EXTRA, true).putExtra(EXTRA_IGEN, igen)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        nm.notify(NOTIF_ID, Notification.Builder(ctx, KANAL).setSmallIcon(R.drawable.ikon_mark)
            .setContentTitle(if (igen) RUBRIK_IGEN else RUBRIK).setContentText(if (igen) TEXT_IGEN else TEXT)
            .setContentIntent(oppna).setAutoCancel(true).build())
        p.edit().putBoolean(if (igen) VISAD_IGEN else VISAD, true).apply()
        rakna(ctx, ORD_VISAD, skicka = false)
    }

    fun tryckt(ctx: Context, intent: Intent?) {
        if (intent?.getBooleanExtra(EXTRA, false) != true) return
        visaStart.value = true
        val p = ctx.getSharedPreferences(PREFS, 0)
        // Each notice has its own state: an app opened from the recent apps brings the first notice's tap back, and it counts nothing.
        val tryck = if (intent.getBooleanExtra(EXTRA_IGEN, false)) TRYCK_IGEN else TRYCK
        val (ord, lage) = vidTryck(p.getInt(tryck, INGET), AutostartManager.isEnabled(ctx))
        if (ord == null) return
        p.edit().putInt(tryck, lage).apply()
        rakna(ctx, ord, skicka = true)
    }

    /** The self-start was turned on (AutostartManager.setEnabled). One turn-on is one word, also after a tap on both notices. */
    fun slogsPa(ctx: Context) {
        val p = ctx.getSharedPreferences(PREFS, 0)
        val (forsta, lage) = vidPaslag(p.getInt(TRYCK, INGET))
        val (sista, lageIgen) = vidPaslag(p.getInt(TRYCK_IGEN, INGET))
        val ord = forsta ?: sista ?: return
        p.edit().putInt(TRYCK, lage).putInt(TRYCK_IGEN, lageIgen).apply()
        rakna(ctx, ord, skicka = true)
    }

    /** skicka: the app is open, so the queue goes now. A driver who gives up may never open the app again. */
    private fun rakna(ctx: Context, ord: String, skicka: Boolean) {
        val app = ctx.applicationContext
        CoroutineScope(Dispatchers.IO).launch { runCatching { Raknare.sjalvstartNotis(app, ord); if (skicka) Raknare.flush(app) } }
    }
}
