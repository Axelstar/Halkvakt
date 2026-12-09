-- 177: ingen mening börjar med Och i tipsens förslag (Malin 9/12, FÖRSLAG DECISIONS #1091). Idempotent: replace hittar inget andra gången.
-- Bara förslag; ett godkänt tips ändras inte utan ett nytt godkännande.
UPDATE social_tips SET
  underrad = replace(underrad, ' Och hur tidigt.', ' Du väljer även hur tidigt.'),
  text = replace(replace(text, '. Och under resan säger', '. Under resan säger'), 'Och låt Halkvakt hålla koll', 'Låt Halkvakt hålla koll'),
  text_ig = replace(replace(text_ig, '. Och under resan säger', '. Under resan säger'), 'Och låt Halkvakt hålla koll', 'Låt Halkvakt hålla koll')
WHERE status = 'forslag'
  AND (underrad LIKE '% Och hur tidigt.%' OR text LIKE '%. Och under resan säger%' OR text LIKE '%Och låt Halkvakt hålla koll%'
    OR text_ig LIKE '%. Och under resan säger%' OR text_ig LIKE '%Och låt Halkvakt hålla koll%');
