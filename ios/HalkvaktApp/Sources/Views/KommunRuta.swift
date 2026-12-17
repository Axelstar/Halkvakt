// RUTAN (notisflödet, DECISIONS #1116): bladet som öppnas när föraren trycker på en kommunnotis. Det visar notisens rubrik och
// text och två rader från servern: varför notisen kom och vad som händer sen, så att föraren kan skilja tystnad från inget nytt.
import SwiftUI

struct KommunRuta: View {
    let ruta: Servernotis.Ruta
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                MonoLabel(text: "Halkvakt i kommunen", size: 11)
                Text(ruta.rubrik)
                    .font(Typo.sans(28, .semibold)).tracking(-0.6).foregroundStyle(Brand.text).padding(.top, 12)
                Text(ruta.text)
                    .font(Typo.sans(16)).lineSpacing(4).foregroundStyle(Brand.text2).padding(.top, 12)
                if let varfor = ruta.varfor {
                    stycke("Varför du fick den", varfor)
                }
                if let sen = ruta.sen {
                    stycke("Vad händer sen", sen)
                }
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Brand.yellow).accessibilityHidden(true)
                    Text(Foreresanord.rutaIgang).lineSpacing(3).foregroundStyle(Brand.text)
                }
                .font(Typo.sans(15))
                .padding(14).frame(maxWidth: .infinity, alignment: .leading)
                .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Brand.yellow) }
                .padding(.top, 24)
                HStack {
                    Spacer()
                    YellowPill(title: "Okej") { dismiss() }
                    Spacer()
                }
                .padding(.top, 28)
            }
            .padding(.horizontal, 24).padding(.top, 32).padding(.bottom, 16)
            .frame(maxWidth: .infinity, alignment: .topLeading)
        }
        .background(Brand.bg)
        .presentationDetents([.large])   // hela höjden: på halva klipptes Okej (Axel 12/12)
    }

    private func stycke(_ rubrik: String, _ text: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            MonoLabel(text: rubrik, size: 11)
            Text(text).font(Typo.sans(15)).lineSpacing(3).foregroundStyle(Brand.text2)
        }
        .padding(.top, 24)
    }
}
