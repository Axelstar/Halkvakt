// Ordningen på förslagen i Planera resa (DECISIONS #1046). Apples förslag (MKLocalSearchCompleter) bortser från å, ä och ö när de
// jämför: på Malins iPhone 4/12 gav "Åre" Malmö Arena, Arendal, Arezzo och Arenagatan, och appen visade bara de sex första. Här
// ställs de förslag först vars namn börjar med det föraren skrev, med å, ä och ö som de står, sedan de som innehåller det, och sist
// resten i Apples ordning. Versaler räknas som gemener.
import Foundation

public enum Sokordning {
    /// Index i `forslag` (titel, undertitel) i den nya ordningen. Stabil: lika bra förslag behåller Apples ordning.
    public static func ordning(_ forslag: [(titel: String, under: String)], fraga: String) -> [Int] {
        let f = fraga.trimmingCharacters(in: .whitespaces)
        guard !f.isEmpty else { return Array(forslag.indices) }
        func niva(_ t: (titel: String, under: String)) -> Int {
            if t.titel.range(of: f, options: [.caseInsensitive, .anchored]) != nil { return 0 }
            if t.titel.range(of: f, options: .caseInsensitive) != nil || t.under.range(of: f, options: .caseInsensitive) != nil { return 1 }
            return 2
        }
        return forslag.indices.sorted { a, b in
            let na = niva(forslag[a]), nb = niva(forslag[b])
            return na != nb ? na < nb : a < b
        }
    }
}
