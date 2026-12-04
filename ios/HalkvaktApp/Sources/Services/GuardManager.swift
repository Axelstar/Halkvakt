// Vakten: CoreLocation i bakgrunden → motorsteg → röst + logg.
// Spegel av Androids GuardService-beteende: tystad kategori behåller
// motorminnet (gaten sitter vid munnen), körlägesstatistik, 8 s-varningskort.
import Foundation
import AVFoundation
import CoreLocation
import Observation
import HalkvaktEngine

@MainActor
@Observable
final class GuardManager: NSObject, CLLocationManagerDelegate {
    static let shared = GuardManager()

    // UI-tillstånd
    var running = false
    var authStatus: CLAuthorizationStatus = .notDetermined
    var snapshotInfo: String?
    /// När lägesfilen skrevs, för kortet om en vald fara på startsidan (DECISIONS #922).
    var lagetFran: Date?
    var nearby: [NearbyItem] = []
    var lastLoc: (lon: Double, lat: Double)?
    var currentWarning: Alert?
    /// Vad varningskortet visar (DECISIONS #444): varningen + farans egen metadata — vägnummer, gräns, bro, röjningstid.
    func card(for alert: Alert) -> WarningCard { WarningCard.make(alert, meta: pointMeta(alert.hazardId)) }
    var history: [Alert] = []
    /// Platsen är avslagen (Aldrig/begränsad) — knappen kan inte starta; UI ska säga varför.
    var locationDenied = false

    // Körlägesstatistik
    var startedAt: Date?
    var distanceKm = 0.0
    /// Körtid i sekunder, exklusive pauser (resan håller ihop över mackstopp).
    var drivingSeconds: TimeInterval {
        guard let s = startedAt else { return 0 }
        return max(0, Date.now.timeIntervalSince(s) - tripPausedSeconds)
    }
    var alertCount = 0
    var lastSaid: String?
    /// Sant så länge den laddade väglagsdatan är för gammal. Halkvarningarna är då avstängda, så På vakt säger inte "Tyst så länge".
    var dataStale = false

    private let manager = CLLocationManager()
    private var engine: AlertEngine?
    private(set) var hazards: [Hazard] = []   // läses av kartan Nära dig (kort #659)
    /// Kort #203 lager 2: alla stationer ur static.json — missens plats. Den förra listan står kvar om en laddning saknar den.
    private var stations: [Station] = []
    private var prevLoc: CLLocation?
    private var dismissTask: Task<Void, Never>?
    private var headsUpTask: Task<Void, Never>?

    // Självstopp (DECISIONS #35): en vakt som startade automatiskt ska sluta automatiskt.
    // Står bilen still i en kvart är resan slut — vakten stoppar sig själv, tyst, så att
    // en start-automation räcker och ingen stopp-automation behövs. Samma tanke som
    // Androids onVehicleExit, men mätt i tid i stället för i rörelseigenkänning: iOS har
    // ingen motsvarande signal utan extra behörighet, och tid kräver ingenting.
    // Mätt på FÖRFLYTTNING sedan 4/10 (kort #262 Å3, DECISIONS #461): regeln bor i HalkvaktEngine/IdleStop.swift, med prov.
    private var idleStop = IdleStop()
    // S4: facit skickas när bilen står stilla — en gång per stopp.
    private var stillSince: Date?
    private var flushedThisStop = false
    // Favoriter 2a (DECISIONS #817): resan räknas som slut för frågan Spara resan? när bilens CarPlay eller Bluetooth kopplas
    // bort, eller när bilen stått still i tio minuter — före vaktens eget stopp efter en kvart, och aldrig medan bilen rullar.
    private static let favoritStillaS: TimeInterval = 10 * 60
    // GPS-kvalitet: a position older than this is not evaluated. Proposed start value, the same as Android's MAX_FIX_AGE_MS
    // (kontraktsgrinden): far above a normal delivery (a second or two), and at 120 km/h the car has moved 330 m, less than
    // the shortest lead (400 m).
    private static let maxFixAgeS: TimeInterval = 10
    private var favoritFragadThisStop = false
    private var lastKmh = 0.0

