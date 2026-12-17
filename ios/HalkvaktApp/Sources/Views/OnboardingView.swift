// Introduktionen (DECISIONS #36), ombyggd 13/11 (kort #651, DECISIONS #851), 28/11 (DECISIONS #979), 2/12 (DECISIONS #1031,
// Axels och Malins genomgång) och 3/12 (DECISIONS #1032, Malins tavla Variant 2: slutskärmens fyra rader med länkar): välkomstens tre bilder (Valkomstbilder), platsen, notiserna och en slutskärm. I TestFlight efter platsen: frågan om varningen före resan, en skärm
// (ForeResanFraga). Före varje ruta från iOS om platsen står vilken knapp som ska väljas, och
// varje svar har ett eget läge. Introduktionen kan visas igen från Inställningar, och allt går att ändra där.
import SwiftUI
import UIKit
import UserNotifications

struct OnboardingView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase
    @State private var steg = Steg.valkommen
    @State private var guardM = GuardManager.shared
    @State private var prefs = Prefs.shared
    @State private var notifStatus: UNAuthorizationStatus = .notDetermined
    /// iOS säger inte att föraren avböjde Alltid — status står kvar på "vid användning". Vi vet att vi frågade.
    /// Tillåt en gång ser likadant ut för appen: iOS visar då ingen andra ruta, och läget blir detsamma.
    @State private var askedAlways = false
    /// Rutan om Alltid är begärd men inte besvarad. Sidan före rutan står kvar bakom den tills svaret finns: på Axels
    /// inspelning 13/11 syntes "Du startar vakten själv" bakom rutan, innan han hunnit svara.
    @State private var vantarPaAlltid = false
    /// Föraren har tryckt Öppna Inställningar på Du startar vakten eller Vakten kan inte varna. Kommer hen tillbaka med Alltid går introduktionen vidare
    /// till nästa steg, inte till Platsen är klar.
    @State private var bytteIInstallningar = false
    // Platsdelningen (DECISIONS #917, #979): ett eget steg efter platsen, för den som inte redan svarat. Bara i TestFlight (#918).
    @State private var plats = Platsdelning.shared
    @State private var volymen = Volymen.shared   // DECISIONS #1071
    /// DECISIONS #1097: raden med reglaget står kvar när volymen en gång varit låg på sista sidan, så bocken syns när den höjs.
    @State private var volymRadVisad = false
    @State private var medKommun = Platsdelning.tillaten && Platsdelning.shared.svar == nil

    private enum Steg: Int {
        case valkommen, platsen, fragan, notiserna, klar

        /// Stegets ord i räknaren (DECISIONS #1081), samma som på Android.
        var raknarord: String { self == .notiserna ? "notiser" : String(describing: self) }
    }

    var body: some View {
        ZStack {
            Brand.bg.ignoresSafeArea()
            VStack(spacing: 0) {
                topBar
                Group {
                    switch steg {
                    case .valkommen: valkommen
                    case .platsen: platsen
                    case .fragan: fragan
                    case .notiserna: notiserna
                    case .klar: klar
                    }
                }
                .transition(.opacity)
            }
        }
        .preferredColorScheme(.dark)
        .task { notifStatus = await HeadsUpService.shared.status() }
        .onChange(of: steg, initial: true) { _, nytt in Raknare.introSteg(nytt.raknarord) }   // #1081: var föraren stannar
        // DECISIONS #1071: volymen läses när sista sidan visas, och igen efter Spela rösten. Ingen timer.
        .task(id: steg) { if steg == .klar { volymen.las(); if volymen.lag { volymRadVisad = true } } }
        .onChange(of: volymen.lag) { _, lag in if lag && steg == .klar { volymRadVisad = true } }
        // Tillbaka från Inställningar: läs om notisläget, annars står sidan kvar på "avslagna".
        .onChange(of: scenePhase) { _, fas in
            if fas == .active { Task { notifStatus = await HeadsUpService.shared.status() } }
            // iOS ruta gör appen inaktiv; när den är aktiv igen är rutan besvarad.
            if fas == .active, vantarPaAlltid { vantarPaAlltid = false; askedAlways = true }
        }
        .onChange(of: guardM.authStatus) { _, status in
            // Alltid, från iOS ruta eller från Inställningar: vidare till nästa steg, utan en skärm emellan (Malins tavla).
            if status == .authorizedAlways, steg == .platsen { bytteIInstallningar = false; efterPlatsen() }
        }
    }

    // MARK: - Ramen

    private var always: Bool { guardM.authStatus == .authorizedAlways }
    private var narAppenAnvands: Bool { guardM.authStatus == .authorizedWhenInUse }
    private var notiserPa: Bool { [.authorized, .provisional, .ephemeral].contains(notifStatus) }

    private var stegText: String {
        switch steg {
        case .valkommen: return "Välkommen"
        case .platsen: return "Steg 1 av 2"
        case .fragan, .notiserna: return "Steg 2 av 2"
        case .klar: return always || narAppenAnvands ? "Klart" : "En sak kvar"
        }
    }

    private var topBar: some View {
        HStack(spacing: 7) {
            Lockup()
            Spacer()
            MonoLabel(text: stegText)
            StatusLight(color: gron ? Brand.green : Brand.yellow)
        }
        .frame(height: 48)
        .padding(.horizontal, 28)
    }

    /// Ljuset överst, som på Malins tavla: grönt på frågan, på notissteget när notiserna är på och på slutskärmen när allt är på.
    private var gron: Bool {
        switch steg {
        case .valkommen, .platsen: false
        case .fragan: true
        case .notiserna: notiserPa
        case .klar: alltPa
        }
    }

    private func ga(till nytt: Steg) { withAnimation(.easeOut(duration: 0.3)) { steg = nytt } }

    /// Efter platsen kommer frågan om varningen före resan, för den som har platsen på och inte redan svarat; annars notiserna.
    private func efterPlatsen() { ga(till: medKommun && plats.svar == nil ? .fragan : .notiserna) }

    /// Ja på frågan: svaret sparas och iOS frågar om notiser direkt, om iOS inte redan har frågat. Med notiserna på kommer
    /// slutskärmen; efter Tillåt inte kommer notissteget, som pekar till iPhonens Inställningar.
    private func svaraJa() {
        plats.svara(ja: true)
        Task {
            await HeadsUpService.shared.requestAuthorizationIfNeeded()
            notifStatus = await HeadsUpService.shared.status()
            plats.uppdatera()
            ga(till: notiserPa ? .klar : .notiserna)
        }
    }

    /// Slå på notiser, från notissteget och slutskärmen: iOS egen ruta om den aldrig har visats, annars iPhonens Inställningar.
    /// Stegen läser själva av läget efteråt: notissteget byter till Se varningen på skärmen, och slutskärmens rader byts.
    /// Från notissteget går ett Tillåt i rutan vidare till slutskärmen (sedan).
    private func slaPaNotiser(sedan: Steg? = nil) {
        guard notifStatus == .notDetermined else { return oppnaInstallningar() }
        Task {
            await HeadsUpService.shared.requestAuthorizationIfNeeded()
            notifStatus = await HeadsUpService.shared.status()
            plats.uppdatera()
            if let sedan, notiserPa { ga(till: sedan) }
        }
    }

    private func svaraNej() {
        plats.svara(ja: false)
        ga(till: .notiserna)
    }

    /// Fortsätt på En ruta till: Alltid. iOS visar sin ruta, och sidan står kvar bakom den tills föraren har svarat (onChange
    /// på scenePhase). Visar iOS ingen ruta (Tillåt en gång, eller redan frågad) blir appen aldrig inaktiv: då går introduktionen
    /// vidare efter en och en halv sekund. Appens läge läses när tiden har gått. Förut lästes scenePhase ur vyn som den såg ut
    /// vid trycket, alltid aktiv, så sidan byttes bakom rutan innan föraren hade svarat (Maestros bilder 4/12, DECISIONS #1039).
    private func begarAlltid() {
        guard !always else { return efterPlatsen() }
        vantarPaAlltid = true
        guardM.requestAlwaysUpgrade()
        Task {
            try? await Task.sleep(for: .seconds(1.5))
            if vantarPaAlltid, UIApplication.shared.applicationState == .active { vantarPaAlltid = false; askedAlways = true }
        }
    }

    private func oppnaInstallningar() {
        if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) }
    }

    // MARK: - Stegen

    private var valkommen: some View {
        // Den som redan har valt Alltid (Visa introduktionen igen) får inga frågor om platsen.
        Sida(knapp: "Kom igång", action: { if always { efterPlatsen() } else { ga(till: .platsen) } }) {
            Valkomstbilder()
        }
    }

    /// Platsen i klartext (Axels val 13/11, DECISIONS #851). Inställningar bär fortfarande löftets gamla mening.
    private static let platsText = Platsord.lofte + " Appen hämtar samma vägdata till alla och jämför med var du är, i din telefon. Kartan på startsidan kommer från Apple, som får veta ungefär vilket område den visar. Inget konto behövs."

    @ViewBuilder private var platsen: some View {
        switch guardM.authStatus {
        case .notDetermined:
            // Apple 5.1.1(iv), 5/10: knappen före systemdialogen får inte säga "Tillåt" — bara "Fortsätt".
            Sida(knapp: "Fortsätt", action: { guardM.requestLocationPermission() }) {
                Rubrik(titel: "Nu slår vi på vakten",
                       text: "Telefonen ställer två frågor. Den första gäller platsen: vakten behöver veta var du är för att kunna varna.")
                Etikett(text: "Din plats")
                // Raden om sparade resor (kort #357) står inte längre här (#1031): den står där resan sparas, i Resor.
                Text(Self.platsText).font(Typo.sans(14)).lineSpacing(3).foregroundStyle(Brand.text).padding(.horizontal, 4)
                Etikett(text: "I nästa ruta från iOS")
                IosVal(rader: [IosKnappar.enGang, IosKnappar.narAppenAnvands, IosKnappar.inte], vald: 1)
                Fot(text: "Sedan frågar iOS en gång till. Vi visar vad du väljer då också.")
            }
        // Alltid står kvar här bara medan sidan byts: onChange ovan går vidare i samma stund.
        case .authorizedWhenInUse where !askedAlways, .authorizedAlways:
            Sida(knapp: "Fortsätt", action: begarAlltid) {
                Rubrik(titel: "Bra. En ruta till: Alltid",
                       text: "Med Alltid startar vakten själv när du kör. Du behöver inte öppna appen före resan.")
                Etikett(text: "I nästa ruta från iOS")
                IosVal(rader: [IosKnappar.behall, IosKnappar.alltid], vald: 1)
                Fot(text: "Din exakta position skickas aldrig till Halkvakt, även med Alltid.")
            }
        case .authorizedWhenInUse:
            Sida(knapp: "Öppna Inställningar", action: { bytteIInstallningar = true; oppnaInstallningar() },
                 lank: "Fortsätt utan Alltid", lankAction: efterPlatsen) {
                Rubrik(titel: "Du startar vakten",
                       text: "Halkvakt varnar precis som vanligt, men kan inte starta av sig själv. Du måste komma ihåg att öppna appen och starta vakten själv innan du börjar köra.")
                VStack(alignment: .leading, spacing: 0) {
                    Text("Låt vakten starta själv").font(Typo.sans(17, .semibold)).foregroundStyle(Brand.text).padding(.top, 16)
                    Text("Ändra platsen till Alltid i iPhonens Inställningar:").font(Typo.sans(14)).foregroundStyle(Brand.text2)
                        .padding(.top, 4)
                    StegRad(nummer: 1, titel: "Tryck Öppna Inställningar")
                    StegRad(nummer: 2, titel: "Välj Plats")
                    StegRad(nummer: 3, titel: "Välj Alltid och gå tillbaka", divider: false)
                }
                .padding(.horizontal, 20)
                .background(Brand.yellow.opacity(0.06), in: RoundedRectangle(cornerRadius: 18))
                .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.yellow.opacity(0.6), lineWidth: 1))
                .padding(.top, 24)
            }
        default:
            Sida(knapp: "Öppna Inställningar", action: { bytteIInstallningar = true; oppnaInstallningar() },
                 lank: "Fortsätt utan plats", lankAction: { ga(till: .notiserna) }) {
                MonoLabel(text: "Platsen är av", color: Brand.yellow, size: 11)
                    .frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 10)
                Rubrik(titel: "Vakten kan inte varna",
                       text: "Utan platsen vet Halkvakt inte vad som ligger framför dig. iOS frågar inte igen, så det ändras i telefonens inställningar.")
                Etikett(text: "Så gör du")
                RowPanel {
                    StegRad(nummer: 1, titel: "Tryck Öppna Inställningar")
                    StegRad(nummer: 2, titel: "Tryck Plats")
                    StegRad(nummer: 3, titel: "Välj Alltid eller När appen används")
                    StegRad(nummer: 4, titel: "Kom tillbaka hit", divider: false)
                }
            }
        }
    }

    /// Frågan om varningen före resan (DECISIONS #979): en skärm, samma innehåll som befintliga förare får.
    private var fragan: some View {
        Sida(knapp: Foreresanord.ja, action: svaraJa, lank: Foreresanord.nej, lankAction: svaraNej) {
            ForeResanFraga()
        }
    }

    /// Notissteget i tre lägen (Malins tavla): iOS har inte frågat (Slå på notiser), föraren har nekat (Slå på i Inställningar),
    /// och notiserna är på (Fortsätt).
    @ViewBuilder private var notiserna: some View {
        let brodtext = "Rösten varnar alltid. Med notiser syns varningen också som en banner överst på skärmen, vilken app du än har framme."
        if notiserPa {
            Sida(knapp: "Fortsätt", action: { ga(till: .klar) }) {
                Rubrik(titel: "Se varningen på skärmen", text: brodtext)
                ExempelBanner().padding(.top, 34).padding(.bottom, 24).frame(maxWidth: .infinity)
                RowPanel { ValRad(titel: "Notiser", varde: "På", divider: false) }
            }
        } else {
            Sida(knapp: notifStatus == .denied ? "Slå på i Inställningar" : "Slå på notiser",
                 action: { slaPaNotiser(sedan: .klar) }, lank: "Inte nu, bara rösten", lankAction: { ga(till: .klar) }) {
                Rubrik(titel: "Få varningar under körningen", text: brodtext)
                Etikett(text: "Exempel på notis")
                NotisExempel(tid: "nu", text: "Fartkamera om 500 meter. Gränsen är 80.")
                VStack(alignment: .leading, spacing: 8) {
                    MonoLabel(text: "Rekommenderas", color: Brand.onAmber)
                        .padding(.horizontal, 8).padding(.vertical, 4).background(Brand.yellow, in: Capsule())
                    Text("Halkvakt fungerar bäst med notiser.").font(Typo.sans(17, .semibold)).foregroundStyle(Brand.text)
                    Text("Många har telefonen på ljudlös eller låg volym. Då är det bannern som visar varningen.")
                        .font(Typo.sans(14)).lineSpacing(3).foregroundStyle(Brand.text2)
                }
                .padding(.horizontal, 20).padding(.vertical, 18)
                .frame(maxWidth: .infinity, alignment: .leading)
                .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.yellow.opacity(0.6), lineWidth: 1))
                .padding(.top, 20)
            }
        }
    }

    private var antalPa: Int { [prefs.accident, prefs.slippery, prefs.icing, prefs.wildlife, prefs.camera].filter { $0 }.count }

    /// Varningarna inom kommunen kommer först när kommunen delas, reglaget är på och notiserna är tillåtna (DECISIONS #1032).
    private var kommunPa: Bool { plats.svar == .ja && plats.kommunvarningar && notiserPa }
    private var sjalv: Bool { always && prefs.autoWake }
    /// Allt på slutskärmen är på: lampan är grön och ingressen säger att inget mer behövs.
    private var alltPa: Bool { sjalv && notiserPa && (kommunPa || !Platsdelning.tillaten) }

    /// Slutskärmens rad om kommunen, i fyra lägen (och ett femte för den som visar introduktionen igen med reglaget av).
    @ViewBuilder private var kommunRad: some View {
        let ingen = "Inga varningar inom kommunen"
        if kommunPa {
            StegRad(bock: true, titel: "Varningar inom kommunen", text: "Notiser om större varningar inom kommunen, inte bara när du kör.")
        } else if plats.svar == .ja && !notiserPa {
            StegRad(bock: false, titel: ingen, text: "Du har godkänt kommundata, men notiserna är av. Slå på dem så får du varningarna.",
                    lank: "Slå på notiser", lankAction: { slaPaNotiser() })
        } else if plats.svar == .ja {
            StegRad(bock: false, titel: ingen, text: Foreresanord.reglageAv, lank: "Slå på varningarna", lankAction: {
                plats.kommunvarningar = true
                Raknare.installning("kommunvarning:pa")   // #1141
            })
        } else if notiserPa {
            StegRad(bock: false, titel: ingen, text: "Godkänn att vi använder din kommun, så får du notiser om större varningar där.",
                    lank: Foreresanord.godkann, lankAction: { ga(till: .fragan) })
        } else {
            StegRad(bock: false, titel: ingen, text: "Godkänn att vi använder din kommun och slå på notiser, för varningar inom kommunen och under körningen.",
                    lank: Foreresanord.godkannOchNotiser, lankAction: { ga(till: .fragan) })
        }
    }

    @ViewBuilder private var klar: some View {
        if always || narAppenAnvands {
            Sida(knapp: "Klar", action: { dismiss() }, fot: "Allt går att ändra i Inställningar") {
                Rubrik(titel: always ? "Vakten är redo" : "Redo när du startar",
                       text: alltPa ? "Du behöver inte göra något mer. Kör som vanligt, så säger Halkvakt till."
                           : always ? "Kör som vanligt, så säger Halkvakt till. En del är avstängt, tryck för att ändra."
                           : nil)
                Etikett(text: "Det här har du nu")
                RowPanel {
                    if sjalv {
                        StegRad(bock: true, titel: "Vakten startar själv", text: "När du kör iväg. Du behöver inte öppna appen.")
                    } else if always {
                        // Platsen är Alltid, men självstarten är avstängd under Inställningar.
                        StegRad(bock: false, titel: "Startar inte av sig själv", text: "Starta vakten i appen före varje körning.",
                                lank: "Slå på självstarten", lankAction: { prefs.autoWake = true })
                    } else {
                        StegRad(bock: false, titel: "Startar inte av sig själv", text: "Starta vakten i appen före varje körning.",
                                lank: "Ändra till Alltid", lankAction: oppnaInstallningar)
                    }
                    // Säger bara "allt" när alla fem varningarna är på: introduktionen kan visas igen efter att föraren valt bort någon.
                    VStack(alignment: .leading, spacing: 0) {
                        StegRad(bock: true, titel: antalPa == 5 ? "Varnar för allt på vägen" : "Varnar för \(antalPa) av 5 slags faror",
                                text: antalPa == 5 ? "Halka, olyckor, fartkameror, vilt och frysrisk."
                                                   : "Du väljer vilka under Inställningar.",
                                divider: false)
                        if antalPa == 5 { FemIkoner(storlek: 26).padding(.leading, 36).padding(.bottom, 14) }
                        DashedDivider()
                    }
                    // Raden om kommunen står bara där frågan om kommunen ställs (Platsdelning.tillaten).
                    if Platsdelning.tillaten { kommunRad }
                    // DECISIONS #1071: rösten spelas på mediavolymen. Raden står bara när den är för låg för att höras.
                    // DECISIONS #1097 (Axel 10/12 efter Bengts bild): reglaget i raden när volymen har varit låg; rösten spelas när
                    // föraren släpper det, och raden får bock över gränsen. Var den bra från början: bara bocken.
                    if volymRadVisad {
                        StegRad(bock: !volymen.lag, titel: volymen.lag ? "Volymen är låg" : "Volymen är bra",
                                text: volymen.lag ? "Då hör du inte varningarna. Dra reglaget uppåt, rösten spelas när du släpper."
                                                  : "Nu hör du varningarna.", divider: false)
                        VolymReglage().padding(.leading, 36).padding(.bottom, 14)
                        DashedDivider()
                    } else {
                        StegRad(bock: true, titel: "Volymen är bra", text: "Nu hör du varningarna.")
                    }
                    if notiserPa {
                        StegRad(bock: true, titel: "Pushnotiser under resans gång", text: "För alla aktiva varningar.", divider: false)
                    } else {
                        StegRad(bock: false, titel: "Notiserna är av",
                                text: Platsdelning.tillaten ? "Inga pushnotiser alls, varken under resans gång eller om varningar inom kommunen."
                                                            : "Inga pushnotiser under resans gång. Rösten varnar ändå.",
                                lank: "Slå på notiser", lankAction: { slaPaNotiser() }, divider: false)
                    }
                }
            }
        } else {
            Sida(knapp: "Slå på platsen", action: {
                if guardM.authStatus == .notDetermined { ga(till: .platsen) } else { oppnaInstallningar() }
            }, lank: "Gör det senare", lankAction: { dismiss() }) {
                Rubrik(titel: "Nästan redo", text: "En sak saknas. Utan platsen vet Halkvakt inte vad som ligger framför dig och kan inte varna.")
                Etikett(text: "Det här saknas")
                RowPanel {
                    StegRad(bock: false, titel: "Platsen", text: "Slå på den så kan vakten varna dig på vägen.", marke: "Av",
                            markeFarg: Brand.yellow, divider: false)
                }
                Etikett(text: "Det här får du när platsen är på")
                RowPanel {
                    VStack(alignment: .leading, spacing: 0) {
                        StegRad(bock: false, titel: "Varnar för allt på vägen", text: "Halka, olyckor, fartkameror, vilt och frysrisk.", divider: false)
                        FemIkoner(storlek: 26).padding(.leading, 36).padding(.bottom, 14)
                    }
                    // Raden om kommunen står bara där frågan om kommunen ställs.
                    if Platsdelning.tillaten {
                        DashedDivider()
                        StegRad(bock: false, titel: "Varningar inom kommunen", text: "Notiser om större varningar inom kommunen, inte bara när du kör.", divider: false)
                    }
                }
            }
        }
    }
}

