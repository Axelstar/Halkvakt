// PLANERA RESA (kort #659, DECISIONS #870): föraren söker en adress, Apple räknar ut vägen dit från där föraren är, och
// rapporten längs vägen räknas i telefonen som för en sparad resa. Det här är den enda filen som frågar Apple om en adress
// eller en väg. Den rör aldrig de körda vägarna som föraren sparat (ruttspärren i ci fäller det).
//
// Vad som lämnar telefonen, och bara när föraren själv söker: sökorden, förarens plats och målet, till Apple. Halkvakt får
// ingenting av det.
//
// En sökt resa sparas inte. Med en avresetid ligger den kvar i en fil till sex timmar efter avresan, så att påminnelsen kan
// visa den. Filen ligger under Application Support/resplan/ och undantas från säkerhetskopian.
import Foundation
import Observation
import MapKit
import CoreLocation
import os
import HalkvaktEngine

@MainActor
@Observable
final class Resplan: NSObject, MKLocalSearchCompleterDelegate {
    static let shared = Resplan()

    struct Plan: Codable, Equatable {
        let mal: String
        let punkter: [[Double]]   // [lon, lat], WGS84
        let km: Double
        /// Apples restid i sekunder. nil i en resa som sparades före DECISIONS #930.
        var restidS: Double?
        var avresa: Date?
        /// Adressen som text, så att resan kan sparas och sökas igen (DECISIONS #985). nil i en resa från före det.
        var fraga: String?
    }

    /// Ett förslag i söklistan: namnet och raden under. `ort` är en tätort ur appens egen lista (DECISIONS #1050), annars Apples.
    struct Forslag: Identifiable, Equatable {
        let id: Int
        let titel: String
        let under: String
        var ort: Tatort? = nil
    }

    enum Lage: Equatable { case vilar, soker, fel(String) }
    /// Raden under sökrutan när föraren har skrivit något: inga träffar, Apples fel eller ett fel på nätet.
    enum Soksvar { case inget, ingaTraffar, fel, natfel }

    /// Så länge ligger en resa med avresetid kvar efter avresan.
    static let kvarEfterAvresaS: TimeInterval = 6 * 3600

