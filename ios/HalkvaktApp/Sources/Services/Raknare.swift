// Appens anonyma dagsräknare (DECISIONS #772; Axel och Bengt 1/11; sex områden DECISIONS #787, 3/11). Spegel av Androids Raknare.kt.
//
// VAD SOM LÄMNAR TELEFONEN, och inget annat: ett ord per händelse — {h, v, app, ver, k} — till app-raknare, som räknar upp EN
// rad per dygn, app, version, kohort, händelse och värde. Ingen position, ingen sträcka, inget enhets-id, ingen tid. Det som
// finns på servern är "i dag valde 14 iPhone-ägare Alltid", aldrig vem. Alltid på (variant A); står i integritet.html och i
// appens Integritet. ver = appens version; k = ny (telefonen började räkna med en tom app) eller befintlig (den hade appen förut).
// Händelserna, i sex områden (värdelistan bor i supabase/functions/app-raknare/index.ts):
//   1 vägen in       onboarding_klar, behorighet (alltid | nar | nekad), notiser (pa | nekad), forsta_starten, forsta_varningen,
//                    intro_steg introversion:steg och intro_val introversion:val (DECISIONS #1081)
//   2 aktiva förare  aktiv_dag: en gång per dygn som vakten gick, med dagar sedan telefonen började räkna (0 | 1-7 | 8-30 | over30);
//                    aktiv_period (vecka | manad): en gång per kalendervecka och -månad som vakten gick (DECISIONS #1138)
//   3 vaktpasset     vakt_startad (hand | sjalv) och resa_slut start:längd:slut — sjalv|knapp|intent, längd i fyra hinkar
//                    (okand när appen dog mitt i), parkerad|hand|avbruten. Aldrig sträcka.
//   4 varningarna    varning fara:avstånd i hinkar, varning_ersatt (faran vars kort byttes ut), banner (visad | tyst)
//   5 inställningar  installning fara:pa|av, forvarning:400|800|1200, autostart:pa|av, kommunvarning:pa|av
//   6 fel            plats_borta, gammal_data, hamtning_fel — en gång per vaktpass och sort
//   7 kommunnotisen  kommunnotis visad:<slag> | oppnad:<slag> | vakt_efter:<slag> (DECISIONS #1141). Aldrig vilken kommun. iOS visar
//                    notisen själv: visad räknas när appen är framme, när notisen ligger kvar i notiscentret när appen öppnas, eller
//                    när föraren trycker på den. En notis som sveps bort utan att appen öppnas räknas inte.
// En gång per enhet och värde för område 1; resten räknas när det händer.
// Skickas när vakten inte kör — introduktionen, behörighetsrutan, appen öppnas — och annars när vakten stannar: aldrig under
// körning, inga timers (samma disciplin som facitsvaren hade). Nätet borta ⇒ kön står kvar till nästa tillfälle.
import Foundation
import CoreLocation
import UserNotifications

struct RaknadHandelse: Codable, Equatable, Sendable {
    let h: String
    let v: String
}

/// Hur vaktpasset startade (#787): självväckningen, knappen, eller intentet (Siri, Genvägar, automationen).
enum Startmetod: String, Sendable { case sjalv, knapp, intent }

enum Raknare {
    static let url = URL(string: "https://xmpfztykhyvhmrzsnjrc.supabase.co/functions/v1/app-raknare")!
    static let maxKo = 50

    /// Introduktionens version (DECISIONS #1081). Höjs när introduktionen byggs om, så att sidan App i adminpanelen kan jämföra
    /// hur många som tar sig igenom och vad de väljer i två versioner.
    static let introVersion = "1"

    /// Ett steg i introduktionen visades: valkommen | platsen | fragan | notiser | klar. En gång per enhet och steg.
    @MainActor static func introSteg(_ steg: String) { raknaEnGang("intro_steg", "\(introVersion):\(steg)") }

    /// Introduktionen gicks igenom. Första gången också valen just då (#1081): platsen, notiserna och svaret om kommundata.
    @MainActor static func onboardingKlar() {
        guard aktiv, !Prefs.shared.raknat.contains("onboarding_klar") else { return }
        raknaEnGang("onboarding_klar")
        let plats = switch GuardManager.shared.authStatus {
        case .authorizedAlways: "alltid"
        case .authorizedWhenInUse: "nar"
        default: "ingen"
        }
        let kommun = Platsdelning.shared.svar.map { $0 == .ja ? "ja" : "nej" } ?? "ingen"
        lagg("intro_val", "\(introVersion):plats_\(plats)")
        lagg("intro_val", "\(introVersion):kommun_\(kommun)")
        Task {
            let pa = [.authorized, .provisional, .ephemeral].contains(await HeadsUpService.shared.status())
            lagg("intro_val", "\(introVersion):notiser_\(pa ? "pa" : "av")")
        }
    }
    @MainActor static func forstaVarningen() { raknaEnGang("forsta_varningen") }

    static let version = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""

