// Rutan För bästa upplevelse på startsidan och bladen bakom dess ⓘ (DECISIONS #1032, Malins tavla Variant 2). Rutan visar det
// som saknas: platsen Alltid, notiserna och, där frågan om kommunen ställs (Platsdelning.tillaten), kommunen. Saknas inget
// visas ingen ruta. Saknas bara kommunen leder länken och ⓘ till bladet Varningar inom din kommun (ForeResanBlad); annars leder
// länken till fliken Inställningar, där varje sak har sin rad.
import SwiftUI

/// Det som saknas för självstart, notiser och varningar inom kommunen.
struct Saknas: Equatable {
    var alltid = false
    var notiser = false
    var kommun = false

    var inget: Bool { !alltid && !notiser && !kommun }
    var baraKommun: Bool { kommun && !alltid && !notiser }

    /// Bladet bakom ⓘ, som på Malins tavla. Saknas platsen Alltid handlar bladet alltid om självstarten.
    /// nil när bara kommunen saknas: då öppnas bladet Varningar inom din kommun.
    var info: Infoblad.Slag? {
        if alltid {
            if notiser { return kommun ? .sjalvstartNotiserOchKommun : .sjalvstartOchNotiser }
            return kommun ? .sjalvstartOchKommun : .sjalvstart
        }
        return notiser ? .notiser : nil
    }
}

struct BastaUpplevelse: View {
    let saknas: Saknas
    /// ⓘ och länken när bara kommunen saknas.
    let kommunblad: () -> Void
    let info: (Infoblad.Slag) -> Void
    let installningar: () -> Void

    private var rader: [(fet: String, text: String)] {
        var r: [(fet: String, text: String)] = []
        if saknas.alltid { r.append(("Plats: Alltid.", "Vakten startar själv.")) }
        if saknas.notiser { r.append(("Notiser på.", "Varningar på skärmen.")) }
        if saknas.kommun { r.append(("Dela din kommun.", "Varningar inom kommunen.")) }
        return r
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                MonoLabel(text: "För bästa upplevelse", color: Brand.yellow)
                Spacer()
                Button {
                    if let slag = saknas.info { info(slag) } else { kommunblad() }
                } label: {
                    Image(systemName: "info.circle").font(.system(size: 17)).foregroundStyle(Brand.yellow)
                        .frame(width: 44, height: 44, alignment: .trailing)
                }
                .accessibilityLabel("Läs mer")
            }
            ForEach(rader.indices, id: \.self) { n in
                Stycke(fet: rader[n].fet, text: rader[n].text)
            }
            Button {
                if saknas.baraKommun { kommunblad() } else { installningar() }
            } label: {
                Text((saknas.baraKommun ? Foreresanord.godkann : "Gå till Inställningar") + " →")
                    .font(Typo.sans(15, .semibold)).foregroundStyle(Brand.yellow)
                    .frame(minHeight: 44, alignment: .leading)
            }
        }
        .padding(.leading, 20).padding(.trailing, 12).padding(.bottom, 6)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.yellow.opacity(0.6), lineWidth: 1))
    }
}
