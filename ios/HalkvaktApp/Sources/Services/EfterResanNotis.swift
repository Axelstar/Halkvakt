// Frågan som kommer till FÖRAREN — föraren letar aldrig (kort #203, Bengt 19/9: "som det är i dag
// är det oerhört krångligt … det kommer inte många svar"). Spegel av Androids visaEfterResan() +
// FacitSvarReceiver: när vakten stannar och resan lämnat obesvarade varningar visas en notis med
// knapparna I SIG, så att svaret kan ges från låsskärmen utan att appen öppnas.
//
// "Ja, alla stämde" hanteras här, utan att appen öppnas (ingen .foreground-option). "Något stämde
// inte" öppnar appen: en avvikelse måste pekas ut på en RAD, och det går inte från en notisknapp —
// kortet överst på Redo. bär resans rader, så föraren landar rätt.
//
// ORDNINGEN ÄR AVSIKTLIG, som på Android: svaret sparas FÖRST, sändningen är det som får misslyckas
// och försöka igen. Misslyckas den ligger svaren kvar som osända och går iväg vid nästa stillastående
// eller appstart — samma seghet som FacitSender redan har.
import AVFAudio
import Foundation
import UserNotifications

@MainActor
final class EfterResanNotis: NSObject, UNUserNotificationCenterDelegate {
    static let shared = EfterResanNotis()

    static let categoryId = "halkvakt.efterresan"
    nonisolated static let actionJa = "halkvakt.facit.ja"   // läses i nonisolated didReceive — Xcode 26 varnade vid bygge (19)
    static let actionAvvikelse = "halkvakt.facit.avvikelse"
    /// Egen identitet — får aldrig krocka med heads-up-bannern ("halkvakt.headsup").
    private static let notisId = "halkvakt.efterresan.notis"

    private let center = UNUserNotificationCenter.current()

    private override init() { super.init() }

    /// Anropas vid appstart, innan något kan levereras. Kategorin MÅSTE vara registrerad när notisen
    /// visas, annars saknar den knappar — och delegaten måste finnas när föraren trycker, även om
    /// appen startades av just det trycket.
    func register() {
        let ja = UNNotificationAction(identifier: Self.actionJa, title: "Ja, alla stämde", options: [])
        let avvikelse = UNNotificationAction(identifier: Self.actionAvvikelse, title: "Något stämde inte",
                                             options: [.foreground])
        // Alla appens kategorier registreras här, en gång: setNotificationCategories ersätter hela mängden.
        // Favoriter 2a (#817) har sin egen; heads-up-bannern får visas i CarPlay (allowInCarPlay, iOS 18.4 för Driving Task-appar).
        center.setNotificationCategories([
            UNNotificationCategory(identifier: Self.categoryId, actions: [ja, avvikelse],
                                   intentIdentifiers: [], options: []),
            FavoritNotis.kategorin,
            UNNotificationCategory(identifier: HeadsUpService.kategori, actions: [], intentIdentifiers: [], options: [.allowInCarPlay]),
        ])
        center.delegate = self
    }

    /// Visa frågan. En åt gången — en ny resa ersätter den förra, aldrig en kö.
    /// Kort #203 lager 2: bara missar ⇒ ingen kategori, alltså inga knappar — det finns inget att bekräfta; notisen öppnar kortet.
    func visa(antal: Int, missar: Int = 0) async {
        let c = UNMutableNotificationContent()
        c.title = antal > 0 ? Resan.fraga(antal) : Missar.fraga(missar)
        c.body = antal > 0 ? "Ett tryck räcker. Tystnad räknas aldrig som ja." : "Välj i appen — utan val skickas ingenting."
        if antal > 0 { c.categoryIdentifier = Self.categoryId }
        c.threadIdentifier = Self.notisId
        center.removeDeliveredNotifications(withIdentifiers: [Self.notisId])
        try? await center.add(UNNotificationRequest(identifier: Self.notisId, content: c, trigger: nil))
    }

    func ta_bort() {
        center.removeDeliveredNotifications(withIdentifiers: [Self.notisId])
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
        let visa: UNNotificationPresentationOptions = avresa ? [.banner, .list, .sound] : iBilen ? [.banner]
            : franServern ? [.banner, .list] : slag == "erbjudande" ? [.list] : []
        DispatchQueue.main.async {
            // Medan vakten går visas ingen varning från servern, som på Android (DECISIONS #923, #1039): föraren kör, och
            // vaktens egna varningar gäller vägen framför. Det går bara att styra med appen framme. Ligger appen i bakgrunden
            // visar iOS notisen själv, och appen får inte veta om den förrän föraren trycker.
            let tyst = franServern && MainActor.assumeIsolated { GuardManager.shared.running }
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
        Task { @MainActor in
            if let slag {
                Servernotis.shared.tryckt(slag: slag, rubrik: rubrik, text: kropp, partner: partner, lank: lank)
            } else if avresa {
                Resplan.shared.begarResan()   // påminnelsen öppnar den planerade resan (DECISIONS #991)
            } else if favorit {
                if let id { FavoritNotis.svar(action: action, id: id, text: text) } else { Favoriter.shared.visaFliken = true }
            } else if action == Self.actionJa {   // avvikelse ⇒ appen öppnas, kortet tar vid
                await Self.svaraAlla()
            }
            completionHandler()   // på huvudtråden
        }
    }

    /// Ett tryck, hela resan. Läser fönstret ur Prefs — utan starttid vet vi inte vad "alla" betyder.
    @MainActor
    private static func svaraAlla() async {
        let p = Prefs.shared
        guard p.facitOn, let sedan = p.tripStart else { return }
        let obes = Resan.obesvarade(p.history, p.facit, sedan: sedan)
        guard !obes.isEmpty else { return }
        p.facit = Resan.svaraAlla(p.facit, obes, svar: true)   // sparat — det dyrbara är i hamn
        shared.ta_bort()
        _ = await FacitSender.flush()                          // får misslyckas; svaren ligger kvar osända
    }
}
