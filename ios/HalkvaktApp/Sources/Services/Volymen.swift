// Volymen (DECISIONS #1071, Axel 7/12): rösten spelas på mediavolymen, inte på ringvolymen, och iPhone sparar en egen
// mediavolym per ljudväg (högtalaren, Bluetooth, CarPlay, hörlurar). 7/12 hörde Axel, Bengt och Malin ingen röst fast ljudet
// var på: ringvolymen stod högt, mediavolymen lågt. Apple låter ingen app ändra volymen, men den får läsas. Därför:
// en rad i körläget och på introduktionens sista sida när den är låg, och en notis när vakten startar med appen i bakgrunden.
// Notisen spelar sitt ljud på ringvolymen och når fram när rösten inte gör det. Högst en om dagen. Inget lämnar telefonen.
import AVFoundation
import Observation
import UIKit
import UserNotifications

@MainActor
@Observable
final class Volymen {
    static let shared = Volymen()
    /// Under 30 % av mediavolymen räknas som för lågt för att höras i en bil.
    static let lagGrans: Float = 0.3
    static let notisId = "halkvakt.volym"
    private static let notisDagNyckel = "k.volymNotisDag"

    /// Mediavolymen för den ljudväg som gäller nu, 0–1.
    private(set) var niva: Float = 1
    var lag: Bool { niva < Self.lagGrans }

    private init() {}

    /// Läser volymen. outputVolume är bara säker när appens ljudsession är aktiv, så sessionen slås på en kort stund som
    /// .ambient med .mixWithOthers: den avbryter och duckar inget annat ljud. Aldrig medan rösten talar, då står dess session.
    func las() {
        guard !SpeechService.shared.talar else { return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        try? session.setActive(true)
        niva = session.outputVolume
        try? session.setActive(false)
    }

    /// När vakten startar: är volymen låg och appen ligger i bakgrunden kommer en notis, högst en per dag. Med appen framme
    /// visar körläget raden i stället.
    func vidStart() async {
        las()
        guard lag, UIApplication.shared.applicationState != .active else { return }
        let idag = Self.dag(.now)
        let d = UserDefaults.standard
        guard d.string(forKey: Self.notisDagNyckel) != idag else { return }
        let center = UNUserNotificationCenter.current()
        guard await center.notificationSettings().authorizationStatus == .authorized else { return }
        let c = UNMutableNotificationContent()
        c.title = "Volymen är låg"
        c.body = "Halkvakt är igång, men du hör inte varningarna. Tryck här och höj volymen."
        c.sound = .default
        c.interruptionLevel = .timeSensitive
        c.categoryIdentifier = HeadsUpService.kategori   // allowInCarPlay: syns också på bilens skärm
        try? await center.add(UNNotificationRequest(identifier: Self.notisId, content: c, trigger: nil))
        d.set(idag, forKey: Self.notisDagNyckel)
    }

    private static func dag(_ t: Date) -> String {
        let k = Calendar.current.dateComponents([.year, .month, .day], from: t)
        return "\(k.year ?? 0)-\(k.month ?? 0)-\(k.day ?? 0)"
    }
}
