// Delegaten för alla appens notiser och registreringen av deras kategorier: Spara resan? (Favoriter 2a, #817), varningens
// banner (CarPlay, #996), serverns notiser (#926) och påminnelsen före resan (#991). Namnet är kvar från frågan efter resan,
// som försvann med betatestet (DECISIONS #1041). Ett tryck på den gamla notisen gör ingenting, och den tas bort vid start.
import AVFAudio
import Foundation
import UserNotifications

@MainActor
final class EfterResanNotis: NSObject, UNUserNotificationCenterDelegate {
    static let shared = EfterResanNotis()

    /// Frågan efter resan i äldre byggen: tas bort om den ligger kvar i notiscentret (DECISIONS #1041).
    private static let gammalNotisId = "halkvakt.efterresan.notis"

    private let center = UNUserNotificationCenter.current()

    private override init() { super.init() }

    /// Anropas vid appstart, innan något kan levereras. Kategorin MÅSTE vara registrerad när notisen
    /// visas, annars saknar den knappar — och delegaten måste finnas när föraren trycker, även om
    /// appen startades av just det trycket.
    func register() {
        // Alla appens kategorier registreras här, en gång: setNotificationCategories ersätter hela mängden.
        // Favoriter 2a (#817) har sin egen; heads-up-bannern får visas i CarPlay (allowInCarPlay, iOS 18.4 för Driving Task-appar).
        center.setNotificationCategories([
            FavoritNotis.kategorin,
            UNNotificationCategory(identifier: HeadsUpService.kategori, actions: [], intentIdentifiers: [], options: [.allowInCarPlay]),
        ])
        center.delegate = self
        center.removeDeliveredNotifications(withIdentifiers: [Self.gammalNotisId])
    }

    // MARK: - UNUserNotificationCenterDelegate

    /// I förgrunden visas ingen banner — exakt som innan appen fick en delegat alls. Heads-up-bannern
    /// (#23) är till för när Halkvakt ligger BAKOM kartan; står föraren i appen säger skärmen redan allt.
    ///
    /// KRASCHEN I 0.3.13–0.3.15 (Xcode Organizer 7/11, DECISIONS #817): delegatens async-varianter är nonisolated, och iOS kör då
    /// deras avslut på en bakgrundstråd i Swift concurrency. UIKit uppdaterar ögonblicksbilden för bakgrunden i samma avslut
    /// (`_updateSnapshotAndStateRestorationWithAction`) och kraschar utanför huvudtråden — vid ett tryck på en notis. Därför
    /// varianterna med completionHandler, som alltid anropas på huvudtråden.
    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                            withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        // En varning från servern (DECISIONS #926) visas också med appen öppen: föraren ska inte missa den för att appen råkade
        // stå framme. Ett erbjudande får ingen banner då, men läggs i notiscentret så att föraren hittar det senare (DECISIONS #927):
        // provet 20/11 visade att det annars försvann utan spår.
        let slag = notification.request.content.userInfo["slag"] as? String
        // Påminnelsen före en planerad resa visas också med appen framme (DECISIONS #991): föraren bad om den.
        let avresa = notification.request.identifier == AvreseNotis.id
        // Varningens banner under körning visas inte med appen framme: varningskortet står då på telefonens skärm. Men är bilens
        // skärm ansluten ska den fram ändå (DECISIONS #996): annars kom den aldrig till bilen när appen låg öppen på telefonen,
        // vilket den gör under en vanlig resa. Axels prov i CarPlay Simulator 29/11: rösten sa varningen, skärmen visade inget.
        let iBilen = notification.request.identifier == "halkvakt.headsup" && (CarPlaySceneDelegate.ansluten
            || AVAudioSession.sharedInstance().currentRoute.outputs.contains { $0.portType == .carAudio })
        let franServern = slag == "varning" || slag == "prov"
        let notisId = notification.request.identifier, ord = notification.request.content.userInfo["ord"] as? String   // räknaren (#1141)
        let visa: UNNotificationPresentationOptions = avresa ? [.banner, .list, .sound] : iBilen ? [.banner]
            : franServern ? [.banner, .list] : slag == "erbjudande" ? [.list] : []
        DispatchQueue.main.async {
            // Medan vakten går visas ingen varning från servern, som på Android (DECISIONS #923, #1039): föraren kör, och
            // vaktens egna varningar gäller vägen framför. Det går bara att styra med appen framme. Ligger appen i bakgrunden
            // visar iOS notisen själv, och appen får inte veta om den förrän föraren trycker.
            let tyst = franServern && MainActor.assumeIsolated { GuardManager.shared.running }
            if slag == "varning", !tyst { MainActor.assumeIsolated { Raknare.notisVisad(id: notisId, ord: ord) } }
            completionHandler(tyst ? [] : visa)
        }
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                            withCompletionHandler completionHandler: @escaping () -> Void) {
        // Läs allt ur svaret här: det är inte Sendable och får inte följa med till huvudtråden.
        let n = response.notification.request.content
        let favorit = n.categoryIdentifier == FavoritNotis.kategori || n.threadIdentifier == "halkvakt.favorit.notis"
        let id = n.userInfo[FavoritNotis.resaNyckel] as? String
        let text = (response as? UNTextInputNotificationResponse)?.userText
        let action = response.actionIdentifier
        // Notiser från servern (DECISIONS #926): slaget säger vad trycket öppnar.
        let slag = n.userInfo["slag"] as? String
        let avresa = response.notification.request.identifier == AvreseNotis.id
        let rubrik = n.title, kropp = n.body
        let partner = n.userInfo["partner"] as? String, lank = n.userInfo["lank"] as? String
        let varfor = n.userInfo["varfor"] as? String, sen = n.userInfo["sen"] as? String   // rutan (DECISIONS #1116)
        let notisId = response.notification.request.identifier, ord = n.userInfo["ord"] as? String   // räknaren (DECISIONS #1141)
        Task { @MainActor in
            if let slag {
                Servernotis.shared.tryckt(slag: slag, rubrik: rubrik, text: kropp, partner: partner, lank: lank, varfor: varfor, sen: sen,
                                          id: notisId, ord: ord)
            } else if avresa {
                Resplan.shared.begarResan()   // påminnelsen öppnar den planerade resan (DECISIONS #991)
            } else if favorit {
                if let id { FavoritNotis.svar(action: action, id: id, text: text) } else { Favoriter.shared.visaFliken = true }
            }
            completionHandler()   // på huvudtråden
        }
    }
}
