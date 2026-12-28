// THE APP'S SLEEP (DECISIONS #1169, Bengt's hibernation proposal 19/12, Axel: "super viktig"). Android puts an app the driver
// has not opened for a while into hibernation, and Samsung puts it to sleep after about 3 and deep sleep after about 16 days.
// A sleeping app gets no signals from Activity Recognition or Bluetooth, so the guard stops starting by itself without a word.
// Three parts, all decided on the phone, nothing sent:
//   1. A row on the start page (under För bästa upplevelse) and on the page Start while the hibernation is on: it opens
//      Android's own setting for the app (IntentCompat.createManageUnusedAppRestrictionsIntent).
//   2. On a Samsung, a row that opens Samsung's list of apps that never sleep, until the driver presses Klart.
//   3. A notice after a self-started trip has ended, when the app may fall asleep and the driver has not been reminded in 60 days
//      (switch insomning_notis, DECISIONS #1168). Its tap opens the page Start.
package se.halkvakt.app

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.IntentCompat
import androidx.core.content.PackageManagerCompat
import kotlinx.coroutines.flow.MutableStateFlow

object Vilan {
    /** Own id: SjalvstartNotis has 8. */
    private const val NOTIF_ID = 9
    private const val KANAL = "vilan"
    private const val PREFS = "vilan"
    private const val SAMSUNG_KLAR = "samsung_klar"
    private const val NOTIS_MS = "notis_ms"
    private const val KOLLAD_VER = "kollad_ver"
    const val EXTRA = "vilan_notis"
    const val DAGAR = 60L
    private const val DAG_MS = 86_400_000L

    const val RUBRIK = "Låt Halkvakt vara vaken"
    const val TEXT = "Annars kan telefonen söva appen, och då startar vakten inte själv. Tryck för att ändra."
    const val RAD_TITEL = "Låt appen vara vaken."
    const val RAD_TEXT = "Android kan söva Halkvakt när appen inte öppnats på ett tag. Då startar vakten inte själv."
    const val RAD_KNAPP = "Stäng av Pausa appaktivitet"
    const val SAMSUNG_TITEL = "Samsung: låt appen vara vaken."
    const val SAMSUNG_TEXT = "Lägg Halkvakt bland apparna som aldrig försätts i viloläge (Batteri, Bakgrundsbegränsningar)."
    const val SAMSUNG_KNAPP = "Öppna listan"
    const val KLART = "Klart"

    /** Bumped when the driver comes back from a setting, so that the rows read the state again. */
    val lage = MutableStateFlow(0)

    /** Pure rule: the hibernation counts as on for the three kinds that Android can turn off for the app. */
    fun vilaPa(status: Int?): Boolean = status != null && Raknare.vilaOrd(status) == "pa"

    fun arSamsung(maker: String = Build.MANUFACTURER): Boolean = maker.equals("samsung", ignoreCase = true)

    /**
     * Pure rule for the notice, tested in VilanTest. The app may fall asleep (Android's hibernation on, or a Samsung whose row
     * the driver has not marked Klart); AND it is the first self-started trip after an update, or the app has not been on screen
     * for 60 days; AND no such notice in 60 days; AND a notice can be seen.
     */
    fun skaNotisa(vilaPa: Boolean, samsungOkvitterad: Boolean, forstaEfterUppdatering: Boolean, dagarSedanSedd: Long,
                  dagarSedanNotis: Long?, notiserOk: Boolean): Boolean =
        (vilaPa || samsungOkvitterad) && (forstaEfterUppdatering || dagarSedanSedd >= DAGAR) &&
            (dagarSedanNotis == null || dagarSedanNotis >= DAGAR) && notiserOk

    /** Blocks on the ListenableFuture: call off the main thread. null = could not be read. Always asked with the app's own context:
     *  on Android 10 and older the answer comes over a connection to Google Play, and Android drops that connection together with
     *  the page that opened it. The library then disconnects once more on a thread of its own, where no runCatching reaches, and
     *  the app dies with "Service not registered" (Bengt's J6, 28/12). */
    fun status(ctx: Context): Int? = runCatching { PackageManagerCompat.getUnusedAppRestrictionsStatus(ctx.applicationContext).get() }.getOrNull()

    fun samsungOkvitterad(ctx: Context): Boolean = arSamsung() && !ctx.getSharedPreferences(PREFS, 0).getBoolean(SAMSUNG_KLAR, false)
    fun samsungKlar(ctx: Context) { ctx.getSharedPreferences(PREFS, 0).edit().putBoolean(SAMSUNG_KLAR, true).apply(); lage.value++ }

    /** Android's own setting for the app's hibernation. startActivityForResult, as the API asks; the result is not read. */
    fun oppnaVila(a: Activity) {
        runCatching { a.startActivityForResult(IntentCompat.createManageUnusedAppRestrictionsIntent(a, a.packageName), 46) }
            .onFailure { oppnaAppen(a) }
    }

    /** Samsung's list of apps that never sleep; the app's own settings page where the list cannot be opened. */
    fun oppnaSamsung(a: Activity) {
        val lista = Intent("com.samsung.android.sm.ACTION_OPEN_CHECKABLE_LISTACTIVITY")
            .setPackage("com.samsung.android.lool").putExtra("activity_type", 2)
        runCatching { a.startActivity(lista) }.onFailure { oppnaAppen(a) }
    }

    private fun oppnaAppen(a: Activity) {
        runCatching { a.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", a.packageName, null))) }
    }

    /** After a self-started trip has ended (GuardService.onDestroy). Off the main thread. */
    fun efterSjalvstartadResa(ctx: Context) {
        if (!Brytare.pa(ctx, "insomning_notis")) return   // DECISIONS #1168
        val p = ctx.getSharedPreferences(PREFS, 0)
        val nu = System.currentTimeMillis()
        val ver = runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).longVersionCode }.getOrDefault(0L)
        val forsta = p.getLong(KOLLAD_VER, -1L) != ver
        p.edit().putLong(KOLLAD_VER, ver).apply()
        // Last time on screen (Raknare.appenSyns), else the install or update time: a fresh update is not 60 days unseen.
        val sedd = ctx.getSharedPreferences("raknare_vila", 0).getLong("senast_visad", 0L).takeIf { it > 0L }
            ?: runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).lastUpdateTime }.getOrDefault(nu)
        val notis = p.getLong(NOTIS_MS, 0L).takeIf { it > 0L }
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (!skaNotisa(vilaPa(status(ctx)), samsungOkvitterad(ctx), forsta, (nu - sedd) / DAG_MS,
                notis?.let { (nu - it) / DAG_MS }, nm.areNotificationsEnabled())) return
        if (nm.getNotificationChannel(KANAL) == null) nm.createNotificationChannel(
            NotificationChannel(KANAL, "Appens vila", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Högst var 60:e dag, när telefonen kan söva appen."
                setShowBadge(false)
            })
        val oppna = PendingIntent.getActivity(ctx, NOTIF_ID,
            Intent(ctx, MainActivity::class.java).putExtra(EXTRA, true)
                .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        nm.notify(NOTIF_ID, Notification.Builder(ctx, KANAL).setSmallIcon(R.drawable.ikon_mark)
            .setContentTitle(RUBRIK).setContentText(TEXT).setStyle(Notification.BigTextStyle().bigText(TEXT))
            .setContentIntent(oppna).setAutoCancel(true).build())
        p.edit().putLong(NOTIS_MS, nu).apply()
    }

    fun tryckt(intent: Intent?) {
        if (intent?.getBooleanExtra(EXTRA, false) == true) SjalvstartNotis.visaStart.value = true   // the same way to the page Start
    }
}
