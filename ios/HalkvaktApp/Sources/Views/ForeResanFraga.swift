// Frågan om varningen före resan (DECISIONS #979; Malins nyare tavla och Axels ord om vad som sparas, DECISIONS #1049 punkt 7):
// rubriken, ett exempel på notisen, rutan om vad som sparas, notiskoden och vem som ansvarar i liten text, och länken.
// Bara innehållet. Knapparna står hos den som visar det. Orden bor i Foreresanord.
import SwiftUI

struct ForeResanFraga: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(Foreresanord.rubrik).font(Typo.sans(30, .semibold)).tracking(-0.6).foregroundStyle(Brand.text)
                .accessibilityAddTraits(.isHeader)
            MonoLabel(text: Foreresanord.exempelRubrik, size: 11).padding(.top, 20).padding(.bottom, 8)
            NotisExempel(tid: "06.40", text: Foreresanord.exempel)
            Text(Foreresanord.sparas).font(Typo.sans(14)).lineSpacing(3).foregroundStyle(Brand.text)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(16)
                .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
                .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.line, lineWidth: 1))
                .padding(.top, 14)
            Text(Foreresanord.tillagg).font(Typo.sans(12)).lineSpacing(3).foregroundStyle(Brand.dim).padding(.top, 14)
            Link(destination: Foreresanord.policy) {
                Text(Foreresanord.policyLank).font(Typo.sans(12)).underline().foregroundStyle(Brand.text2)
                    .frame(minHeight: 44, alignment: .leading)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// Notisen som den ser ut på låsskärmen: märket, appens namn, ett klockslag och texten.
struct NotisExempel: View {
    let tid: String
    let text: String
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image("ikon-mark").renderingMode(.template).resizable().scaledToFit().frame(width: 18, height: 16)
                .foregroundStyle(Brand.yellow)
                .frame(width: 36, height: 36).background(Brand.bg, in: RoundedRectangle(cornerRadius: 9))
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    Text("Halkvakt").font(Typo.sans(14, .semibold)).foregroundStyle(Brand.text)
                    Spacer()
                    Text(tid).font(Typo.sans(14)).foregroundStyle(Brand.dim)
                }
                Text(text).font(Typo.sans(14)).lineSpacing(2).foregroundStyle(Brand.text2)
            }
        }
        .padding(14)
        .background(Brand.raisedSolid, in: RoundedRectangle(cornerRadius: 18))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(Foreresanord.exempelRubrik): \(text)")
    }
}
