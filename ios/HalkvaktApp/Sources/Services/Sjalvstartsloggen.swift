// SJÄLVSTARTSLOGGEN (the self-start analysis 4/12 2026, step 0): what woke the app, when, whether the speed check passed, how long
// the probe took and why a wake did not start the guard, so that the field test of the new fence can be read off the phone. The
// rule for the lines lives in the engine (Sjalvstartslogg, with tests).
//
// The product invariant: nothing here leaves the phone, and no position is kept. TestFlight builds only (Platsord.testbygge): an App
// Store build writes nothing. The file Application Support/sjalvstart.json is excluded from the backup (the pattern from
// Matningen.swift and Favoriter.swift), no code that reaches the network reads it, and a broken file gives an empty log.
import Foundation
import Observation
import HalkvaktEngine

@MainActor
@Observable
final class Sjalvstartsloggen {
    static let shared = Sjalvstartsloggen()

    private(set) var logg: Sjalvstartslogg

    private init() {
        logg = Platsord.testbygge ? Self.las() : Sjalvstartslogg()
    }

    func lagg(_ vad: Sjalvstartslogg.Vad, vag: Sjalvstartslogg.Vag? = nil, orsak: String? = nil, provS: Int? = nil,
              prov: Fartkollen? = nil) {
        guard Platsord.testbygge else { return }
        logg.lagg(.init(t: Date.now.timeIntervalSince1970, vad: vad, vag: vag, orsak: orsak, provS: provS,
                        lagen: prov?.lagen, exakta: prov?.exakta, bastaRad: prov?.bastaRad))
        Self.skriv(logg)
        print("[Självstart] \(logg.text().split(separator: "\n").last ?? "")")
    }

    // MARK: - Filen

    private static var fil: URL {
        URL.applicationSupportDirectory.appending(path: "sjalvstart.json")
    }

    private static func skriv(_ logg: Sjalvstartslogg) {
        do {
            try FileManager.default.createDirectory(at: fil.deletingLastPathComponent(), withIntermediateDirectories: true)
            try JSONEncoder().encode(logg).write(to: fil, options: .atomic)
            var u = fil
            var rv = URLResourceValues()
            rv.isExcludedFromBackup = true
            try u.setResourceValues(rv)
            u.removeAllCachedResourceValues()
            guard try u.resourceValues(forKeys: [.isExcludedFromBackupKey]).isExcludedFromBackup == true else {
                throw CocoaError(.fileWriteUnknown)
            }
        } catch {
            // Never a file in the backup: one that could not be excluded is removed.
            try? FileManager.default.removeItem(at: fil)
            print("[Självstart] kunde inte skriva sjalvstart.json: \(error)")
        }
    }

    private static func las() -> Sjalvstartslogg {
        guard let data = try? Data(contentsOf: fil) else { return Sjalvstartslogg() }
        return (try? JSONDecoder().decode(Sjalvstartslogg.self, from: data)) ?? Sjalvstartslogg()
    }
}