// MARK: - Byggstenarna

/// Knapparna i iOS rutor om platsen, som introduktionen visar dem. På ett ställe, eftersom iOS har bytt ord: iOS 26 säger
/// Tillåt medan appen används och Behåll Bara medan den används (Maestros bilder 4/12 och Axels telefon, DECISIONS #1039).
/// Tavlan hade de äldre orden, Tillåt när appen används och Behåll Endast när appen används.
private enum IosKnappar {
    static let enGang = "Tillåt en gång"
    static let narAppenAnvands = "Tillåt medan appen används"
    static let inte = "Tillåt inte"
    static let behall = "Behåll Bara medan den används"
    static let alltid = "Ändra till Tillåt alltid"
}

/// Ett steg: innehållet rullar, knappen står fast nederst med en valfri länk eller fotrad under.
private struct Sida<Content: View>: View {
    let knapp: String
    let action: () -> Void
    var lank: String? = nil
    var lankAction: () -> Void = {}
    var fot: String? = nil
    /// Falskt medan steget väntar på ett val: knappen är nedtonad och går inte att trycka.
    var aktiv = true
    @ViewBuilder var content: Content

    var body: some View {
        // Knappen och länken står sist i det som rullar, som på Malins tavla, och längst ner när innehållet är kort.
        GeometryReader { geo in
            ScrollView {
                VStack(spacing: 0) {
                    // Innehållet tar den höjd det behöver. Utan det ger texterna vika för mellanrummet nedan och klipps med
                    // tre punkter i stället för att radbrytas (Maestros bilder 4/12, DECISIONS #1039).
                    VStack(alignment: .leading, spacing: 0) { content }
                        .fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.horizontal, 28).padding(.top, 28).padding(.bottom, 24)
                    Spacer(minLength: 0)
                    YellowPill(title: knapp, action: action).disabled(!aktiv).opacity(aktiv ? 1 : 0.4)
                    Group {
                        if let lank {
                            MonoLink(title: lank, action: lankAction)
                        } else if let fot {
                            MonoLabel(text: fot, color: Brand.faint)
                        }
                    }
                    .frame(height: 44)
                    .padding(.bottom, 8)
                }
                .frame(minHeight: geo.size.height)
            }
            .scrollIndicators(.hidden)
            .scrollBounceBehavior(.basedOnSize)
        }
    }
}

