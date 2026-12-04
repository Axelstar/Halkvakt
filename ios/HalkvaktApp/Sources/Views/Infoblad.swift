// Bladen bakom ⓘ i rutan För bästa upplevelse (DECISIONS #1032, Malins tavla Variant 2): vad självstarten och notiserna ger.
// Bladet om kommunen är ForeResanBlad. Därför behövs platsen visas när platsen är nekad.
import SwiftUI

/// Bladet bakom ⓘ när platsen Alltid eller notiserna saknas. Knappen leder till iPhonens Inställningar för Halkvakt när det som
/// saknas bara går att slå på där (DECISIONS #1049), annars till fliken Inställningar; `knapp` säger vilket.
struct Infoblad: View {
    enum Slag: String, Identifiable {
        case notiser, sjalvstart, sjalvstartOchNotiser, sjalvstartNotiserOchKommun, sjalvstartOchKommun, platsen
        var id: String { rawValue }
    }

    let slag: Slag
    let knapp: String
    let installningar: () -> Void
    @Environment(\.dismiss) private var dismiss

    private var rubrik: String {
        switch slag {
        case .notiser: Platsdelning.tillaten ? "Två sorters notiser" : "Notiser under körningen"
        case .sjalvstart: "Vakten startar själv"
        case .sjalvstartOchNotiser, .sjalvstartNotiserOchKommun: "Självstart och notiser"
        case .sjalvstartOchKommun: "Självstart och kommundata"
        case .platsen: "Därför behövs platsen"
        }
    }

    private typealias S = (fet: String?, text: String)
    private static let underKorningen = "Varningar på vägen framför dig kommer som notis, utöver rösten i bilen. De gäller det som är nära dig, inte hela kommunen."
    private static let sjalvstart: [S] = [
        (nil, "När platsen är på Alltid känner Halkvakt av när du börjar köra och startar vakten av sig själv. Du behöver inte komma ihåg att öppna appen."),
        (nil, "Så går det till: när telefonen börjar flytta på sig väcker iPhone Halkvakt. Halkvakt kollar farten, och går det i bilfart, över 30 km/h, startar vakten och varnar som vanligt."),
        (nil, "Vi byggde självstarten för att det är lätt att glömma att starta vakten innan man kör. Nu kan du fokusera på körningen och har en sak mindre att komma ihåg."),
    ]
    private static let sjalvstartKort: S = ("Självstart.", "Med platsen på Alltid känner Halkvakt av när du börjar köra och startar vakten själv. iPhone väcker appen när telefonen flyttar på sig, och går det i bilfart, över 30 km/h, startar vakten.")
    private static let notiserKort: S = ("Notiser under körningen.", underKorningen)
    private static let kommunKort: S = ("Notiser inom kommunen.", "Större varningar i din kommun, även när du inte kör. Till exempel gul varning för blixthalka i Göteborg. Appen vet inte var du är när du inte kör, så därför behöver du också slå på delning av kommundata.")
    private static let byggde: S = (nil, "Vi byggde det här för att det är lätt att glömma att starta vakten innan man kör. Nu kan du fokusera på körningen och har mindre att komma ihåg.")
    private static let kommundata: S = ("Kommundata.", "Godkänn att vi använder din kommun, så får du notiser om större varningar inom kommunen, även när du inte kör. Till exempel gul varning för blixthalka i Göteborg. Appen vet inte var du är när du inte kör, så kommunen behövs för att rätt varning ska nå dig.")

    private var stycken: [S] {
        switch slag {
        case .notiser:
            // Styckena om kommunen står bara där frågan om kommunen ställs.
            guard Platsdelning.tillaten else { return [(nil, Self.underKorningen)] }
            return [
                ("1. Under resans gång.", "Varningar på vägen framför dig när vakten är på, alltså nära dig och inte i hela kommunen. Som notis utöver rösten. Kräver bara att notiserna är på."),
                ("2. Inom din kommun.", "En notis om större varningar i kommunen, även när du inte kör. Till exempel gul varning för blixthalka i Göteborg."),
                (nil, "När du inte kör vet appen inte var du är. För att skicka rätt varning sparar vi din kommun, kopplat till ett slumpat nummer. Aldrig din exakta position."),
            ]
        case .sjalvstart: return Self.sjalvstart
        case .sjalvstartOchNotiser: return [Self.sjalvstartKort, Self.notiserKort, Self.byggde]
        case .sjalvstartNotiserOchKommun: return [Self.sjalvstartKort, Self.notiserKort, Self.kommunKort, Self.byggde]
        case .sjalvstartOchKommun: return Self.sjalvstart + [Self.kommundata]
        case .platsen:
            return [
                (nil, "Halkvakt jämför var du är med varningarna på vägen framför dig. Utan platsen vet appen inte vad som ligger framför dig och kan inte varna."),
                (nil, "Välj Alltid, så startar vakten dessutom själv när du kör. Din exakta position skickas aldrig till Halkvakt."),
            ]
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(rubrik).font(Typo.sans(30, .semibold)).tracking(-0.6).foregroundStyle(Brand.text)
                    .accessibilityAddTraits(.isHeader)
                ForEach(stycken.indices, id: \.self) { n in
                    Stycke(fet: stycken[n].fet, text: stycken[n].text).padding(.top, 16)
                }
                VStack(spacing: 12) {
                    YellowPill(title: knapp) { dismiss(); installningar() }
                    MonoLink(title: Foreresanord.stang) { dismiss() }
                }
                .frame(maxWidth: .infinity).padding(.top, 20)
            }
            .padding(.horizontal, 28).padding(.top, 36).padding(.bottom, 32)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollIndicators(.hidden)
        .background(Brand.bg.ignoresSafeArea())
        .presentationDragIndicator(.visible)
    }
}
