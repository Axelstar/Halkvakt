// Välkomstens tre bilder (DECISIONS #979, nya 2/12 i DECISIONS #1031): vad Halkvakt gör, Planera resa och självstarten, och vad
// som ska vara påslaget. De går vidare av sig själva efter 5,5 sekunder och stannar på den sista; ett tryck byter bild. Med
// VoiceOver byts bilden bara av ett tryck. Repliken är motorns riktiga (DECISIONS #444), och 30 sekunder är motorns förvarning
// (warnLeadS).
import SwiftUI
import HalkvaktEngine

struct Valkomstbilder: View {
    @Environment(\.accessibilityVoiceOverEnabled) private var voiceOver
    @State private var bild = Bild.halkan

    private enum Bild: Int, CaseIterable {
        case halkan, resan, mest

        var titel: String {
            switch self {
            case .halkan: return "Hör om halkan innan du är där"
            case .resan: return "Planera resan, eller bara kör"
            case .mest: return "Så får du ut mest av Halkvakt"
            }
        }
        /// Det bilden visar, för den som inte ser den.
        var syns: String {
            switch self {
            case .halkan: return "Exempel: \(HalkBild.replik) " + HalkBild.rader.map { "\($0.titel). \($0.text)" }.joined(separator: " ")
                + " \(HalkBild.stodRubrik). \(HalkBild.stodText)"
            case .resan: return ResBild.rader.map { "\($0.etikett): \($0.titel). \($0.text)" }.joined(separator: " ")
            case .mest: return MestBild.rader.map { "\($0.titel). \($0.text)" }.joined(separator: " ")
            }
        }
        var nasta: Bild { Bild(rawValue: (rawValue + 1) % Bild.allCases.count) ?? .halkan }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 6) {
                ForEach(Bild.allCases, id: \.self) { b in
                    Capsule().fill(b.rawValue <= bild.rawValue ? Brand.text : Brand.trackOff).frame(height: 3)
                }
            }
            .accessibilityHidden(true)
            Button(action: byt) {
                VStack(alignment: .leading, spacing: 16) {
                    Text(bild.titel).font(Typo.sans(32, .semibold)).tracking(-0.8).foregroundStyle(Brand.text)
                    switch bild {
                    case .halkan: HalkBild()
                    case .resan: ResBild()
                    case .mest: MestBild()
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .id(bild)
            .transition(.opacity)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("\(bild.titel). \(bild.syns)")
            .accessibilityHint("Bild \(bild.rawValue + 1) av \(Bild.allCases.count). Tryck för nästa.")
        }
        .task(id: bild) { await gaVidare() }
    }

    private func byt() { withAnimation(.easeOut(duration: 0.3)) { bild = bild.nasta } }

    private func gaVidare() async {
        guard !voiceOver, bild != .mest else { return }
        try? await Task.sleep(for: .seconds(5.5))
        guard !Task.isCancelled else { return }
        byt()
    }
}

/// Appens fem varningar med sina egna ikoner, i en rad.
struct FemIkoner: View {
    var storlek: CGFloat = 40
    static let slag: [HazardKind] = [.slippery_segment, .accident, .camera, .wildlife, .icing_point]
    var body: some View {
        HStack(spacing: storlek / 4) {
            ForEach(Self.slag.indices, id: \.self) { n in
                HazardIcon(kind: Self.slag[n], size: storlek * 0.6).foregroundStyle(Brand.onAmber)
                    .frame(width: storlek, height: storlek).background(Brand.yellow, in: Circle())
            }
        }
        .accessibilityHidden(true)
    }
}

/// Bild 1: kortet med repliken, och tre rader om hur varningen kommer.
private struct HalkBild: View {
    static let replik = "Risk för halka på väg 40 framför dig."
    static let stodRubrik = "Ett stöd, inte en garanti"
    static let stodText = "Varningarna bygger på Trafikverkets rapporter om väglag, olyckor och vilt, och på vägväderstationer som mäter hur kall vägbanan är. På mindre vägar och mellan stationerna kan Halkvakt vara tyst. Tyst betyder inte att vägen är fri från halka, så kör alltid efter väglaget."
    struct Rad { let titel: String; let text: String }
    static let rader = [
        Rad(titel: "Rösten och en notis", text: "I telefonen eller i bilens högtalare, så att du kan fokusera på körningen."),
        Rad(titel: "Du väljer vad vi varnar för", text: "Halka, olyckor, fartkameror, vilt och frysrisk."),
        Rad(titel: "Ungefär 30 sekunder innan", text: "När vakten är igång säger Halkvakt till ungefär 30 sekunder innan du är framme vid varningen."),
    ]

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 8) {
                HStack {
                    Text("HALKVAKT VARNAR")
                    Spacer()
                    Text("OM 30 S")
                }
                .font(Typo.mono(11, .semibold)).tracking(1.5)
                Text("”\(Self.replik)”").font(Typo.sans(16, .medium)).lineSpacing(2)
            }
            .foregroundStyle(Brand.onAmber)
            .padding(.horizontal, 16).padding(.vertical, 14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Brand.amber, in: RoundedRectangle(cornerRadius: 16))
            VStack(spacing: 0) {
                ForEach(Self.rader.indices, id: \.self) { n in
                    let rad = Self.rader[n]
                    HStack(alignment: .top, spacing: 14) {
                        Text("\(n + 1)").font(Typo.mono(11, .semibold)).foregroundStyle(Brand.text)
                            .frame(width: 24, height: 24).overlay(Circle().strokeBorder(Brand.dim, lineWidth: 1))
                        VStack(alignment: .leading, spacing: 4) {
                            Text(rad.titel).font(Typo.sans(17, .semibold)).foregroundStyle(Brand.text)
                            Text(rad.text).font(Typo.sans(14)).lineSpacing(3).foregroundStyle(Brand.text2)
                            if n == 1 { FemIkoner().padding(.top, 6) }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .padding(.vertical, 16)
                    if n < Self.rader.count - 1 { DashedDivider() }
                }
            }
            .padding(.horizontal, 18)
            .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
            // Ansvaret (kort #648, DECISIONS #899): var Halkvakt varnar och att tyst inte är fri väg. I den första bilden, som
            // på Malins tavla (DECISIONS #1032); #1031 hade den under alla tre.
            VStack(alignment: .leading, spacing: 8) {
                Text(Self.stodRubrik).font(Typo.sans(17, .semibold)).foregroundStyle(Brand.text)
                Text(Self.stodText).font(Typo.sans(14)).lineSpacing(3).foregroundStyle(Brand.text2)
            }
            .padding(.horizontal, 20).padding(.vertical, 18)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.line, lineWidth: 1))
        }
    }
}

