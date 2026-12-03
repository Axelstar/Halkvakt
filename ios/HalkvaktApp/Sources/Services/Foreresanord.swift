// Orden på frågan om varningen före resan (DECISIONS #979, #980; kommunlistan och 90 dagar i DECISIONS #1031). Samlade här, eftersom de läses av en jurist och ska kunna
// bytas utan att skärmarna byggs om. Frågan visas bara där Platsdelning.tillaten är sann. Orden om kommunvarningarna efter
// introduktionen (DECISIONS #1032) står sist.
import Foundation

enum Foreresanord {
    static let rubrik = "Få en varning innan du kör"
    static let text = "När det är halt i din kommun säger Halkvakt till före resan."
    static let exempelRubrik = "Exempel på notis"
    static let exempel = "Gul varning för blixthalka i Göteborg"
    /// Vad som sparas, i två rader, ordagrant ur Malins tavla (DECISIONS #1032).
    static let sparas = [
        "Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat till ett slumpat nummer. Aldrig din exakta position, och vi vet inte vem du är.",
        "Tas bort när du vill under Integritet, eller när du inte har använt appen på 90 dagar",
    ]
    /// Det tavlans ord inte säger men som sparas (DECISIONS #1031): listan över 90 dagar och notiskoden, och vem som ansvarar.
    /// Står där föraren säger ja, tills Harald har läst orden.
    static let tillagg = "Vi sparar kommunerna du varit i de senaste 90 dagarna och en kod som gör att notisen hittar den här telefonen. Lagerlöf Labs HB ansvarar för uppgifterna."
    static let policyLank = "Läs mer i vår integritetspolicy."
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
        ("Därför är det bra.", "Du får veta om större varningar där du bor och kör, till exempel gul varning för blixthalka i Göteborg, även när vakten inte är på."),
        ("Det här sparar vi.", "Kommun sparas när vakten startar, samt kommuner man kör mellan, kopplat till ett slumpat nummer. Aldrig din exakta position."),
        ("Så skyddas det.", "Inget konto och inget namn. Uppgifterna raderas om du inte använder appen på 90 dagar, och du kan radera dem själv under Integritet."),
    ]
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