    // Vakna själv (DECISIONS #40): med "Alltid" ber vi iOS väcka appen vid betydande
    // förflyttning (~500 m, även när appen är stängd — iOS startar om oss i bakgrunden).
    // När vi väcks PROVAR vi: full positionsström i högst 90 sekunder. Ser vi bilfart (30 km/h
    // fem lägen i rad) startar vakten på riktigt; annars släcks strömmen igen. Det är iOS-motsvarigheten till
    // Androids rörelseigenkänning. Apples lås gäller Bluetooth, inte plats.
    // Fartkollen (90 s, 30 km/h fem lägen i rad) bor i motorpaketet, där ci provar den (Fartkollen.swift, kort #359).
    private var fartkoll = Fartkollen()
    /// Ej bil, ihågkommet (DECISIONS #987). Tidpunkten överlever en omstart av appen; den säger inget om var telefonen är.
    /// På en flygbana (DECISIONS #988): flygplatsernas banor ur appens egen tabell.
    private let flygbanor = Bundle.main.url(forResource: "flygbanor", withExtension: "json")
        .flatMap { try? Data(contentsOf: $0) }.flatMap { try? Flygbanor(data: $0) }
    private var ejbil = Ejbil(sedan: UserDefaults.standard.object(forKey: "k.ejbil.sedan") as? Double)
    private var ejbilSparad = UserDefaults.standard.object(forKey: "k.ejbil.sedan") as? Double
    /// Den här körningen startades av självväckningen (för kvittots körtid).
    private var autoWoke = false
    /// Vila efter misslyckat prov — annars kan en sen positionsleverans starta nästa direkt. Gäller bara betydande förflyttning
    /// sedan 4/12 (Staketet.avbojer): staketets väckning kommer först när telefonen lämnat platsen där provet slutade.
    private var lastProbeFailedAt: Date?
    /// Det som väckte provet som pågår, och när (självstartsloggen).
    private var vackning: Vackning?
    private var provBorjade: Date?
    /// Startades vakten från bilens skärm (självstartsloggen).
    private var franCarPlay = false
    // En RESA håller ihop över pauser (Bengt, Bodenresan 1/9): vakten somnar vid en kvarts
    // stillastående och vaknar när bilen rullar igen — men tid och sträcka ska inte nollas
    // vid varje macka. Vaknar vi inom 3 h fortsätter samma resa; efter det är det en ny.
    private static let sameTripWithin: TimeInterval = 3 * 3600
    private var tripEndedAt: Date?
    private var tripPausedSeconds: TimeInterval = 0
    /// Manuellt stopp mitt i körning får inte följas av en självstart sekunden efter (Staketet.efterStoppS, 10 min).
    private var manualStoppedAt: Date?

    // Parkeringsstaketet (DECISIONS #41): när vakten stoppar vet vi var bilen står. En
    // cirkel på 150 m runt platsen; iOS väcker oss när telefonen lämnar den — på ett par
    // hundra meter i stället för betydande förflyttning-tjänstens ~500 m. Nästa resa
    // börjar där förra slutade: hemma, jobbet, affären. Betydande förflyttning är kvar
    // som reserv för första resan efter installation, när ingen parkering är känd.
    private static let parkingRadiusM: CLLocationDistance = 150
    nonisolated private static let parkingRegionId = "halkvakt.parkering"   // läses från CoreLocations tråd
    // Staketet läggs om (R1 i utredningen 4/12, Axel 4/12): efter varje väckning som inte startar vakten läggs ett nytt staket där
    // telefonen är, högst tre på 30 minuter (Staketet, i motorpaketet med prov). Tiderna överlever en omstart av appen, eftersom
    // iOS startar om appen i bakgrunden vid varje väckning. De säger inget om var telefonen var.
    private var staket = Staketet(lagda: UserDefaults.standard.array(forKey: "k.staket.nya") as? [Double] ?? [])
    /// Ett staket läggs bara runt en färsk position som är exaktare än staketet självt; annars tar betydande förflyttning över.
    private static let staketPositionS: TimeInterval = 120

    override private init() {
        super.init()
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBestForNavigation
        manager.activityType = .automotiveNavigation
        manager.pausesLocationUpdatesAutomatically = false
        NotificationCenter.default.addObserver(forName: AVAudioSession.routeChangeNotification, object: nil, queue: .main) { n in
            let bort = Self.bilenKoppladesBort(n)
            Task { @MainActor in if bort { self.favoritResanSlut() } }
        }
    }

    /// Bilens ljud försvann: CarPlay eller Bluetooth fanns i förra vägen och finns inte i den nya.
    nonisolated private static func bilenKoppladesBort(_ n: Notification) -> Bool {
        guard let raw = n.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
              AVAudioSession.RouteChangeReason(rawValue: raw) == .oldDeviceUnavailable,
              let fore = n.userInfo?[AVAudioSessionRouteChangePreviousRouteKey] as? AVAudioSessionRouteDescription else { return false }
        let bil: Set<AVAudioSession.Port> = [.carAudio, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE]
        let nu = AVAudioSession.sharedInstance().currentRoute.outputs.map(\.portType)
        return fore.outputs.contains { bil.contains($0.portType) } && !nu.contains { bil.contains($0) }
    }

