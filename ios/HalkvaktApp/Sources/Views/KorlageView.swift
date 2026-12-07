// KÖRLÄGET — designöverlämningen v2 (DECISIONS #444), 02 På vakt: PÅ VAKT, tid och km, tre räknare,
// "Tyst så länge" / senast sagt, PÅ DIN VÄG, Avsluta vakten. Skärmen ligger i hållaren.
// Varningskortet tar hela skärmen i gult i 8 s och försvinner själv — ingen knapp.
// Rullar när den måste (kort #279): på Bengts 4,7-tums iPhone 28/9 klipptes raden om förvarningen till "…".
// Samma mönster som VaktenView — minsta höjd = skärmen, så stora telefoner ser ut som förut.
import SwiftUI
import HalkvaktEngine

struct KorlageView: View {
    @State private var guardM = GuardManager.shared
    @State private var volymen = Volymen.shared
    @State private var now = Date.now
    /// Granskningsläge: håll på "PÅ VAKT" ⇒ kortet med en låtsasvarning, utan röst.
    @State private var demoWarning: HalkvaktEngine.Alert?
    @State private var demoTask: Task<Void, Never>?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    private let clock = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

    var body: some View {
        ZStack {
            Brand.bg.ignoresSafeArea()
            GeometryReader { geo in
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        BrandHeader(trailing: "På", trailingColor: Brand.green)

                        // Panelen: PÅ VAKT, tid och sträcka, tre räknare.
                        VStack(alignment: .leading, spacing: 0) {
                            HStack(spacing: 8) {
                                Circle().fill(Brand.green).frame(width: 7, height: 7)
                                MonoLabel(text: "På vakt", color: Brand.green)
                            }
                            .frame(height: 28)
                            .contentShape(Rectangle())   // hela raden tryckbar, inte bara bokstäverna
                            // simultaneousGesture, inte onLongPressGesture: inne i ScrollView (kort #279) tar rullningens gest
                            // touchen först, och långtrycket som fungerade i äldre byggen fyrade inte i (19) på Axels iPhone 1/10.
                            // Apples granskare ska kunna se ett varningskort utan att köra — det här är den vägen (kort #280).
                            .simultaneousGesture(LongPressGesture(minimumDuration: 0.5, maximumDistance: 30).onEnded { _ in
                                // Kort B ur designen, med motorns riktiga halkreplik (DECISIONS #444).
                                demoWarning = HalkvaktEngine.Alert(t: 0, hazardId: "demo", kind: .slippery_segment,
                                    distanceM: 900, text: "Varning: halka rapporterad på vägen framför dig.")
                                demoTask?.cancel()
                                demoTask = Task { try? await Task.sleep(for: .seconds(8)); if !Task.isCancelled { demoWarning = nil } }
                            })
                            HStack(alignment: .firstTextBaseline, spacing: 22) {
                                tal("\(elapsedMin)", "MIN")
                                tal(distKm, "KM")
                            }
                            .padding(.top, 8)
                            DashedDivider().padding(.top, 18)
                            HStack(spacing: 0) {
                                Stat(value: "\(guardM.alertCount)", label: "Varningar")
                                Stat(value: "\(count(.slippery_segment))", label: "Halka", leftRule: true)
                                Stat(value: "\(count(.wildlife))", label: "Vilt", leftRule: true)
                            }
                            .padding(.top, 16)
                        }
                        .padding(20)
                        .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
                        .padding(.top, 12)

                        if volymen.lag { volymRad.padding(.top, 14) }
                        tillstand.padding(.top, 14)

                        HStack {
                            MonoLabel(text: "På din väg")
                            Spacer()
                            // Kort #258: vägdatans klockslag — flyttar den sig under resan har omladdningen skett.
                            if let info = guardM.snapshotInfo {
                                Text((info.components(separatedBy: " · ").last ?? info).uppercased())
                                    .font(Typo.mono(10)).tracking(1.4).foregroundStyle(Brand.faint)
                            }
                        }
                        .padding(.horizontal, 4).padding(.top, 26)
                        if !guardM.nearby.isEmpty {
                            RowPanel {
                                ForEach(Array(guardM.nearby.prefix(3).enumerated()), id: \.element.id) { i, item in
                                    NearbyRow(item: item, divider: i < min(3, guardM.nearby.count) - 1)
                                }
                            }
                            .padding(.top, 10)
                        }

                        Spacer(minLength: 20)

                        VStack(spacing: 8) {
                            NeutralPill(title: "Avsluta vakten") { guardM.stop() }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.bottom, 22)
                    }
                    .padding(.horizontal, 24)
                    .frame(minHeight: geo.size.height, alignment: .top)
                }
                .scrollBounceBehavior(.basedOnSize)
                .scrollIndicators(.hidden)
            }

