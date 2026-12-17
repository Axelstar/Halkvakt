-- 202: inforeelen heter nu "Halka som halka, eller?" (Malin 17/12, DECISIONS #1150). Idempotent. Bara ett förslag ändras.
UPDATE social_tips SET rubrik = 'Reel: Halka som halka, eller?',
  text = replace(text, 'Hur många olika sorters halka finns det? Det finns fyra:', 'Halka som halka, eller? Det finns 4 sorter, och alla syns inte:'),
  text_ig = replace(text_ig, 'Hur många olika sorters halka finns det? Det finns fyra:', 'Halka som halka, eller? Det finns 4 sorter, och alla syns inte:')
WHERE film = 'i1' AND status = 'forslag' AND rubrik = 'Reel: Hur många olika sorters halka finns det?';
