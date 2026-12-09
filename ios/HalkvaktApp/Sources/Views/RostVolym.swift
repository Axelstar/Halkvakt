// Röstens volym (Axel 9/12): reglaget under Inställningar → Rösten. Apple låter ingen app ändra volymen själv, men appen får
// visa systemets eget volymreglage (MPVolumeView). Det ställer volymen för den ljudväg som gäller nu: högtalaren, Bluetooth
// eller CarPlay, så i bilen ställs bilens volym. Raden under säger när volymen är för låg (Volymen.lagGrans, DECISIONS #1071).
import AVFoundation
import MediaPlayer
import SwiftUI

struct RostVolym: View {
    @State private var volymen = Volymen.shared

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Rösten").font(Typo.sans(16, .medium)).foregroundStyle(Brand.text)
            HStack(spacing: 12) {
                Image(systemName: "speaker.fill").foregroundStyle(Brand.dim)
                SystemVolym().frame(height: 34)
                Image(systemName: "speaker.wave.3.fill").foregroundStyle(Brand.dim)
            }
            Text(volymen.lag ? "Låg volym. Du hör kanske inte varningarna."
                             : "Samma volym som musik och media i telefonen. I bilen gäller bilens volym.")
                .font(Typo.sans(13)).lineSpacing(4)
                .foregroundStyle(volymen.lag ? Brand.yellow : Brand.dim)
            HStack {
                // Grå, inte gul: en gul knapp per skärm (varumärkesguiden). En riktig replik ur motorn (DECISIONS #444).
                Button {
                    SpeechService.shared.speak("Fartkamera om 500 meter. Gränsen är 80.")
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

/// Systemets volymreglage. Reglaget syns inte i simulatorn, bara på en telefon.
private struct SystemVolym: UIViewRepresentable {
    func makeUIView(context: Context) -> MPVolumeView {
        let v = MPVolumeView(frame: .zero)
        v.showsRouteButton = false
        v.tintColor = UIColor(Brand.yellow)
        if let slider = v.subviews.compactMap({ $0 as? UISlider }).first {
            slider.minimumTrackTintColor = UIColor(Brand.yellow)
            // Läs om när föraren släppt reglaget, så att raden om låg volym följer med.
            slider.addTarget(context.coordinator, action: #selector(Coordinator.slappt), for: [.touchUpInside, .touchUpOutside])
        }
        return v
    }

    func updateUIView(_ uiView: MPVolumeView, context: Context) {}

    func makeCoordinator() -> Coordinator { Coordinator() }

    final class Coordinator: NSObject {
        @MainActor @objc func slappt() {
            Task { @MainActor in
                try? await Task.sleep(for: .milliseconds(300))
                Volymen.shared.las()
            }
        }
    }
}
