// Svenska ortnamn i Planera resa (DECISIONS #1050). Apples förslag (MKLocalSearchCompleter) viker å, ä och ö till a och o och tar
// det närmaste först: på Axels iPhone 4/12 19.06 gav "Åre" Arendal, Arezzo, Arena 305, Arenagatan och Malmö Arena, men inte Åre,
// så omsorteringen i Sokordning (#1046) hade inget att flytta fram. Här ställs tätorterna ur appens egen lista (SCB:s tätorter,
// data/orter/tatorter.json) som börjar med det föraren skrev först, med å, ä och ö som de står: först namnet som det är, sedan namn
// som börjar så, och lika bra i storleksordning. När frågan bär å, ä eller ö och listan har en träff tas Apples förslag bort som
// inte bär det föraren skrev. Ingenting här skickas: en vald ort slås upp hos Apple som en sökning, som förut.
import Foundation

public struct Tatort: Equatable, Sendable {
    public let namn: String
    public let kommun: String
    public let befolkning: Int

    public init(namn: String, kommun: String, befolkning: Int) {
        self.namn = namn; self.kommun = kommun; self.befolkning = befolkning
    }
}

public enum Ortsok {
    public static let maxLokala = 3
    /// Så många tecken innan listan svarar: en bokstav ger hundra orter.
    public static let minTecken = 2

    /// Orterna som börjar med `fraga`, högst `maxLokala`. Versaler räknas som gemener; å, ä och ö är egna bokstäver.
    public static func lokala(_ orter: [Tatort], fraga: String) -> [Tatort] {
        let f = fraga.trimmingCharacters(in: .whitespaces)
        guard f.count >= minTecken else { return [] }
        let traff = orter.filter { $0.namn.range(of: f, options: [.caseInsensitive, .anchored]) != nil }
        let exakt = { (o: Tatort) in o.namn.compare(f, options: .caseInsensitive) == .orderedSame }
        return Array(traff.sorted { a, b in
            exakt(a) != exakt(b) ? exakt(a) : a.befolkning > b.befolkning
        }.prefix(maxLokala))
    }

    /// Index i Apples förslag som står kvar. Med å, ä eller ö i frågan och en träff i listan står bara förslag kvar vars namn
    /// eller rad under bär frågan som den är skriven; utan det rörs inget. Ett förslag med samma namn som en visad ort, i Sverige,
    /// tas bort så att orten inte står två gånger.
    public static func behall(_ forslag: [(titel: String, under: String)], fraga: String, lokalTraff: Bool,
                              visade: [String] = []) -> [Int] {
        let f = fraga.trimmingCharacters(in: .whitespaces)
        let svenska = f.range(of: "[åäö]", options: [.regularExpression, .caseInsensitive]) != nil
        return forslag.indices.filter { i in
            let (titel, under) = forslag[i]
            if visade.contains(where: { $0.compare(titel, options: .caseInsensitive) == .orderedSame }),
               under.range(of: "Sverige|Sweden", options: .regularExpression) != nil { return false }
            guard svenska, lokalTraff else { return true }
            return titel.range(of: f, options: .caseInsensitive) != nil || under.range(of: f, options: .caseInsensitive) != nil
        }
    }

    /// Det som söks hos Apple när föraren väljer en ort ur listan: namnet, kommunen och landet, så att en av flera orter med
    /// samma namn blir rätt.
    public static func sokord(_ o: Tatort) -> String { "\(o.namn), \(o.kommun) kommun, Sverige" }

    /// Läser data/orter/tatorter.json: `{"orter": [[namn, kommun, befolkning], …]}`.
    public static func las(_ data: Data) throws -> [Tatort] {
        struct Fil: Decodable { let orter: [Rad] }
        struct Rad: Decodable {
            let o: Tatort
            init(from d: Decoder) throws {
                var c = try d.unkeyedContainer()
                o = Tatort(namn: try c.decode(String.self), kommun: try c.decode(String.self), befolkning: try c.decode(Int.self))
            }
        }
        return try JSONDecoder().decode(Fil.self, from: data).orter.map(\.o)
    }
}