/// Bild 2: före resan (Planera resa) och när du kör (självstarten).
private struct ResBild: View {
    struct Rad { let etikett: String; let titel: String; let text: String }
    static let rader = [
        Rad(etikett: "Före resan", titel: "Planera resan", text: "Se varningarna längs vägen innan du åker."),
        Rad(etikett: "När du kör", titel: "Vakten startar själv", text: "Slipp tänka på att starta appen. Vakten startar av sig själv om du har platsdelning Alltid."),
    ]
    private static let steg = ["Du kör från parkeringen", "Bilen når 30 km/h", "Vakten startar själv"]
    private static let vag: Path = {
        var p = Path()
        p.move(to: CGPoint(x: 14, y: 66))
        p.addCurve(to: CGPoint(x: 110, y: 40), control1: CGPoint(x: 60, y: 62), control2: CGPoint(x: 70, y: 46))
        p.addCurve(to: CGPoint(x: 256, y: 10), control1: CGPoint(x: 160, y: 32), control2: CGPoint(x: 205, y: 16))
        return p
    }()

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            rubrik(0)
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline) {
                    Text("Till Umeå").font(Typo.sans(20, .semibold)).foregroundStyle(Brand.text)
                    Spacer()
                    MonoLabel(text: "3 varningar", color: Brand.yellow)
                }
                GeometryReader { g in
                    let s = g.size.width / 270
                    ZStack(alignment: .topLeading) {
                        Self.vag.applying(CGAffineTransform(scaleX: s, y: s))
                            .stroke(Color(hex: 0x33424A), style: StrokeStyle(lineWidth: 5, lineCap: .round))
                        prick(.slippery_segment).position(x: 74 * s, y: 50 * s)
                        prick(.accident).position(x: 158 * s, y: 30 * s)
                        prick(.wildlife).position(x: 234 * s, y: 14 * s)
                    }
                }
                .aspectRatio(270.0 / 76.0, contentMode: .fit)
                .padding(8)
                .background(Color(hex: 0x0B1013), in: RoundedRectangle(cornerRadius: 12))
            }
            .padding(.horizontal, 16).padding(.vertical, 14)
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Brand.line, lineWidth: 1))
            rubrik(1)
            HStack(spacing: 6) {
                ForEach(Self.steg.indices, id: \.self) { n in
                    let sist = n == Self.steg.count - 1
                    Text(Self.steg[n]).font(Typo.sans(12, .semibold)).multilineTextAlignment(.center)
                        .foregroundStyle(sist ? Brand.onAmber : Brand.text)
                        .padding(.horizontal, 4).padding(.vertical, 8)
                        .frame(maxWidth: .infinity, minHeight: 46)
                        .background(sist ? Brand.yellow : Brand.raisedSolid, in: RoundedRectangle(cornerRadius: 10))
                    if !sist { Text("→").font(Typo.sans(14)).foregroundStyle(Brand.dim) }
                }
            }
            .padding(12)
            .overlay(RoundedRectangle(cornerRadius: 20).strokeBorder(Brand.line, lineWidth: 1))
        }
    }

    private func rubrik(_ n: Int) -> some View {
        let rad = Self.rader[n]
        return VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                Text("\(n + 1)").font(Typo.mono(11, .semibold)).foregroundStyle(Brand.onAmber)
                    .frame(width: 22, height: 22).background(Brand.yellow, in: Circle())
                MonoLabel(text: rad.etikett, color: Brand.yellow)
            }
            Text(rad.titel).font(Typo.sans(19, .semibold)).foregroundStyle(Brand.text)
            Text(rad.text).font(Typo.sans(14)).lineSpacing(3).foregroundStyle(Brand.text2)
        }
    }

    private func prick(_ slag: HazardKind) -> some View {
        HazardIcon(kind: slag, size: 18).foregroundStyle(Brand.onAmber)
            .frame(width: 30, height: 30).background(Brand.yellow, in: Circle())
            .overlay(Circle().strokeBorder(Color(hex: 0x0B1013), lineWidth: 2))
    }
}