    private(set) var forslag: [Forslag] = []
    private(set) var soksvar = Soksvar.inget
    /// Startsidan ber fliken Resor om sökrutan eller om den planerade resan (DECISIONS #982). Räknare, så att flera lyssnare
    /// kan följa samma begäran utan att någon nollställer den.
    private(set) var sokBegard = 0
    private(set) var resanBegard = 0
    func begarSok() { sokBegard += 1 }
    func begarResan() { resanBegard += 1 }
    private(set) var plan: Plan?
    private(set) var lage: Lage = .vilar
    private var traffar: [MKLocalSearchCompletion] = []
    private let completer = MKLocalSearchCompleter()
    /// Sveriges tätorter ur appen (SCB, data/orter/tatorter.json): de som börjar med det föraren skrev står först (DECISIONS #1050).
    nonisolated private static let orter: [Tatort] = Bundle.main.url(forResource: "tatorter", withExtension: "json")
        .flatMap { try? Data(contentsOf: $0) }.flatMap { try? Ortsok.las($0) } ?? []
    /// Sverige med lite marginal (55,3–69,1° N, 10,9–24,2° Ö). Arendal (8,8° Ö) och Arezzo ligger utanför.
    nonisolated private static let sverige = MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: 62.2, longitude: 17.55),
                                                                span: MKCoordinateSpan(latitudeDelta: 13.8, longitudeDelta: 13.3))
    private var lokala: [Tatort] = []
    /// Det som står i sökrutan nu. Ett svar från Apple på något annat kastas (DECISIONS #1140).
    private var fraga = ""
    nonisolated private static let logg = Logger(subsystem: "se.halkvakt.app", category: "planera-resa")

    private override init() {
        super.init()
        completer.delegate = self
        completer.resultTypes = [.address, .pointOfInterest]
        // Sverige, så att förslagen börjar här. Från iOS 18 håller sig Apple inom området (DECISIONS #1050): förut tog Apple det
        // närmaste föraren först även utanför, och "Åre" gav Arendal och Arezzo.
        completer.region = Self.sverige
        if #available(iOS 18.0, *) { completer.regionPriority = .required }
        if let p = Self.las(), let avresa = p.avresa, Date.now < avresa.addingTimeInterval(Self.kvarEfterAvresaS) {
            plan = p
        } else {
            Self.radera()
        }
    }

    // MARK: - Sökningen

    func sok(_ text: String) {
        let t = text.trimmingCharacters(in: .whitespaces)
        fraga = t
        if t.isEmpty {
            completer.cancel()
            traffar = []
            lokala = []
            forslag = []
            soksvar = .inget
        } else {
            // Orterna ur listan syns direkt; Apples förslag fylls på när de kommer.
            lokala = Ortsok.lokala(Self.orter, fraga: t)
            visa(Self.lokalaForslag(lokala), apple: [])
            completer.queryFragment = t
        }
    }

    nonisolated func completerDidUpdateResults(_ completer: MKLocalSearchCompleter) {
        // Apples förslag bortser från å, ä och ö (Malins "Åre" gav Arendal och Arezzo): det som börjar med det föraren skrev
        // ställs först, innan de sex första tas (Sokordning, DECISIONS #1046).
        // Sedan DECISIONS #1050: tätorterna ur appens lista först, och med å, ä eller ö i frågan tas Apples förslag bort som bara
        // liknar den vikta stavningen, när listan har en träff.
        let fraga = completer.queryFragment
        let lokala = Ortsok.lokala(Self.orter, fraga: fraga)
        let alla = completer.results.map { (titel: $0.title, under: $0.subtitle) }
        let kvar = Ortsok.behall(alla, fraga: fraga, lokalTraff: !lokala.isEmpty, visade: lokala.map(\.namn))
        let ordning = Sokordning.ordning(kvar.map { alla[$0] }, fraga: fraga).map { kvar[$0] }
        let nya = Array(ordning.prefix(6 - lokala.count).map { completer.results[$0] })
        let fragade = !fraga.isEmpty
        Task { @MainActor in
            guard fraga == self.fraga else { return }   // föraren har skrivit vidare eller tömt rutan
            self.lokala = lokala
            self.visa(Self.lokalaForslag(lokala), apple: nya)
            self.soksvar = self.forslag.isEmpty && fragade ? .ingaTraffar : .inget
        }
    }

    private static func lokalaForslag(_ orter: [Tatort]) -> [Forslag] {
        orter.map { Forslag(id: 0, titel: $0.namn, under: "\($0.kommun) kommun, Sverige", ort: $0) }
    }

    private func visa(_ egna: [Forslag], apple: [MKLocalSearchCompletion]) {
        traffar = apple
        forslag = (egna + apple.map { Forslag(id: 0, titel: $0.title, under: $0.subtitle) }).enumerated()
            .map { Forslag(id: $0.offset, titel: $0.element.titel, under: $0.element.under, ort: $0.element.ort) }
    }

    nonisolated func completer(_ completer: MKLocalSearchCompleter, didFailWithError error: Error) {
        let fraga = completer.queryFragment
        let fel = error as NSError
        let svar: Soksvar = Sokfel.arNatet(fel) ? .natfel : .fel
        Self.logg.error("Adressförslagen: \(Sokfel.kod(fel), privacy: .public)")   // aldrig sökorden i loggen
        Task { @MainActor in
            guard !self.fraga.isEmpty, fraga == self.fraga else { return }   // rutan är tom, eller föraren har skrivit vidare
            self.visa(Self.lokalaForslag(self.lokala), apple: [])   // tätorterna ur appens lista står kvar
            self.soksvar = svar
        }
    }

    // MARK: - Vägen

    /// Slår upp förslaget och räknar ut bilvägen dit från där föraren är. Sant när resan finns i `plan`.
    func planera(_ val: Forslag) async -> Bool {
        // En tätort ur appens lista slås upp hos Apple som en sökning på namnet, kommunen och landet: samma slags fråga som en
        // sparad resa skickar, och inget annat än förut (DECISIONS #1050).
        if let ort = val.ort { return await planera(sokt: Ortsok.sokord(ort), fran: nil) }
        // Förslagen kan ha bytts mellan att raden ritades och trycket: slå upp raden på det föraren såg, inte på dess plats i listan.
        guard let traff = traffar.first(where: { $0.title == val.titel && $0.subtitle == val.under }) else {
            lage = .fel("Förslagen ändrades. Välj adressen igen.")
            return false
        }
        let status = CLLocationManager().authorizationStatus
        guard status == .authorizedWhenInUse || status == .authorizedAlways else {
            GuardManager.shared.requestLocationPermission()
            lage = .fel("Halkvakt behöver platsen för att räkna ut vägen härifrån. Slå på den och sök igen.")
            return false
        }
        return await rakna(MKLocalSearch.Request(completion: traff), mal: val.titel,
                           fraga: val.under.isEmpty ? val.titel : "\(val.titel), \(val.under)")
    }

    /// En sparad sökt resa öppnas (DECISIONS #985): adressen söks igen hos Apple, och vägen räknas härifrån.
    /// `fran` är adressen resan sparades från, för en resa som gäller åt båda hållen (DECISIONS #986): står föraren vid målet
    /// räknas vägen dit i stället.
    func planera(sokt fraga: String, fran: String?) async -> Bool {
        let status = CLLocationManager().authorizationStatus
        guard status == .authorizedWhenInUse || status == .authorizedAlways else {
            GuardManager.shared.requestLocationPermission()
            lage = .fel("Halkvakt behöver platsen för att räkna ut vägen härifrån. Slå på den och försök igen.")
            return false
        }
        let f = MKLocalSearch.Request()
        f.naturalLanguageQuery = fraga
        return await rakna(f, mal: Self.kort(fraga), fraga: fraga, fran: fran)
    }

    /// Adressen där föraren är, som text: gatan med nummer och orten. Apple slår upp den, och får då positionen. Används när en
    /// sökt resa sparas åt båda hållen (DECISIONS #986). nil utan plats eller svar.
    func harAdress() async -> String? {
        guard let har = CLLocationManager().location,
              let p = try? await CLGeocoder().reverseGeocodeLocation(har).first else { return nil }
        let gata = [p.thoroughfare, p.subThoroughfare].compactMap { $0 }.joined(separator: " ")
        let delar = [gata.isEmpty ? nil : gata, p.locality].compactMap { $0 }
        return delar.isEmpty ? nil : delar.joined(separator: ", ")
    }

    /// Så nära målet räknas föraren som framme, och en resa åt båda hållen vänder.
    private static let framkomstM = 500.0
    /// Första ledet i en adress: "Bellevuevägen 53, Malmö" blir "Bellevuevägen 53".
    private static func kort(_ adress: String) -> String {
        adress.split(separator: ",").first.map { $0.trimmingCharacters(in: .whitespaces) } ?? adress
    }

    private func rakna(_ sokning: MKLocalSearch.Request, mal namn: String, fraga text: String, fran: String? = nil) async -> Bool {
        lage = .soker
        do {
            var namn = namn
            let svar = try await MKLocalSearch(request: sokning).start()
            guard var mal = svar.mapItems.first else {
                lage = .fel("Adressen hittades inte. Prova en annan.")
                return false
            }
            // Åt båda hållen: den som står vid målet ska till adressen resan sparades från.
            if let fran, let har = CLLocationManager().location, let dit = mal.placemark.location,
               har.distance(from: dit) < Self.framkomstM {
                let hem = MKLocalSearch.Request()
                hem.naturalLanguageQuery = fran
                guard let andra = try await MKLocalSearch(request: hem).start().mapItems.first else {
                    lage = .fel("Adressen hittades inte. Prova en annan.")
                    return false
                }
                mal = andra
                namn = Self.kort(fran)
            }
            let fraga = MKDirections.Request()
            fraga.source = MKMapItem.forCurrentLocation()
            fraga.destination = mal
            fraga.transportType = .automobile
            guard let vag = try await MKDirections(request: fraga).calculate().routes.first else {
                lage = .fel("Ingen bilväg hittades dit.")
                return false
            }
            let n = vag.polyline.pointCount
            var koord = [CLLocationCoordinate2D](repeating: kCLLocationCoordinate2DInvalid, count: n)
            vag.polyline.getCoordinates(&koord, range: NSRange(location: 0, length: n))
            plan = Plan(mal: namn, punkter: koord.map { [$0.longitude, $0.latitude] }, km: vag.distance / 1000,
                        restidS: vag.expectedTravelTime, avresa: nil, fraga: text)
            Self.radera()
            AvreseNotis.taBort()
            lage = .vilar
            return true
        } catch {
            lage = .fel("Vägen kunde inte räknas ut. Kontrollera nätet och försök igen.")
            return false
        }
    }

    // MARK: - Avresan

    /// Sätter eller tar bort avresetiden. Med en tid schemaläggs påminnelsen och resan läggs i filen. Falskt när notiserna är
    /// avslagna eller tiden redan har passerat: då sätts ingen tid.
    func sattAvresa(_ tid: Date?) async -> Bool {
        guard var p = plan else { return false }
        guard let tid else {
            p.avresa = nil
            plan = p
            Self.radera()
            AvreseNotis.taBort()
            return true
        }
        guard await AvreseNotis.schemalagg(mal: p.mal, avresa: tid) else { return false }
        p.avresa = tid
        plan = p
        Self.skriv(p)
        return true
    }

    /// Tar bort resan, filen och påminnelsen.
    func rensa() {
        plan = nil
        Self.radera()
        AvreseNotis.taBort()
    }

    /// Resan med avresetid som startsidan visar, tills sex timmar efter avresan.
    var kommande: Plan? {
        guard let p = plan, let avresa = p.avresa, Date.now < avresa.addingTimeInterval(Self.kvarEfterAvresaS) else { return nil }
        return p
    }

    // MARK: - Filen

    private static var fil: URL {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("resplan", isDirectory: true).appendingPathComponent("plan.json")
    }

    private static func las() -> Plan? {
        guard let data = try? Data(contentsOf: fil) else { return nil }
        return try? JSONDecoder().decode(Plan.self, from: data)
    }

    private static func radera() { try? FileManager.default.removeItem(at: fil) }

    /// Skriver filen och undantar den från säkerhetskopian. Går flaggan inte att sätta raderas filen.
    private static func skriv(_ p: Plan) {
        do {
            try FileManager.default.createDirectory(at: fil.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(p).write(to: fil, options: .atomic)
            var u = fil
            var rv = URLResourceValues()
            rv.isExcludedFromBackup = true
            try u.setResourceValues(rv)
            u.removeAllCachedResourceValues()
            guard try u.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup == true else {
                throw CocoaError(.fileWriteUnknown)
            }
        } catch {
            radera()
        }
    }
}
