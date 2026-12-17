-- 205: tips 33 slängs, Malin tycker att siffran kan missförstås (17/12, DECISIONS #1155). Idempotent. Bara om det fortfarande är ett förslag.
UPDATE social_tips SET status = 'slangd' WHERE id = 33 AND rubrik = 'Nästan 3 000 skadas varje jul- och nyårshelg' AND status = 'forslag';
