// Rösten + inställningarna. AVSpeechSynthesizer duckar bilens musik via
// audiosessionens .duckOthers och släpper den när repliken är sagd — samma beteende som Androids audio focus
// (GuardService.abandonFocus i onDone).
import Foundation
import AVFoundation
import UIKit
import Observation
import HalkvaktEngine

@MainActor
final class SpeechService: NSObject, AVSpeechSynthesizerDelegate {
    static let shared = SpeechService()
    private let synth = AVSpeechSynthesizer()

    private override init() {
        super.init()
        synth.delegate = self
    }

    /// Volymen läser inte av medan rösten talar (DECISIONS #1071): då står rösten session.
    var talar: Bool { synth.isSpeaking }

    /// Viltrösten (#1190, §5.1) får aldrig försena en annan varning. Repliker ställer sig annars i kö: är den som sägs
    /// `brytbar` bryts den av nästa. Android bryter alltid (QUEUE_FLUSH).
    private var brytbarTalar = false

    func speak(_ text: String, brytbar: Bool = false) {
        if brytbarTalar && synth.isSpeaking { synth.stopSpeaking(at: .immediate) }
        brytbarTalar = brytbar
        let session = AVAudioSession.sharedInstance()
        // .voicePrompt: CarPlay och Bluetooth spelar repliken som en navigationsröst, på navigationsvolymen
        // i stället för mediavolymen (provkörning 18/10: rösten högt, musiken lågt).
        try? session.setCategory(.playback, mode: .voicePrompt, options: [.duckOthers])
        try? session.setActive(true)
        let u = AVSpeechUtterance(string: text)
        u.voice = AVSpeechSynthesisVoice(language: "sv-SE")
        u.rate = AVSpeechUtteranceDefaultSpeechRate
        begarda[ObjectIdentifier(u)] = .now
        synth.speak(u)
    }

    /// När varje replik begärdes, per replik (DECISIONS #991: med två i kö mättes den första mot den andras tid). En replik som börjar mer än `forGammalS` senare sägs inte: en varning som fått vänta på
    /// ljudet gäller inte längre där bilen är (DECISIONS #987).
    private var begarda: [ObjectIdentifier: Date] = [:]
    static let forGammalS: TimeInterval = 10

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didStart utterance: AVSpeechUtterance) {
        let nyckel = ObjectIdentifier(utterance)
        Task { @MainActor in
            guard let begard = self.begarda.removeValue(forKey: nyckel) else { return }
            let drojde = Date.now.timeIntervalSince(begard)
            if drojde > Self.forGammalS { self.synth.stopSpeaking(at: .immediate) }
        }
    }

    /// Testlarm för bakgrundsljudet (Apple 2.5.4, 5/10): talar efter `delay` sekunder så man hinner gå till
    /// hemskärmen. Bakgrundsuppgiften håller appen vaken tills repliken är sagd.
    func speakLater(_ text: String, delay: Double = 5) {
        endBackgroundTask()
        bgTask = UIApplication.shared.beginBackgroundTask { [weak self] in
            Task { @MainActor in self?.endBackgroundTask() }
        }
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(delay))
            speak(text)
            try? await Task.sleep(for: .seconds(6))
            endBackgroundTask()
        }
    }

    // Provkörning 18/10: sessionen aktiverades men släpptes aldrig, så bilens musik stod kvar nedduckad efter repliken.
    // När rösten tystnat avaktiveras den med .notifyOthersOnDeactivation, så att musiken tonar upp igen.
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        Task { @MainActor in self.releaseSession() }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        Task { @MainActor in self.releaseSession() }
    }

    // Dirk 15/12 (Spotify via Bluetooth): the music stayed ducked for tens of seconds after the line. Right after didFinish,
    // isSpeaking can still read true, and setActive(false) fails while the synthesizer's audio I/O is still winding down
    // (AVAudioSession "is busy"). Both were swallowed, so the session stayed active with .duckOthers until something else
    // deactivated it. Now both cases are retried every 0.3 s for up to 3 s. A line that is really queued gets its own didFinish.
    private static let slappForsok = 10
    private func releaseSession(forsok: Int = 0) {
        let igen = { [weak self] in
            guard forsok < Self.slappForsok else { return }
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(300))
                self?.releaseSession(forsok: forsok + 1)
            }
        }
        guard !synth.isSpeaking else { igen(); return }   // en replik till står i kö — släpp efter den
        do {
            try AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        } catch {
            igen(); return
        }
        Volymen.shared.efterRosten()   // DECISIONS #1100: ett reglage som syns tar tillbaka sessionen
    }

    private var bgTask: UIBackgroundTaskIdentifier = .invalid
    private func endBackgroundTask() {
        guard bgTask != .invalid else { return }
        UIApplication.shared.endBackgroundTask(bgTask)
        bgTask = .invalid
    }
}

