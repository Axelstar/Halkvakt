// Varningshistoriken: det som sades under körpassen, för Redo.-kvittot, CarPlay och körläget. Spegel av Androids
// AlertHistory.kt. Frågan efter resan och facitsvaren försvann med betatestet (DECISIONS #1041). Formatet är internt; inget
// av det lämnar telefonen.
import Foundation

/// En uppläst varning som överlever omstart. `id` = motorns hazardId.
struct AlertEntry: Codable, Equatable, Hashable, Sendable {
    let t: Date
    let kind: String
    let text: String
    let id: String
}

enum AlertLog {
    static let max = 50

    /// Nyaste SIST — samma ordning som Androids AlertHistory.append. Trimmar äldsta först.
    /// (GuardManager.history, minnesloggen för körläget, är tvärtom nyast först. Den är en annan sak.)
    static func append(_ list: [AlertEntry], _ e: AlertEntry) -> [AlertEntry] {
        let out = list + [e]
        return out.count > max ? Array(out.suffix(max)) : out
    }
}
