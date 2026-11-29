// Uppdateringsfrågan (DECISIONS #998, Bengts punkt 6): Google Plays egen fråga "Uppdatering finns", för de telefoner som har
// automatisk uppdatering avstängd och annars aldrig får en rättning. Frågan går mellan telefonen och Google Play: Play får
// enhetens metadata, appens version och vilka moduler som är installerade (Googles egen beskrivning av biblioteket). Ingenting
// går till Halkvakt. Hämtningen sker i bakgrunden (FLEXIBLE), och den hämtade versionen sätts in nästa gång appen öppnas.
// Aldrig medan vakten går: installationen startar om appen.
package se.halkvakt.app

import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability

object Uppdatering {
    /** En fråga per gång appen startas: den som svarat nej ska inte få den igen varje gång appen kommer fram. */
    private var fragad = false

    /** Från MainActivity.onResume. Utan Google Play (emulatorn, en sidladdad app) händer ingenting. */
    fun kolla(activity: MainActivity) {
        if (GuardService.running) return
        runCatching {
            val play = AppUpdateManagerFactory.create(activity)
            play.appUpdateInfo.addOnSuccessListener { info ->
                if (GuardService.running) return@addOnSuccessListener
                if (info.installStatus() == InstallStatus.DOWNLOADED) { play.completeUpdate(); return@addOnSuccessListener }
                if (!fragad && info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
                    info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)) {
                    fragad = true
                    runCatching { play.startUpdateFlow(info, activity, AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build()) }
                }
            }
        }
    }
}
