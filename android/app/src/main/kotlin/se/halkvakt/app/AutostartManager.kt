// Thin Android glue around AutostartController. All decisions live in the controller;
// this file only translates system events to controller calls and commands to actions.
//
// Background-start law (Android 12+), encoded here:
//   * Activity-transition events are on the official exemption list for starting a
//     foreground service from the background — the AR path may start directly.
//   * A plain Bluetooth ACL broadcast is NOT exempt on all OEMs, so the BT turbo path
//     tries, and on ForegroundServiceStartNotAllowedException falls back to a
//     high-priority notification ("tap to start") — one tap instead of zero, never a crash.
//   * Location access in a background-started FGS requires "Allow all the time"
//     (ACCESS_BACKGROUND_LOCATION) — requested in MainActivity's autostart setup.
package se.halkvakt.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.google.android.gms.location.ActivityRecognition
import com.google.android.gms.location.ActivityRecognitionResult
import com.google.android.gms.location.ActivityTransition
import com.google.android.gms.location.ActivityTransitionRequest
import com.google.android.gms.location.ActivityTransitionResult
import com.google.android.gms.location.DetectedActivity
import kotlinx.coroutines.launch

object AutostartManager {
    private const val PREFS = "autostart"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_ONSKAD = "onskad"           // the driver has pressed "Slå på självstart" (DECISIONS #1184)
    private const val KEY_CARS = "cars"
    private const val KEY_AUTO = "auto_started"   // #248: survives the per-event controller
    // 27/11: what the phone has told us, shown under the switch so a silent self-start can be read off the screen.
    private const val KEY_ARMED = "ar_armed"          // epoch ms: Play services accepted the registration
    private const val KEY_ARM_ERROR = "ar_error"      // why it did not, short
    private const val KEY_SIGNAL = "ar_signal"        // epoch ms of the last "in a vehicle" from either road
    private const val KEY_SAMPLE_TRY = "sample_try"   // epoch ms of the last start tried from a sampled reading
    private const val KEY_HAND_STOP = "hand_stop"     // epoch ms of the last stop, by hand or not (DECISIONS #1005)
    private const val KEY_REARM = "ar_rearm"          // epoch ms of the last registration, for REARM_QUIET_MS

    fun isEnabled(ctx: Context): Boolean =
        ctx.getSharedPreferences(PREFS, 0).getBoolean(KEY_ENABLED, false)

    /** The switch was on once and the driver turned it off (only the toggle writes false): SjalvstartNotis stays away. */
    fun avslagenForHand(ctx: Context): Boolean = ctx.getSharedPreferences(PREFS, 0).let { it.contains(KEY_ENABLED) && !it.getBoolean(KEY_ENABLED, false) }

    /** DECISIONS #1164 (Bengt's proposal 6): a guard started in the background needs the exact location and Alltid. Without them
     *  Android throws when the service asks for the location (0.4.0: 110 crashes, 15 drivers), and Alltid can be taken away
     *  afterwards in the phone's settings. Checked before the start is tried. */
    fun bakgrundsplatsOk(ctx: Context): Boolean {
        val ok = { perm: String -> ctx.checkSelfPermission(perm) == android.content.pm.PackageManager.PERMISSION_GRANTED }
        return ok(android.Manifest.permission.ACCESS_FINE_LOCATION) &&
            (android.os.Build.VERSION.SDK_INT < 29 || ok(android.Manifest.permission.ACCESS_BACKGROUND_LOCATION))
    }

    fun setEnabled(ctx: Context, on: Boolean) {
        val forsta = !ctx.getSharedPreferences(PREFS, 0).contains(KEY_ENABLED)   // never on before on this phone (DECISIONS #1193)
        // On: the wish is fulfilled. Off: the driver took it back. Either way it must not turn the self-start on later.
        ctx.getSharedPreferences(PREFS, 0).edit().putBoolean(KEY_ENABLED, on).remove(KEY_ONSKAD).apply()
        if (on) registerTransitions(ctx, ny = forsta) else { unregisterTransitions(ctx); Sjalvstartsveckan.avbryt(ctx) }
        if (on) SjalvstartNotis.slogsPa(ctx)   // DECISIONS #1185: the turn-on that follows a tap on the notice is counted, once
        if (on) HandstartFraga.slogsPa(ctx)    // DECISIONS #1204: the same for the question after a trip started by hand
    }

