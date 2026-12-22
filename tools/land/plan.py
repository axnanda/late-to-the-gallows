#!/usr/bin/env python3
"""plan.py: turns research/woods-plan.json + biomes-index.png into src/land-plan.js (small, no fetch needed at bake time)."""
import json, sys, base64, numpy as np
from PIL import Image
R, OUT = sys.argv[1], sys.argv[2]
d = json.load(open(R + '/woods-plan.json')); r1 = lambda P: [[round(a, 1), round(b, 1)] for a, b in P]
B = np.array(Image.open(R + '/biomes-index.png')); print(B.shape, np.unique(B))
# rock country (biome 4) as a 128 x 128 grid of 16 m cells: share of the cell 0..15, run-length packed
def grid(mask, n=128):
    m = mask[:1024, :1024].astype(float).reshape(n, 1024 // n, n, 1024 // n).mean((1, 3)); q = np.round(m * 15).astype(int).ravel(); out = []; i = 0
    while i < len(q):
        j = i
        while j < len(q) and q[j] == q[i] and j - i < 255: j += 1
        out += [int(q[i]), j - i]; i = j
    return base64.b64encode(bytes(out)).decode()
P = dict(streams={k: r1(v) for k, v in d['streams'].items()}, trails={k: r1(v) for k, v in d['trails'].items()}, walls={k: r1(v) for k, v in d['walls'].items()},
         mud=[[m['x'], m['z'], m['r'], m['name']] for m in d['mud']], pond=d['beaver_pond'], bog=d['great_bog'], culverts=d['culverts'], cut=d['polygons']['cut_over'], sugar=d['polygons']['sugar_bush'], ledge=grid(B == 4), wet=grid((B == 9) | (B == 1)), hemlock=grid(B == 2), top=grid(B == 3))
open(OUT, 'w').write('// Made by tools/land/plan.py from the map of the woods: lines, places and coarse masks (128 x 128 cells of 16 m, run-length packed). Metres, x east, z south.\nexport const PLAN = ' + json.dumps(P, separators=(',', ':')) + ';\n')
