// Planera resa med svenska ortnamn (DECISIONS #1050): Apples förslag viker å, ä och ö till a och o och tar närmaste först, så
// "Åre" gav Arendal, Arezzo och Malmö Arena utan Åre (Axels iPhone 4/12 19.06). Tätorterna i appens egen lista som börjar med det
// föraren skrev står först, och när frågan bär å, ä eller ö tas Apples förslag bort som bara liknar den vikta stavningen.
import Foundation
import Testing
@testable import HalkvaktEngine

struct OrtsokTests {
    private let orter: [Tatort] = [
        Tatort(namn: "Göteborg", kommun: "Göteborg", befolkning: 607_882),
        Tatort(namn: "Malmö", kommun: "Malmö", befolkning: 362_133),
        Tatort(namn: "Örebro", kommun: "Örebro", befolkning: 129_882),
        Tatort(namn: "Ängelholm", kommun: "Ängelholm", befolkning: 27_175),
        Tatort(namn: "Älvsbyn", kommun: "Älvsbyn", befolkning: 5_040),
        Tatort(namn: "Åre", kommun: "Åre", befolkning: 1_528),
        Tatort(namn: "Åresund", kommun: "Åre", befolkning: 300),
        Tatort(namn: "Arena", kommun: "Påhitt", befolkning: 250),
        Tatort(namn: "Ekeby", kommun: "Bjuv", befolkning: 2_900),
        Tatort(namn: "Ekeby", kommun: "Kumla", befolkning: 900),
    ]
    // Apples förslag på Axels iPhone 4/12 19.06, i Apples ordning.
    private let apple: [(titel: String, under: String)] = [
        ("Arendal", "Municipality, Norway"),
        ("Arezzo", "Italy"),
        ("Arena 305", "Malmö, Sweden"),
        ("Arenagatan", "215 32 Malmö, Sweden"),
        ("Arenagatan", "215 33 Malmö, Sweden"),
        ("Malmö Arena", "Hyllie stationstorg 2, Malmö, Sweden"),
    ]

    @Test(arguments: [("Åre", "Åre"), ("Älvsbyn", "Älvsbyn"), ("Örebro", "Örebro"), ("Ängelholm", "Ängelholm"),
                      ("Malmö", "Malmö"), ("Göteborg", "Göteborg"), ("åre", "Åre"), ("ÖREBRO", "Örebro")])
    func ortenFinnsUnderSittRiktigaNamn(fraga: String, namn: String) {
        #expect(Ortsok.lokala(orter, fraga: fraga).first?.namn == namn)
    }

    @Test func exaktFoReFortsattningOchSedanStorst() {
        #expect(Ortsok.lokala(orter, fraga: "Åre").map(\.namn) == ["Åre", "Åresund"])
        #expect(Ortsok.lokala(orter, fraga: "Ekeby").map(\.kommun) == ["Bjuv", "Kumla"], "samma namn: större först")
    }

    @Test func viktStavningGerIngenTraff() {
        #expect(Ortsok.lokala(orter, fraga: "Are").map(\.namn) == ["Arena"], "Are är inte Åre")
        #expect(Ortsok.lokala(orter, fraga: "Malmo").isEmpty)
        #expect(Ortsok.lokala(orter, fraga: "A").isEmpty, "en bokstav är för lite")
        #expect(Ortsok.lokala(orter, fraga: "  ").isEmpty)
    }

    @Test func hogstTre() {
        let manga = (1...5).map { Tatort(namn: "Ekeby \($0)", kommun: "K", befolkning: $0) }
        #expect(Ortsok.lokala(manga, fraga: "Ekeby").count == Ortsok.maxLokala)
    }

    /// Åre: alla Apples förslag liknar bara "are" och tas bort, eftersom Åre finns i listan.
    @Test func applesViktaForslagBortMedEnLokalTraff() {
        #expect(Ortsok.behall(apple, fraga: "Åre", lokalTraff: true) == [])
        #expect(Ortsok.behall(apple, fraga: "Åre", lokalTraff: false) == Array(apple.indices), "utan egen träff står Apples kvar")
        #expect(Ortsok.behall(apple, fraga: "Are", lokalTraff: true) == Array(apple.indices), "utan å, ä eller ö rörs inget")
    }

    @Test func malmoArenaStarKvarForMalmo() {
        #expect(Ortsok.behall(apple, fraga: "Malmö", lokalTraff: true) == [2, 3, 4, 5], "de som bär Malmö står kvar")
    }

    /// Apples förslag med samma namn som en visad ort i Sverige står inte två gånger.
    @Test func dubbletterTasBort() {
        let a: [(titel: String, under: String)] = [("Åre", "Sweden"), ("Åre", "Jämtland, Sverige"), ("Årets bil", "Göteborg, Sverige"), ("Åre", "Norway")]
        #expect(Ortsok.behall(a, fraga: "Åre", lokalTraff: true, visade: ["Åre"]) == [2, 3])
    }

    @Test func sokordetForEnOrt() {
        #expect(Ortsok.sokord(Tatort(namn: "Ekeby", kommun: "Kumla", befolkning: 900)) == "Ekeby, Kumla kommun, Sverige")
    }

    @Test func listanILasbarForm() throws {
        let json = #"{"_om":"x","orter":[["Åre","Åre",1528],["Ekeby","Kumla",900]]}"#
        let o = try Ortsok.las(Data(json.utf8))
        #expect(o == [Tatort(namn: "Åre", kommun: "Åre", befolkning: 1528), Tatort(namn: "Ekeby", kommun: "Kumla", befolkning: 900)])
    }
}

/// Den riktiga listan, som appen bär: de sex orterna i beställningen finns under sina riktiga namn, och appens kopia är repots.
struct OrtsokListanTests {
    private static func fil(_ sokvag: String) throws -> Data {
        var d = URL(fileURLWithPath: #filePath)
        for _ in 0..<4 { d.deleteLastPathComponent() }   // Tests/HalkvaktEngineTests/x.swift → ios/
        return try Data(contentsOf: d.deletingLastPathComponent().appendingPathComponent(sokvag))
    }

    @Test func sexOrterFinns() throws {
        let orter = try Ortsok.las(Self.fil("data/orter/tatorter.json"))
        #expect(orter.count > 1_900)
        for namn in ["Åre", "Älvsbyn", "Örebro", "Ängelholm", "Malmö", "Göteborg"] {
            #expect(Ortsok.lokala(orter, fraga: namn).first?.namn == namn, "\(namn)")
        }
        #expect(Ortsok.lokala(orter, fraga: "Are").first?.namn != "Åre")
    }

    @Test func appensKopiaArRepots() throws {
        #expect(try Self.fil("data/orter/tatorter.json") == Self.fil("ios/HalkvaktApp/Sources/Data/tatorter.json"))
    }
}
