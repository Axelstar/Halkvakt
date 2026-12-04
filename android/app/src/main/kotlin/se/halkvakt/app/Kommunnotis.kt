// KOMMUNVARNINGEN SOM NOTIS (DECISIONS #924, #941, #978, #1033): the notification the server sends through Google (Firebase
// Cloud Messaging) to a phone whose driver has said yes, shares the kommun and has the toggle Varningar inom kommunen on.
// Mirror of iPhone's remote notification (HalkvaktApp.swift), with Google in Apple's place.
//
// WHAT GOOGLE GETS: when the driver has said yes and allowed notifications, Firebase registers the app with Google and gives it
// a notification address (a token). Google gets the address, and from the server the heading and the text of a warning, never
// the id, the kommun or a position. Nothing is registered before the yes: Firebase's automatic start is turned off in the
// manifest (firebase_messaging_auto_init_enabled), and no Analytics library is in the app. Radera min data removes the address
// at Google too. Only where the build carries Firebase's configuration (google-services.json, written from the secret
// GOOGLE_SERVICES_JSON when the app is built, never in the repo) and where Platsdelning sends at all.
//
// The server sends data only, {slag, rubrik, text}, so that the app decides: never a notification while the guard runs
// (DECISIONS #923: never while you drive), and none if the toggle has been turned off since the server last heard.
package se.halkvakt.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.util.Log
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeoutOrNull
import java.util.concurrent.TimeUnit

object Kommunnotis {
    /** High importance, so the notice shows as a banner and on the lock screen. A new id: Android never raises the importance of a
     *  channel that already exists on the phone, and 0.4.3 (95) made "kommunvarning" at default importance (DECISIONS #1055). */
    const val KANAL = "kommunvarning2"
    private const val GAMMAL_KANAL = "kommunvarning"
    const val LOGG = "Kommunnotis"
    /** Own id: the foreground notification has 1, heads-up 2, Efter resan 3, Spara resan 4 and the reminder 5. */
    private const val NOTIF_ID = 6

    /** False in a build without google-services.json: then there is no Firebase to ask. */
    fun finns(ctx: Context): Boolean = FirebaseApp.getApps(ctx).isNotEmpty()

    /** The notification address from Google, or null. Blocks: call off the main thread. */
    fun adress(ctx: Context): String? =
        if (finns(ctx)) runCatching { Tasks.await(FirebaseMessaging.getInstance().token, 15, TimeUnit.SECONDS) }.getOrNull() else null

    /** Radera min data: the address is removed at Google. Blocks: call off the main thread. */
    fun taBortAdress(ctx: Context) {
        if (finns(ctx)) runCatching { Tasks.await(FirebaseMessaging.getInstance().deleteToken(), 15, TimeUnit.SECONDS) }
    }

    /** What a message from the server becomes. null = no notification: a field is missing, or the guard runs. Pure. */
    fun notis(data: Map<String, String>, vaktenGar: Boolean, skickas: Boolean): Pair<String, String>? {
        val rubrik = data["rubrik"]?.takeIf { it.isNotBlank() } ?: return null
        val text = data["text"]?.takeIf { it.isNotBlank() } ?: return null
        // A kommun warning only where A, B and C are true (Kommunvarning.kt); the test notification (prov) goes to one phone.
        if (vaktenGar || (data["slag"] != "prov" && !skickas)) return null
        return rubrik to text
    }

    fun visa(ctx: Context, rubrik: String, text: String) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(GAMMAL_KANAL) != null) nm.deleteNotificationChannel(GAMMAL_KANAL)
        if (nm.getNotificationChannel(KANAL) == null)
            nm.createNotificationChannel(NotificationChannel(KANAL, "Varningar inom kommunen", NotificationManager.IMPORTANCE_HIGH)
                .apply { lockscreenVisibility = Notification.VISIBILITY_PUBLIC })
        val oppna = PendingIntent.getActivity(ctx, NOTIF_ID, Intent(ctx, MainActivity::class.java).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        nm.notify(NOTIF_ID, Notification.Builder(ctx, KANAL).setSmallIcon(R.drawable.ikon_mark).setContentTitle(rubrik).setContentText(text)
            .setStyle(Notification.BigTextStyle().bigText(text)).setContentIntent(oppna).setAutoCancel(true)
            .setCategory(Notification.CATEGORY_RECOMMENDATION).setVisibility(Notification.VISIBILITY_PUBLIC).build())
    }
}

class Kommunnotistjanst : FirebaseMessagingService() {
    /** Google has given the app a new address: the row is sent again at the next opportunity (the car stands). */
    override fun onNewToken(token: String) {
        CoroutineScope(Dispatchers.IO).launch { runCatching { Platsdelning.nyAdress(applicationContext, token) } }
    }

    /** Runs on Firebase's own background thread, and the phone keeps the app awake only until this returns. The work is therefore
     *  done here, to the end, and not handed to a coroutine that the phone may freeze before the notice is shown (DECISIONS #1055:
     *  0.4.3 (95) launched one and returned at once; four test notices reached Bengt's phone and none was shown). */
    override fun onMessageReceived(m: RemoteMessage) {
        val ctx = applicationContext
        val visad = runCatching {
            runBlocking {
                withTimeoutOrNull(10_000) {
                    val l = Platsdelning.lage(ctx).first()
                    val notiser = ctx.getSystemService(NotificationManager::class.java).areNotificationsEnabled()
                    val n = Kommunnotis.notis(m.data, GuardService.running, Kommunvarning.Lage(notiser, l.delar, l.reglage).skickas)
                    if (n == null) Log.w(Kommunnotis.LOGG, "ingen notis: slag=${m.data["slag"]} vakten=${GuardService.running} notiser=$notiser")
                    n?.let { (rubrik, text) -> Kommunnotis.visa(ctx, rubrik, text) } != null
                } ?: run { Log.w(Kommunnotis.LOGG, "ingen notis: läget lästes inte inom 10 s"); false }
            }
        }.onFailure { Log.w(Kommunnotis.LOGG, "notisen föll", it) }.getOrDefault(false)
        if (visad) Log.i(Kommunnotis.LOGG, "notis visad: slag=${m.data["slag"]}")
    }
}