private struct Rubrik: View {
    let titel: String
    let text: String?
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(titel).font(Typo.sans(32, .semibold)).tracking(-0.8).foregroundStyle(Brand.text)
                .accessibilityAddTraits(.isHeader)
            if let text { Text(text).font(Typo.sans(15)).lineSpacing(4).foregroundStyle(Brand.text2) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Mono-etiketten över en panel.
private struct Etikett: View {
    let text: String
    var body: some View {
        MonoLabel(text: text).frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 24).padding(.bottom, 10).padding(.horizontal, 4)
    }
}

/// En rad löptext under en panel.
private struct Fot: View {
    let text: String
    var body: some View {
        Text(text).font(Typo.sans(14)).lineSpacing(3).foregroundStyle(Brand.text2)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 14).padding(.horizontal, 4)
    }
}

/// Grön bock eller tom ring, 22 pt.
private struct Marke: View {
    let bock: Bool
    var body: some View {
        if bock {
            Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(Brand.bg)
                .frame(width: 22, height: 22).background(Brand.green, in: Circle())
                .accessibilityLabel("På")
        } else {
            Circle().strokeBorder(Brand.dim, lineWidth: 2).frame(width: 22, height: 22)
                .accessibilityLabel("Av")
        }
    }
}

/// Rad med en siffra, en bock eller en ring först, sedan rubrik, en valfri rad text och ett valfritt märke till höger.
private struct StegRad: View {
    var nummer: Int? = nil
    var bock: Bool? = nil
    let titel: String
    var text: String? = nil
    var marke: String? = nil
    var markeFarg: Color = Brand.dim
    /// En länk under raden, för det som är av och går att slå på.
    var lank: String? = nil
    var lankAction: () -> Void = {}
    var divider = true

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: 14) {
                if let nummer {
                    Text("\(nummer)").font(Typo.mono(11, .semibold)).foregroundStyle(Brand.text)
                        .frame(width: 22, height: 22).overlay(Circle().strokeBorder(Brand.dim, lineWidth: 1))
                } else if let bock {
                    Marke(bock: bock)
                }
                VStack(alignment: .leading, spacing: 3) {
                    Text(titel).font(Typo.sans(16, .medium)).foregroundStyle(Brand.text)
                    if let text { Text(text).font(Typo.sans(14)).lineSpacing(2).foregroundStyle(Brand.text2) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if let marke { MonoLabel(text: marke, color: markeFarg, size: 11) }
            }
            .padding(.vertical, 15)
            .accessibilityElement(children: .combine)
            if let lank {
                Button(action: lankAction) {
                    Text(lank + " →").font(Typo.sans(14, .semibold)).foregroundStyle(Brand.yellow)
                        .frame(minHeight: 44, alignment: .top)
                }
                .padding(.leading, 36).padding(.top, -6)
            }
            if divider { DashedDivider() }
        }
    }
}