    /// Frågan Spara resan? för resan så långt, när bilen står. Vakten fortsätter; kör bilen vidare uppdaterar nästa stopp samma rad.
    private func favoritResanSlut() {
        guard running, lastKmh < 5 else { return }
        Favoriter.shared.resanSlutar(km: distanceKm, minuter: drivingSeconds / 60)
    }

    // MARK: - Snapshot

    // Kort #258 (DECISIONS #371): under resan laddas vägdatan om, en laddning i taget, och efter ett fel väntar nästa försök
    // en minut. Förut laddades den bara vid start och när Vakten-vyn visades, så åldersvakten prövades aldrig igen under en
    // lång resa. Fas 2 (DECISIONS #741 punkt 4): kollen följer publiceringen varannan minut i stället för var 30:e minut —
    // takten bor i motorpaketet (Kolltakten), prövad där, som Androids SnapshotSchedule. Inga timers: kollen åker på positionen.
    private var takten = Kolltakten()

    /// `fresh`: vakten startar — ny motor, nytt minne. Annars behåller en körande vakt minnet (v14: aldrig säga om).
    /// Start och Vakten-vyn kollar direkt; positionerna när takten säger att det är dags (handle).
    func refreshSnapshot(fresh: Bool = false) async {
        guard takten.borja(nu: Date.now.timeIntervalSince1970, force: true) else { return }
        await koll(fresh: fresh)
    }

    /// Ett varv. Takten får besked om utfallet också när laddningen föll.
    private func koll(fresh: Bool) async {
        var utfall = Kolltakten.Utfall.fel
        var gen: Date?
        defer { takten.klar(nu: Date.now.timeIntervalSince1970, utfall: utfall, gen: gen?.timeIntervalSince1970) }
        do {
            let snap = try await SnapshotRepo.loadSnapshot()
            utfall = snap.utfall
            if snap.generatedAt > .distantPast { gen = snap.generatedAt }
            Matningen.shared.koll(snap)   // räknas bara medan vakten går
            let gate = AgeGate.filter(snap.hazards, generatedAt: snap.generatedAt, now: .now)
            hazards = gate.hazards
            if !snap.stations.isEmpty { stations = snap.stations }
            if !fresh, running, let engine { engine.updateHazards(gate.hazards) }
            else { engine = AlertEngine(gate.hazards, EngineConfig.withPrefs()) }
            // En gammal sparad fil efter ett fel prövas igen om en minut: det är takten för FEL.
            dataStale = gate.stale
            if gate.stale { Raknare.fel("gammal_data") }   // #787: räknas bara medan ett pass pågår
            let df = DateFormatter(); df.dateFormat = "HH:mm"
            let tid = snap.generatedAt > .distantPast ? df.string(from: snap.generatedAt) : "okänd tid"
            snapshotInfo = "\(gate.hazards.count) faror · väglag \(tid)"
            lagetFran = gen
            recomputeNearby()
        } catch {
            // Behåll förra snapshoten; UI visar gammal info-rad tills nästa lyckade.
            Matningen.shared.koll(nil)
            Raknare.fel("hamtning_fel")   // #787
        }
    }

    // MARK: - Start/stopp

    /// Introduktionen ber om platsen utan att starta vakten. Delegaten startar bara
    /// när ett start faktiskt begärts (startRequested) — annars skulle vakten dra igång
    /// i soffan i samma sekund tillståndet ges.
    private var startRequested = false

    func requestLocationPermission() {
        guard manager.authorizationStatus == .notDetermined else { return }
        manager.requestWhenInUseAuthorization()
    }

    /// Steg två i Apples trappa: iOS visar "Ändra till Tillåt alltid?" bara när vi ber om
    /// det EFTER att Vid användning getts, och bara i förgrunden. Introduktionen ber här,
    /// så att Alltid — som självväckningen kräver — avgörs på sida två, inte vid första start.
    func requestAlwaysUpgrade() {
        guard manager.authorizationStatus == .authorizedWhenInUse else { return }
        manager.requestAlwaysAuthorization()
    }

    func requestPermissionAndStart() {
        startRequested = true
        let status = manager.authorizationStatus
        print("[Vakten] start begärd, platstillstånd = \(status.rawValue)")
        switch status {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse:
            // Trappan: be om Alltid för självstarten; körning med släckt skärm funkar redan nu (#273).
            manager.requestAlwaysAuthorization()
            start()
        case .authorizedAlways:
            start()
        default:
            // Aldrig/begränsad. En knapp får inte svälja trycket tyst (Axel 31/8):
            // UI visar en rad med vägen till Inställningar.
            locationDenied = true
        }
    }

    /// Platsen är tillåten, så att vakten kan starta utan en fråga från iOS.
    var platsTillaten: Bool { authStatus == .authorizedAlways || authStatus == .authorizedWhenInUse }

