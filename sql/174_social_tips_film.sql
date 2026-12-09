-- 174: ett tips kan ha en film av appens skärmar (marknadsforing/filmer.mjs), som postas som reel på Instagram och Facebook i
-- stället för bilden (DECISIONS #1087). X och kvittot behåller bilden. Idempotent.
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS film text;
ALTER TABLE social_tips DROP CONSTRAINT IF EXISTS social_tips_film_check;
ALTER TABLE social_tips ADD CONSTRAINT social_tips_film_check CHECK (film IN ('rosten', 'varningar', 'planera', 'kommun'));

-- De fyra förslagen om appen (sql/171) får var sin film, om ingen har valt något annat.
UPDATE social_tips s SET film = v.film
FROM (VALUES
  ('Fokusera på vägen, Halkvakt håller koll', 'rosten'),
  ('Du väljer vad Halkvakt varnar för', 'varningar'),
  ('Kolla Halkvakt innan du åker', 'planera'),
  ('Nu varnar Halkvakt innan du kör', 'kommun')
) AS v (rubrik, film)
WHERE s.rubrik = v.rubrik AND s.status = 'forslag' AND s.film IS NULL;