/// Rad med grön bock, rubrik och värdet i grönt till höger — "Platsen · ALLTID".
private struct ValRad: View {
    let titel: String
    let varde: String
    var divider = true

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 14) {
                Marke(bock: true)
                Text(titel).font(Typo.sans(16, .medium)).foregroundStyle(Brand.text)
                    .frame(maxWidth: .infinity, alignment: .leading)
                MonoLabel(text: varde, color: Brand.green, size: 11)
            }
            .frame(minHeight: 52)
            .accessibilityElement(children: .combine)
            if divider { DashedDivider() }
        }
    }
}

/// Knapparna i iOS nästa ruta, uppställda som i rutan, med den som ska väljas förbockad och märkt.
private struct IosVal: View {
    let rader: [String]
    let vald: Int

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(rader.enumerated()), id: \.offset) { i, rad in
                HStack(spacing: 14) {
                    Marke(bock: i == vald).accessibilityHidden(true)
                    Text(rad).font(Typo.sans(16, i == vald ? .semibold : .regular))
                        .foregroundStyle(i == vald ? Brand.text : Brand.dim)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    if i == vald { MonoLabel(text: "Välj den", color: Brand.green) }
                }
                .frame(minHeight: 56)
                .accessibilityElement(children: .combine)
                if i < rader.count - 1 { DashedDivider() }
            }
        }
        .padding(.horizontal, 20)
        .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.line, lineWidth: 1))
    }
}

