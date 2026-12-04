// Appdelegaten finns för två saker. iOS lämnar notisadressen till appens delegat och ingen annanstans (DECISIONS #924); adressen
// går vidare till Platsdelning, som bara skickar den efter förarens ja. Och självstartsloggen (utredningen 4/12) får veta när iOS
// startade appen för platsen: syns ingen sådan rad före en väckning har iOS inte startat om appen (fall E, bortsvept app).
import UIKit

@MainActor
final class Appdelegat: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        Sjalvstartsloggen.shared.lagg(.appenStartad,
                                      orsak: launchOptions?[.location] != nil ? "av iOS för platsen" : "av föraren eller iOS")
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        Platsdelning.shared.nyAdress(deviceToken.map { String(format: "%02x", $0) }.joined())
    }
}
