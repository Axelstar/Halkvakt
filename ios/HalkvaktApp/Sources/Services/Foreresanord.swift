// Orden på frågan om varningen före resan (DECISIONS #979, #980; kommunlistan i DECISIONS #1031, 12 månader i DECISIONS #1041). Samlade här, eftersom de läses av en jurist och ska kunna
// bytas utan att skärmarna byggs om. Frågan visas bara där Platsdelning.tillaten är sann. Orden om kommunvarningarna efter
// introduktionen (DECISIONS #1032) står sist.
import Foundation

enum Foreresanord {
    /// Rubriken på frågan, ur Malins nyare tavla (DECISIONS #1049 punkt 7, Axel 4/12 19.27).
    static let rubrik = "När det är halt i din kommun säger Halkvakt till"
    static let exempelRubrik = "Exempel på notis"
    static let exempel = "Gul varning för blixthalka i Göteborg"
    /// Vad som sparas, i rutan på frågan och i bladet: Axels ord 4/12 19.27, som ersätter tavlans (de stämde inte: kommunerna
    /// sparas där telefonen har stått, inte bara när vakten startar).
    static let sparas = "Vi sparar kommunerna där telefonen har stått de senaste 12 månaderna, kopplade till ett slumpat nummer. Halka är säsongsbunden, så listan följer med från en vinter till nästa. Aldrig din exakta position, och vi vet inte vem du är. Tas bort när du vill under Integritet."
    /// Det rutan inte säger men som sparas efter ett ja till notiserna (DECISIONS #1031, #924): notiskoden, och vem som ansvarar.
    /// Utan meningen vore skärmen osann om vad som skickas. Harald har läst orden (4/12).
    static let tillagg = "Vi sparar också en kod som gör att notisen hittar den här telefonen. Lagerlöf Labs HB ansvarar för uppgifterna."
    static let policyLank = "Läs mer i vår integritetspolicy."
    static let policy = URL(string: "https://halkvakt.se/integritet.html")!
    static let ja = "Ja, varna mig"
    static let nej = "Inte nu"

    // Bladet Varningar inom din kommun (DECISIONS #1032, Malins tavla Variant 2): för den som redan har appen, bakom ⓘ och
    // länkarna på startsidan, reglaget Varningar inom kommunen och Dela min kommun. Ett ja här delar kommunen och slår på reglaget.
    static let bladRubrik = "Varningar inom din kommun"
    /// Fet inledning och löptext, i tre stycken.
    static let bladStycken: [(fet: String, text: String)] = [
        ("Därför är det bra.", "Du får veta om större varningar där du bor och kör, till exempel gul varning för blixthalka i Göteborg, även när vakten inte är på."),
        ("Det här sparar vi.", sparas),
        ("Så skyddas det.", "Inget konto och inget namn. Uppgifterna raderas om du inte använder appen på 12 månader, och du kan radera dem själv under Integritet."),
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
    static let delaText = "Vi sparar kommunerna där telefonen har stått de senaste 12 månaderna, kopplade till ett slumpat nummer. Ger notiser om större varningar i din kommun."   // samma ord som rutan (DECISIONS #1049 punkt 7)
    static let delarInte = "Du delar inte din kommun. Inget om den här telefonens plats är sparat hos oss."
    /// Fall 2: notisen telefonen skickar till sig själv när en resa är slut, en gång.
    static let notisRubrik = "Nytt i Halkvakt"
    static let notisText = "Vill du ha en varning innan du kör, när det är halt där du brukar köra? Tryck för att välja."
}
