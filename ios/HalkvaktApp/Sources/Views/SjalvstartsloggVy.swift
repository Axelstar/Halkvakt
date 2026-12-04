// Självstartsloggen under Om Halkvakt, bara i testbyggen (utredningen 4/12): testaren läser vad som väckte appen och när vakten
// startade, och kopierar loggen till Bengt och Axel. Raderna kommer ur Sjalvstartslogg i motorpaketet; ingen position.
import SwiftUI
import UIKit

struct SjalvstartsloggVy: View {
    @State private var loggen = Sjalvstartsloggen.shared
    @State private var kopierad = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            MonoLabel(text: "Självstarten").padding(.bottom, 6)
            Text("Vad som väckte appen, om farten räckte och när vakten startade. Bara i testbyggen. Ingen position. Stannar i telefonen och skickas aldrig.")
                .font(Typo.sans(13)).lineSpacing(3).foregroundStyle(Brand.text2)
            if loggen.logg.rader.isEmpty {
                Text("Inget ännu.").font(Typo.sans(13)).foregroundStyle(Brand.faint).padding(.top, 10)
            } else {
                Text(loggen.logg.text())
                    .font(Typo.mono(10)).lineSpacing(2).foregroundStyle(Brand.text2)
                    .textSelection(.enabled)
                    .padding(.top, 10)
                MonoLink(title: kopierad ? "Kopierad" : "Kopiera loggen") {
                    UIPasteboard.general.string = loggen.logg.text()
                    kopierad = true
                }
                .padding(.top, 6)
            }
        }
        .padding(.horizontal, 4)
    }
}