/// Bild 3: det som ska vara påslaget. Raden om kommunen står bara där frågan om varningen före resan ställs (#918).
private struct MestBild: View {
    struct Rad { let symbol: String; let titel: String; let text: String }
    static let rader: [Rad] = {
        var r = [
            Rad(symbol: "location.fill", titel: "Platsen: Alltid", text: "Vakten startar själv, du behöver aldrig komma ihåg den."),
            Rad(symbol: "bell.fill", titel: "Notiser",
                text: Platsord.testbygge ? "Se varningen på skärmen, även före resan." : "Se varningen på skärmen medan du kör."),
        ]
        if Platsord.testbygge {
            r.append(Rad(symbol: "house.fill", titel: "Din kommun", text: "Få veta när det är halt där du bor, innan du åker."))
        }
        r.append(Rad(symbol: "speaker.wave.2.fill", titel: "Ljudet på", text: "Så att du hör varningen medan du kör."))
        return r
    }()
    private static let antal = ["Tre", "Fyra"]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("\(Self.antal[Self.rader.count - 3]) saker som gör stor skillnad.")
                .font(Typo.sans(16)).foregroundStyle(Brand.text2).padding(.bottom, 6)
            ForEach(Self.rader.indices, id: \.self) { n in
                let rad = Self.rader[n]
                HStack(spacing: 16) {
                    Image(systemName: rad.symbol).font(.system(size: 22, weight: .semibold)).foregroundStyle(Brand.onAmber)
                        .frame(width: 52, height: 52).background(Brand.yellow, in: Circle())
                    VStack(alignment: .leading, spacing: 3) {
                        Text(rad.titel).font(Typo.sans(18, .semibold)).foregroundStyle(Brand.text)
                        Text(rad.text).font(Typo.sans(15)).lineSpacing(2).foregroundStyle(Brand.text2)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.vertical, 16)
                DashedDivider()
            }
        }
    }
}
