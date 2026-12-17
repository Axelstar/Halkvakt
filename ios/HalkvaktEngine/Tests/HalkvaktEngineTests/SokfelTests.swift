// Texten om nätet i Planera resa kommer bara när nätet är felet (DECISIONS #1140).
import Foundation
import Testing
@testable import HalkvaktEngine

struct SokfelTests {
    private let utanNat = NSError(domain: NSURLErrorDomain, code: -1009)

    @Test func ingetNatArNatet() {
        #expect(Sokfel.arNatet(utanNat))
    }

    @Test func natfeletUnderApplesFelArNatet() {
        let fel = NSError(domain: "MKErrorDomain", code: 2, userInfo: [NSUnderlyingErrorKey: utanNat])
        #expect(Sokfel.arNatet(fel))
        #expect(Sokfel.kod(fel) == "MKErrorDomain 2 < NSURLErrorDomain -1009")
    }

    @Test func applesEgetFelArInteNatet() {
        #expect(!Sokfel.arNatet(NSError(domain: "MKErrorDomain", code: 3)))
        #expect(!Sokfel.arNatet(NSError(domain: NSURLErrorDomain, code: -999)), "avbruten sökning")
    }

    @Test func kodenBarInteDetForarenSkrev() {
        let fel = NSError(domain: "MKErrorDomain", code: 4, userInfo: [NSLocalizedDescriptionKey: "Storgatan 1"])
        #expect(Sokfel.kod(fel) == "MKErrorDomain 4")
    }
}