    /// Föraren öppnar resan i sin kartapp (DECISIONS #875): vakten startar i samma tryck om platsen redan är tillåten.
    /// Ingen fråga från iOS härifrån, eftersom föraren lämnar appen i samma stund och frågan skulle försvinna.
    func startInforKartappen() {
        let s = manager.authorizationStatus
        guard !running, s == .authorizedAlways || s == .authorizedWhenInUse else { return }
        startRequested = true
        start()
    }

    /// Slå på självväckning om användaren tillåtit Alltid och inte stängt av funktionen.
    func armAutoWake() {
        guard Prefs.shared.autoWake, manager.authorizationStatus == .authorizedAlways else {
            manager.stopMonitoringSignificantLocationChanges()
            return
        }
        manager.startMonitoringSignificantLocationChanges()
        print("[Vakten] självväckning på")
        // Fall C i utredningen: inget staket (appen dog under förra resan, eller vakten startade aldrig) ⇒ ett här och nu.
        if !running, !manager.monitoredRegions.contains(where: { $0.identifier == Self.parkingRegionId }) {
            nyttStaket("vid start av appen", raknas: false)
        }
    }

    /// Väckt av iOS utan att vakten kör: prova om vi är i en bil.
    private func beginProbe(_ vag: Vackning) {
        guard !running, !fartkoll.active, Prefs.shared.autoWake else { return }
        let logg = Sjalvstartsloggen.shared
        let lvag: Sjalvstartslogg.Vag = vag == .staket ? .staket : .forflyttning
        logg.lagg(.vaknade, vag: lvag)
        switch Staketet.avbojer(vag, t: Date.now.timeIntervalSince1970, stoppadForHand: manualStoppedAt?.timeIntervalSince1970,
                                misslyckat: lastProbeFailedAt?.timeIntervalSince1970) {
        case .stoppadForHand?:
            logg.lagg(.avbojd, vag: lvag, orsak: "stoppad för hand")
            nyttStaket("efter avböjd")   // fall B: staketet förbrukas inte av stoppregeln
            return
        case .vila?:
            // Provet som misslyckades för under fem minuter sedan lade redan ett staket.
            logg.lagg(.avbojd, vag: lvag, orsak: "vila")
            return
        case nil: break
        }
        vackning = vag
        provBorjade = .now
        fartkoll.begin(t: Date.now.timeIntervalSince1970)
        manager.allowsBackgroundLocationUpdates = true
        manager.startUpdatingLocation()
        print("[Vakten] väckt — provar farten")
    }

    private func endProbe(startGuard: Bool) {
        fartkoll.end()
        let provS = provBorjade.map { Int(Date.now.timeIntervalSince($0).rounded()) }
        let lvag: Sjalvstartslogg.Vag = vackning == .staket ? .staket : .forflyttning
        Sjalvstartsloggen.shared.lagg(startGuard ? .startade : .ingenBilfart, vag: lvag, provS: provS, prov: fartkoll)
        vackning = nil
        provBorjade = nil
        if startGuard {
            print("[Vakten] bilfart — startar själv")
            Prefs.shared.lastAutoWakeAt = .now      // kvittot: vaknade själv
            Prefs.shared.lastAutoWakeMinutes = 0
            autoWoke = true
            startRequested = true
            start()
        } else {
            lastProbeFailedAt = .now
            if !running { manager.stopUpdatingLocation() }   // kort #359: aldrig under en vakt som kör
            print("[Vakten] ingen bilfart — somnar om")
            nyttStaket("efter prov")
        }
    }

    /// Halkvakt öppnades på bilens skärm (DECISIONS #840, Axel 9/11): starta vakten om platsen redan är tillåten. CarPlay-scenen
    /// är förgrund, så det fungerar också med Vid användning. Ingen fråga om Alltid härifrån: en systemdialog på telefonen
    /// mitt i körningen vore fel. Inte om föraren stoppade vakten för hand nyss, och inte om självstarten är avslagen.
    func startFranCarPlay() {
        guard !running, Prefs.shared.autoWake else { return }
        if let t = manualStoppedAt, Date.now.timeIntervalSince(t) < Staketet.efterStoppS { return }
        let s = manager.authorizationStatus
        guard s == .authorizedAlways || s == .authorizedWhenInUse else { return }
        startRequested = true
        franCarPlay = true
        start()
    }

