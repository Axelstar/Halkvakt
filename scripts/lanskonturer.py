"""The 21 county outlines for the morning report's maps (marknadsforing/svep-mall/lanskonturer.json, DECISIONS #1142).

The municipalities in data/kommuner/kommuner.json merged per county (the first two digits of the municipality code).
Run once when that file changes: pip install shapely && python3 scripts/lanskonturer.py
"""
import json
from collections import defaultdict
from pathlib import Path

from shapely.geometry import Polygon
from shapely.ops import unary_union

ROT = Path(__file__).resolve().parent.parent
MIN_DEL = 0.004   # islands smaller than this share of the county's largest part are left out: they are specks in a 300 px map

lan = defaultdict(list)
for k in json.loads((ROT / "data/kommuner/kommuner.json").read_text())["kommuner"]:
    for ring in k["p"]:
        # A small buffer closes the slivers between municipalities that were simplified on their own.
        lan[int(k["k"][:2])].append(Polygon(ring).buffer(0.004, join_style=2))
ut = {}
for kod, ytor in sorted(lan.items()):
    yta = unary_union(ytor).buffer(-0.004, join_style=2)
    delar = sorted(getattr(yta, "geoms", [yta]), key=lambda p: -p.area)
    ut[kod] = [[[round(x, 3), round(y, 3)] for x, y in p.exterior.simplify(0.002).coords]
               for p in delar if p.area >= MIN_DEL * delar[0].area]
assert len(ut) == 21, len(ut)
fil = ROT / "marknadsforing/svep-mall/lanskonturer.json"
fil.write_text(json.dumps(ut, separators=(",", ":")) + "\n")
print(fil.stat().st_size, {k: (len(v), sum(map(len, v))) for k, v in ut.items()})
