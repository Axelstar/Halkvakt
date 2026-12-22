-- 210: våra egna besök på halkvakt.se räknas bort hela dygnet (Bengt 22/12: "du måste slå av så att våra interna sökningar på
-- viltflikarna inte räknas in i statistiken över besök på sajten"; DECISIONS #1174). Idempotent.
-- Sedan dataskyddet (#900) läser och skriver sajten ingenting i besökarens webbläsare, så en enhet kan inte bära en markering från
-- sida till sida. I stället räcker en enda visning som är märkt som vår: adressen har ?oss=1, eller sidan visas i Claude-appens
-- webbläsare (assets/besok.js i halkvakt-karta skickar då o: 1, och funktionen besok sparar oss = true). Utlösaren här sprider
-- märkningen till dagsbesökarens alla rader, de tidigare och de som kommer. Dagsbesökaren är en hash av dygnets salt, IP-adressen
-- och webbläsaren, så märkningen gäller samma webbläsare på samma nät till midnatt. Statistiken räknar redan bort oss = true
-- (besok_stat, vilt_besok), och adminen visar hur många visningar som räknats bort.
-- Ett tomt besokare (ingen IP eller inget salt) sprider aldrig något.
-- TILLBAKA: DROP TRIGGER besok_oss_dygnet ON besok; DROP FUNCTION besok_oss_dygnet(); DROP INDEX besok_oss_idx;
--           raderna som märkts står kvar med oss = true.

CREATE INDEX IF NOT EXISTS besok_oss_idx ON public.besok (besokare) WHERE oss;

CREATE OR REPLACE FUNCTION public.besok_oss_dygnet() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
BEGIN
  IF NEW.besokare = '' THEN
    RETURN NEW;
  END IF;
  IF NEW.oss THEN
    UPDATE public.besok SET oss = true WHERE besokare = NEW.besokare AND NOT oss AND ts > now() - interval '2 days';
  ELSIF EXISTS (SELECT 1 FROM public.besok WHERE besokare = NEW.besokare AND oss) THEN
    NEW.oss := true;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.besok_oss_dygnet() FROM PUBLIC;

DROP TRIGGER IF EXISTS besok_oss_dygnet ON public.besok;
CREATE TRIGGER besok_oss_dygnet BEFORE INSERT ON public.besok FOR EACH ROW EXECUTE FUNCTION public.besok_oss_dygnet();

-- Det som redan står: varje dagsbesökare som har en märkt rad blir märkt på alla sina rader.
UPDATE public.besok b SET oss = true
FROM (SELECT DISTINCT besokare FROM public.besok WHERE oss AND besokare <> '') o
WHERE b.besokare = o.besokare AND NOT b.oss;
