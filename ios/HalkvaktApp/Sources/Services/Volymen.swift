// Volymen (DECISIONS #1071, Axel 7/12): rösten spelas på mediavolymen, inte på ringvolymen, och iPhone sparar en egen
// mediavolym per ljudväg (högtalaren, Bluetooth, CarPlay, hörlurar). 7/12 hörde Axel, Bengt och Malin ingen röst fast ljudet
// var på: ringvolymen stod högt, mediavolymen lågt. Apple låter ingen app ändra volymen, men den får läsas. Därför:
// en rad i körläget och på introduktionens sista sida när den är låg, och en notis när vakten startar eller en bil kopplar upp
// med appen i bakgrunden. Notisen spelar sitt ljud på ringvolymen och når fram när rösten inte gör det. Högst en per pass och tre
// per dag (Bengt 8/12, del A). Inget lämnar telefonen.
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
    /// Bengt 8/12 (del A2) med Axels tak: högst en notis per vaktpass och högst tre per dag.
    static let notiserPerDag = 3
    private static let dagNyckel = "k.volymNotisDag"
    private static let antalNyckel = "k.volymNotisAntal"

    /// Mediavolymen för den ljudväg som gäller nu, 0–1.
    private(set) var niva: Float = 1
    var lag: Bool { niva < Self.lagGrans }
    private var notisIPasset = false
    /// DECISIONS #1097: notisen när en varning läses upp med låg volym, högst en per pass.
    private var varningsnotisIPasset = false

    /// Läsningen går på händelser, inte på en timer (Bengt 8/12): när ljudvägen byts. Kopplar en bil eller hörlurar upp
    /// medan vakten går körs kontrollen igen, så att bilens volym läses också när vakten startades för hand före färd (del A1).
    private init() {
        NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { n in
            let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
            let skal = raw.flatMap(AVAudioSession.RouteChangeReason.init(rawValue:))
            guard skal == .newDeviceAvailable || skal == .oldDeviceUnavailable else { return }
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(2))   // låt bilen koppla upp färdigt
                if skal == .newDeviceAvailable, GuardManager.shared.running { await self.kontroll() } else { self.las() }
            }
        }
    }

    /// Läser volymen. outputVolume är bara säker när appens ljudsession är aktiv, så sessionen slås på en kort stund som
    /// .ambient med .mixWithOthers: den avbryter och duckar inget annat ljud. Aldrig medan rösten talar, då står dess session.
    /// Går sessionen inte att slå på används inte värdet (del A3): då står den förra läsningen kvar och svaret är false.
    @discardableResult
    func las() -> Bool {
        guard !SpeechService.shared.talar else { return false }
        guard aktivera() else { return false }
        niva = AVAudioSession.sharedInstance().outputVolume
        if reglage == 0 { try? AVAudioSession.sharedInstance().setActive(false) }
        return true
    }

    /// Röstens egen volym (Axel 10/12, DECISIONS #1100): rösten talar som navigationsröst (.playback, .voicePrompt), och den har en
    /// egen volym, skild från musik och media. Läsningen och reglaget använder därför samma kategori och läge som rösten; med
    /// .mixWithOthers i stället för .duckOthers, så att musiken inte sänks bara för att volymen läses eller reglaget visas.
    @discardableResult
    private func aktivera() -> Bool {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(.playback, mode: .voicePrompt, options: [.mixWithOthers])
            try session.setActive(true)
            return true
        } catch {
            return false
        }
    }

    /// Antalet volymreglage som syns. Medan något syns står röstens session aktiv, så att systemets reglage (MPVolumeView)
    /// ställer röstens volym och inte mediavolymen (DECISIONS #1100).
    private var reglage = 0

    func reglageVisas() {
        reglage += 1
        if !SpeechService.shared.talar { aktivera() }
    }

    func reglageDolt() {
        reglage = max(0, reglage - 1)
        if reglage == 0, !SpeechService.shared.talar {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }

    /// Efter att rösten talat och släppt sin session: syns ett reglage tas sessionen tillbaka, i reglagets läge.
    func efterRosten() {
        if reglage > 0 { aktivera() }
    }

    /// Ökar varje gång föraren släpper ett volymreglage (DECISIONS #1100): startsidans panel står kvar medan föraren drar och
    /// går bort först efter att reglaget släppts.
    private(set) var slappt = 0
    func reglagetSlappt() { slappt += 1 }

    /// Systemets volymreglage i appen (DECISIONS #1092, #1097) visar volymen för ljudvägen som gäller nu; dess värde är samma tal.
    func satt(_ v: Float) { niva = v }

    /// Precis innan en varning läses upp (DECISIONS #1097, Axel 10/12): volymen kan ha sänkts mitt i resan. Är den låg och appen
    /// i bakgrunden kommer en notis med repliken, högst en per pass. Med appen framme visar körläget raden. Läser inte medan rösten
    /// talar (då står dess session); då gäller förra läsningen.
    func foreVarning(_ replik: String) {
        las()
        guard lag, !varningsnotisIPasset, UIApplication.shared.applicationState != .active else { return }
        varningsnotisIPasset = true
        Task {
            await Self.notis(titel: "Volymen är låg",
                             text: "Halkvakt varnade: \(replik) Volymen är låg, så du hörde det troligen inte. Höj volymen.")
        }
    }

    /// Efter att föraren tryckt Spela rösten: läs om när rösten tystnat, så att raden går bort när volymen är höjd.
    func lasEfterRosten() {
        Task {
            try? await Task.sleep(for: .milliseconds(400))
            while SpeechService.shared.talar { try? await Task.sleep(for: .milliseconds(300)) }
            las()
        }
    }

    /// När vakten startar: ett nytt pass, och kontrollen.
    func vidStart() async {
        notisIPasset = false
        varningsnotisIPasset = false
        await kontroll()
    }

    /// Är volymen låg och appen ligger i bakgrunden kommer en notis, högst en per pass och tre per dag. Med appen framme
    /// visar körläget raden i stället.
    func kontroll() async {
        guard las(), lag, !notisIPasset, UIApplication.shared.applicationState != .active else { return }
        let idag = Self.dag(.now)
        let d = UserDefaults.standard
        let antal = d.string(forKey: Self.dagNyckel) == idag ? d.integer(forKey: Self.antalNyckel) : 0
        guard antal < Self.notiserPerDag else { return }
        guard await Self.notis(titel: "Volymen är låg",
                               text: "Halkvakt är igång, men du hör inte varningarna. Tryck här och höj volymen.") else { return }
        notisIPasset = true
        d.set(idag, forKey: Self.dagNyckel)
        d.set(antal + 1, forKey: Self.antalNyckel)
    }

    /// En notis med ljud, också på bilens skärm. Falskt när notiserna inte är tillåtna.
    @discardableResult
    private static func notis(titel: String, text: String) async -> Bool {
        let center = UNUserNotificationCenter.current()
        guard await center.notificationSettings().authorizationStatus == .authorized else { return false }
        let c = UNMutableNotificationContent()
        c.title = titel
        c.body = text
        c.sound = .default
        c.interruptionLevel = .timeSensitive
        c.categoryIdentifier = HeadsUpService.kategori   // allowInCarPlay: syns också på bilens skärm
        try? await center.add(UNNotificationRequest(identifier: notisId, content: c, trigger: nil))
        return true
    }

    private static func dag(_ t: Date) -> String {
        let k = Calendar.current.dateComponents([.year, .month, .day], from: t)
        return "\(k.year ?? 0)-\(k.month ?? 0)-\(k.day ?? 0)"
    }
}
