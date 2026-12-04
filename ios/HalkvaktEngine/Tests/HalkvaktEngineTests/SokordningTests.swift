// Ordningen på förslagen i Planera resa (DECISIONS #1046): "Åre" ska ge Åre före Arendal.
import Testing
@testable import HalkvaktEngine

struct SokordningTests {
    // Apples förslag på Malins iPhone 4/12, med Åre längre ned, som de kom.
    private let apple: [(titel: String, under: String)] = [
        ("Malmö Arena", "Hyllie stationstorg 2, 215 32 Malmö, Sverige"),
        ("Arendal", "Arendal kommune, Norge"),
        ("Arezzo", "Italien"),
        ("Arenagatan", "215 32 Malmö, Sverige"),
        ("Arenagatan", "215 33 Malmö, Sverige"),
        ("Förenade Arabemiraten", ""),
        ("Åre", "Jämtland, Sverige"),
        ("Åre kommun", "Sverige"),
        ("Åregatan", "Stockholm, Sverige"),
    ]

    @Test func areForstMedRingen() {
        let o = Sokordning.ordning(apple, fraga: "Åre")
        #expect(o.prefix(3).map { apple[$0].titel } == ["Åre", "Åre kommun", "Åregatan"])
        #expect(o.dropFirst(3).map { $0 } == [0, 1, 2, 3, 4, 5], "resten i Apples ordning")
    }

    @Test func utanRingenArendalForst() {
        let o = Sokordning.ordning(apple, fraga: "are")
        #expect(apple[o[0]].titel == "Arendal")
        #expect(!o.prefix(4).contains(6), "Åre börjar inte med are")
    }

    @Test func tomFragaRorInget() {
        #expect(Sokordning.ordning(apple, fraga: " ") == Array(apple.indices))
    }
}
