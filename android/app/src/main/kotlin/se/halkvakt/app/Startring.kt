// THE START RING (DECISIONS #1166, Bengt's proposal 19/12). Android 12+ refuses a foreground service started from the background
// unless the app has just received an exempt event: the activity transition or a geofence event, not the sampled readings.
// When a self-start is refused with the background block (sparr), the app lays a geofence of 200 m around the last known position,
// alive for 2 minutes, with an initial trigger on both enter and exit, so that an event comes at once wherever the phone is. The
// event arrives in StartringReceiver, which starts the guard with the way "ring". A start that is refused again never lays a new
// ring. Nothing leaves the phone for Halkvakt: the position goes to Google's location service on the phone, the same service that
// already gives the guard its position. Released only if the test on a phone passes (Axel 19/12).
package se.halkvakt.app

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.google.android.gms.location.Geofence
import com.google.android.gms.location.GeofencingEvent
import com.google.android.gms.location.GeofencingRequest
import com.google.android.gms.location.LocationServices
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

object Startring {
    private const val ID = "startring"
    private const val RADIE_M = 200f
    private const val LIVSTID_MS = 2 * 60_000L

    /** Pure rule, tested in StartringTest: only the background block, never from the ring itself, only a way that can be refused. */
    fun skaLaggas(vag: String?, skal: String): Boolean = skal == "sparr" && vag != "ring" && vag in Raknare.NEJ_VAGAR

    /** The receiver that is running now, kept alive with goAsync() until addGeofences has answered (see [medMottagare]). */
    private var vantar: BroadcastReceiver.PendingResult? = null

    /** Runs a receiver's work with goAsync(); a ring laid inside it takes over finishing, otherwise it finishes at once. */
    fun medMottagare(r: BroadcastReceiver, arbete: () -> Unit) {
        val pr = r.goAsync()
        vantar = pr
        try { arbete() } finally { vantar?.let { vantar = null; it.finish() } }
    }

    fun lagg(ctx: Context) {
        val pr = vantar.also { vantar = null }
        val app = ctx.applicationContext
        val klar = { pr?.finish(); Unit }
        try {
            LocationServices.getFusedLocationProviderClient(app).lastLocation
                .addOnSuccessListener { loc ->
                    if (loc == null) { klar(); return@addOnSuccessListener }   // no position, no ring
                    val ring = Geofence.Builder().setRequestId(ID)
                        .setCircularRegion(loc.latitude, loc.longitude, RADIE_M)
                        .setExpirationDuration(LIVSTID_MS)
                        .setTransitionTypes(Geofence.GEOFENCE_TRANSITION_ENTER or Geofence.GEOFENCE_TRANSITION_EXIT)
                        .build()
                    val req = GeofencingRequest.Builder()
                        .setInitialTrigger(GeofencingRequest.INITIAL_TRIGGER_ENTER or GeofencingRequest.INITIAL_TRIGGER_EXIT)
                        .addGeofence(ring).build()
                    try {
                        LocationServices.getGeofencingClient(app).addGeofences(req, pi(app))
                            .addOnSuccessListener { rakna(app, "lagd"); klar() }
                            .addOnFailureListener { rakna(app, "fel"); klar() }
                    } catch (_: SecurityException) { rakna(app, "fel"); klar() }
                }
                .addOnFailureListener { klar() }
        } catch (_: SecurityException) { klar() }
    }

    fun taBort(ctx: Context) {
        runCatching { LocationServices.getGeofencingClient(ctx).removeGeofences(listOf(ID)) }
    }

    fun rakna(ctx: Context, v: String) {
        CoroutineScope(Dispatchers.IO).launch { runCatching { Raknare.ring(ctx, v) } }
    }

    private fun pi(ctx: Context): PendingIntent = PendingIntent.getBroadcast(
        ctx, 44, Intent(ctx, StartringReceiver::class.java),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE,   // the geofencing service fills the extras
    )
}

/** The ring's event: an exempt start, done here in onReceive because how long Android allows it afterwards is unknown. */
class StartringReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val ev = GeofencingEvent.fromIntent(intent)
        Startring.taBort(ctx)
        if (ev == null || ev.hasError()) { Startring.rakna(ctx, "fel"); return }
        Startring.rakna(ctx, "kom")
        if (!AutostartManager.isEnabled(ctx) || GuardService.running || !AutostartManager.arMayStartNow(ctx)) return
        val c = AutostartManager.controller(ctx)
        AutostartManager.execute(ctx, c.onVehicleEnter(GuardService.running), c, "ring")
    }
}