    /** The driver wants the self-start on and is on the way through Android's dialogs or the phone's settings. */
    fun onska(ctx: Context) = ctx.getSharedPreferences(PREFS, 0).edit().putBoolean(KEY_ONSKAD, true).apply()
    fun onskad(ctx: Context): Boolean = ctx.getSharedPreferences(PREFS, 0).getBoolean(KEY_ONSKAD, false)

    fun controller(ctx: Context): AutostartController {
        val p = ctx.getSharedPreferences(PREFS, 0)
        return AutostartController(p.getStringSet(KEY_CARS, emptySet()) ?: emptySet(), p.getBoolean(KEY_AUTO, false),
            glom = Brytare.pa(ctx, "bt_glom"))   // DECISIONS #1168
    }

    /** Manual stop, or the guard stopping itself: the next STOP event must not act on an old start. */
    fun clearAutoStarted(ctx: Context) {
        ctx.getSharedPreferences(PREFS, 0).edit().putBoolean(KEY_AUTO, false).apply()
    }

    /** A stop by hand: the sampled readings stay away for SAMPLE_PAUSE_MS. */
    fun noteHandStop(ctx: Context) {
        ctx.getSharedPreferences(PREFS, 0).edit().putLong(KEY_HAND_STOP, System.currentTimeMillis()).apply()
    }

    /** Any stop of the guard (GuardService.onDestroy): the same pause as after a stop by hand (DECISIONS #1005). */
    fun noteStop(ctx: Context) = noteHandStop(ctx)

    /** May Activity Recognition start the guard now? See [arMayStart]. */
    fun arMayStartNow(ctx: Context): Boolean {
        val p = ctx.getSharedPreferences(PREFS, 0)
        return arMayStart(System.currentTimeMillis(), p.getLong(KEY_HAND_STOP, 0), p.getLong(KEY_REARM, 0))
    }

    fun noteSignal(ctx: Context) {
        ctx.getSharedPreferences(PREFS, 0).edit().putLong(KEY_SIGNAL, System.currentTimeMillis()).apply()
        Sjalvstartsveckan.signal(ctx)   // DECISIONS #1193
    }

    /** A sampled reading (DrivingSampleReceiver). True when it started, or tried to start, the guard. */
    fun onSample(ctx: Context, inVehicle: Boolean, confidence: Int): Boolean {
        val p = ctx.getSharedPreferences(PREFS, 0)
        val now = System.currentTimeMillis()
        if (inVehicle && confidence >= SAMPLE_CONFIDENCE) noteSignal(ctx)
        if (!sampleStarts(inVehicle, confidence, GuardService.running, now, p.getLong(KEY_SAMPLE_TRY, 0), p.getLong(KEY_HAND_STOP, 0))) return false
        if (!arMayStartNow(ctx)) return false
        p.edit().putLong(KEY_SAMPLE_TRY, now).apply()
        val c = controller(ctx)
        execute(ctx, c.onVehicleEnter(GuardService.running), c, "avlasning")
        return true
    }

    /** The line under the switch: is the phone listening, and has it ever said "in a vehicle"? Null when the switch is off. */
    fun status(ctx: Context): String? {
        if (!isEnabled(ctx)) return null
        val p = ctx.getSharedPreferences(PREFS, 0)
        val kl = { ms: Long -> java.text.SimpleDateFormat("d/M HH.mm", java.util.Locale("sv", "SE")).format(java.util.Date(ms)) }
        val fel = p.getString(KEY_ARM_ERROR, null)
        val armad = p.getLong(KEY_ARMED, 0)
        val signal = p.getLong(KEY_SIGNAL, 0)
        return when {
            fel != null -> "Telefonen tog inte emot självstarten ($fel)"
            armad == 0L -> "Väntar på besked från telefonen"
            signal == 0L -> "Lyssnar sedan ${kl(armad)} · ingen fordonssignal än"
            else -> "Lyssnar sedan ${kl(armad)} · senaste fordonssignal ${kl(signal)}"
        }
    }

