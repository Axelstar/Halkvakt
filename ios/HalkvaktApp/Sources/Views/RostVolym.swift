// Röstens volym (Axel 9–10/12, DECISIONS #1092, #1095, #1097). Apple låter ingen app ändra volymen själv, men appen får visa
// systemets eget volymreglage (MPVolumeView). Det ställer volymen för den ljudväg som gäller nu: högtalaren, Bluetooth eller
// CarPlay, så i bilen ställs bilens volym. Samma reglage står i panelen Rösten under Inställningar, på startsidan när volymen är
// låg och på introduktionens sista sida. När föraren släpper reglaget spelas en provreplik, så att nivån hörs.
import AVFoundation
import MediaPlayer
import SwiftUI

/// Provrepliken: en riktig replik ur motorn (DECISIONS #444), aldrig en påhittad.
let provreplik = "Fartkamera om 500 meter. Gränsen är 80."

/// Panelen Rösten under Inställningar (förslag C, DECISIONS #1095).
struct RostVolym: View {
    @State private var volymen = Volymen.shared

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Rösten").font(Typo.sans(16, .medium)).foregroundStyle(Brand.text)
            VolymReglage()
            Text(volymen.lag ? "Låg volym. Du hör kanske inte varningarna."
                             : "Samma volym som musik och media i telefonen. I bilen gäller bilens volym.")
                .font(Typo.sans(13)).lineSpacing(4)
                .foregroundStyle(volymen.lag ? Brand.yellow : Brand.dim)
            HStack {
                // Grå, inte gul: en gul knapp per skärm (varumärkesguiden).
                Button {
                    SpeechService.shared.speak(provreplik)
                    volymen.lasEfterRosten()
                } label: {
                    Label("Testa rösten", systemImage: "play.fill")
                        .font(Typo.sans(16, .medium)).foregroundStyle(Brand.text)
                        .padding(.horizontal, 18).frame(height: 44)
                        .background(Brand.raisedSolid, in: Capsule())
                }
                .buttonStyle(.plain)
                Spacer()
                NavigationLink(value: InstallningarView.Sida.rosten) {
                    Text("FLER VAL →").font(Typo.mono(11)).tracking(1.3).foregroundStyle(Brand.dim)
                        .frame(minHeight: 44)
                }
                .buttonStyle(.plain)
            }
            .padding(.top, 6)
        }
        .padding(.horizontal, 20).padding(.vertical, 16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
        .onAppear { volymen.las() }
    }
}

/// Startsidan när volymen är låg (DECISIONS #1097). Står kvar medan föraren drar (Axel 10/12, DECISIONS #1100); när reglaget
/// släppts över gränsen blir den Volymen är bra med bock och går bort efter ett par sekunder.
struct LagVolymPanel: View {
    var klar: () -> Void
    @State private var volymen = Volymen.shared

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                if volymen.lag {
                    Circle().fill(Brand.yellow).frame(width: 7, height: 7).accessibilityHidden(true)
                } else {
                    Image(systemName: "checkmark.circle.fill").foregroundStyle(Brand.green).accessibilityHidden(true)
                }
                Text(volymen.lag ? "Volymen är låg" : "Volymen är bra")
                    .font(Typo.sans(16, .semibold)).foregroundStyle(volymen.lag ? Brand.yellow : Brand.text)
            }
            Text(volymen.lag ? "Du hör inte varningarna. Dra uppåt, rösten spelas när du släpper." : "Nu hör du varningarna.")
                .font(Typo.sans(14)).lineSpacing(3).foregroundStyle(Brand.text2)
            VolymReglage()
        }
        .onChange(of: volymen.slappt) {
            guard !volymen.lag else { return }
            Task {
                try? await Task.sleep(for: .seconds(2.5))
                if !volymen.lag { withAnimation { klar() } }
            }
        }
        .padding(.horizontal, 18).padding(.vertical, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.raisedSolid, in: RoundedRectangle(cornerRadius: 18))
    }
}

/// Högtalare, systemets reglage, högtalare. Volymen läses av medan föraren drar (fel 10/12: raden blev aldrig gul i 0.4.4 (99),
/// eftersom reglaget inte gick att hitta när vyn byggdes), och provrepliken spelas när reglaget släpps.
struct VolymReglage: View {
    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "speaker.fill").foregroundStyle(Brand.dim).accessibilityHidden(true)
            SystemVolym().frame(height: 34)
            Image(systemName: "speaker.wave.3.fill").foregroundStyle(Brand.dim).accessibilityHidden(true)
        }
        // DECISIONS #1100: medan reglaget syns står röstens session aktiv, så att det ställer röstens egen volym.
        .onAppear { Volymen.shared.reglageVisas() }
        .onDisappear { Volymen.shared.reglageDolt() }
    }
}

/// Systemets volymreglage. Reglaget syns inte i simulatorn, bara på en telefon.
private struct SystemVolym: UIViewRepresentable {
    func makeUIView(context: Context) -> MPVolumeView {
        let v = MPVolumeView(frame: .zero)
        v.showsRouteButton = false
        v.tintColor = UIColor(Brand.yellow)
        return v
    }

    /// MPVolumeView bygger sitt reglage först när vyn har lagts ut, så det söks här och inte i makeUIView.
    func updateUIView(_ uiView: MPVolumeView, context: Context) {
        DispatchQueue.main.async { context.coordinator.koppla(uiView) }
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    @MainActor
    final class Coordinator: NSObject {
        private weak var kopplad: UISlider?

        func koppla(_ v: MPVolumeView) {
            guard kopplad == nil, let slider = v.subviews.compactMap({ $0 as? UISlider }).first else {
                if kopplad == nil { DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { [weak self, weak v] in
                    if let v { self?.koppla(v) } } }
                return
            }
            slider.minimumTrackTintColor = UIColor(Brand.yellow)
            slider.addTarget(self, action: #selector(andrad(_:)), for: .valueChanged)
            slider.addTarget(self, action: #selector(slappt), for: [.touchUpInside, .touchUpOutside])
            kopplad = slider
            Volymen.shared.satt(slider.value)
        }

        @objc func andrad(_ s: UISlider) { Volymen.shared.satt(s.value) }

        @objc func slappt() {
            Volymen.shared.reglagetSlappt()
            SpeechService.shared.speak(provreplik)
            Volymen.shared.lasEfterRosten()
        }
    }
}