@MainActor
@Observable
final class Prefs {
    static let shared = Prefs()
    private let d = UserDefaults.standard

    var accident: Bool { didSet { d.set(accident, forKey: "k.accident"); Raknare.installning("accident:\(accident ? "pa" : "av")") } }
    var slippery: Bool { didSet { d.set(slippery, forKey: "k.slippery"); Raknare.installning("slippery_segment:\(slippery ? "pa" : "av")") } }
    var icing: Bool { didSet { d.set(icing, forKey: "k.icing"); Raknare.installning("icing_point:\(icing ? "pa" : "av")") } }
    var wildlife: Bool { didSet { d.set(wildlife, forKey: "k.wildlife"); Raknare.installning("wildlife:\(wildlife ? "pa" : "av")") } }
    var camera: Bool { didSet { d.set(camera, forKey: "k.camera"); Raknare.installning("camera:\(camera ? "pa" : "av")") } }
    /// Längsta förvarning i meter (motorns leadMaxM) — ett tak. Kort #259: motorn talar vid fart × 30 s, så över 1 200 m
    /// (≈ 30 s i 140 km/h) gjorde reglaget ingenting. Äldre sparade värden upp till 3 000 läses som 1 200: samma beteende.
    static let leadRange: ClosedRange<Double> = 400...1200
    var leadMaxM: Double { didSet { d.set(leadMaxM, forKey: "k.leadMaxM"); Raknare.installning("forvarning:\(Int(leadMaxM))") } }
    /// #24: senaste repliken, överlever omstart — hemskärmens "Senast sagt".
    var lastSaidText: String? { didSet { d.set(lastSaidText, forKey: "k.lastSaidText") } }
    var lastSaidAt: Date? { didSet { d.set(lastSaidAt, forKey: "k.lastSaidAt") } }
    /// Resans varningar, persistenta, för Redo.-kvittot. Nyast SIST, som Androids AlertHistory.
    var history: [AlertEntry] { didSet { d.set(try? JSONEncoder().encode(history), forKey: "k.history") } }
    /// När den pågående resan började (Redo.-kvittot). Överlever omstart.
    var tripStart: Date? { didSet { d.set(tripStart, forKey: "k.tripStart") } }
    /// Redo efter tur (designen 01b): senaste resans slut och sträcka.
    var lastTripEnd: Date? { didSet { d.set(lastTripEnd, forKey: "k.lastTripEnd") } }
    var lastTripKm: Double { didSet { d.set(lastTripKm, forKey: "k.lastTripKm") } }
    /// DECISIONS #829: antalet avslutade vaktpass, och om kortet *Tipsa en vän* på Redo. är avfärdat. Bara i telefonen.
    var vaktPass: Int { didSet { d.set(vaktPass, forKey: "k.vaktPass") } }
    var tipsaDold: Bool { didSet { d.set(tipsaDold, forKey: "k.tipsaDold") } }
    /// Introduktionen visad? (DECISIONS #36) Kan nollställas från Inställningar.
    var onboardingDone: Bool { didSet { d.set(onboardingDone, forKey: "k.onboardingDone") } }
    /// Appens anonyma dagsräknare (DECISIONS #772): osända händelser, och vad enheten redan räknat en gång. Raknare.swift.
    var raknareKo: [RaknadHandelse] { didSet { d.set(try? JSONEncoder().encode(raknareKo), forKey: "k.raknareKo") } }
    var raknat: [String] { didSet { d.set(raknat, forKey: "k.raknat") } }
    /// #787: när telefonen började räkna, och om den hade appen redan då (kohorten). Sätts en gång, i init.
    let raknareForst: Date
    let raknareBefintlig: Bool
    /// #787: det pågående vaktpasset ("metod|start"), så att ett pass som appen dog mitt i räknas som avbrutet; och senaste aktiva dygnet.
    var raknarePass: String? { didSet { d.set(raknarePass, forKey: "k.raknarePass") } }
    var raknareAktivDag: String? { didSet { d.set(raknareAktivDag, forKey: "k.raknareAktivDag") } }
    /// DECISIONS #1138: senaste kalenderveckan ("2026-W51") och -månaden ("2026-12") som räknades som aktiv.
    var raknareAktivVecka: String? { didSet { d.set(raknareAktivVecka, forKey: "k.raknareAktivVecka") } }
    var raknareAktivManad: String? { didSet { d.set(raknareAktivManad, forKey: "k.raknareAktivManad") } }
    /// DECISIONS #1141: de senaste kommunnotiserna som räknats som visade (Apples id på notisen), och den senast öppnade ("slag|tid").
    var raknareNotiser: [String] { didSet { d.set(raknareNotiser, forKey: "k.raknareNotiser") } }
    var raknareNotisOppnad: String? { didSet { d.set(raknareNotisOppnad, forKey: "k.raknareNotisOppnad") } }
    /// Senaste gången vakten startades av intentet (automation eller Siri) — guidens kvitto.
    var lastIntentStartAt: Date? { didSet { d.set(lastIntentStartAt, forKey: "k.lastIntentStartAt") } }
    /// Vakna själv vid körning (kräver Alltid). Standard på. DECISIONS #40.
    /// Kvitto för självväckningen (DECISIONS #46): när vaknade vakten själv senast, och hur länge körde den.
    var lastAutoWakeAt: Date? { didSet { d.set(lastAutoWakeAt, forKey: "k.lastAutoWakeAt") } }
    var lastAutoWakeMinutes: Int { didSet { d.set(lastAutoWakeMinutes, forKey: "k.lastAutoWakeMinutes") } }
    var autoWake: Bool {
        didSet {
            d.set(autoWake, forKey: "k.autoWake")
            Raknare.installning("autostart:\(autoWake ? "pa" : "av")")   // #787
            Task { @MainActor in GuardManager.shared.armAutoWake() }   // MainActor-isolerad
        }
    }

