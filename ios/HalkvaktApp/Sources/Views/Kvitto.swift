// Kvittot efter ett ja till kommundatan från startsidan (DECISIONS #1032): en grön ruta ovanför flikraden, en kort stund,
// som på Malins tavla (DECISIONS #1039; förut stod det där rutan För bästa upplevelse stod).
import SwiftUI

struct Kvitto: View {
    var body: some View {
        Label(Foreresanord.kvitto, systemImage: "checkmark.circle.fill")
            .font(Typo.sans(15, .medium)).foregroundStyle(Brand.greenText)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 20).padding(.vertical, 16)
            .background(Brand.panel, in: RoundedRectangle(cornerRadius: 18))
            .overlay(RoundedRectangle(cornerRadius: 18).strokeBorder(Brand.green, lineWidth: 1))
    }
}
