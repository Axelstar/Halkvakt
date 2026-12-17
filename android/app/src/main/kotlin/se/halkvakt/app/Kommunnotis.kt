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
// Since the notice flow (DECISIONS #1116) a warning also carries varfor and sen, the two lines of the box a tap opens, and a
// warning that arrives while the guard runs is held on the phone and shown when the guard stops, the same Swedish day.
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
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.flow.MutableStateFlow

object Kommunnotis {
    /** High importance, so the notice shows as a banner and on the lock screen. A new id: Android never raises the importance of a
     *  channel that already exists on the phone, and 0.4.3 (95) made "kommunvarning" at default importance (DECISIONS #1055). */
    const val KANAL = "kommunvarning2"
    private const val GAMMAL_KANAL = "kommunvarning"
    const val LOGG = "Kommunnotis"
    /** Own id: the foreground notification has 1, heads-up 2, Efter resan 3, Spara resan 4 and the reminder 5. */
    private const val NOTIF_ID = 6

    const val EXTRA_RUBRIK = "kommunnotis_rubrik"
    const val EXTRA_TEXT = "kommunnotis_text"
    const val EXTRA_VARFOR = "kommunnotis_varfor"
    const val EXTRA_SEN = "kommunnotis_sen"
    const val EXTRA_ORD = "kommunnotis_ord"   // the kind of notice, for the counter (DECISIONS #1141)
    const val EXTRA_ID = "kommunnotis_id"
    private const val HALLEN = "kommunnotis_hallen"

    /** The box over the start page (DECISIONS #1116): why the notice came and what happens next. Set by a tap, read by App.kt. */
    data class Ruta(val rubrik: String, val text: String, val varfor: String?, val sen: String?)
    val ruta = MutableStateFlow<Ruta?>(null)

    /** A tap on a kommun notice: the box, if the notice carries its lines and the guard does not run. */
    fun tryckt(ctx: Context, i: Intent?) {
        val rubrik = i?.getStringExtra(EXTRA_RUBRIK) ?: return
        val text = i.getStringExtra(EXTRA_TEXT) ?: return
        val varfor = i.getStringExtra(EXTRA_VARFOR); val sen = i.getStringExtra(EXTRA_SEN)
        if ((varfor == null && sen == null) || GuardService.running) return
        ruta.value = Ruta(rubrik, text, varfor, sen)
        // The activity can be recreated with the same intent: the id makes the opened notice count once (DECISIONS #1141).
        val ord = i.getStringExtra(EXTRA_ORD) ?: return
        val id = i.getStringExtra(EXTRA_ID) ?: return
        val app = ctx.applicationContext
        CoroutineScope(Dispatchers.IO).launch { runCatching { Raknare.notisOppnad(app, id, ord) } }
    }

    /** A warning that would have been shown if the guard did not run: it is held until the guard stops. Pure. */
    fun halls(data: Map<String, String>, vaktenGar: Boolean, skickas: Boolean): Boolean =
        vaktenGar && data["slag"] == "varning" && notis(data, vaktenGar = false, skickas = skickas) != null

    private fun idag(): String = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).apply { timeZone = TimeZone.getTimeZone("Europe/Stockholm") }
        .format(System.currentTimeMillis())

    /** Keeps the latest held warning on the phone, with the day. Nothing leaves the phone. */
    fun hall(ctx: Context, data: Map<String, String>) {
        ctx.getSharedPreferences(HALLEN, Context.MODE_PRIVATE).edit().clear()
            .putString("dag", idag()).putString("rubrik", data["rubrik"]).putString("text", data["text"])
            .putString("varfor", data["varfor"]).putString("sen", data["sen"]).putString("ord", data["ord"]).apply()
    }

    /** When the guard stops: the held warning is shown if it came today, and removed either way. */
    fun visaHallen(ctx: Context) {
        val p = ctx.getSharedPreferences(HALLEN, Context.MODE_PRIVATE)
        val dag = p.getString("dag", null) ?: return
        val rubrik = p.getString("rubrik", null); val text = p.getString("text", null)
        val varfor = p.getString("varfor", null); val sen = p.getString("sen", null)
        val ord = p.getString("ord", null)
        p.edit().clear().apply()
        if (dag != idag() || rubrik == null || text == null) return
        if (!ctx.getSystemService(NotificationManager::class.java).areNotificationsEnabled()) return
        runCatching { visa(ctx, rubrik, text, varfor, sen, ord) }.onFailure { Log.w(LOGG, "den hållna notisen föll", it) }
            .onSuccess { CoroutineScope(Dispatchers.IO).launch { runCatching { Raknare.notisVisad(ctx.applicationContext, ord) } } }
        Log.i(LOGG, "hållen notis visad efter vakten")
    }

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

    fun visa(ctx: Context, rubrik: String, text: String, varfor: String? = null, sen: String? = null, ord: String? = null) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(GAMMAL_KANAL) != null) nm.deleteNotificationChannel(GAMMAL_KANAL)
        if (nm.getNotificationChannel(KANAL) == null)
            nm.createNotificationChannel(NotificationChannel(KANAL, "Varningar inom kommunen", NotificationManager.IMPORTANCE_HIGH)
                .apply { lockscreenVisibility = Notification.VISIBILITY_PUBLIC })
        val oppna = PendingIntent.getActivity(ctx, NOTIF_ID, Intent(ctx, MainActivity::class.java).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra(EXTRA_RUBRIK, rubrik).putExtra(EXTRA_TEXT, text).putExtra(EXTRA_VARFOR, varfor).putExtra(EXTRA_SEN, sen)
            .putExtra(EXTRA_ORD, ord).putExtra(EXTRA_ID, System.currentTimeMillis().toString()),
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
                    val skickas = Kommunvarning.Lage(notiser, l.delar, l.reglage).skickas
                    if (Kommunnotis.halls(m.data, GuardService.running, skickas)) {
                        Kommunnotis.hall(ctx, m.data)   // DECISIONS #1116: shown when the guard stops
                        runCatching { Raknare.notisHallen(ctx) }   // #1141
                        Log.i(Kommunnotis.LOGG, "notisen hålls tills vakten stannar")
                    } else if (n == null) Log.w(Kommunnotis.LOGG, "ingen notis: slag=${m.data["slag"]} vakten=${GuardService.running} notiser=$notiser")
                    n?.let { (rubrik, text) -> Kommunnotis.visa(ctx, rubrik, text, m.data["varfor"], m.data["sen"], m.data["ord"])
                        if (m.data["slag"] == "varning") runCatching { Raknare.notisVisad(ctx, m.data["ord"]) } } != null   // #1141
                } ?: run { Log.w(Kommunnotis.LOGG, "ingen notis: läget lästes inte inom 10 s"); false }
            }
        }.onFailure { Log.w(Kommunnotis.LOGG, "notisen föll", it) }.getOrDefault(false)
        if (visad) Log.i(Kommunnotis.LOGG, "notis visad: slag=${m.data["slag"]}")
    }
}
