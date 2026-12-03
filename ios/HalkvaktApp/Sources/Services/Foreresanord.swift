// Orden på frågan om varningen före resan (DECISIONS #979, #980; kommunlistan och 90 dagar i DECISIONS #1031). Samlade här, eftersom de läses av en jurist och ska kunna
// bytas utan att skärmarna byggs om. Frågan visas bara där Platsdelning.tillaten är sann. Orden om kommunvarningarna efter
// introduktionen (DECISIONS #1032) står sist.
import Foundation

enum Foreresanord {
    static let rubrik = "Vill du ha en varning innan du kör?"
    static let text = "När det är halt där du brukar köra säger Halkvakt till före resan."
    static let exempelRubrik = "Exempel på notis"
    static let exempel = "Risk för halka i din kommun i morse. Kör försiktigt."
    /// Vad som sparas, i tre rader.
    static let sparas = [
        "Vi sparar vilka kommuner du varit i de senaste 90 dagarna, ett slumpat nummer och en kod som gör att notisen hittar den här telefonen",
        "\(Platsord.lofte) Vi vet inte vem du är",
        "Tas bort när du vill under Integritet, eller när du inte har använt appen på 90 dagar",
    ]
    static let fot = "Lagerlöf Labs HB ansvarar för uppgifterna. De används till varningen före resan och till statistik per kommun. Säger du nej fungerar Halkvakt som i dag."
    static let policyLank = "Läs mer i vår integritetspolicy"
    static let policy = URL(string: "https://halkvakt.se/integritet.html")!
    static let ja = "Ja, varna mig"
    static let nej = "Inte nu"
    /// Står på frågan tills servern skickar notiser av sig själv. nil när de gör det.
    static let intePaAn: String? = "Testbygge: notiserna är inte påslagna än."

    // Bladet Varningar inom din kommun (DECISIONS #1032, Malins tavla Variant 2): för den som redan har appen, bakom ⓘ och
    // länkarna på startsidan, reglaget Varningar inom kommunen och Dela min kommun. Ett ja här delar kommunen och slår på reglaget.
    static let bladRubrik = "Varningar inom din kommun"
    /// Fet inledning och löptext, i tre stycken.
    static let bladStycken: [(fet: String, text: String)] = [
        ("Därför är det bra.", "Du får veta om större varningar där du bor och kör, till exempel gul varning för blixthalka i Göteborg, även när vakten inte är på. Då vet du innan du sätter dig i bilen."),
        ("Det här sparar vi.", "Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat till ett slumpat nummer. Aldrig din exakta position."),
        ("Så skyddas det.", "Inget konto och inget namn. Numret skapas i telefonen och säger inget om vem du är. Uppgifterna raderas om du inte använder appen på 90 dagar, och du kan radera dem själv under Integritet."),
    ]
    static let bladSlarPa = "När du godkänner slås Varningar inom kommunen på."
    static let godkann = "Godkänn kommundata"
    static let godkannOchNotiser = "Godkänn och slå på notiser"
    /// Under knappen när notiserna är avstängda i telefonen: appen kan inte slå på dem själv.
    static let nastaSteg = "Nästa steg öppnar iPhonens Inställningar. Där slår du på notiser."
    static let stang = "Stäng"
    /// Kvittot på startsidan efter ett ja.
    static let kvitto = "Klart. Varningar inom kommunen är på."

    // Reglaget Varningar inom kommunen under Inställningar, och raden på introduktionens slutskärm.
    static let reglage = "Varningar inom kommunen"
    static let reglagePa = "Notiser om större varningar inom kommunen."
    static let reglageAv = "Av. Din kommun delas fortfarande, ändra under Integritet."
    static let reglageKraver = "Kräver att du delar din kommun. Tryck för att läsa mer och godkänna."
    static let reglageAvITelefonen = "Av i iPhonens inställningar. Reglaget öppnar inställningar."
    // Dela min kommun under Integritet.
    static let dela = "Dela min kommun"
    static let delaText = "Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat till ett slumpat nummer. Ger notiser om större varningar i din kommun."
    static let delarInte = "Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss."
    /// Fall 2: notisen telefonen skickar till sig själv när en resa är slut, en gång.
    static let notisRubrik = "Nytt i Halkvakt"
    static let notisText = "Vill du ha en varning innan du kör, när det är halt där du brukar köra? Tryck för att välja."
}