    private func start() {
        guard !running else { return }
        print("[Vakten] startar")
        running = true
        // #772, #787: ett ord i kön, skickas när vakten stannar. Intentet skriver sitt kvitto sekunden före start.
        let viaIntent = Prefs.shared.lastIntentStartAt.map { Date.now.timeIntervalSince($0) < 10 } ?? false
        Raknare.vaktStartad(autoWoke ? .sjalv : viaIntent ? .intent : .knapp)
        if !autoWoke { Sjalvstartsloggen.shared.lagg(.startade, vag: franCarPlay ? .carplay : viaIntent ? .genvag : .knapp) }
        franCarPlay = false
        // Kort #359: startas vakten för hand medan självväckningens fartkoll pågår måste kollen ta slut här. Annars gick varje
        // position till kollen, och när den gav upp efter 90 s stängde den positionen under en vakt som stod igång.
        fartkoll.end()
        idleStop = IdleStop()
        // Ny resa bara om det gått länge sedan förra; annars fortsätter tid och sträcka.
        let sameTrip = tripEndedAt.map { Date.now.timeIntervalSince($0) < Self.sameTripWithin } ?? false
        if sameTrip, let ended = tripEndedAt {
            tripPausedSeconds += Date.now.timeIntervalSince(ended)   // pausen räknas inte som körtid
        } else {
            distanceKm = 0; alertCount = 0; lastSaid = nil
            tripPausedSeconds = 0
            startedAt = .now
            // Kort #203: NY resa ⇒ nytt facitfönster. Fortsätter samma resa efter ett mackstopp
            // behålls det gamla — annars hade varningarna före macken fallit utanför "alla".
            Prefs.shared.tripStart = startedAt
        }
        Favoriter.shared.resanBorjar(ny: !sameTrip)   // kort #357: bara med brytaren på
        Matningen.shared.resanBorjar()   // fas 2: en mätning per körning, start → stopp
        tripEndedAt = nil
        prevLoc = nil
        // ALLTID sant när vakten startas av föraren (#273). Apple: "When the value of this property is
        // true and you start location updates while the app is in the foreground, Core Location configures
        // the system to keep the app running to receive continuous background location updates … Updates
        // continue even if the app subsequently enters the background." Och när den är false görs det INTE,
        // uttryckligen "to extend the effectiveness of the authorizedWhenInUse authorization while the app
        // is running in the background". Raden gjorde förut detta villkorat av .authorizedAlways — alltså
        // tyst röst med släckt skärm för varje testare som svarade "Tillåt när appen används", vilket är
        // det enda iOS erbjuder i första rutan. Always behövs för SJÄLVSTARTEN (betydande förflyttning),
        // inte för resan föraren själv startar. Priset är den blå indikatorn, som Apple kräver — ärligt.
        manager.allowsBackgroundLocationUpdates = true
        manager.startUpdatingLocation()
        Task {
            await HeadsUpService.shared.requestAuthorizationIfNeeded()   // #23, en gång
            await refreshSnapshot(fresh: true)
        }
    }

    /// Lägg staketet runt bilens sista kända plats. Byter ut det förra — bara ett åt gången.
    private func fenceParking(_ orsak: String) {
        guard Prefs.shared.autoWake, manager.authorizationStatus == .authorizedAlways,
              let p = prevLoc ?? manager.location else { return }
        laggStaket(runt: p, orsak)
    }

    /// Ett nytt staket där telefonen är nu, efter en väckning som inte startade vakten (`raknas`: inom taket) eller när appen
    /// startar utan staket. Bara runt en färsk och exakt position: ett staket runt en gammal plats väcker aldrig.
    private func nyttStaket(_ orsak: String, raknas: Bool = true) {
        guard Prefs.shared.autoWake, manager.authorizationStatus == .authorizedAlways else { return }
        guard let p = manager.location, Date.now.timeIntervalSince(p.timestamp) <= Self.staketPositionS,
              p.horizontalAccuracy >= 0, p.horizontalAccuracy <= Self.parkingRadiusM else {
            Sjalvstartsloggen.shared.lagg(.staketInte, orsak: "\(orsak), ingen färsk position")
            return
        }
        if raknas {
            guard staket.nytt(t: Date.now.timeIntervalSince1970) else {
                Sjalvstartsloggen.shared.lagg(.staketInte, orsak: "\(orsak), taket \(Staketet.nyaMax) på 30 min")
                return
            }
            UserDefaults.standard.set(staket.lagda, forKey: "k.staket.nya")
        }
        laggStaket(runt: p, orsak)
    }

    private func laggStaket(runt p: CLLocation, _ orsak: String) {
        for r in manager.monitoredRegions where r.identifier == Self.parkingRegionId {
            manager.stopMonitoring(for: r)
        }
        let region = CLCircularRegion(center: p.coordinate, radius: Self.parkingRadiusM, identifier: Self.parkingRegionId)
        region.notifyOnEntry = false
        region.notifyOnExit = true
        manager.startMonitoring(for: region)
        print("[Vakten] parkeringsstaket lagt, 150 m")
        Sjalvstartsloggen.shared.lagg(.staketLagt, orsak: orsak)
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) {
        guard region.identifier == Self.parkingRegionId else { return }
        Task { @MainActor in
            print("[Vakten] lämnade parkeringen — provar farten")
            self.beginProbe(.staket)
        }
    }

