// The cross-platform contract, third runtime: replays every shared vector from
// /engine/vectors/ + the real Skåne fixture and requires the Swift engine to produce
// the SAME alert log as the frozen TypeScript output — field for field.
import XCTest
import Foundation
@testable import HalkvaktEngine

final class VectorTests: XCTestCase {

    func repoRoot() -> URL {
        var d = URL(fileURLWithPath: #filePath)
        while !FileManager.default.fileExists(atPath: d.appendingPathComponent("engine/vectors").path) {
            let parent = d.deletingLastPathComponent()
            precondition(parent.path != d.path, "engine/vectors not found above \(#filePath)")
            d = parent
        }
        return d
    }

    func parseHazard(_ o: [String: Any]) -> Hazard {
        let kind = HazardKind(rawValue: o["kind"] as! String)!
        if kind == .kandidat {   // DECISIONS #577: one stretch with its warning points
            let points = (o["points"] as! [[Any]]).map { $0.map { ($0 as! NSNumber).doubleValue } }
            return .kandidat(id: o["id"] as! String, points: points, segmentHazardId: o["segmentHazardId"] as? String)
        }
        if kind == .smavag {   // DECISIONS #844: one small road with its points in order and the indices that warn
            let points = (o["points"] as! [[Any]]).map { $0.map { ($0 as! NSNumber).doubleValue } }
            let warn = (o["warn"] as! [Any]).map { ($0 as! NSNumber).intValue }
            return .smavag(id: o["id"] as! String, points: points, warn: warn, road: o["road"] as? String)
        }
        if kind == .viltstracka {   // DECISIONS #1190: one wildlife stretch, its road and its line
            let line = (o["line"] as! [[Any]]).map { $0.map { ($0 as! NSNumber).doubleValue } }
            return .viltstracka(id: o["id"] as! String, road: o["road"] as! String, line: line)
        }
        if kind == .slippery_segment {
            let line = (o["line"] as! [[Any]]).map { $0.map { ($0 as! NSNumber).doubleValue } }
            let m = o["meta"] as? [String: Any]
            return .segment(
                id: o["id"] as! String, line: line,
                meta: SegmentMeta(
                    code: (m?["code"] as? NSNumber)?.intValue,
                    info: m?["info"] as? [String] ?? [],
                    road: m?["road"] as? String))
        }
        let m = o["meta"] as? [String: Any]
        let rawLines: [[[Any]]] = m?["lines"] as? [[[Any]]] ?? []
        let lines: [[[Double]]] = rawLines.map { l in l.map { p in p.map { ($0 as! NSNumber).doubleValue } } }
        return .point(
            id: o["id"] as! String, kind: kind,
            lon: (o["lon"] as! NSNumber).doubleValue,
            lat: (o["lat"] as! NSNumber).doubleValue,
            bearing: (o["bearing"] as? NSNumber)?.doubleValue,
            meta: PointMeta(
                surfaceTempC: (m?["surfaceTempC"] as? NSNumber)?.doubleValue,
                moisture: m?["moisture"] as? Bool ?? false,
                active: m?["active"] as? Bool ?? true,
                speedLimitKmh: (m?["speedLimitKmh"] as? NSNumber)?.intValue,
                severityCode: (m?["severityCode"] as? NSNumber)?.intValue,
                endTimeLocal: m?["endTimeLocal"] as? String,
                bridge: (m?["bridge"] as? Bool) ?? false,
                road: m?["road"] as? String,
                rainH: (m?["rainH"] as? NSNumber)?.doubleValue,
                fall30C: (m?["fall30C"] as? NSNumber)?.doubleValue,
                station: m?["station"] as? String,
                lines: lines,
                art: m?["art"] as? String))
    }

    func runFile(_ url: URL) throws -> ([Alert], [[String: Any]]) {
        let doc = try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as! [String: Any]
        let hazards = (doc["hazards"] as! [[String: Any]]).map(parseHazard)
        let trace = (doc["trace"] as! [[String: Any]]).map { f in
            Fix(t: (f["t"] as! NSNumber).doubleValue,
                lon: (f["lon"] as! NSNumber).doubleValue,
                lat: (f["lat"] as! NSNumber).doubleValue,
                speedKmh: (f["speedKmh"] as? NSNumber)?.doubleValue,
                headingDeg: (f["headingDeg"] as? NSNumber)?.doubleValue,
                altitudeM: (f["altitudeM"] as? NSNumber)?.doubleValue,
                accuracyM: (f["accuracyM"] as? NSNumber)?.doubleValue,
                utcS: (f["utcS"] as? NSNumber)?.doubleValue)
        }
        let updates: [(Double, [Hazard])] = (doc["updates"] as? [[String: Any]] ?? []).map { o in
            ((o["atT"] as! NSNumber).doubleValue, (o["hazards"] as! [[String: Any]]).map(parseHazard))
        }
        let engine = AlertEngine(hazards)
        var u = 0
        var got: [Alert] = []
        for fix in trace {
            while u < updates.count, fix.t >= updates[u].0 { engine.updateHazards(updates[u].1); u += 1 }
            if let a = engine.step(fix) { got.append(a) }
        }
        return (got, doc["expected"] as! [[String: Any]])
    }

    func assertLogEquals(_ name: String, _ got: [Alert], _ expected: [[String: Any]]) {
        XCTAssertEqual(expected.count, got.count, "\(name): alert count")
        for (i, g) in got.enumerated() where i < expected.count {
            let e = expected[i]
            XCTAssertEqual((e["t"] as! NSNumber).doubleValue, g.t, accuracy: 1e-9, "\(name)[\(i)].t")
            XCTAssertEqual(e["hazardId"] as! String, g.hazardId, "\(name)[\(i)].hazardId")
            XCTAssertEqual(e["kind"] as! String, g.kind.rawValue, "\(name)[\(i)].kind")
            XCTAssertEqual((e["distanceM"] as! NSNumber).intValue, g.distanceM, "\(name)[\(i)].distanceM")
            XCTAssertEqual(e["text"] as! String, g.text, "\(name)[\(i)].text")
            XCTAssertEqual(e["step"] as? String, g.step?.rawValue, "\(name)[\(i)].step")
            XCTAssertEqual((e["beta"] as? Bool) ?? false, g.beta, "\(name)[\(i)].beta")
        }
    }

    func testAllSharedVectorsIdentical() throws {
        let dir = repoRoot().appendingPathComponent("engine/vectors")
        let files = try FileManager.default.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "json" }
            .sorted { $0.lastPathComponent < $1.lastPathComponent }
        XCTAssertGreaterThanOrEqual(files.count, 17, "expected the full vector suite")
        for f in files {
            let (got, expected) = try runFile(f)
            assertLogEquals(f.lastPathComponent, got, expected)
        }
    }

    func testRealSkaneFixtureIdentical() throws {
        let f = repoRoot().appendingPathComponent("engine/fixtures/skane_vag108.json")
        let (got, expected) = try runFile(f)
        assertLogEquals("skane_vag108", got, expected)
        XCTAssertTrue(got.allSatisfy { $0.kind == .camera }, "August drive must be cameras-only")
    }

    func testDeterminism() throws {
        let f = repoRoot().appendingPathComponent("engine/vectors/v04_priority_drop.json")
        let (a, _) = try runFile(f)
        let (b, _) = try runFile(f)
        XCTAssertEqual(a, b)
    }
}
