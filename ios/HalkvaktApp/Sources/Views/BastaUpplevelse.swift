// Rutan För bästa upplevelse på startsidan och bladen bakom dess ⓘ (DECISIONS #1032, Malins tavla Variant 2). Rutan visar det
// som saknas: platsen Alltid, notiserna och, där frågan om kommunen ställs (Platsdelning.tillaten), kommunen. Saknas inget
// visas ingen ruta. Saknas bara kommunen leder länken och ⓘ till bladet Varningar inom din kommun (ForeResanBlad). Saknas platsen
// Alltid eller notiser som föraren har nekat, sådant som bara går att slå på i iPhonens Inställningar, öppnar länken iPhonens
// Inställningar för Halkvakt direkt och heter Öppna inställningar (Axel 4/12 19.04, DECISIONS #1049; avviker från Malins tavla, där
// länken leder till appens flik). Annars leder den till fliken Inställningar, där varje sak har sin rad.
import SwiftUI

/// Det som saknas för självstart, notiser och varningar inom kommunen.
struct Saknas: Equatable {
    var alltid = false
    var notiser = false
    var kommun = false
    /// Notiserna är nekade (iOS har frågat): de slås bara på i iPhonens Inställningar. Har iOS aldrig frågat frågar appens reglage.
    var notiserNekade = false

    var inget: Bool { !alltid && !notiser && !kommun }
    var baraKommun: Bool { kommun && !alltid && !notiser }
    /// Det som saknas slås på i iPhonens Inställningar för Halkvakt, inte i appen.
    var tillIPhone: Bool { alltid || (notiser && notiserNekade) }
    /// Länkens ord: ärligt om vart den leder.
    var knapp: String { baraKommun ? Foreresanord.godkann : tillIPhone ? "Öppna inställningar" : "Gå till Inställningar" }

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
    /// Hopfälld till en rad (Malins logik 4/12, DECISIONS #1046): öppen första gången efter introduktionen, och föraren fäller
    /// ihop den med ^. Valet sparas i telefonen och gäller nästa gång appen öppnas; ett tryck på raden öppnar den igen.
    @AppStorage("k.bastaHopfalld") private var hopfalld = false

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
                Button { withAnimation(.easeOut(duration: 0.2)) { hopfalld.toggle() } } label: {
                    Image(systemName: hopfalld ? "chevron.down" : "chevron.up").font(.system(size: 13, weight: .bold))
                        .foregroundStyle(Brand.yellow)
                        .frame(width: 30, height: 30).background(Brand.yellow.opacity(0.15), in: Circle())
                        .frame(width: 44, height: 44)
                }
                .accessibilityLabel(hopfalld ? "Visa rutan" : "Fäll ihop rutan")
            }
            .contentShape(Rectangle())
            .onTapGesture { if hopfalld { withAnimation(.easeOut(duration: 0.2)) { hopfalld = false } } }
            if !hopfalld {
                ForEach(rader.indices, id: \.self) { n in
                    Stycke(fet: rader[n].fet, text: rader[n].text)
                }
                Button {
                    if saknas.baraKommun { kommunblad() } else { installningar() }
                } label: {
                    Text(saknas.knapp + " →")
                        .font(Typo.sans(15, .semibold)).foregroundStyle(Brand.yellow)
                        .frame(minHeight: 44, alignment: .leading)
                }
            }
        }
        .padding(.leading, 20).padding(.trailing, 12).padding(.bottom, 6)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
        .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.yellow.opacity(0.6), lineWidth: 1))
    }
}
