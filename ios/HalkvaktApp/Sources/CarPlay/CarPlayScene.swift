// CARPLAY (DECISIONS #817): Halkvakt på bilens skärm, som en Driving Task-app (Apples tillstånd 1/11). Det viktigaste är inte
// den här skärmen utan bannern: varningen visas över kartan i CarPlay som en notis (kategorin med allowInCarPlay i
// EfterResanNotis, sedan iOS 18.4), och Apple kräver att appens ikon ligger på CarPlay-hemskärmen för det. Skärmen här är
// bara Apples mallar. Sedan 29/11 (DECISIONS #989) svarar den på det föraren undrar i bilen: är vakten på, vad ligger närmast
// (rubriken och listan Nära dig, som startsidan), vad sa rösten senast, den planerade resan och läget längs de sparade resorna.
// Att stänga av vakten är en egen rad sist (DECISIONS #991).
// Apples regler för Driving Task: inget utöver det som hjälper under körningen, ingen inställning, och data uppdateras högst
// var tionde sekund. Ingen position visas och inget lämnar telefonen.
//
// BRYTAREN: CarPlay slås av i bygget genom att ta bort tillståndet (com.apple.developer.carplay-driving-task) och
// scenkonfigurationen (UIApplicationSceneManifest) i project.yml. Koden här körs då aldrig.
import CarPlay
import HalkvaktEngine