    /// Notistillståndet som appen ser det när den öppnas (#787). notDetermined: inget val gjort.
    @MainActor static func notiser(_ status: UNAuthorizationStatus) {
        switch status {
        case .authorized, .provisional, .ephemeral: raknaEnGang("notiser", "pa")
        case .denied: raknaEnGang("notiser", "nekad")
        default: break
        }
    }

    @MainActor static func behorighet(_ status: CLAuthorizationStatus) {
        switch status {
        case .authorizedAlways: raknaEnGang("behorighet", "alltid")
        case .authorizedWhenInUse: raknaEnGang("behorighet", "nar")
        case .denied, .restricted: raknaEnGang("behorighet", "nekad")
        default: break   // notDetermined: inget val gjort
        }
    }

    /// Varje start räknas; sjalv = självväckningen, hand = knappen, intentet eller automationen.
    /// Ett pass som aldrig fick sitt slut (appen dog under körning) räknas först, som avbrutet (#787).
    @MainActor static func vaktStartad(_ metod: Startmetod) {
        guard aktiv else { return }
        let p = Prefs.shared
        if let gammal = p.raknarePass?.split(separator: "|").first { lagg("resa_slut", "\(gammal):okand:avbruten") }
        p.raknarePass = "\(metod.rawValue)|\(Date.now.timeIntervalSince1970)"
        felIPasset = []
        lagg("vakt_startad", metod == .sjalv ? "sjalv" : "hand")
        if let oppnad = p.raknareNotisOppnad {
            p.raknareNotisOppnad = nil
            if let ord = vaktEfter(oppnad, nu: Date.now.timeIntervalSince1970) { lagg("kommunnotis", "vakt_efter:\(ord)") }
        }
        raknaEnGang("forsta_starten")
        let dag = Self.dagFormat.string(from: .now)
        if p.raknareAktivDag != dag {
            p.raknareAktivDag = dag
            lagg("aktiv_dag", dagarHink(Date.now.timeIntervalSince(p.raknareForst)))
        }
        // #1138: en gång per kalendervecka och -månad, så att summan på servern är antalet olika telefoner. Bara ordet lämnar telefonen.
        let (vecka, manad) = perioder(.now)
        if p.raknareAktivVecka != vecka { p.raknareAktivVecka = vecka; lagg("aktiv_period", "vecka") }
        if p.raknareAktivManad != manad { p.raknareAktivManad = manad; lagg("aktiv_period", "manad") }
    }

    /// Passet slutade: parkerad = självstoppet efter en kvart, hand = knappen eller intentet (#787). Bara längden i hinkar.
    @MainActor static func vaktStoppad(parkerad: Bool) {
        guard aktiv, let pass = Prefs.shared.raknarePass else { return }
        Prefs.shared.raknarePass = nil
        let delar = pass.split(separator: "|")
        guard delar.count == 2, let t0 = Double(delar[1]) else { return }
        lagg("resa_slut", "\(delar[0]):\(langdHink(Date.now.timeIntervalSince1970 - t0)):\(parkerad ? "parkerad" : "hand")")
    }

    /// Rösten talade (#787): faran och avståndet i hinkar; och faran vars kort byttes ut, om ett kort syntes.
    @MainActor static func varning(_ kind: String, avstandM: Int, ersatte: String?) {
        lagg("varning", varningsord(kind, avstandM))
        if let ersatte { lagg("varning_ersatt", ersatte) }
    }

    @MainActor static func banner(visad: Bool) { lagg("banner", visad ? "visad" : "tyst") }

    /// En kommunnotis visades (DECISIONS #1141). id är Apples id på notisen och stannar i telefonen, så att den räknas en gång.
    @MainActor static func notisVisad(id: String, ord: String?) {
        let p = Prefs.shared
        guard aktiv, let ord, !p.raknareNotiser.contains(id) else { return }
        p.raknareNotiser = Array((p.raknareNotiser + [id]).suffix(maxKo))
        lagg("kommunnotis", "visad:\(ord)")
    }

    /// Rutan öppnades ur en kommunnotis (DECISIONS #1141). Tiden sparas i telefonen för vakt_efter.
    @MainActor static func notisOppnad(id: String, ord: String?) {
        guard aktiv, let ord else { return }
        notisVisad(id: id, ord: ord)
        lagg("kommunnotis", "oppnad:\(ord)")
        Prefs.shared.raknareNotisOppnad = "\(ord)|\(Date.now.timeIntervalSince1970)"
    }

    /// Kommunnotiserna som ligger kvar i notiscentret när appen öppnas: iOS visade dem medan appen låg i bakgrunden.
    @MainActor static func notiserICentret() async {
        guard aktiv else { return }
        for n in await levererade() { notisVisad(id: n.id, ord: n.ord) }
    }
    private nonisolated static func levererade() async -> [(id: String, ord: String)] {
        await UNUserNotificationCenter.current().deliveredNotifications().compactMap { n in
            guard n.request.content.userInfo["slag"] as? String == "varning", let ord = n.request.content.userInfo["ord"] as? String else { return nil }
            return (id: n.request.identifier, ord: ord)
        }
    }

