#!/usr/bin/env python3
"""Marks nobody built with boards: summit cairn, heap of field stones, stone-lined spring, the bars in the long wall. Laid stone by stone and put into data/farm/places.json.gz (again and again without harm).
   python3 tools/export/marks.py data/farm/places.json.gz        read afterwards by tools/cook_farm.py like everything else"""
import gzip, json, math, sys
TAU = 2 * math.pi
def h(a, b=0, c=0):
    x = (a * 374761393 + b * 668265263 + c * 2147483647 + 144665) & 0xffffffff; x = ((x ^ x >> 13) * 1274126177) & 0xffffffff; x = ((x ^ x >> 16) * 2246822519) & 0xffffffff; return ((x ^ x >> 13) & 0xffffff) / 0x1000000
def mul(p, q): return [p[3]*q[0]+p[0]*q[3]+p[1]*q[2]-p[2]*q[1], p[3]*q[1]-p[0]*q[2]+p[1]*q[3]+p[2]*q[0], p[3]*q[2]+p[0]*q[1]-p[1]*q[0]+p[2]*q[3], p[3]*q[3]-p[0]*q[0]-p[1]*q[1]-p[2]*q[2]]
def quat(x, y, z): return mul(mul([0, math.sin(y/2), 0, math.cos(y/2)], [math.sin(x/2), 0, 0, math.cos(x/2)]), [0, 0, math.sin(z/2), math.cos(z/2)])
def r4(v): return [round(x, 4) for x in v]
def rock(L, at, size, yaw=0., rx=0., rz=0., look=0): L.append(['rock', 'stone', look, *r4(at), *r4(size), *r4(quat(rx, yaw, rz)), 0])
def cairn():
    L = []; H = 1.62; R = lambda y: .24 + .72 * (1 - y / H) ** .82; y = -.10; k = 0; turn = 0.
    while y < H - .12:                                                      # courses of flat stones, every one across the joint below, each ring a little further in
        f = max(0, y / H); t = .235 - .085 * f; r = R(max(0, y + t * .4)); n = max(3, round(TAU * r / (.40 - .10 * f))); turn += math.pi / n + (h(k, 1) - .5) * .3; w = [.7 + .6 * h(k * 40 + i, 2) for i in range(n)]; a0 = 0
        for i in range(n):
            da = w[i] / sum(w) * TAU; a = turn + a0 + da / 2; s = k * 40 + i; deep = .30 + .14 * h(s, 4); rr = r - deep * .46 + (h(s, 5) - .5) * .075; a0 += da
            rock(L, [math.sin(a) * rr, y + t / 2 + (h(s, 6) - .5) * .05, math.cos(a) * rr], [da * r * 1.16, t * (1.12 + .34 * h(s, 3)), deep], a + (h(s, 7) - .5) * .35, -.10 + (h(s, 8) - .5) * .22, (h(s, 9) - .5) * .2, s % 3)
        y += t * .90; k += 1
    for i, (a, b) in enumerate([([0, .22, 0], [1.25, .8, 1.2]), ([.02, .72, 0], [.92, .7, .9]), ([0, 1.16, .02], [.55, .62, .55])]): rock(L, a, b, i * 2, look=2)
    rock(L, [.02, H + .02, 0], [.40, .14, .32], .6, .05, -.06); rock(L, [.01, H + .22, .02], [.19, .36, .15], 1.1, .07, .10, 1)
    for i in range(9): a = i / 9 * TAU + h(i, 1, 2) * .6; d = 1.02 + .42 * h(i, 2, 2) ** 1.6; s = .15 + .2 * h(i, 3, 2); rock(L, [math.sin(a) * d, s * .16, math.cos(a) * d], [s * 1.35, s * .8, s], h(i, 4, 2) * TAU, (h(i, 5, 2) - .5) * .4, (h(i, 6, 2) - .5) * .4, i % 3)
    return L
def heap():
    L = []; hx, hz = 3.1, 1.25; top = lambda x, z: .78 * max(0, 1 - (x / hx) ** 2 * .75 - (z / hz) ** 2 * .8)
    for i in range(17): a = i * 2.399; d = math.sqrt((i + .5) / 17); s = .62 + .62 * h(i, 1, 3) * (1 - d * .45); rock(L, [math.cos(a) * d * hx * .92, s * .10, math.sin(a) * d * hz * .92], [s * 1.2, s * .72, s * .95], h(i, 2, 3) * TAU, (h(i, 3, 3) - .5) * .4, (h(i, 4, 3) - .5) * .4, i % 3)
    for i in range(34): a = i * 2.399 + .7; d = math.sqrt((i + .5) / 34) * .86; x = math.cos(a) * d * hx * .86; z = math.sin(a) * d * hz * .86; s = .26 + .32 * h(i, 5, 3) ** 1.4; rock(L, [x, top(x, z) + s * .05, z], [s * 1.25, s * .74, s], h(i, 6, 3) * TAU, (h(i, 7, 3) - .5) * .7, (h(i, 8, 3) - .5) * .7, i % 3)
    for i in range(12): a = h(i, 1, 4) * TAU; d = 1.08 + .5 * h(i, 2, 4); s = .16 + .24 * h(i, 3, 4); rock(L, [math.cos(a) * d * hx, s * .10, math.sin(a) * d * hz], [s * 1.3, s * .75, s], h(i, 4, 4) * TAU, (h(i, 5, 4) - .5) * .5, (h(i, 6, 4) - .5) * .5, i % 3)
    return L
