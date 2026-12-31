// THE QUESTION AFTER A TRIP STARTED BY HAND (DECISIONS #1204, Bengt 31/12). A driver who left the introduction without
// "Tillåt alltid" starts the guard with the button. The page Start asks again, but right before a trip. Once, when a pass
// that was started by hand has ended after a real trip, the phone shows one notice: the guard can start by itself next time.
// Its tap opens the page Start, where the toggle asks directly (DECISIONS #1162), as the notice after an update does
// (SjalvstartNotis). The channel is the same, and so is the rule for who is asked. The phone decides alone whether to show it.
// Counted with three words of its own under the event sjalvstart_notis (DECISIONS #1185): shown, tapped, and the self-start
// turned on after the tap. "resa_visad" is queued when the pass ends and leaves the phone when the app is next opened or the
// guard next stands still; the other two happen with the app open and are sent at once.
package se.halkvakt.app

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

object HandstartFraga {
    /** Own id: SjalvstartNotis has 8, and the list of the others stands there. */
    private const val NOTIF_ID = 9
    private const val PREFS = "handstart_fraga"
    private const val FRAGAD = "fragad"
    private const val TRYCK = "tryck"   // SjalvstartNotis.INGET | VANTAR | KLART
    const val EXTRA = "handstart_fraga"
    // The words stand in app-raknare's whitelist as well (test/sjalvstartnotis-ord.test.ts).
    const val ORD_VISAD = "resa_visad"
    const val ORD_TRYCKT = "resa_tryckt"
    const val ORD_PA_EFTER = "resa_pa_efter"
    const val RUBRIK = "Ska vakten starta själv nästa gång?"
    const val TEXT = "Tryck för att slå på. Då behöver du inte öppna appen före resan."

    /**
     * A shorter pass was a try at home, not a trip. The guard's own count of the trip: every step below 500 m is counted
     * (TripDistance), so a phone that lies still indoors for a quarter can gather some hundred metres. Three kilometres is
     * far above that. An assumption, not a measurement.
     */
    const val MIN_KM = 3.0

    /**
     * Pure rule, tested in HandstartFragaTest: a pass started with the button that became a trip, and then the rule of the
     * notice after an update (off, never turned off by hand, once, and only when a notice can be seen).
     */
    fun skaFragas(startadSjalv: Boolean, km: Double, sjalvstartPa: Boolean, avslagenForHand: Boolean, redanFragad: Boolean,
                  notiserOk: Boolean): Boolean =
        !startadSjalv && km >= MIN_KM && SjalvstartNotis.skaVisas(sjalvstartPa, avslagenForHand, redanFragad, notiserOk)

    /** Pure rules for the counter: those of SjalvstartNotis, with this notice's own words. */
    fun vidTryck(lage: Int, sjalvstartPa: Boolean): Pair<String?, Int> =
        SjalvstartNotis.vidTryck(lage, sjalvstartPa).let { (ord, nytt) -> (if (ord == null) null else ORD_TRYCKT) to nytt }
    fun vidPaslag(lage: Int): Pair<String?, Int> =
        SjalvstartNotis.vidPaslag(lage).let { (ord, nytt) -> (if (ord == null) null else ORD_PA_EFTER) to nytt }

    /** The pass has ended (GuardService.onDestroy). */
    fun efterPasset(ctx: Context, startadSjalv: Boolean, km: Double) {
        if (!Brytare.pa(ctx, "fraga_efter_handstart")) return   // DECISIONS #1168
        val p = ctx.getSharedPreferences(PREFS, 0)
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (!skaFragas(startadSjalv, km, AutostartManager.isEnabled(ctx), AutostartManager.avslagenForHand(ctx),
                p.getBoolean(FRAGAD, false), nm.areNotificationsEnabled())) return
        SjalvstartNotis.kanal(nm)
        val oppna = PendingIntent.getActivity(ctx, NOTIF_ID,
            Intent(ctx, MainActivity::class.java).putExtra(EXTRA, true)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        nm.notify(NOTIF_ID, Notification.Builder(ctx, SjalvstartNotis.KANAL).setSmallIcon(R.drawable.ikon_mark)
            .setContentTitle(RUBRIK).setContentText(TEXT).setStyle(Notification.BigTextStyle().bigText(TEXT))
            .setContentIntent(oppna).setAutoCancel(true).build())
        p.edit().putBoolean(FRAGAD, true).apply()
        rakna(ctx, ORD_VISAD, skicka = false)
    }

    fun tryckt(ctx: Context, intent: Intent?) {
        if (intent?.getBooleanExtra(EXTRA, false) != true) return
        SjalvstartNotis.visaStart.value = true
        val p = ctx.getSharedPreferences(PREFS, 0)
        val (ord, lage) = vidTryck(p.getInt(TRYCK, SjalvstartNotis.INGET), AutostartManager.isEnabled(ctx))
        if (ord == null) return
        p.edit().putInt(TRYCK, lage).apply()
        rakna(ctx, ord, skicka = true)
    }

    /** The self-start was turned on (AutostartManager.setEnabled). A driver who has tapped both this notice and the one after
     *  an update is counted under each: every word says what followed a tap on its own notice. */
    fun slogsPa(ctx: Context) {
        val p = ctx.getSharedPreferences(PREFS, 0)
        val (ord, lage) = vidPaslag(p.getInt(TRYCK, SjalvstartNotis.INGET))
        if (ord == null) return
        p.edit().putInt(TRYCK, lage).apply()
        rakna(ctx, ord, skicka = true)
    }

    /** skicka: the app is open, so the queue goes now. */
    private fun rakna(ctx: Context, ord: String, skicka: Boolean) {
        val app = ctx.applicationContext
        CoroutineScope(Dispatchers.IO).launch { runCatching { Raknare.sjalvstartNotis(app, ord); if (skicka) Raknare.flush(app) } }
    }
}
