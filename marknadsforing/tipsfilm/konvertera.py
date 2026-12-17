# Converts the design canvas's film scenes (the artifact *Videos about Halkvakt*, its files project/Film-<name>.dc.html) into the
# templates block DC in tipsfilm/film.html (DECISIONS #1127). Run after a change on the canvas:
#   python3 marknadsforing/tipsfilm/konvertera.py <folder with the Film-*.dc.html files> [scene …]
# With scenes named, only those are converted and the others stay as they are in film.html.
# The canvas's uploads (/_blob/<id>) are mapped to pictures in the repo (BLOB). Malmö's start page, the author's own position, is
# replaced by Göteborg's, and the overlays drawn for Malmö's map are dropped (Malin 10/12: the repo is public).
import re, json, sys, os
HAR = os.path.dirname(os.path.abspath(__file__))
KALLA, VALDA = sys.argv[1], sys.argv[2:]
MALMO = ('76c8be9a9b2d6b73d8991e257b6d984a', '4c72731a3fc4f4865daa3df344fdf239')
FIL = {'varningar-slut': 'varningar-slut-forslag-C'}   # a scene whose file on the canvas has another name
PB = '../../docs/produktbok/'
BLOB = {
 'd8e8ac6266a25b2d5cbd5c364162a66a': './goteborg-start.png',
 '76c8be9a9b2d6b73d8991e257b6d984a': './goteborg-start.png',
 '4c72731a3fc4f4865daa3df344fdf239': './goteborg-start.png',
 '0aa0d8ea784db3f02b5ee6a4aa9262a5': './varna-for-alla.png',
 'e771b1eb3a67e642f6bb9ea4e9b94879': './vinterkvall.jpg',   # Maxim Shklyaev / Pexels
 '08431b09e5b8f229ed176cf88e19a9e2': PB + 'ios-1049-kommunbladet.png',
 '23bb663c7040f0115666d6803a66c94a': './lista-goteborg.png',
 '3bd61ced00e62822ff1c500958b30550': './till-are-goteborg.png',
 '7866ac0c4f66a1eb1ea666bbe2cf2e68': PB + 'ios-1050-sok-are.png',
 '7e67f16df28e669e467dd00faa29536f': 'https://images.unsplash.com/photo-1679659349490-1bd6269ec1b7?w=1630&h=1920&fit=crop&q=80',
 '94674e8176462ca54c4165231e46c9ae': './forvarning.png',
 'a1a43dce7ffa1e134c16ccbe643a062b': PB + 'ios-1049-start-med-alltid.png',
 'c2623b05939abbe2894a2c06df08e6c4': PB + 'ios-1041-installningar.png',
}
def ta_bort_div(s, borjan):
    i = s.find(borjan)
    while i >= 0:
        d, j = 0, i
        for m in re.finditer(r'<div\b|</div>', s[i:]):
            d += 1 if m.group() == '<div' else -1
            if d == 0: j = i + m.end(); break
        s = s[:i] + s[j:]
        i = s.find(borjan)
    return s
def konv(namn, sid):
    src = open(os.path.join(KALLA, f'Film-{FIL.get(namn, namn)}.dc.html')).read()
    stil = '\n'.join(re.findall(r'<style>(.*?)</style>', src, re.S))
    stil = re.sub(r'(?m)^\s*(body|a|a:hover)\{[^}]*\}\s*$', '', stil)
    rot = src.split('</helmet>', 1)[1].split('</x-dc>', 1)[0].strip()
    m = re.search(r'renderVals\(\)\s*\{', src)
    i = m.end(); d = 1; j = i
    while d:
        c = src[j]; d += (c == '{') - (c == '}'); j += 1
    kropp = src[i:j - 1].replace('this.', 'self.')
    if any(b in rot for b in MALMO):   # Malmö: the Göteborg start page has its own map, dots and rows
        rot = re.sub(r'<div style="position: absolute; left: \d+px; top: \d+px; width: 14px; height: 14px; border-radius: 50%; background: #FFC94A"></div>', '', rot)
        rot = ta_bort_div(rot, '<div style="position: absolute; left: 478px; top: 726px; width: 36px')
        rot = ta_bort_div(rot, '<div style="position: absolute; left: 0; right: 0; top: 940px; height: 236px')
        rot = ta_bort_div(rot, '<div style="position: absolute; left: 20px; right: 20px; top: 210px; height: 68px')
        rot = rot.replace('left: 118px; top: 333px; width: 375px; height: 125px', 'left: 306px; top: 345px; width: 277px; height: 102px')
    for b, p in BLOB.items():
        rot = rot.replace('/_blob/' + b, p)
    for fel, ratt in (('inställnignar', 'inställningar'), ('kör .<', 'kör.<')): rot = rot.replace(fel, ratt)   # typos on the canvas
    assert '_blob/' not in rot, namn
    ny = lambda x: re.sub(r'\bhv-([a-z0-9]+)\b', lambda m: f'hv-{m.group(1)}-{sid}', x)
    rot, stil, kropp = ny(rot), ny(stil), ny(kropp)
    rot = re.sub(r'\s*hint-placeholder-(?:val|count)="[^"]*"', '', rot)
    return {'html': rot, 'css': stil.strip(), 'vals': kropp.strip()}
SCENER = ['rosten-0','rosten-1s','rosten-2','rosten-3','rosten-1','varningar-0','varningar-1','varningar-2','varningar-3',
          'planera-0','planera-1','planera-2','planera-4','planera-5','kommun-0','kommun-1a','kommun-1b','kommun-1','kommun-2','varningar-slut']
p = os.path.join(HAR, 'film.html')
html = open(p).read()
a = html.index('<!-- DC: '); b = html.index('</script>', a) + len('</script>\n')
ut = json.loads(html[html.index('const DC = ', a) + len('const DC = '):html.rindex(';', a, b)].replace('<\\/', '</')) if VALDA else {}
for k, n in enumerate(SCENER):
    if not VALDA or n in VALDA: ut[n] = konv(n, 's' + str(k))
# rosten-1s: the car moves between the phases instead of jumping (the canvas used a CSS transition); whole km/h.
if not VALDA or 'rosten-1s' in VALDA:
  v = ut['rosten-1s']['vals']
  v2 = v.replace('bilX: ["40px", "40px", "250px", "640px"][f],', 'bilX: (40 + (t < 20 ? 0 : t < 30 ? (t - 20) / 10 * 210 : 210 + Math.min(1, (t - 30) / 10) * 390)) + "px",')
  v2 = v2.replace('fart: String(fartNu),', 'fart: String(Math.round(fartNu)),')
  assert v2 != v; ut['rosten-1s']['vals'] = v2
js = 'const DC = ' + json.dumps(ut, ensure_ascii=False, indent=1) + ';\n'
html = html[:a] + "<!-- DC: the canvas's scenes, written by tipsfilm/konvertera.py; do not edit by hand. -->\n<script>\n" + js.replace('</', '<\\/') + '</script>\n' + html[b:]
open(p, 'w').write(html)
print('film.html:', len(ut), 'scener')
