// Notiser från servern (app-push, DECISIONS #924, #926). Slaget står i notisens userInfo under "slag": prov, varning eller
// erbjudande. Ett tryck på en varning eller ett prov öppnar startsidan med kartan Nära dig. Ett tryck på ett erbjudande öppnar
// ett blad som säger vem det kommer från och har en länk dit. Under körning öppnas inget erbjudande.
// En kommunnotis från notisflödet (DECISIONS #1116) bär två rader till, varför den kom och vad som händer sen: ett tryck öppnar
// startsidan och rutan med dem över, aldrig under körning.
import Foundation
import Observation

@MainActor
@Observable
final class Servernotis {
    static let shared = Servernotis()

    struct Erbjudande: Identifiable {
        let id = UUID()
        let rubrik: String
        let text: String
        let partner: String
        let lank: URL
    }

    /// Rutan för en kommunnotis (DECISIONS #1116).
    struct Ruta: Identifiable {
        let id = UUID()
        let rubrik: String
        let text: String
        let varfor: String?
        let sen: String?
    }

    /// Bladet som RootView visar.
    var erbjudande: Erbjudande?
    /// Rutan som RootView visar över startsidan.
    var ruta: Ruta?
    /// RootView går till startsidan och nollställer.
    var visaStart = false

    private init() {}

    func tryckt(slag: String, rubrik: String, text: String, partner: String?, lank: String?, varfor: String? = nil, sen: String? = nil,
                id: String = "", ord: String? = nil) {
        if slag == "erbjudande" {
            guard !GuardManager.shared.running, let partner, let url = lank.flatMap(URL.init(string:)), url.scheme == "https" else { return }
            erbjudande = Erbjudande(rubrik: rubrik, text: text, partner: partner, lank: url)
        } else if slag == "fragan" {
            // Frågan om varningen före resan (DECISIONS #979 fall 2): startsidan med bladet över.
            // Inte i ett bygge utan frågan: en notis som låg kvar från ett testbygge (DECISIONS #991).
            guard Platsdelning.tillaten, !GuardManager.shared.running else { return }
            visaStart = true
            Platsdelning.shared.visaBladet = true
        } else {
            visaStart = true
            if slag == "varning" { Raknare.notisVisad(id: id, ord: ord) }   // DECISIONS #1141
            if slag == "varning", varfor != nil || sen != nil, !GuardManager.shared.running {
                ruta = Ruta(rubrik: rubrik, text: text, varfor: varfor, sen: sen)
                Raknare.notisOppnad(id: id, ord: ord)
            }
        }
    }
}
