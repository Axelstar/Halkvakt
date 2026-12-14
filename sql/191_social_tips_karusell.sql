-- 191: a tip with a film can be posted as a carousel instead of a reel (DECISIONS #1130, Malin 14/12): each of the film's parts
-- is its own slide on Instagram, a picture where nothing moves and a short film where something does, so that the viewer swipes
-- on at their own pace. Facebook gets the parts as photos in one post and X the first four (their APIs take only pictures in a
-- post with several). Only meaningful with a film. Idempotent.
ALTER TABLE social_tips ADD COLUMN IF NOT EXISTS karusell boolean NOT NULL DEFAULT false;

-- The first one (Malin 14/12): tip 24, Fokusera på vägen, whose film rosten went by too fast as a reel.
UPDATE social_tips SET karusell = true
WHERE rubrik = 'Fokusera på vägen, Halkvakt håller koll' AND film = 'rosten' AND status = 'forslag';
