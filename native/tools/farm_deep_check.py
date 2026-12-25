#!/usr/bin/env python3
"""Does anything stand in a doorway of the halls, in the lift's doors or in the crawl?   python3 tools/farm_deep_check.py     (from the plan, 20 seconds, no pack)
A body of 60 cm and 1.75 m goes straight through the middle of every opening, half a metre before and behind it too. What touches it is written down. Ends with 1 if there is something."""
import gzip, json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
def turn_back(q, v):
    x, y, z, w = -q[0], -q[1], -q[2], q[3]; t = (2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])); return (v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0])
def main():
    import farm_deep, farm_fill, farm_more, farm_yard
    doc = json.load(gzip.open('data/farm/places.json.gz')); farm_more.mend(doc); more = farm_fill.fill(farm_yard.extend(doc, 'data'), doc, 'data', lambda *a: 0); d = farm_deep.extend(doc, 'data', more); world = []
    for t in doc['things']:
        c, s = math.cos(t['yaw']), math.sin(t['yaw']); b = doc['bps'][t['bp']]
        if t['bp'][:1] != 'd' and t['id'] != 'house': continue
        for p in b['parts']:
            if p[3] is None or max(p[6:9]) < .06 or min(p[6:9]) <= .006 and p[1] == 'painted': continue
            tags = b['looks'][p[2]][1]
            if 'leaf' in tags: continue
            world.append((t['x'] + p[3] * c + p[5] * s, t['y'] + p[4], t['z'] - p[3] * s + p[5] * c, c, s, p, math.dist((0, 0, 0), p[6:9]) / 2, t['id'], tags))
    bad = 0
    def go(name, a, b, tall=1.75, r=.27, foot=.22):
        nonlocal bad; n = max(1, int(math.dist(a, b) / .12)); seen = {}
        for i in range(n + 1):
            P = [a[k] + (b[k] - a[k]) * i / n for k in range(3)]
            for X, Y, Z, c, s, p, R, of, tags in world:
                if abs(X - P[0]) > R + r or abs(Z - P[2]) > R + r or Y - R > P[1] + tall or Y + R < P[1]: continue
                for k in range(8):
                    dx, dy, dz = P[0] - X, P[1] + foot + r * .3 + (tall - foot - r * .6) * k / 7 - Y, P[2] - Z; q = p[9:13] if len(p) > 12 else (0, 0, 0, 1); e = turn_back(q, (dx * c - dz * s, dy, dx * s + dz * c))
                    if math.sqrt(sum(max(abs(e[m]) - p[6 + m] / 2, 0) ** 2 for m in range(3))) < r and abs(P[1] + foot + (tall - foot) * k / 7 - P[1] - tall / 2) < tall: seen[id(p)] = (of, p[0], p[1], [round(X, 2), round(Y - P[1], 2), round(Z, 2)], [round(v, 2) for v in p[6:9]]); break
        for v in seen.values(): bad += 1; print(f'{name:26s}', *v)
    room = lambda x, z, v: any(q is not v and not q.gate and q.x0 < x < q.x1 and q.z0 < z < q.z1 and q.at(z) - .5 < v.y0 + .6 < q.at(z) + q.h for q in d.V)
    for v in d.V:
        if not v.gate or v.h < 1.6 or not v.layer or getattr(v, 'window', 0): continue
        x, z, y = (v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2, v.y0; ns = room(x, v.z0 - .2, v) and room(x, v.z1 + .2, v); go(v.door[0] if v.door else f'opening {x:.0f} {z:.0f} level {v.layer}', (x, y, v.z0 - .5) if ns else (v.x0 - .5, y, z), (x, y, v.z1 + .5) if ns else (v.x1 + .5, y, z))
    go('lift 1', (-136., 291.5, 400.2), (-138.6, 291.5, 400.2)); go('lift 2', (-136., 284.5, 400.2), (-138.6, 284.5, 400.2)); go('lift 3', (-136., 272.5, 400.2), (-138.6, 272.5, 400.2))
    go('the crawl', (-135.6, 284.5, 378.), (-147.9, 284.5, 378.), .56, .22, .24)
    print('nothing in the way' if not bad else f'{bad} things in the way'); return bad
if __name__ == '__main__': sys.exit(1 if main() else 0)
