// THE SELF-START NOTICE AFTER AN UPDATE (DECISIONS #1164, Bengt's proposal 3, 19/12). At least 450 of the 1 302 phones that
// kept the app have never turned the self-start on, and they hear nothing unless the driver opens the app and presses start.
// Once, right after an update from Play (MY_PACKAGE_REPLACED, BootReceiver), a phone whose self-start is off gets one notice.
// Once more with the update to 0.4.7 (DECISIONS #1184), for the phones the notice in 0.4.6 did not lead all the way.
// Its tap opens the page Start, where the toggle asks directly (DECISIONS #1162). The phone decides it alone: nothing is sent
// and nothing is counted.
package se.halkvakt.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import kotlinx.coroutines.flow.MutableStateFlow

object SjalvstartNotis {
    /** Own id: the guard has 1 and 2, Efter resan 3, Spara resan 4, Avresan 5, Kommunnotisen 6, Volymen 7, "Kör du?" 42. */
    private const val NOTIF_ID = 8
    private const val KANAL = "sjalvstart"
    private const val PREFS = "sjalvstart_notis"
    private const val VISAD = "visad_047"   // "visad" in 0.4.6 (#1164): a new name gives every phone that is still off one more notice
    const val EXTRA = "sjalvstart_notis"
    const val RUBRIK = "Halkvakt startar inte av sig själv hos dig"
    const val TEXT = "Tryck för att slå på."

    /** The tap sets it; Inställningar opens the page Start and clears it. */
    val visaStart = MutableStateFlow(false)

    /**
     * Pure rule, tested in SjalvstartNotisTest. Only when the self-start is off and the driver never turned it off by hand
     * (a switched-off toggle is a choice, not a miss), only once (see VISAD), and only when a notice can be seen: a phone that
     * has said no to notifications keeps its one chance for a later update.
     */
    fun skaVisas(sjalvstartPa: Boolean, avslagenForHand: Boolean, redanVisad: Boolean, notiserOk: Boolean): Boolean =
        !sjalvstartPa && !avslagenForHand && !redanVisad && notiserOk

    fun efterUppdatering(ctx: Context) {
        if (!Brytare.pa(ctx, "sjalvstart_notis")) return   // DECISIONS #1168
        val p = ctx.getSharedPreferences(PREFS, 0)
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (!skaVisas(AutostartManager.isEnabled(ctx), AutostartManager.avslagenForHand(ctx), p.getBoolean(VISAD, false),
                nm.areNotificationsEnabled())) return
        if (nm.getNotificationChannel(KANAL) == null) nm.createNotificationChannel(
            NotificationChannel(KANAL, "Självstart", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "En gång, när självstarten är av."
                setShowBadge(false)
            })
        val oppna = PendingIntent.getActivity(ctx, 8,
            Intent(ctx, MainActivity::class.java).putExtra(EXTRA, true)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        nm.notify(NOTIF_ID, Notification.Builder(ctx, KANAL).setSmallIcon(R.drawable.ikon_mark)
            .setContentTitle(RUBRIK).setContentText(TEXT).setContentIntent(oppna).setAutoCancel(true).build())
        p.edit().putBoolean(VISAD, true).apply()
    }

    fun tryckt(intent: Intent?) {
        if (intent?.getBooleanExtra(EXTRA, false) == true) visaStart.value = true
    }
}
