// Felet från Apples adressförslag i Planera resa (DECISIONS #1140): bara ett fel som säger att nätet är borta får texten om nätet.
// Apple lägger ibland nätfelet under sitt eget fel (NSUnderlyingErrorKey), så hela kedjan läses.
import Foundation

public enum Sokfel {
    /// NSURLError: timeout, ingen värd, ingen anslutning, anslutningen bruten, DNS, inget nät, roaming av och mobildata av.
    private static let natkoder: Set<Int> = [-1001, -1003, -1004, -1005, -1006, -1009, -1018, -1020]

    /// Felet och det som ligger under det, ytterst först. Högst fem led.
    private static func kedja(_ fel: NSError) -> [NSError] {
        var led = [fel]
        while led.count < 5, let under = led[led.count - 1].userInfo[NSUnderlyingErrorKey] as? NSError { led.append(under) }
        return led
    }

    public static func arNatet(_ fel: NSError) -> Bool {
        kedja(fel).contains { $0.domain == NSURLErrorDomain && natkoder.contains($0.code) }
    }

    /// Bara domän och kod, till loggen: aldrig det föraren skrev eller någon plats.
    public static func kod(_ fel: NSError) -> String {
        kedja(fel).map { "\($0.domain) \($0.code)" }.joined(separator: " < ")
    }
}