def basin():
    L = []
    for i in range(13): a = .52 + i / 12 * (TAU - 1.04); s = .40 + .26 * h(i, 1, 5); r = 1.16 + (h(i, 2, 5) - .5) * .16; rock(L, [math.sin(a) * r, -.02 + (h(i, 3, 5) - .5) * .07, math.cos(a) * r], [s * 1.05, .44 + .18 * h(i, 4, 5), s * .85], a + (h(i, 5, 5) - .5) * .5, (h(i, 6, 5) - .5) * .24, (h(i, 7, 5) - .5) * .24, i % 3)
    for i in range(9): a = .9 + i / 8 * (TAU - 1.4); s = .24 + .16 * h(i, 1, 6); rock(L, [math.sin(a) * .92, -.20, math.cos(a) * .92], [s * 1.2, .24, s], a, look=2)
    rock(L, [-1.55, .02, .62], [.95, .20, .66], 1.25, 0, .03); rock(L, [.42, -.12, 1.52], [.80, .17, .52], .3, .05); rock(L, [1.72, .02, .35], [.55, .42, .5], .8, 0, .1, 1); rock(L, [.1, .10, -1.78], [1.15, .72, .85], .4, 0, .08); return L
def bars():
    L = []; g = lambda x: .17 * x                                           # the ground falls to the west here
    for x, lean in ((-1.45, .035), (1.45, -.05)): L.append(['box', 'stone', 1, *r4([x, g(x) + .52, 0]), .24, 1.75, .21, *r4(quat(.02, .1 * x, lean)), 0])
    for i, (y, dz) in enumerate(((.42, .13), (.80, .12))): L.append(['log', 'wood', 3, *r4([.02 * i, y + .02, dz]), .085, 3.25, .085, *r4(mul(quat(0, .03 - .05 * i, math.atan(.17) * .7), quat(0, 0, math.pi / 2))), 0])
    L.append(['log', 'wood', 3, *r4([.35, g(.35) + .05, -.85]), .08, 3.2, .08, *r4(mul(quat(0, .22, math.atan(.17)), quat(0, 0, math.pi / 2))), 0])
    for i in range(16): x = (1.95 + (i % 8) * .42) * (1 if i < 8 else -1); s = .42 + .3 * h(i, 1, 7); rock(L, [x, g(x) + s * .24 + (.38 if i % 2 else 0) * (1 - abs(x) / 6.5), (h(i, 2, 7) - .5) * .3], [s * 1.2, s * .72, s], h(i, 3, 7) * TAU, (h(i, 4, 7) - .5) * .3, (h(i, 5, 7) - .5) * .3, i % 3)
    return L
MARKS = [('cairn', cairn, -5, 463.69, -311, .4), ('stoneheap', heap, -61, 296.05, 465, 0), ('stonebasin', basin, 19.4, 303.99, 178.6, math.radians(-40)), ('bars', bars, -112.8, 297.36, 283.3, 0)]
if __name__ == '__main__':
    f = sys.argv[1]; d = json.load(gzip.open(f)); names = {m[0] for m in MARKS}; d['things'] = [t for t in d['things'] if t['id'] not in names]
    for id_, make, x, y, z, yaw in MARKS:
        d['bps'][id_] = {'name': id_, 'tags': ['stone'], 'looks': [[0, [], 0, .35], [0, [], 0, .15], [0, [], 0, .6], [0, [], 0, .3]], 'parts': make(), 'bonds': [], 'links': [], 'doors': [], 'hold': 0}
        d['things'].append({'id': id_, 'bp': id_, 'x': x, 'y': y, 'z': z, 'yaw': yaw, 'kind': 'wall'}); print(id_, len(d['bps'][id_]['parts']))
    with open(f, 'wb') as o, gzip.GzipFile(fileobj=o, mode='wb', mtime=0, compresslevel=9) as g: g.write(json.dumps(d, separators=(',', ':'), ensure_ascii=False).encode())