    /// iOS vägrade lägga staketet (utredningen 4/12: förut syntes det ingenstans).
    nonisolated func locationManager(_ manager: CLLocationManager, monitoringDidFailFor region: CLRegion?, withError error: Error) {
        guard region?.identifier == Self.parkingRegionId else { return }
        let kod = (error as? CLError)?.code.rawValue ?? -1
        Task { @MainActor in Sjalvstartsloggen.shared.lagg(.staketFel, orsak: "CLError \(kod)") }
    }

    /// `parkerad`: självstoppet efter en kvart stillastående (räknaren, #787); annars knappen eller intentet.
    func stop(parkerad: Bool = false) {
        let korde = running
        if korde { Raknare.vaktStoppad(parkerad: parkerad) }
        Task { _ = await FacitSender.flush(); await Raknare.flush() }   // S4: resan är slut — osända svar går iväg; räknarens kö likaså (#772)
        if running, autoWoke, let t0 = startedAt {
            Prefs.shared.lastAutoWakeMinutes = max(1, Int(Date.now.timeIntervalSince(t0) / 60))
        }
        autoWoke = false
        if running { manualStoppedAt = .now }
        running = false
        startRequested = false
        fartkoll.end()
        tripEndedAt = .now
        // Redo efter tur (designen 01b): kvittot behöver resans slut och sträcka.
        Prefs.shared.lastTripEnd = tripEndedAt
        Prefs.shared.lastTripKm = distanceKm
        if korde { Favoriter.shared.resanSlutar(km: distanceKm, minuter: drivingSeconds / 60) }   // kort #357: frågan på Redo., bara med brytaren på
        if korde { Matningen.shared.resanSlutar() }   // fas 2: sparas när resan slutar, stannar i telefonen
        if korde { Prefs.shared.vaktPass += 1 }   // DECISIONS #829: kortet Tipsa en vän efter femte passet
        headsUpTask?.cancel()
        manager.stopUpdatingLocation()
        dismissTask?.cancel()
        currentWarning = nil
        efterResan()     // kort #203: frågan kommer till föraren, inte tvärtom
        if korde { Platsdelning.shared.uppdatera() }   // #917: kommunen där resan slutade, bara efter ett ja
        if korde { Platsdelning.shared.resanSlut() }   // #979 fall 2: frågan som notis, en gång, till den som inte sett bladet
        fenceParking(parkerad ? "vid självstopp" : "vid stopp")   // nästa resa börjar här
    }

    /// Resan är slut. Lämnade den obesvarade varningar visas notisen med knapparna i sig.
    /// Ingen notis alls om betatestet är av — knappen finns bara för den som själv slagit på den (#186).
    private func efterResan() {
        let p = Prefs.shared
        guard p.facitOn, let sedan = p.tripStart else { return }
        let obes = Resan.obesvarade(p.history, p.facit, sedan: sedan)
        let missar = Missar.omarkerade(p.missar, sedan: sedan)   // #203 lager 2
        guard Resan.fragaKvar(sedan: sedan, nu: .now, obesvarade: obes.count + missar.count) else { return }
        Task { await EfterResanNotis.shared.visa(antal: obes.count, missar: missar.count) }
    }

    /// Kort #203 lager 2: "appen missade" — knappen i körläget och Siri-frasen. Sparar klockslaget, närmaste station och
    /// halkavsnitt inom 2 km; vad det var väljs efter resan. Utan betatest, position eller stationslista sparas ingenting.
    enum MissUtfall { case markerat(Date), redan(Date), vaktenAv, ingenPosition }

    /// En miss hör till en körning (4b, DECISIONS #461): när vakten är av är senaste positionen kanske från en avslutad resa,
    /// och då pekar stationen fel. Ett andra tryck inom en minut är samma miss (4a).
    func markeraMiss(nu: Date = .now) -> MissUtfall {
        guard running else { return .vaktenAv }
        guard Prefs.shared.facitOn, let l = lastLoc,
              let st = Missar.narmasteStation(stations, lon: l.lon, lat: l.lat) else { return .ingenPosition }
        if let tidigare = Missar.redanMarkerad(Prefs.shared.missar, t: nu) { return .redan(tidigare.t) }
        Prefs.shared.missar = Missar.markera(Prefs.shared.missar, t: nu, station: st,
                                             segment: Missar.narmasteSegment(hazards, lon: l.lon, lat: l.lat))
        return .markerat(nu)
    }

