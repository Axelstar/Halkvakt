-- 172: fyra förslag om appen, skrivna av Claude på Malins beställning 9/12 (Om appen). Inget postas förrän någon godkänt dem.
-- Kommunnotisen gäller bara när versionen med Varningar inom kommunen finns i App Store och Google Play: godkänn den först då.
-- Idempotent: ett förslag med samma rubrik läggs inte till igen.
INSERT INTO social_tips (kategori, rubrik, underrad, text, text_ig, foreslagen_av)
SELECT k, r, u, t, ti, 'Claude (Malin 9/12)' FROM (VALUES
  ($t$appen$t$, $t$Fokusera på vägen, Halkvakt håller koll$t$, $t$Startar av sig själv när du kör och säger till med rösten när något väntar framför dig.$t$, $t$Med Halkvakt behöver du inte titta på telefonen när du kör. Appen kan starta av sig själv när du sätter dig i bilen, och när det finns halka, frysrisk, en olycka, vilt eller en fartkamera på vägen framför dig säger rösten till, i telefonen eller bilens högtalare. En notis visar samma varning på skärmen.

Du kör, Halkvakt håller koll. Och när det är lugnt är den tyst.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Med Halkvakt behöver du inte titta på telefonen när du kör. Appen kan starta av sig själv när du sätter dig i bilen, och när det finns halka, frysrisk, en olycka, vilt eller en fartkamera på vägen framför dig säger rösten till, i telefonen eller bilens högtalare. En notis visar samma varning på skärmen.

Du kör, Halkvakt håller koll. Och när det är lugnt är den tyst.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$appen$t$, $t$Du väljer vad Halkvakt varnar för$t$, $t$Halka, frysrisk, olyckor och hinder, vilt och fartkameror. Och hur tidigt.$t$, $t$Halkvakt varnar för fem saker: halt väglag, frysrisk, olyckor och hinder, vilt och fartkameror. Under Inställningar → Varna för slår du av och på var och en, så att rösten bara säger det du vill höra.

Under Förvarning väljer du hur tidigt rösten säger till: 400 meter, 800 meter eller 1,2 kilometer före. Allt är på från början.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Halkvakt varnar för fem saker: halt väglag, frysrisk, olyckor och hinder, vilt och fartkameror. Under Inställningar → Varna för slår du av och på var och en, så att rösten bara säger det du vill höra.

Under Förvarning väljer du hur tidigt rösten säger till: 400 meter, 800 meter eller 1,2 kilometer före. Allt är på från början.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$appen$t$, $t$Kolla Halkvakt innan du åker$t$, $t$Planera resa visar halka och andra varningar längs hela vägen.$t$, $t$Innan du ger dig iväg: sök upp målet under Planera resa i Halkvakt. Du ser hela vägen på kartan, och längs den om det är risk för halka och allt annat som är rapporterat, som olyckor, köer, vilt och vägarbeten.

Är något på väg att hända kan du åka tidigare, senare eller välja en annan väg. Och när du kör säger rösten till som vanligt.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Innan du ger dig iväg: sök upp målet under Planera resa i Halkvakt. Du ser hela vägen på kartan, och längs den om det är risk för halka och allt annat som är rapporterat, som olyckor, köer, vilt och vägarbeten.

Är något på väg att hända kan du åka tidigare, senare eller välja en annan väg. Och när du kör säger rösten till som vanligt.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$),
  ($t$appen$t$, $t$Nu varnar Halkvakt innan du kör$t$, $t$Notis när det är halt i din kommun, också när appen inte är igång.$t$, $t$Hittills har Halkvakt varnat när appen är igång och du kör. Nu kan Halkvakt också skicka en notis när det är risk för halka i din kommun, innan du sätter dig i bilen.

Då hinner du förbereda dig, ge dig av i tid och säga till familj och vänner innan de kör. Se till att de också har Halkvakt, så får de varningen själva.

Slå på Varningar inom kommunen i appen.

Ladda ner Halkvakt gratis:
iPhone: https://apps.apple.com/se/app/halkvakt/id6806939784
Android: https://play.google.com/store/apps/details?id=se.halkvakt.app

#halkvakt$t$, $t$Hittills har Halkvakt varnat när appen är igång och du kör. Nu kan Halkvakt också skicka en notis när det är risk för halka i din kommun, innan du sätter dig i bilen.

Då hinner du förbereda dig, ge dig av i tid och säga till familj och vänner innan de kör. Se till att de också har Halkvakt, så får de varningen själva.

Slå på Varningar inom kommunen i appen.

Halkvakt är gratis för iPhone och Android. Länken finns i vår profil.

#halkvakt$t$)
) AS v (k, r, u, t, ti)
WHERE NOT EXISTS (SELECT 1 FROM social_tips s WHERE s.rubrik = v.r);
