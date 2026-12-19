package se.halkvakt.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Debug build only (DECISIONS #1166): pretends an "in a vehicle" reading while the app is in the background, so that the
 *  emulator shows the block, the ring and the exempt start in logcat.
 *  adb shell am broadcast -n se.halkvakt.app/.ProvAvlasning */
class ProvAvlasning : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) = Startring.medMottagare(this) {
        AutostartManager.onSample(ctx, inVehicle = true, confidence = 100)
    }
}