            if let w = guardM.currentWarning ?? demoWarning {
                // Kort ersätter kort (designen 04): det nya glider upp och täcker, det gamla krymper och tonar bort.
                // .id per varning ger en ny vy — och en ny 8-sekundersstapel — när en viktigare fara tar över.
                WarningCardView(card: guardM.card(for: w))
                    .id(Self.warningID(w))
                    .transition(reduceMotion ? .opacity : .asymmetric(
                        insertion: .move(edge: .bottom),
                        removal: .scale(scale: 0.92).combined(with: .opacity)))
                    .zIndex(1)
            }
        }
        .animation(.timingCurve(0.2, 0.8, 0.2, 1, duration: 0.38), value: (guardM.currentWarning ?? demoWarning).map(Self.warningID))
        .onReceive(clock) { t in
            now = t
            // DECISIONS #1071: var tredje sekund, så att raden går bort när föraren höjer
            if Int(t.timeIntervalSince1970) % 3 == 0 { volymen.las() }
        }
        .onAppear { volymen.las() }
        .preferredColorScheme(.dark)
        .persistentSystemOverlays(.hidden)
    }

    private static func warningID(_ a: HalkvaktEngine.Alert) -> String { "\(a.hazardId)@\(a.t)" }

    private func tal(_ v: String, _ enhet: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Text(v).font(Typo.mono(40, .medium)).tracking(-0.8).foregroundStyle(Brand.text)
            MonoLabel(text: enhet, size: 11)
        }
    }

    /// DECISIONS #1071: mediavolymen är låg, så rösten hörs inte. Appen får inte höja den själv på iPhone.
    /// Knapparna höjer mediavolymen bara medan något spelas (annars ringvolymen), därför spelar raden rösten.
    private var volymRad: some View {
        Button {
            SpeechService.shared.speak("Så här låter Halkvakt. Höj volymen nu tills du hör mig tydligt.")
        } label: {
            VStack(alignment: .leading, spacing: 6) {
                MonoLabel(text: "Volymen är låg", color: Brand.yellow)
                Text("Du hör inte varningarna. Tryck här och höj med volymknappen medan rösten talar.")
                    .font(Typo.sans(15)).foregroundStyle(Brand.text).multilineTextAlignment(.leading)
            }
            .padding(.horizontal, 20).padding(.vertical, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.yellow, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    /// Raden under panelen: det senast sagda, annars "Tyst så länge". På gammal data är halkvarningarna avstängda, och
    /// appen får aldrig tala lugnt på gammal data: då säger raden att väglaget inte är uppdaterat (DECISIONS #899).
    @ViewBuilder private var tillstand: some View {
        if let said = guardM.lastSaid {
            VStack(alignment: .leading, spacing: 6) {
                // #250 (b): när repliken sades, inte klockan nu
                MonoLabel(text: "Senast sagt · \((Prefs.shared.lastSaidAt ?? now).klockslag)")
                Text("”\(said)”").font(Typo.sans(15)).foregroundStyle(Brand.text)
            }
            .padding(.horizontal, 20).padding(.vertical, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.divider, style: StrokeStyle(lineWidth: 1, dash: [4, 4])))
        } else if !guardM.dataStale {
            VStack(alignment: .leading, spacing: 6) {
                MonoLabel(text: "Tyst så länge")
                Text("Inget rapporterat på din väg. Tyst betyder inte att vägen är fri från halka.").font(Typo.sans(15)).foregroundStyle(Brand.text2)
            }
            .padding(.horizontal, 20).padding(.vertical, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.divider, style: StrokeStyle(lineWidth: 1, dash: [4, 4])))
        } else {
            VStack(alignment: .leading, spacing: 6) {
                MonoLabel(text: "Väglaget är gammalt")
                Text("Väglaget är inte uppdaterat. Halkvakt varnar inte för halka just nu.").font(Typo.sans(15)).foregroundStyle(Brand.text2)
            }
            .padding(.horizontal, 20).padding(.vertical, 16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.divider, style: StrokeStyle(lineWidth: 1, dash: [4, 4])))
        }
    }
    private var elapsedMin: Int { Int(guardM.drivingSeconds / 60) }
    private var distKm: String { String(format: "%.0f", guardM.distanceKm) }
    private func count(_ k: HazardKind) -> Int { guardM.history.filter { $0.kind == k }.count }
}

private struct Stat: View {
    let value: String
    let label: String
    var leftRule = false
    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(value).font(Typo.mono(22, .medium)).foregroundStyle(Brand.text)
            MonoLabel(text: label)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, leftRule ? 16 : 0)
        .overlay(alignment: .leading) {
            if leftRule {
                VerticalDash()
            }
        }
        .accessibilityElement(children: .combine)
    }
}