/// Bannern som den ser ut över kartappen: märket, faran, motorns riktiga replik, nedräkning. Svävar ±6 pt.
private struct ExempelBanner: View {
    @State private var up = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        TimelineView(.periodic(from: .now, by: 0.1)) { ctx in
            let t = ctx.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 10)
            let kvar = max(0, 8 - t)
            VStack(spacing: 0) {
                HStack(spacing: 11) {
                    Image("ikon-mark").renderingMode(.template).resizable().scaledToFit().frame(width: 18, height: 16)
                        .foregroundStyle(Brand.yellow)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("FARTKAMERA · 500 M").font(Typo.mono(9)).tracking(1.1).foregroundStyle(Brand.dim)
                        Text("Fartkamera om 500 meter. Gränsen är 80.").font(Typo.sans(14, .medium)).foregroundStyle(Brand.text)
                            .lineLimit(2).minimumScaleFactor(0.8).fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                    Text("\(Int(kvar.rounded(.up))) S").font(Typo.mono(10)).foregroundStyle(Brand.dim)
                }
                .padding(.horizontal, 13).padding(.vertical, 11)
                GeometryReader { g in
                    ZStack(alignment: .leading) {
                        Rectangle().fill(Brand.trackOff)
                        Rectangle().fill(Brand.text).frame(width: g.size.width * kvar / 8)
                    }
                }
                .frame(height: 2)
            }
            .frame(width: 270)
            .background(Brand.raisedSolid, in: RoundedRectangle(cornerRadius: 14))
            .clipShape(RoundedRectangle(cornerRadius: 14))
            .shadow(color: Brand.panel, radius: 0, y: 5)
            .shadow(color: .black.opacity(0.55), radius: 15, y: 22)
        }
        .offset(y: up ? -6 : 0)
        .onAppear {
            guard !reduceMotion else { return }
            withAnimation(.easeInOut(duration: 2).repeatForever(autoreverses: true)) { up = true }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Exempel på bannern: Fartkamera om 500 meter. Gränsen är 80.")
    }
}
