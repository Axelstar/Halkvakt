// Bladet Varningar inom din kommun (DECISIONS #1032; förut frågan om varningen före resan, DECISIONS #979 punkt 4): för den som
// redan har appen. Öppnas en gång av sig självt, och sedan från startsidans ruta, reglaget Varningar inom kommunen och Dela min
// kommun. Ett ja delar kommunen och slår på reglaget. Inte nu ändrar ingenting för den som redan har svarat. Orden bor i Foreresanord.
import SwiftUI
import UIKit
import UserNotifications

struct ForeResanBlad: View {
    @State private var plats = Platsdelning.shared
    @State private var notiser: UNAuthorizationStatus = .notDetermined
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(Foreresanord.bladRubrik).font(Typo.sans(30, .semibold)).tracking(-0.6).foregroundStyle(Brand.text)
                    .accessibilityAddTraits(.isHeader)
                ForEach(Foreresanord.bladStycken.indices, id: \.self) { n in
                    Stycke(fet: Foreresanord.bladStycken[n].fet, text: Foreresanord.bladStycken[n].text).padding(.top, 16)
                }
                if plats.svar == .ja {
                    knappar(Foreresanord.stang) { dismiss() }
                } else {
                    // Vem som ansvarar och vad uppgifterna används till står kvar där föraren säger ja (DECISIONS #1031 punkt 4).
                    Text(Foreresanord.fot).font(Typo.sans(12)).lineSpacing(3).foregroundStyle(Brand.dim).padding(.top, 16)
                    Link(destination: Foreresanord.policy) {
                        Text(Foreresanord.policyLank).font(Typo.sans(12)).underline().foregroundStyle(Brand.text2)
                            .frame(minHeight: 44, alignment: .leading)
                    }
                    Text(Foreresanord.bladSlarPa).font(Typo.sans(14, .medium)).foregroundStyle(Brand.text).padding(.top, 8)
                    knappar(notiserPa ? Foreresanord.godkann : Foreresanord.godkannOchNotiser, godkann,
                            under: notiser == .denied ? Foreresanord.nastaSteg : nil, lank: Foreresanord.nej) {
                        // Det första svaret på frågan sparas som förut, så att den som har en rad från ett äldre bygge får den raderad.
                        if plats.svar == nil { plats.svara(ja: false) }
                        dismiss()
                    }
                }
            }
            .padding(.horizontal, 28).padding(.top, 36).padding(.bottom, 32)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .scrollIndicators(.hidden)
        .background(Brand.bg.ignoresSafeArea())
        .presentationDragIndicator(.visible)
        .task { notiser = await HeadsUpService.shared.status() }
    }

    private var notiserPa: Bool { [.authorized, .provisional, .ephemeral].contains(notiser) }

    private func knappar(_ titel: String, _ action: @escaping () -> Void, under: String? = nil, lank: String? = nil,
                         lankAction: @escaping () -> Void = {}) -> some View {
        VStack(spacing: 12) {
            YellowPill(title: titel, action: action)
            if let under {
                Text(under).font(Typo.sans(13)).foregroundStyle(Brand.text2).multilineTextAlignment(.center)
            }
            if let lank { MonoLink(title: lank, action: lankAction) }
        }
        .frame(maxWidth: .infinity).padding(.top, 20)
    }

    /// Ja: kommunen delas och reglaget slås på. Har iOS aldrig frågat om notiser visas iOS egen ruta; är de avstängda öppnas
    /// iPhonens Inställningar, eftersom appen inte kan slå på dem själv.
    private func godkann() {
        plats.svara(ja: true)
        Task {
            if notiser == .denied {
                if let u = URL(string: UIApplication.openSettingsURLString) { openURL(u) }
            } else {
                await HeadsUpService.shared.requestAuthorizationIfNeeded()
                notiser = await HeadsUpService.shared.status()
                plats.uppdatera()
                plats.kvitto = notiserPa
            }
            dismiss()
        }
    }
}