    fun persistCars(ctx: Context, c: AutostartController) {
        ctx.getSharedPreferences(PREFS, 0).edit().putStringSet(KEY_CARS, c.learnedCars()).apply()
    }

    /** [vag] is the way behind a start (DECISIONS #1165): overgang (the AR transition), avlasning (the sampled reading),
     *  bluetooth (the car's ACL). It follows the start to GuardService, which counts it. */
    fun execute(ctx: Context, cmd: AutoCmd, c: AutostartController, vag: String) {
        ctx.getSharedPreferences(PREFS, 0).edit().putBoolean(KEY_AUTO, c.isAutoStarted()).apply()
        when (cmd) {
            AutoCmd.START -> {
                GuardService.bilBorta = null   // DECISIONS #1161: the car is back (or the vehicle is), the pending stop is off
                if (!safeStartGuard(ctx, vag)) clearAutoStarted(ctx)   // nothing started: a later hand start is not ours to stop
            }
            AutoCmd.CAR_GONE ->
                if (Brytare.pa(ctx, "bt_tre_min")) GuardService.bilBorta = CarGone(System.currentTimeMillis())   // the guard stops when the car stands still
                else { clearAutoStarted(ctx); GuardService.stoppOrsak = "sjalv"; ctx.stopService(Intent(ctx, GuardService::class.java)) }   // #1168 off: as before #1161
            AutoCmd.FORGET -> persistCars(ctx, c)   // DECISIONS #1161: not a car
            AutoCmd.LEARN -> { persistCars(ctx, c); AlertBus.post("Bilens Bluetooth inlärd — vakten startar själv nästa gång.") }
            AutoCmd.NONE -> {}
        }
    }