final class CarPlaySceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
    private var interfaceController: CPInterfaceController?
    private let lista = CPListTemplate(title: "Halkvakt", sections: [])
    private var uppdatering: Task<Void, Never>?
    private var senast = ""
    /// Bilens skärm är ansluten. Läses av notisernas ombud, som inte går på huvudtråden: bannern ska fram i bilen också när
    /// appen ligger öppen på telefonen (DECISIONS #996).
    nonisolated(unsafe) static var ansluten = false

    func templateApplicationScene(_ scene: CPTemplateApplicationScene, didConnect interfaceController: CPInterfaceController) {
        Self.ansluten = true
        self.interfaceController = interfaceController
        lista.emptyViewTitleVariants = ["Halkvakt"]
        interfaceController.setRootTemplate(lista, animated: false, completion: nil)
        GuardManager.shared.startFranCarPlay()   // DECISIONS #840: bilens skärm öppnad ⇒ vakten startar
        rita()
        uppdatering = Task { @MainActor [weak self] in
            await Rapporten.shared.uppdatera()
            while !Task.isCancelled {
                self?.rita()
                try? await Task.sleep(for: .seconds(10))   // Apple: högst var tionde sekund
            }
        }
    }

    func templateApplicationScene(_ scene: CPTemplateApplicationScene, didDisconnectInterfaceController interfaceController: CPInterfaceController) {
        Self.ansluten = false
        uppdatering?.cancel()
        uppdatering = nil
        self.interfaceController = nil
    }

    /// Bygger sektionerna och byter dem bara när något ändrats. Skärmen svarar på det föraren undrar i bilen (DECISIONS #989):
    /// är vakten på, vad ligger närmast, vad sa rösten nyss, och hur ser det ut längs resorna.
    private func rita() {
        let g = GuardManager.shared
        let p = Prefs.shared
        let fav = Favoriter.shared
        let rapporten = Rapporten.shared
        // Provkörningen (bara TestFlight) står i vaktens ställe medan den pågår.
        let prov = Provkorning.shared
        let pa = g.running || prov.aktiv
        let plats = prov.aktiv ? prov.plats : g.lastLoc
        let faror = prov.aktiv ? prov.faror : g.hazards
        let nara = plats.map { Nearby.nearest(faror.filter { !Self.arKamera($0) }, lon: $0.lon, lat: $0.lat, n: 3) } ?? []

        // Överst: det närmaste som rubrik när vakten är på. Raden startar vakten när den är av. Att stänga av har en egen rad
        // sist i samma sektion (DECISIONS #991): ett tryck på en rad som ser ut som information stängde annars av vakten.
        let rubrik: String
        let under: String
        if !pa {
            rubrik = "Vakten är av"
            under = "Tryck för att starta"
        } else if let forst = nara.first {
            rubrik = "\(forst.rubrik) \(Nearby.distText(forst.distM)) bort"
            // Det närmaste fågelvägen behöver inte ligga på förarens väg: raden lovar ingen varning (DECISIONS #991).
            under = prov.aktiv ? "Provkörning pågår" : "Vakten är på"
        } else {
            rubrik = plats == nil ? "Vakten är på" : "Inget rapporterat nära dig"
            under = prov.aktiv ? "Provkörning pågår" : (plats == nil ? "Väntar på platsen" : "Vakten är på och säger till")
        }
        let status = CPListItem(text: rubrik, detailText: under,
                                image: UIImage(systemName: pa ? "checkmark.shield.fill" : "shield"))
        if !pa {
            status.handler = { _, klar in
                Task { @MainActor in
                    GuardManager.shared.requestPermissionAndStart()
                    klar()
                }
            }
        }
        let stang = CPListItem(text: prov.aktiv ? "Avbryt provkörningen" : "Stäng av vakten", detailText: nil, image: UIImage(systemName: "power"))
        stang.handler = { _, klar in
            Task { @MainActor in
                if Provkorning.shared.aktiv { Provkorning.shared.stoppa() } else { GuardManager.shared.stop() }
                klar()
            }
        }

        // Nära dig: de tre närmaste farorna, som på startsidan. Kamerorna står inte här; rösten säger dem.
        let naraRader: [CPListItem] = pa ? nara.map { n in
            CPListItem(text: [n.rubrik, n.secondary].compactMap { $0 }.joined(separator: " · "),
                       detailText: "\(Nearby.distText(n.distM)) bort", image: UIImage(systemName: Self.symbol(n.kind)))
        } : []

        var sagt: [CPListItem] = []
        if let senast = prov.aktiv ? prov.sagt.last.map({ ($0.text, $0.t) }) : p.lastSaidText.flatMap({ text in p.lastSaidAt.map { (text, $0) } }),
           Date.now.timeIntervalSince(senast.1) < 3600 {
            sagt.append(CPListItem(text: senast.0, detailText: senast.1.klockslag, image: UIImage(systemName: "speaker.wave.2.fill")))
        }

        // Den planerade resan med avresetid (DECISIONS #983).
        let planerad: [CPListItem] = Resplan.shared.kommande.map { r in
            [CPListItem(text: "Till \(r.mal)", detailText: "Avresa \(r.avresa?.dagOchKlockslag ?? "")", image: UIImage(systemName: "clock"))]
        } ?? []

        let resor: [CPListItem] = fav.rutter.prefix(5).map { r in
            CPListItem(text: r.namn, detailText: Self.lage(rapporten.radlage(r.id, koll: fav.kollar[r.id])))
        }

        let rader = [status] + naraRader + sagt + planerad + resor + (pa ? [stang] : [])
        let nyckel = rader.map { "\($0.text ?? "")|\($0.detailText ?? "")" }.joined(separator: "§")
        guard nyckel != senast else { return }
        senast = nyckel

        var sektioner = [CPListSection(items: [status])]
        if !naraRader.isEmpty { sektioner.append(CPListSection(items: naraRader, header: "Nära dig", sectionIndexTitle: nil)) }
        if !sagt.isEmpty { sektioner.append(CPListSection(items: sagt, header: "Senast sagt", sectionIndexTitle: nil)) }
        if !planerad.isEmpty { sektioner.append(CPListSection(items: planerad, header: "Planerad resa", sectionIndexTitle: nil)) }
        if !resor.isEmpty { sektioner.append(CPListSection(items: resor, header: "Dina resor", sectionIndexTitle: nil)) }
        // Sist, så att den inte ligger under tummen: att stänga av vakten i bilen ska vara ett val, inte ett misstag.
        if pa { sektioner.append(CPListSection(items: [stang])) }
        lista.updateSections(sektioner)
    }

    private static func arKamera(_ h: Hazard) -> Bool {
        if case .point(_, let kind, _, _, _, _) = h { return kind == .camera }
        return false
    }

    /// Symbolen för en fara i listan Nära dig.
    private static func symbol(_ kind: HazardKind) -> String {
        switch kind {
        case .accident: "exclamationmark.triangle.fill"
        case .slippery_segment, .kandidat, .smavag: "snowflake"
        case .icing_point: "thermometer.snowflake"
        case .wildlife: "pawprint.fill"
        case .camera: "camera.fill"
        }
    }

    /// Samma ord som fliken Favoriter (FAVORITER §2).
    private static func lage(_ l: ResansRapport.Radlage?) -> String {
        switch l {
        case .nytt(let antal, let v): return "\(antal == 1 ? "1 ny" : "\(antal) nya") · \(ResansRapport.titel(v.rubrik, vag: v.vag))"
        case .ingetNytt(let v): return "Inget nytt · \(ResansRapport.titel(v.rubrik, vag: v.vag))"
        case .lugnt: return "Inget rapporterat längs vägen"
        case nil: return "Läget hämtas"
        }
    }
}