    /// Slaget i "slag|tid" om notisen öppnades för högst två timmar sedan.
    static func vaktEfter(_ oppnad: String, nu: TimeInterval) -> String? {
        let delar = oppnad.split(separator: "|")
        guard delar.count == 2, let t = Double(delar[1]), nu >= t, nu - t <= 7200 else { return nil }
        return String(delar[0])
    }

    /// Föraren ändrade en inställning (#787): fara:pa|av, forvarning:400|800|1200, autostart:pa|av, kommunvarning:pa|av (#1141).
    @MainActor static func installning(_ v: String) { lagg("installning", v) }

    /// Något gick fel under passet (#787): plats_borta | gammal_data | hamtning_fel. En gång per pass och sort.
    @MainActor private static var felIPasset: Set<String> = []
    @MainActor static func fel(_ v: String) {
        guard Prefs.shared.raknarePass != nil, felIPasset.insert(v).inserted else { return }
        lagg("fel", v)
    }

    /// Kalenderveckan (ISO, måndag först) och månaden i svensk tid, som nycklar i telefonen: ("2026-W51", "2026-12").
    static func perioder(_ t: Date) -> (vecka: String, manad: String) {
        var c = Calendar(identifier: .iso8601)
        c.timeZone = TimeZone(identifier: "Europe/Stockholm")!
        let v = c.dateComponents([.yearForWeekOfYear, .weekOfYear, .year, .month], from: t)
        return (String(format: "%04d-W%02d", v.yearForWeekOfYear ?? 0, v.weekOfYear ?? 0), String(format: "%04d-%02d", v.year ?? 0, v.month ?? 0))
    }
    static func dagarHink(_ s: TimeInterval) -> String {
        let d = Int(s / 86_400)
        return d <= 0 ? "0" : d <= 7 ? "1-7" : d <= 30 ? "8-30" : "over30"
    }
    static func langdHink(_ s: TimeInterval) -> String {
        s < 180 ? "under3" : s < 900 ? "3-15" : s < 2700 ? "15-45" : "over45"
    }
    /// The word for a spoken warning. The wildlife voice (#1190) speaks of the road the car is already on: its metres are what is
    /// left of the stretch, not the distance to a hazard, so it has a word of its own.
    static func varningsord(_ kind: String, _ avstandM: Int) -> String {
        kind == "viltstracka" ? "viltstracka:pa_strackan" : "\(kind):\(avstandHink(avstandM))"
    }
    static func avstandHink(_ m: Int) -> String {
        m < 400 ? "under400" : m < 800 ? "400-800" : m < 1200 ? "800-1200" : m < 3000 ? "1200-3000" : "over3000"
    }
    private static let dagFormat: DateFormatter = {
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.locale = Locale(identifier: "sv_SE")
        f.timeZone = TimeZone(identifier: "Europe/Stockholm"); return f
    }()

    @MainActor private static func raknaEnGang(_ h: String, _ v: String = "") {
        let nyckel = v.isEmpty ? h : "\(h):\(v)"
        guard aktiv, !Prefs.shared.raknat.contains(nyckel) else { return }   // ett debugbygge får inte "minnas" ett ord det aldrig skickade
        Prefs.shared.raknat.append(nyckel)
        lagg(h, v)
    }

    /// Utvecklarbyggen räknas inte: Xcode-körningar och fotostudion (samma regel som Android, där emulatorn i CI gav rader 1/11).
    /// TestFlight- och App Store-byggen är release.
    static let aktiv: Bool = {
        #if DEBUG
        return false
        #else
        return true
        #endif
    }()

    @MainActor private static func lagg(_ h: String, _ v: String) {
        guard aktiv else { return }
        let prefs = Prefs.shared
        prefs.raknareKo.append(RaknadHandelse(h: h, v: v))
        if prefs.raknareKo.count > maxKo { prefs.raknareKo = Array(prefs.raknareKo.suffix(maxKo)) }
        if !GuardManager.shared.running { Task { await flush() } }   // bilen står stilla — annars vid stoppet
    }

    /// Skickar kön, en händelse per anrop, och stannar vid första felet. Antalet som gick iväg.
    /// En sändning i taget: två samtidiga (appen öppnas + behörighetsrutan) hade skickat samma rad två gånger.
    @MainActor private static var pagar = false
    @MainActor @discardableResult
    static func flush() async -> Int {
        guard !pagar else { return 0 }
        pagar = true
        defer { pagar = false }
        let prefs = Prefs.shared
        var sent = 0
        let k = prefs.raknareBefintlig ? "befintlig" : "ny"
        for e in prefs.raknareKo {
            guard await posta(e, k: k) else { break }
            sent += 1
        }
        if sent > 0 { prefs.raknareKo = Array(prefs.raknareKo.dropFirst(sent)) }
        return sent
    }

    private static func posta(_ e: RaknadHandelse, k: String) async -> Bool {
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 10
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONEncoder().encode(["h": e.h, "v": e.v, "app": "ios", "ver": version, "k": k])
        guard let svar = try? await URLSession.shared.data(for: req) else { return false }
        let code = (svar.1 as? HTTPURLResponse)?.statusCode ?? 0
        return code == 204 || code == 400   // 400 = servern känner inte ordet: kasta, kön får inte fastna bakom det
    }
}