    fun registerTransitions(ctx: Context, ny: Boolean = false) {
        val transitions = listOf(
            ActivityTransition.Builder()
                .setActivityType(DetectedActivity.IN_VEHICLE)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_ENTER).build(),
            ActivityTransition.Builder()
                .setActivityType(DetectedActivity.IN_VEHICLE)
                .setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_EXIT).build(),
        )
        val app = ctx.applicationContext
        val prefs = app.getSharedPreferences(PREFS, 0)
        prefs.edit().putLong(KEY_REARM, System.currentTimeMillis()).apply()   // Google's first answer must not start the guard
        val fel = { e: Exception -> prefs.edit().putString(KEY_ARM_ERROR, (e.message ?: e.javaClass.simpleName).take(60)).apply() }
        try {
            val client = ActivityRecognition.getClient(app)
            // The answer comes later, as a Task: a refusal used to pass unseen, and the switch said on.
            client.requestActivityTransitionUpdates(ActivityTransitionRequest(transitions), transitionPI(app))
                .addOnSuccessListener { prefs.edit().putLong(KEY_ARMED, System.currentTimeMillis()).remove(KEY_ARM_ERROR).apply() }
                .addOnFailureListener(fel)
            // The second road (sampleStarts in Autostart.kt).
            client.requestActivityUpdates(SAMPLE_INTERVAL_MS, samplePI(app)).addOnFailureListener(fel)
        } catch (e: SecurityException) { fel(e) /* permission revoked; setup flow re-asks */ }
        runCatching { Sjalvstartsveckan.borja(app, ny) }   // DECISIONS #1193: the counting must never stop the self-start
    }

    private fun unregisterTransitions(ctx: Context) {
        try {
            val client = ActivityRecognition.getClient(ctx.applicationContext)
            client.removeActivityTransitionUpdates(transitionPI(ctx))
            client.removeActivityUpdates(samplePI(ctx))
        } catch (_: SecurityException) {}
        ctx.getSharedPreferences(PREFS, 0).edit().remove(KEY_ARMED).remove(KEY_ARM_ERROR).apply()
    }

    private fun samplePI(ctx: Context): PendingIntent = PendingIntent.getBroadcast(
        ctx, 43, Intent(ctx, DrivingSampleReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE, // AR fills extras
    )

    private fun transitionPI(ctx: Context): PendingIntent = PendingIntent.getBroadcast(
        ctx, 41, Intent(ctx, DrivingTransitionReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE, // AR fills extras
    )

    /** false = the start was refused and the driver got the notification instead. */
    private fun safeStartGuard(ctx: Context, vag: String): Boolean {
        if (GuardService.running) return true
        if (Brytare.pa(ctx, "alltid_fore_start") && !bakgrundsplatsOk(ctx)) {   // #1168 switch; #1164: no try without Alltid; the driver can still start by hand from the notice
            raknaNekad(ctx, vag, "plats")
            tapToStartNotification(ctx)
            return false
        }
        return try {
            GuardService.nastaVag = vag   // DECISIONS #1165: the guard counts start_vag when it starts
            ctx.startForegroundService(Intent(ctx, GuardService::class.java))
            true
        } catch (e: Exception) {
            GuardService.nastaVag = null
            val skal = nekSkal(e)
            raknaNekad(ctx, vag, skal)
            if (Brytare.pa(ctx, "ring") && Startring.skaLaggas(vag, skal)) Startring.lagg(ctx)   // DECISIONS #1166, switch #1168
            tapToStartNotification(ctx)
            false
        }
    }

    /** En nekad start räknas (DECISIONS #999): förut syntes den bara som notisen "Kör du?", och ingen visste hur vanlig den är. */
    /** [vag] is null for a start by hand or a restart: then only fel:start_nekad is counted, as before. */
    fun raknaNekad(ctx: Context, vag: String?, skal: String) {
        val app = ctx.applicationContext
        if (Sjalvstartsveckan.egenStart(vag)) Sjalvstartsveckan.signal(app)   // DECISIONS #1193: the car was noticed, the start refused
        kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.IO).launch {
            runCatching { Raknare.startNekad(app) }
            if (vag in Raknare.NEJ_VAGAR) runCatching { Raknare.startNej(app, vag!!, skal) }   // DECISIONS #1165
        }
    }

    /** Android's reason for a no (DECISIONS #1165): sparr = a foreground service may not start from the background
     *  (Android 12+), plats = the location permission the service type needs is missing, annat = anything else. */
    fun nekSkal(e: Throwable): String = when {
        android.os.Build.VERSION.SDK_INT >= 31 && e is android.app.ForegroundServiceStartNotAllowedException -> "sparr"
        else -> nekSkalUtanSdk(e)
    }
    fun nekSkalUtanSdk(e: Throwable): String = if (e is SecurityException) "plats" else "annat"

    fun tapToStartNotification(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel("autostart", "Autostart", NotificationManager.IMPORTANCE_HIGH))
        val open = PendingIntent.getActivity(
            ctx, 42,
            Intent(ctx, MainActivity::class.java).putExtra("auto_start", true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        nm.notify(42, Notification.Builder(ctx, "autostart")
            .setSmallIcon(android.R.drawable.ic_dialog_alert)
            .setContentTitle("Kör du?")
            .setContentText("Tryck för att starta Halkvakt-vakten.")
            .setContentIntent(open).setAutoCancel(true)
            // DECISIONS #1003. Självstarten försöker var femte minut, och varje nekat försök visar notisen igen med samma
            // id: utan detta lät den vid varje försök under hela resan. Nu låter den en gång. Den syns på låsskärmen, där
            // telefonen i hållaren står. Och den tas bort tio minuter efter det senaste nekade försöket, eftersom "ut ur
            // fordon" inte kommer fram på alla telefoner och ingen annan tar bort den.
            .setOnlyAlertOnce(true)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setTimeoutAfter(10 * 60_000L)
            .build())
    }
}

/** Target of the Activity Recognition PendingIntent (exempt background-start trigger). */
class DrivingTransitionReceiver : BroadcastReceiver() {
    // DECISIONS #1166: kept alive with goAsync() so that a start ring laid here can finish
    override fun onReceive(ctx: Context, intent: Intent) = Startring.medMottagare(this) {
        if (!AutostartManager.isEnabled(ctx)) return@medMottagare
        if (!ActivityTransitionResult.hasResult(intent)) return@medMottagare
        val result = ActivityTransitionResult.extractResult(intent) ?: return@medMottagare
        val c = AutostartManager.controller(ctx)
        for (ev in result.transitionEvents) {
            if (ev.activityType != DetectedActivity.IN_VEHICLE) continue
            val cmd = when (ev.transitionType) {
                ActivityTransition.ACTIVITY_TRANSITION_ENTER -> {
                    AutostartManager.noteSignal(ctx)
                    if (AutostartManager.arMayStartNow(ctx)) c.onVehicleEnter(GuardService.running) else AutoCmd.NONE
                }
                ActivityTransition.ACTIVITY_TRANSITION_EXIT -> c.onVehicleExit()
                else -> AutoCmd.NONE
            }
            AutostartManager.execute(ctx, cmd, c, "overgang")
        }
    }
}

/** Target of Activity Recognition's sampled readings: the second road to a start (sampleStarts in Autostart.kt). */
class DrivingSampleReceiver : BroadcastReceiver() {
    // DECISIONS #1166: kept alive with goAsync() so that a start ring laid here can finish
    override fun onReceive(ctx: Context, intent: Intent) = Startring.medMottagare(this) {
        if (!AutostartManager.isEnabled(ctx)) return@medMottagare
        if (!Brytare.pa(ctx, "avlasning")) return@medMottagare   // DECISIONS #1168: the readings are ignored, the transitions remain
        if (!ActivityRecognitionResult.hasResult(intent)) return@medMottagare
        val a = ActivityRecognitionResult.extractResult(intent)?.mostProbableActivity ?: return@medMottagare
        AutostartManager.onSample(ctx, a.type == DetectedActivity.IN_VEHICLE, a.confidence)
    }
}

/** Manifest-registered ACL receiver (exempt from implicit-broadcast limits) — the turbo path. */
class BluetoothCarReceiver : BroadcastReceiver() {
    // DECISIONS #1166: kept alive with goAsync() so that a start ring laid here can finish
    override fun onReceive(ctx: Context, intent: Intent) = Startring.medMottagare(this) {
        if (!AutostartManager.isEnabled(ctx)) return@medMottagare
        val device: BluetoothDevice = intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE) ?: return@medMottagare
        val address = try { device.address } catch (_: SecurityException) { return@medMottagare } ?: return@medMottagare
        val c = AutostartManager.controller(ctx)
        val cmd = when (intent.action) {
            BluetoothDevice.ACTION_ACL_CONNECTED -> c.onAclConnected(address, GuardService.running, klass(device))
            BluetoothDevice.ACTION_ACL_DISCONNECTED -> c.onAclDisconnected(address, GuardService.running, klass(device))
            else -> AutoCmd.NONE
        }
        AutostartManager.execute(ctx, cmd, c, "bluetooth")
    }

    private fun klass(device: BluetoothDevice): Int? = try { device.bluetoothClass?.deviceClass } catch (_: SecurityException) { null }
}

/**
 * AR registrations do not survive a reboot or an update of the app — re-arm on both (protected system broadcasts).
 * Before 27/11 only the reboot re-armed: after every update from Play the switch said on and nothing listened, until
 * the phone was restarted (Bengt's test phone never started the guard by itself). MainActivity re-arms too, so opening
 * the app is enough.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val armar = intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        if (armar && AutostartManager.isEnabled(ctx)) AutostartManager.registerTransitions(ctx)
        // DECISIONS #1164: once, after an update, a phone whose self-start is off is told so (SjalvstartNotis).
        if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) SjalvstartNotis.efterUppdatering(ctx)
        // Påminnelsen före en planerad resa (DECISIONS #983): ett larm försvinner när telefonen startas om.
        if (armar) {
            Resplan.ladda(ctx)
            Resplan.kommande()?.takeIf { it.paminn }?.avresaMs?.let { AvreseNotis.schemalagg(ctx, it) }
        }
    }
}