    // MARK: - CLLocationManagerDelegate

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        Task { @MainActor in
            self.authStatus = status
            Raknare.behorighet(status)   // #772: alltid | nar | nekad, en gång per enhet och värde
            if self.running, status == .denied || status == .restricted { Raknare.fel("plats_borta") }   // #787
            if status == .authorizedAlways { self.armAutoWake() }
            if status == .authorizedWhenInUse || status == .authorizedAlways {
                self.locationDenied = false
                if !self.running && self.startRequested { self.requestPermissionAndStart() }
                // Samma regel som i start() (#273): bakgrundsuppdateringar gäller båda lägena.
                else if self.running { self.manager.allowsBackgroundLocationUpdates = true }
            }
        }
    }

    /// #787: positionen föll bort under passet. locationUnknown är ett tillfälligt glapp som CoreLocation själv tar igen.
    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        guard (error as? CLError)?.code != .locationUnknown else { return }
        Task { @MainActor in if self.running { Raknare.fel("plats_borta") } }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        Task { @MainActor in
            for loc in locations { self.handle(loc) }
        }
    }

    private func handle(_ loc: CLLocation) {
        lastLoc = (loc.coordinate.longitude, loc.coordinate.latitude)
        // GPS-kvalitet: only a fresh position with a known accuracy inside the engine's limit is a car's GPS position. A position
        // from wifi or the cell mast (indoors, in a pocket) jumps hundreds of metres, and a jump is neither a driven distance,
        // a speed for the self-start nor a displacement for the idle stop.
        let fresh = Date.now.timeIntervalSince(loc.timestamp) <= Self.maxFixAgeS
        let exact = fresh && loc.horizontalAccuracy >= 0 && loc.horizontalAccuracy <= EngineConfig().maxAccuracyM
        var ejBil = false
        if exact {
            if let p = prevLoc { distanceKm += loc.distance(from: p) / 1000 }
            prevLoc = loc
            ejBil = ejbil.onFix(t: loc.timestamp.timeIntervalSince1970, lon: loc.coordinate.longitude, lat: loc.coordinate.latitude,
                                kmh: loc.speed >= 0 ? loc.speed * 3.6 : nil, altitudeM: loc.verticalAccuracy > 0 ? loc.altitude : nil)
            // Sparas när regeln låses eller öppnas, och sedan högst en gång i minuten.
            if (ejbil.sedan == nil) != (ejbilSparad == nil) || (ejbil.sedan ?? 0) - (ejbilSparad ?? 0) >= 60 {
                ejbilSparad = ejbil.sedan
                UserDefaults.standard.set(ejbil.sedan, forKey: "k.ejbil.sedan")
            }
            // På en flygbana (DECISIONS #988): ett flygplan som rullar har bilfart på marken. Där talar vakten inte.
            if flygbanor?.pa(lon: loc.coordinate.longitude, lat: loc.coordinate.latitude) == true { ejBil = true }
        }
        recomputeNearby()

        if fartkoll.active {
            // Ett läge på en flygbana räknas inte som bilfart (DECISIONS #988), så att självstarten inte tänder vakten där.
            switch fartkoll.onFix(t: Date.now.timeIntervalSince1970, kmh: exact && !ejBil && loc.speed >= 0 ? loc.speed * 3.6 : nil,
                                  altitudeM: loc.verticalAccuracy > 0 ? loc.altitude : nil) {
            case .startGuard: endProbe(startGuard: true)
            case .sleep: endProbe(startGuard: false)
            case .waiting: break
            }
            return
        }
        // Väckt av betydande förflyttning medan vakten är av ⇒ prova.
        if !running, manager.authorizationStatus == .authorizedAlways, Prefs.shared.autoWake {
            beginProbe(.forflyttning)
            return
        }

        guard running else { return }
        if loc.horizontalAccuracy >= 0 { Favoriter.shared.fix(lon: loc.coordinate.longitude, lat: loc.coordinate.latitude) }   // #357
        if takten.borja(nu: Date.now.timeIntervalSince1970) { Task { await koll(fresh: false) } }   // #258: också när första laddningen föll
        guard let engine else { return }
        guard fresh else { return }   // GPS-kvalitet: an old position says where the car was, not where it is

        let kmh = loc.speed >= 0 ? loc.speed * 3.6 : 0
        lastKmh = kmh
        // S4: facit skickas när bilen står stilla (≥ 30 s under 3 km/h), en gång per stopp — aldrig under körning.
        if kmh >= 3 { stillSince = nil; flushedThisStop = false; favoritFragadThisStop = false }
        else if stillSince == nil { stillSince = loc.timestamp }
        else if !flushedThisStop, let s = stillSince, loc.timestamp.timeIntervalSince(s) >= 30 {
            flushedThisStop = true
            Task { _ = await FacitSender.flush() }
        }
        if !favoritFragadThisStop, let s = stillSince, loc.timestamp.timeIntervalSince(s) >= Self.favoritStillaS {
            favoritFragadThisStop = true
            favoritResanSlut()
        }
        // Självstopp: en kvart utan att bilen kört (förflyttning, inte ett mätvärde) är slutet på resan.
        if idleStop.onFix(t: loc.timestamp.timeIntervalSince1970, lon: loc.coordinate.longitude, lat: loc.coordinate.latitude,
                          exact: exact) {
            stop(parkerad: true)
            manualStoppedAt = nil   // självstopp ⇒ nästa resa får väcka oss direkt
            print("[Vakten] stillastående en kvart — stoppar själv")
            return
        }

        // GPS-kvalitet: no warning decision on a poor position, and none without the phone's own speed. Without it the engine
        // works the speed and the heading out of the jump between two positions (kept for the vectors and the shadow engine).
        guard exact, loc.speed >= 0 else { return }
        // Ej bil, ihågkommet (DECISIONS #987): efter två lägen i rad som inte kan vara en bil tiger vakten tills telefonen har
        // gett två minuter av lägen som kan vara det.
        guard !ejBil else { return }
        let fix = Fix(t: loc.timestamp.timeIntervalSince1970,
                      lon: loc.coordinate.longitude,
                      lat: loc.coordinate.latitude,
                      speedKmh: loc.speed * 3.6,
                      headingDeg: loc.course >= 0 ? loc.course : nil,
                      altitudeM: loc.verticalAccuracy > 0 ? loc.altitude : nil,   // ej bil: the engine is silent above its maxAltitudeM
                      accuracyM: loc.horizontalAccuracy)
        guard let alert = engine.step(fix) else { return }
        guard Prefs.shared.enabled(alert.kind) else { return }  // munnen tiger, minnet består

        alertCount += 1
        Raknare.forstaVarningen()   // #772: en gång per enhet
        Raknare.varning(alert.kind.rawValue, avstandM: alert.distanceM, ersatte: currentWarning?.kind.rawValue)   // #787
        lastSaid = alert.text
        // EN tidsstämpel för båda: facitsvaret nycklas på (id, t), och raden under "Senast sagt"
        // och raden i efter-resan-kortet måste peka på SAMMA svar. Två .now hade gett två rader.
        let nu = Date.now
        Prefs.shared.lastSaidText = alert.text   // #24: överlever omstart
        Prefs.shared.lastSaidAt = nu
        Prefs.shared.lastSaidId = alert.hazardId   // S4: facitknappen vet vilken varning
        // Kort #203: hela resan, inte bara den sista. Persistent — notisknappen kan tryckas
        // efter att appen dödats.
        Prefs.shared.history = AlertLog.append(Prefs.shared.history,
            AlertEntry(t: nu, kind: alert.kind.rawValue, text: alert.text, id: alert.hazardId))
        history.insert(alert, at: 0)
        if history.count > 50 { history.removeLast() }
        // Felsökningen (DECISIONS #987): vad GPS:en sa när varningen bestämdes. Bara i telefonen, och ingen position.
        Prefs.shared.varningsspar = Array((Prefs.shared.varningsspar + [Varningsspar(
            t: nu, kind: alert.kind.rawValue, kmh: loc.speed * 3.6, hojdM: loc.verticalAccuracy > 0 ? loc.altitude : nil,
            noggrM: loc.horizontalAccuracy, alderS: nu.timeIntervalSince(loc.timestamp), sagdEfterS: nil)]).suffix(Varningsspar.max))
        SpeechService.shared.speak(alert.text)
        headsUpTask?.cancel()
        headsUpTask = Task {
            Raknare.banner(visad: await HeadsUpService.shared.status() == .authorized)   // #787: bannern kom fram eller inte
            await HeadsUpService.shared.show(alert)   // #23
        }

        currentWarning = alert
        dismissTask?.cancel()
        dismissTask = Task {
            try? await Task.sleep(for: .seconds(8))
            if !Task.isCancelled { self.currentWarning = nil }
        }
    }

    /// Farans metadata ur den laddade vägdatan; nil för halksträckor och för en fara som hunnit försvinna.
    private func pointMeta(_ id: String) -> PointMeta? {
        for h in hazards {
            if case .point(let hid, _, _, _, _, let meta) = h, hid == id { return meta }
        }
        return nil
    }

    private func recomputeNearby() {
        guard let l = lastLoc else { return }
        nearby = Nearby.nearest(hazards, lon: l.lon, lat: l.lat)
    }
}

extension EngineConfig {
    @MainActor
    static func withPrefs() -> EngineConfig {
        var c = EngineConfig()
        c.leadMaxM = Prefs.shared.leadMaxM
        return c
    }
}
