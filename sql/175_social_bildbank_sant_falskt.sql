-- 175: bildbanken med tio foton per tema som turas om, och Sant eller falskt för Instagrams stories (Malin 9/12, FÖRSLAG DECISIONS #1088).
-- Idempotent.

-- 1. Bildbanken. Ett tips med tema får det aktiva fotot i temat som användes för längst sedan (eller aldrig) när det postas, och
--    fotot får dagens datum. Ett foto som stängs av används inte. Fotona är valda 9/12 ur Unsplash sökningar efter sin beskrivning.
CREATE TABLE IF NOT EXISTS social_bilder (
  id bigserial PRIMARY KEY,
  tema text NOT NULL CHECK (tema IN ('vintervag', 'natt', 'bro', 'vilt', 'frost', 'dack', 'appen', 'familj')),
  url text NOT NULL CHECK (url ~ '^https://images\.(unsplash|pexels)\.com/'),
  fotograf text NOT NULL CHECK (length(fotograf) BETWEEN 1 AND 80),
  aktiv boolean NOT NULL DEFAULT true,
  senast_anvand timestamptz,
  skapad timestamptz NOT NULL DEFAULT now(),
  tillagd_av text NOT NULL DEFAULT 'bildbanken',
  UNIQUE (tema, url)
);
CREATE INDEX IF NOT EXISTS social_bilder_tema_idx ON social_bilder (tema, aktiv, senast_anvand);

INSERT INTO social_bilder (tema, url, fotograf) VALUES
  ('vintervag', 'https://images.unsplash.com/photo-1614587396292-8e7aefcee7f6?w=1080&h=1350&fit=crop&q=80', 'Nikola Johnny Mirkovic / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1770032889443-31d491a693ec?w=1080&h=1350&fit=crop&q=80', 'Yu Ko / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1518203441944-e9578e4b1635?w=1080&h=1350&fit=crop&q=80', 'Kristaps Grundsteins / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1768286626597-3f47880c3843?w=1080&h=1350&fit=crop&q=80', 'Jan Böttinger / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1608913289308-cf0ac2eaefe8?w=1080&h=1350&fit=crop&q=80', 'Marcel Strauß / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1544278410-77df0fd482fb?w=1080&h=1350&fit=crop&q=80', 'Igor Oliyarnik / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1768286812234-4040b7c12cc6?w=1080&h=1350&fit=crop&q=80', 'Jan Böttinger / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1670949520637-c0bbc5785824?w=1080&h=1350&fit=crop&q=80', 'Ignas Skridla / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1504432148082-46caf595add3?w=1080&h=1350&fit=crop&q=80', 'Samuel Scrimshaw / Unsplash'),
  ('vintervag', 'https://images.unsplash.com/photo-1517690623533-ca77a9a4b402?w=1080&h=1350&fit=crop&q=80', 'Federico Beccari / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1773398348702-500c3d26a6c1?w=1080&h=1350&fit=crop&q=80', 'Krists Luhaers / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1773398348532-0a1de5110a00?w=1080&h=1350&fit=crop&q=80', 'Krists Luhaers / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1609650793481-55b352ac866a?w=1080&h=1350&fit=crop&q=80', 'Josh Hild / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1670863929583-02ab504a20a7?w=1080&h=1350&fit=crop&q=80', 'Evgeni Adutskevich / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1768817158433-996252a724e4?w=1080&h=1350&fit=crop&q=80', 'Jorgen Hendriksen / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1641243422073-19d43790277f?w=1080&h=1350&fit=crop&q=80', 'Valerie Sidorova / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1734115861523-971b65914ad3?w=1080&h=1350&fit=crop&q=80', 'Anastasia Zolotukhina / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1676363707718-eabe464ca9ae?w=1080&h=1350&fit=crop&q=80', 'Amir Hossein / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1768157691833-5a78740b08d7?w=1080&h=1350&fit=crop&q=80', 'Artem Balashevsky / Unsplash'),
  ('natt', 'https://images.unsplash.com/photo-1678644776128-b67a7333da41?w=1080&h=1350&fit=crop&q=80', 'Dainius N. / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1648518520687-34a14d251b10?w=1080&h=1350&fit=crop&q=80', 'Abhishek Chadha / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1705989920768-6282fceb875a?w=1080&h=1350&fit=crop&q=80', 'Kristina Kutleša / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1671162554308-e115750b675c?w=1080&h=1350&fit=crop&q=80', 'Irinie Lee / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1671538856570-9d9dd3019186?w=1080&h=1350&fit=crop&q=80', 'Krists Luhaers / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1671538856577-44bf9f38db99?w=1080&h=1350&fit=crop&q=80', 'Krists Luhaers / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1704815610663-29af5fc2caf3?w=1080&h=1350&fit=crop&q=80', 'Josie Weiss / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1549752448-38f4d94420f5?w=1080&h=1350&fit=crop&q=80', 'Yuriy Bogdanov / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1431036101494-66a36de47def?w=1080&h=1350&fit=crop&q=80', 'Aaron Wilson / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1550410649-03ef59e80730?w=1080&h=1350&fit=crop&q=80', 'Graeme Cross / Unsplash'),
  ('bro', 'https://images.unsplash.com/photo-1612133343699-9158db10230d?w=1080&h=1350&fit=crop&q=80', 'Roman Datsiuk / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1590644267900-f588cd20c4fc?w=1080&h=1350&fit=crop&q=80', 'Gabe Pierce / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1684208082606-6642bfca28ec?w=1080&h=1350&fit=crop&q=80', 'Anna Mircea / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1793090759927-7f76d9720663?w=1080&h=1350&fit=crop&q=80', 'Luke Merrill / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1794846326724-4d46361d3f61?w=1080&h=1350&fit=crop&q=80', 'Julia Taubitz / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1686066236876-20a804745301?w=1080&h=1350&fit=crop&q=80', 'Corey Simoneau / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1600827546667-238df0816f6b?w=1080&h=1350&fit=crop&q=80', 'Donnie Rosie / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1680411220178-6cd0ad1abc2e?w=1080&h=1350&fit=crop&q=80', 'Ethan Hrabovski / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1647025474776-c90770f0e294?w=1080&h=1350&fit=crop&q=80', 'Manoj Balotia / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1744491929180-4edcd35f09c2?w=1080&h=1350&fit=crop&q=80', 'Daniil Korbut / Unsplash'),
  ('vilt', 'https://images.unsplash.com/photo-1626387000449-53a0baffe2da?w=1080&h=1350&fit=crop&q=80', 'Alex Rerh / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1641524085517-424aa4fc82f1?w=1080&h=1350&fit=crop&q=80', 'Kumiko Shimizu / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1677168356322-375ed23738fe?w=1080&h=1350&fit=crop&q=80', 'Caleb Minear / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1767021352836-f014b5b9ca8e?w=1080&h=1350&fit=crop&q=80', 'Geo T / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1773129526268-1cd90b32cc01?w=1080&h=1350&fit=crop&q=80', 'MIROV / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1772401750351-3dd6b48bb64c?w=1080&h=1350&fit=crop&q=80', 'Anastasiya Badun / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1512761100422-a269698c86c6?w=1080&h=1350&fit=crop&q=80', 'Eddy Tilmant / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1704906654369-091b259fc086?w=1080&h=1350&fit=crop&q=80', 'Annie S. / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1785801831324-7632c95d9eb3?w=1080&h=1350&fit=crop&q=80', 'Zhou Fang / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1609264516311-706afaf3d80e?w=1080&h=1350&fit=crop&q=80', 'Josh Hild / Unsplash'),
  ('frost', 'https://images.unsplash.com/photo-1546860037-3e4aaac0f98c?w=1080&h=1350&fit=crop&q=80', 'Daniel J. Schwarz / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1657307913178-97cb5a4d0cd7?w=1080&h=1350&fit=crop&q=80', 'Yvette S / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1760836395760-9831facb4754?w=1080&h=1350&fit=crop&q=80', 'Erik Mclean / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1730514782439-cd0e4b763483?w=1080&h=1350&fit=crop&q=80', 'fr0ggy5 / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1559674697-aea453b06ea9?w=1080&h=1350&fit=crop&q=80', 'Frank Albrecht / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1753030148904-16130157a3e5?w=1080&h=1350&fit=crop&q=80', 'Rob Wingate / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1753030148890-56e451016a0f?w=1080&h=1350&fit=crop&q=80', 'Rob Wingate / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1760836395800-a6d6d7e6e774?w=1080&h=1350&fit=crop&q=80', 'Erik Mclean / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1760836395767-d469a16b7f21?w=1080&h=1350&fit=crop&q=80', 'Erik Mclean / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1704937869374-2d2e4e5ff925?w=1080&h=1350&fit=crop&q=80', 'Joan / Unsplash'),
  ('dack', 'https://images.unsplash.com/photo-1521853056524-aca372bffae7?w=1080&h=1350&fit=crop&q=80', 'Kevin Clyde Berbano / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1536825591064-574efec257f2?w=1080&h=1350&fit=crop&q=80', 'Isaac Mehegan / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1619741982598-7cb8a7959476?w=1080&h=1350&fit=crop&q=80', 'Ravi Palwe / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1764347923709-fc48487f2486?w=1080&h=1350&fit=crop&q=80', 'William Hadley / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1758411898021-ef0dadaaa295?w=1080&h=1350&fit=crop&q=80', 'Erik Mclean / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1518613457753-943af5077db6?w=1080&h=1350&fit=crop&q=80', 'Anton Murygin / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1593465678160-f99a8371fcf6?w=1080&h=1350&fit=crop&q=80', 'Eugene Chystiakov / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1666739165788-ad4146aad813?w=1080&h=1350&fit=crop&q=80', 'Noelle Rebekah / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1568225738236-9905545aa783?w=1080&h=1350&fit=crop&q=80', 'Samuel Sng / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1520046045453-547e1175391e?w=1080&h=1350&fit=crop&q=80', 'Talles Alves / Unsplash'),
  ('appen', 'https://images.unsplash.com/photo-1585433013633-75f802e06715?w=1080&h=1350&fit=crop&q=80', 'Erik Mclean / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1597220542065-dbd32fb169f9?w=1080&h=1350&fit=crop&q=80', 'Michael Heuser / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1608050819323-87a1f3f617ba?w=1080&h=1350&fit=crop&q=80', 'M G / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1670686189004-3f824f40027e?w=1080&h=1350&fit=crop&q=80', 'Benjamin Brunner / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1547105114-5ab20c2a12ac?w=1080&h=1350&fit=crop&q=80', 'Marcel Walter / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1768551552901-0c00f045721d?w=1080&h=1350&fit=crop&q=80', 'Robin van Holst / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1771773638952-d7c87e5a6858?w=1080&h=1350&fit=crop&q=80', 'Arlind Photography / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1543291271-ae293542f450?w=1080&h=1350&fit=crop&q=80', 'Colton Sturgeon / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1759477444232-eb4ea0731c8e?w=1080&h=1350&fit=crop&q=80', 'Sergey Kuznetsov / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1764267704249-28b350a02cf5?w=1080&h=1350&fit=crop&q=80', 'Seljan Salim / Unsplash'),
  ('familj', 'https://images.unsplash.com/photo-1779509599241-13e4af2fa01d?w=1080&h=1350&fit=crop&q=80', 'Henry St.Martin / Unsplash')
ON CONFLICT (tema, url) DO NOTHING;

ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS tema text;
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_tema_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_tema_check CHECK (tema IN ('vintervag', 'natt', 'bro', 'vilt', 'frost', 'dack', 'appen', 'familj'));

-- Varje tips som inte är postat får ett tema; det egna fotot står kvar och används bara om temat tas bort.
UPDATE social_tips s SET tema = v.tema
FROM (VALUES
  ('Bron fryser först', 'bro'),
  ('Runt noll är farligast', 'vintervag'),
  ('Klar natt, hal morgon', 'frost'),
  ('Håll längre avstånd', 'vintervag'),
  ('Vinterdäck från 1 december', 'dack'),
  ('Skrapa hela rutan', 'frost'),
  ('Mörkt, halt och vilt', 'vilt'),
  ('De stora resdagarna i jul', 'vintervag'),
  ('Nu finns Halkvakt för Android', 'appen'),
  ('Spara vägarna du kör ofta', 'appen'),
  ('Tipsa en vän direkt i appen', 'familj'),
  ('Säg vad du tycker', 'appen'),
  ('Rösten säger till innan du är där', 'appen'),
  ('Tyst när det är lugnt', 'natt'),
  ('Inget konto, ingen inloggning', 'appen'),
  ('Se läget i ditt län', 'vintervag'),
  ('Färskt väglag under hela resan', 'vintervag'),
  ('Någon du känner som kör tidigt?', 'natt'),
  ('Långt att köra i jul?', 'familj'),
  ('Nytt körkort i familjen?', 'familj'),
  ('Dela med dem du vill ska komma hem', 'familj'),
  ('Kolla Halkvakt innan du åker', 'vintervag'),
  ('Du väljer vad Halkvakt varnar för', 'appen'),
  ('Nu varnar Halkvakt innan du kör', 'natt'),
  ('Fokusera på vägen, Halkvakt håller koll', 'appen')
) AS v (rubrik, tema)
WHERE s.rubrik = v.rubrik AND s.status IN ('forslag', 'godkand') AND s.tema IS NULL;

-- 2. Sant eller falskt. Admin ritar frågan och svaret som två bilder i storyformat; Malin postar dem själv från telefonen med
--    Instagrams omröstning, eftersom Instagrams API inte kan sätta en omröstning på en story. Inget postas av flödet.
CREATE TABLE IF NOT EXISTS social_santfalskt (
  id bigserial PRIMARY KEY,
  pastaende text NOT NULL CHECK (length(pastaende) BETWEEN 1 AND 140),
  sant boolean NOT NULL,
  forklaring text NOT NULL CHECK (length(forklaring) BETWEEN 1 AND 260),
  kalla text NOT NULL CHECK (length(kalla) BETWEEN 1 AND 80),
  kalla_url text CHECK (kalla_url ~ '^https://\S+$'),
  tema text NOT NULL DEFAULT 'vintervag' CHECK (tema IN ('vintervag', 'natt', 'bro', 'vilt', 'frost', 'dack', 'appen', 'familj')),
  visa_bild boolean NOT NULL DEFAULT true,
  bakgrund text,
  status text NOT NULL DEFAULT 'forslag' CHECK (status IN ('forslag', 'godkand', 'postad', 'slangd')),
  foreslagen_av text NOT NULL DEFAULT '',
  skapad timestamptz NOT NULL DEFAULT now(),
  andrad timestamptz,
  andrad_av text,
  godkand timestamptz,
  godkand_av text,
  postad timestamptz,
  postad_av text,
  CHECK (status NOT IN ('godkand', 'postad') OR godkand IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS social_santfalskt_status_idx ON social_santfalskt (status, godkand);

-- Startbanken: tio påståenden som Claude läst hos källan 9/12. Påståendena är formulerade som det många tror.
INSERT INTO social_santfalskt (pastaende, sant, forklaring, kalla, kalla_url, tema, foreslagen_av)
SELECT p, s, f, k, u, t, 'startbanken' FROM (VALUES
  ('Det kan inte bli halt när bilens termometer visar plusgrader.', false, 'Vägbanan kan vara kallare än luften. Fukt på vägen kan frysa till is fast termometern visar plus.', 'Trafikverket', 'https://www.trafikverket.se/om-oss/nyheter/lansnyheter/stockholm/2025/2025-11/pa-glid-nej-sa-jobbar-vi-mot-halka-i-stockholmstrakten/', 'frost'),
  ('Broar fryser ofta före vägen runt omkring.', true, 'Broar och viadukter kyls både ovanifrån och underifrån. De är särskilt utsatta för halka, liksom skuggiga partier nära vatten.', 'Trafikverket', 'https://www.trafikverket.se/om-oss/nyheter/lansnyheter/varmland/2026/risk-for-halt-vaglag-i-varmlands-lan--kor-forsiktigt/', 'bro'),
  ('Halkan är farligast när det är riktigt kallt, som minus 15 grader.', false, 'Den förrädiska svarthalkan uppstår ofta när vägytan är kall och fuktig, kring noll grader.', 'Trafikverket', 'https://www.trafikverket.se/om-oss/nyheter/lansnyheter/vastra-gotaland/2026/risken-for-svarthalka-narmar-sig-i-vastsverige--kor-forsiktigt/', 'vintervag'),
  ('En fyrhjulsdriven bil bromsar kortare på is.', false, 'Fyrhjulsdrift ger bättre grepp när du gasar, men bilen bromsar inte bättre. Den kan dölja hur halt det är.', 'Folksam', 'https://www.vibilagare.se/nyheter/hogre-skaderisk-med-4wd', 'vintervag'),
  ('Du måste ringa 112 efter en viltolycka, även om djuret springer iväg.', true, 'Det gäller även om djuret inte ser skadat ut. Märk också ut platsen på den sida av vägen där djuret försvann.', 'Polisen', 'https://polisen.se/lagar-och-regler/trafik-och-fordon/viltolyckor/', 'vilt'),
  ('Viltolyckor sker oftast mitt på dagen.', false, 'Vilt rör sig mest i gryning och skymning, och på vintern sammanfaller det med pendlingen till och från jobbet.', 'Trafikverket', 'https://www.trafikverket.se/viltolyckor', 'vilt'),
  ('Dubbdäck får användas när som helst på året.', false, 'Dubbdäck är tillåtna 1 oktober–15 april. Utanför den tiden bara om det är eller väntas bli vinterväglag.', 'Polisen', 'https://polisen.se/lagar-och-regler/trafik-och-fordon/vinter--och-sommardack/', 'dack'),
  ('Det räcker att skrapa ett titthål i vindrutan.', false, 'Dålig sikt kan räknas som vårdslöshet i trafik och ge dagsböter. I värsta fall ryker körkortet.', 'SVT', 'https://www.svt.se/nyheter/inrikes/snoig-bil-ge-hoga-boter', 'frost'),
  ('Du kan få böter för snö på biltaket.', true, 'Snö och is som blåser av kan skada bilarna bakom. Föraren är skyldig att ta bort det.', 'SVT', 'https://www.svt.se/nyheter/inrikes/snoig-bil-ge-hoga-boter', 'frost'),
  ('Frosthalka är vanligast tidigt på morgonen efter en klar och kall natt.', true, 'Då fryser luftens fukt på den kalla vägbanan, också på vägar utan snö.', 'SMHI', 'https://www.smhi.se/kunskapsbanken/meteorologi/vaderprognoser/trafikvader', 'natt')
) AS v (p, s, f, k, u, t)
WHERE NOT EXISTS (SELECT 1 FROM social_santfalskt x WHERE x.pastaende = v.p);

ALTER TABLE social_bilder ENABLE ROW LEVEL SECURITY;
ALTER TABLE social_santfalskt ENABLE ROW LEVEL SECURITY;

-- Låst dubbelt: RLS utan policy och REVOKE. Bara service_role (admin och admin-mcp) och flödets egen anslutning når tabellerna.
REVOKE ALL ON TABLE social_bilder, social_santfalskt FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE social_bilder, social_santfalskt FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE social_bilder, social_santfalskt FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT ALL ON TABLE social_bilder TO service_role;
    GRANT ALL ON TABLE social_santfalskt TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE social_bilder_id_seq TO service_role;
    GRANT USAGE, SELECT, UPDATE ON SEQUENCE social_santfalskt_id_seq TO service_role;
  END IF;
END $$;
