// VILTSTRÄCKPROVET (docs/TROSKLAR-VILT.md, DECISIONS #1190) — the Swift side. engine/fixtures/viltstrackprov.json holds the stretch
// file for each case and the hazards every reader must give: TS (test/viltrosten.test.ts), Kotlin (ViltstrackFilTest.kt) and this.
import Foundation
import Testing
@testable import HalkvaktEngine

struct ViltstrackFilTests {

    @Test func everyCaseGivesTheExpectedStretches() throws {
        let data = try Data(contentsOf: GridTests.repoRoot().appendingPathComponent("engine/fixtures/viltstrackprov.json"))
        let prov = try #require(try JSONSerialization.jsonObject(with: data) as? [String: Any])
        let fall = try #require(prov["fall"] as? [[String: Any]])
        #expect(fall.count >= 12, "the fixture has its cases")
        for f in fall {
            let namn = f["namn"] as? String ?? "?"
            let got = ViltstrackFil.hazards(f["fil"] as? [String: Any])
            let vantat = f["vantat"] as? [[String: Any]] ?? []
            #expect(got.count == vantat.count, "\(namn): count \(got.count)")
            for (v, h) in zip(vantat, got) {
                guard case let .viltstracka(id, road, line) = h else { Issue.record("\(namn): not a wildlife stretch"); continue }
                #expect(id == v["id"] as? String, "\(namn): id \(id)")
                #expect(road == v["road"] as? String, "\(namn) \(id): road \(road)")
                let l = (v["line"] as? [[Any]] ?? []).map { $0.compactMap { ($0 as? NSNumber)?.doubleValue } }
                #expect(line == l, "\(namn) \(id): line")
            }
        }
        #expect(ViltstrackFil.hazards(nil).isEmpty)
    }
}