    private init() {
        accident = d.object(forKey: "k.accident") as? Bool ?? true
        slippery = d.object(forKey: "k.slippery") as? Bool ?? true
        icing = d.object(forKey: "k.icing") as? Bool ?? true
        wildlife = d.object(forKey: "k.wildlife") as? Bool ?? true
        camera = d.object(forKey: "k.camera") as? Bool ?? true
        leadMaxM = min(max(d.object(forKey: "k.leadMaxM") as? Double ?? Prefs.leadRange.upperBound,
                           Prefs.leadRange.lowerBound), Prefs.leadRange.upperBound)
        lastSaidText = d.string(forKey: "k.lastSaidText")
        lastSaidAt = d.object(forKey: "k.lastSaidAt") as? Date
        // Betatestet är borttaget (DECISIONS #1041): facitsvaren, missarna, statusraden och felsökningens GPS-värden tas bort
        // ur telefonen, och mätningens fil likaså. Ingenting av det sändes längre.
        for k in ["k.lastSaidId", "k.facitOn", "k.facit", "k.facitStatus", "k.facitStatusAt", "k.missar", "k.varningsspar"] {
            d.removeObject(forKey: k)
        }
        try? FileManager.default.removeItem(at: FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("matningen.json"))
        history = d.data(forKey: "k.history").flatMap { try? JSONDecoder().decode([AlertEntry].self, from: $0) } ?? []
        tripStart = d.object(forKey: "k.tripStart") as? Date
        lastTripEnd = d.object(forKey: "k.lastTripEnd") as? Date
        lastTripKm = d.double(forKey: "k.lastTripKm")
        vaktPass = d.integer(forKey: "k.vaktPass")
        tipsaDold = d.bool(forKey: "k.tipsaDold")
        onboardingDone = d.bool(forKey: "k.onboardingDone")
        raknareKo = d.data(forKey: "k.raknareKo").flatMap { try? JSONDecoder().decode([RaknadHandelse].self, from: $0) } ?? []
        raknat = d.stringArray(forKey: "k.raknat") ?? []
        // #787: en telefon som redan bar spår av appen (introduktionen, 0.3.15:s räknare, en resa) är befintlig, annars ny.
        if let forst = d.object(forKey: "k.raknareForst") as? Date {
            raknareForst = forst
            raknareBefintlig = d.bool(forKey: "k.raknareBefintlig")
        } else {
            raknareForst = .now
            raknareBefintlig = d.bool(forKey: "k.onboardingDone") || !(d.stringArray(forKey: "k.raknat") ?? []).isEmpty
                || d.object(forKey: "k.lastTripEnd") != nil || d.data(forKey: "k.history") != nil
            d.set(raknareForst, forKey: "k.raknareForst")
            d.set(raknareBefintlig, forKey: "k.raknareBefintlig")
        }
        raknarePass = d.string(forKey: "k.raknarePass")
        raknareAktivDag = d.string(forKey: "k.raknareAktivDag")
        raknareAktivVecka = d.string(forKey: "k.raknareAktivVecka")
        raknareAktivManad = d.string(forKey: "k.raknareAktivManad")
        raknareNotiser = d.stringArray(forKey: "k.raknareNotiser") ?? []
        raknareNotisOppnad = d.string(forKey: "k.raknareNotisOppnad")
        lastIntentStartAt = d.object(forKey: "k.lastIntentStartAt") as? Date
        autoWake = d.object(forKey: "k.autoWake") as? Bool ?? true
        lastAutoWakeAt = d.object(forKey: "k.lastAutoWakeAt") as? Date
        lastAutoWakeMinutes = d.integer(forKey: "k.lastAutoWakeMinutes")
    }

    /// Tystad kategori: motorn minns, munnen tiger — samma princip som Android.
    func enabled(_ kind: HazardKind) -> Bool {
        switch kind {
        case .accident: return accident
        case .slippery_segment: return slippery
        case .icing_point: return icing
        case .wildlife: return wildlife
        case .camera: return camera
        case .kandidat: return slippery   // #577: följer reglaget Halka — den säger halka, och har inget eget reglage
        case .smavag: return slippery     // #828: följer också reglaget Halka, som kandidaten
        case .viltstracka: return false   // #1190: viltrösten är av tills den har sitt eget reglage
        }
    }

    func label(_ kind: HazardKind) -> String {
        switch kind {
        case .accident: return "Olycka/hinder"
        case .slippery_segment: return "Halt väglag"
        case .icing_point: return "Frysrisk"
        case .wildlife: return "Vilt"
        case .camera: return "Fartkamera"
        case .kandidat: return "Halka (beta)"
        case .smavag: return "Halka på småvägar (beta)"
        case .viltstracka: return "Viltolyckor"
        }
    }
}
