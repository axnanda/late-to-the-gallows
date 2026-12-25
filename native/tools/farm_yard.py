"""The compound round the old farm: what WARDEN's people put up in the fields since spring. Called by cook_farm.py after farm_more: adds blueprints, things, rooms, doors, ladders, hides, cover, rounds, spots, cables,
walls and floors for the walkers (blocks WALL and FLOR), scanned furniture (block PROP, drawn by src/farm/props.cpp) and the places of finds and papers (spots "find.*", "read.*", used by src/mission/yard.cpp).
Every building is made of boards, sheets and nails like the old ones, so everything breaks. Local y 0 = the finished floor. North is -z."""
import math, zlib
from farm_more import Adder, turn
def h01(*k): return (zlib.crc32(repr(('yard', *k)).encode()) & 0xffffff) / 0xffffff
def qm(a, b): return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
RED = ('#73382c', '#612f25', '#793f33'); TRIM = '#cfcabb'; WHITE = ('#d6d1c3', '#cbc6b8', '#dad6ca'); OLIVE = ('#5d6459', '#585f55', '#626a5e'); GREY = ('#83867e', '#7b7e77', '#8a8d85'); DARK = '#2a2d2e'; STEEL = '#8d918f'; ORANGE = '#c9661f'; YELLOW = '#c9a227'; BLUEISH = ('#5b6a74', '#54626b', '#61717c')
SKIN = {  # kind, material, how wide, how high, how thick, tags
    'boards': ('plank', 'wood', .235, 3.3, .022, []), 'clap': ('plank', 'wood', 2.3, .21, .020, []), 'tin': ('sheet', 'sheetmetal', .92, 2.75, .004, ['ribbed']), 'insul': ('panel', 'aluminium', 1.15, 3.1, .05, []),
    'ply': ('plate', 'plywood', 1.22, 2.44, .012, ['in']), 'plaster': ('plate', 'concrete', 1.4, 3., .014, ['in']), 'block': ('box', 'concrete', .8, .4, .19, []), 'inboards': ('plank', 'pine', 2.4, .185, .018, ['in']), 'glass': ('glass', 'glass', .92, 1.25, .006, [])}
def cuts(a, b, step, edges):
    e = [a] + sorted(x for x in set(round(x, 4) for x in edges) if a + .02 < x < b - .02) + [b]; out = []
    for p, q in zip(e, e[1:]): n = max(1, math.ceil((q - p) / step - .02)); out += [(p + (q - p) * k / n, p + (q - p) * (k + 1) / n) for k in range(n)]
    return out
def cells(a, b, c, d, du, dv, holes, stagger=0.):
    """a wall or a floor cut into boards that leave the holes open"""
    out = []
    for k, (u0, u1) in enumerate(cuts(a, b, du, [x for h in holes for x in h[:2]])):
        m = (u0 + u1) / 2; free = [(c, d)]
        for h in holes:
            if h[0] < m < h[1]: free = [q for lo, hi in free for q in ((lo, min(hi, h[2])), (max(lo, h[3]), hi)) if q[1] - q[0] > .015]
        for lo, hi in free: out += [(u0, u1, v0, v1) for v0, v1 in cuts(lo, hi, dv, [lo + dv * .5] if stagger and k % 2 and hi - lo > dv else [])]
    return out
class Hut(Adder):
    ALL = {}
    def __init__(s, id, title, at, yaw=0., tags=('building',), kind='house', sound='shed', **more):
        super().__init__(dict(name=title, tags=list(tags), looks=[], parts=[], bonds=[], links=[], doors=[], hold=.9)); s.id, s.at, s.yaw, s.kind, s.sound, s.more = id, at, yaw, kind, sound, more; s.f = []; s.nav, s.floors, s.rooms, s.climbs, s.hides, s.cover, s.spots, s.props, s.lids = [], [], [], [], [], [], [], [], []; Hut.ALL[id] = s; s.n = 0
    # ---- frames inside frames: furniture is written round its own middle
    def push(s, x, y, z, yaw=0.): s.f.append(s.world_of(x, y, z, yaw)); return s
    def pop(s): s.f.pop()
    def world_of(s, x, y, z, yaw=0.):
        if not s.f: return (x, y, z, yaw)
        X0, Y0, Z0, a = s.f[-1]; c, q = math.cos(a), math.sin(a); return (X0 + x * c + z * q, Y0 + y, Z0 - x * q + z * c, a + yaw)
    def add(s, kind, mat, look, at, size, q=(0, 0, 0, 1), on=None, strong=2500):
        if s.f: x, y, z, a = s.world_of(*at); at = (x, y, z); q = qm([0, math.sin(a / 2), 0, math.cos(a / 2)], q) if a else q
        return super().add(kind, mat, look, at, size, tuple(round(v, 5) for v in q), on, strong)
    def c(s, colour, *tags, paint=.25, age=.35): return s.look(colour, list(tags), paint, age)
    def glow(s, x, y, z, sx, sy, sz, colour='#ffe0b0', tag='bulb', mat='glass', **k): return s.add('glass' if mat == 'glass' else 'box', mat, s.look(colour, ['in', 'thing', tag, 'fine'], 0, .05), (x, y, z), (sx, sy, sz), **k)
    def tube(s, x, y, z, yaw=0., wire=0.):
        """a fluorescent fitting under a ceiling, hung on two wires when there is height"""
        s.push(x, y, z, yaw); h = s.add('box', 'painted', s.c('#c9ccc8', 'in', 'thing', paint=.05, age=.3), (0, 0, 0), (1.30, .055, .15)); s.glow(-.31, -.042, 0, .60, .026, .026, '#eef4ff', on=[h]); s.add('glass', 'glass', s.c('#d9dcd8', 'in', 'thing', 'fine'), (.33, -.042, 0), (.58, .024, .024), on=[h])
        if wire:
            for u in (-.5, .5): s.add('pipe', 'wire', s.c('#1c1d1e', 'in', 'thing', 'fine'), (u, wire / 2, 0), (.006, wire, .006), on=[h])
        s.pop(); return h
    def lamp(s, x, y, z, drop=.5):
        k = s.c('#2f4a3a', 'in', 'thing', paint=.1); r = s.add('pipe', 'wire', s.c('#161718', 'in', 'thing', 'fine'), (x, y + drop / 2 + .09, z), (.010, drop, .010)); h = s.add('cone', 'painted', k, (x, y + .06, z), (.34, .14, .34), on=[r]); s.glow(x, y - .02, z, .075, .075, .075, on=[h]); return h
    def wall_lamp(s, x, y, z, yaw):
        s.push(x, y, z, yaw); a = s.add('pipe', 'steel', s.c(DARK, 'thing', 'fine'), (0, .06, -.12), (.022, .022, .24)); h = s.add('cone', 'painted', s.c('#3c4a42', 'thing', paint=.15), (0, .04, -.27), (.30, .12, .30), on=[a]); s.glow(0, -.03, -.27, .08, .08, .08, on=[h]); s.pop()
    # ---- shells
    def boxnav(s, x0, x1, z0, z1, y0, y1, flags=0): x, y, z, a = s.world_of((x0 + x1) / 2, y0, (z0 + z1) / 2); s.nav.append((x, z, a, (x1 - x0) / 2, (z1 - z0) / 2, y0 + (s.f[-1][1] if s.f else 0), y1 + (s.f[-1][1] if s.f else 0), flags))
    def base(s, x0, x1, z0, z1, down=1.5, mat='stone', t=.42):
        """the foundation: sticks in the ground, its top just under the floor"""
        L = s.c(0, 'foot', age=.45); L2 = s.c(0, 'foot', age=.7)
        for ax, at, a, b in (('x', z0, x0, x1), ('x', z1, x0, x1), ('z', x0, z0, z1), ('z', x1, z0, z1)):
            for k, (u0, u1) in enumerate(cuts(a - (t / 2 if ax == 'x' else 0), b + (t / 2 if ax == 'x' else 0), .95 if mat == 'stone' else 2.4, [])):
                for r, (v0, v1) in enumerate(cuts(-down, -.03, .45 if mat == 'stone' else 2, [])):
                    j = .05 * (h01(s.id, ax, at, k, r) - .5) if mat == 'stone' else 0; m = (u0 + u1) / 2; sz = (u1 - u0 - .012, v1 - v0 - .008, t + j); s.add('box', mat, L if (k + r) % 3 else L2, (m, (v0 + v1) / 2, at) if ax == 'x' else (at, (v0 + v1) / 2, m), sz if ax == 'x' else (sz[2], sz[1], sz[0]), on=[])
    def floor(s, x0, x1, z0, z1, what='slab', holes=(), y=0., foot=True, nav=True, colour=0, along='z'):
        H = [(h[0], h[1], h[2], h[3]) for h in holes]; tags = ['in'] + (['foot'] if foot else []); ids = []
        if what == 'slab': du, dv, kind, mat, t = 2.4, 2.4, 'plate', 'concrete', .14
        elif what == 'grate': du, dv, kind, mat, t = .3, 2.4, 'plank', 'steel', .03
        elif what == 'ply': du, dv, kind, mat, t = 1.22, 2.44, 'plate', 'plywood', .02
        else: du, dv, kind, mat, t = .19, 3.2, 'plank', 'wood', .032
        for k, (a, b, c, d) in enumerate(cells(x0, x1, z0, z1, du, dv, H, 1) if along == 'z' else [(c, d, a, b) for a, b, c, d in cells(z0, z1, x0, x1, du, dv, [(h[2], h[3], h[0], h[1]) for h in H], 1)]):
            g = .006 if what != 'grate' else .05; L = s.look(colour or ('#7b7770', '#74716a', '#827e76')[int(h01(s.id, 'slab', k) * 2.99)], tags, .3, round(.1 + .3 * h01(s.id, 'fl', k), 1)) if what == 'slab' else s.look(colour, tags, .5 if colour else 0, round(.35 + .3 * h01(s.id, 'fl', k), 1)); ids.append(s.add(kind, mat, L, ((a + b) / 2, y - t / 2, (c + d) / 2), (b - a - (g if along == 'z' else .004), t, d - c - (.004 if along == 'z' else g)), on=[]))
        if nav: s.floors.append((x0, x1, z0, z1, y))
        return ids
    def wall(s, ax, at, u0, u1, y0, y1, out, skin='boards', lining=None, holes=(), colour=RED, inside=WHITE, stud=1.25, frame=('beam', 'wood'), age=.45, nav=True, th=.12, paint=.35, room=4):
        """ax: the way it runs. holes: (u0, u1, v0, v1, what) with what = door, win, open, board. Gives the numbers of its studs"""
        P = lambda u, y, w: (u, y, at + w) if ax == 'x' else (at + w, y, u); S = lambda l, h, t: (l, h, t) if ax == 'x' else (t, h, l); fr = s.c('#4d5557' if frame[1] == 'steel' else 0, 'dry', 'deep', paint=.25, age=.5); H = [h[:4] for h in holes]; studs, beams = [], []; doors = [h for h in H if h[2] < y0 + .12]
        if skin == 'block': th = 0
        if th:
            for lo, hi, _, _ in cells(u0, u1, 0, 1, 4., 9, [(h[0], h[1], -1, 2) for h in doors]): beams.append(s.add(*frame, fr, P((lo + hi) / 2, y0 + .05, 0), S(hi - lo, .10, th), on=[k for k, p in enumerate(s.P) if 'foot' in s.b['looks'][p[2]][1] and abs(p[4] + p[7] / 2 - y0) < .25 and math.dist(p[3:6:2], P((lo + hi) / 2, 0, 0)[::2]) < max(2.2, (hi - lo) / 2)][:4], strong=40000))
            top = [s.add(*frame, fr, P((lo + hi) / 2, y1 - .06, 0), S(hi - lo, .12, th), on=[], strong=40000) for lo, hi in cuts(u0, u1, 4.8, [])]
            for a_, b_ in zip(top, top[1:]): s.b['bonds'].append([a_, b_, 'auto', *P(u0, y1, 0), .01, 15000])
            us = sorted({round(x, 3) for x in [u0 + th / 2, u1 - th / 2] + [e for h in holes for e in (h[0] - .05, h[1] + .05) if u0 < e < u1] + [q for _, q in cuts(u0, u1, stud, [])]})
            for u in us:
                if any(h[0] - .04 < u < h[1] + .04 for h in H): continue
                if studs and u - studs[-1][0] < .22: continue
                on = [i for i in top if abs(s.P[i][3 if ax == 'x' else 5] - u) <= s.P[i][6 if ax == 'x' else 8] / 2 + .1][:1] + [i for i in beams if abs(s.P[i][3 if ax == 'x' else 5] - u) <= s.P[i][6 if ax == 'x' else 8] / 2 + .1][:1]; studs.append((u, s.add(*frame, s.c('#4d5557' if frame[1] == 'steel' else 0, 'dry', 'deep', 'leg', paint=.25, age=.5), P(u, (y0 + y1) / 2 - .01, 0), S(.09, y1 - y0 - .22, th), on=on, strong=42000)))
            for h in holes:
                for v in (h[2], h[3]):
                    if y0 + .2 < v < y1 - .2: s.add(*frame, fr, P((h[0] + h[1]) / 2, v + (.05 if v == h[3] else -.05), 0), S(h[1] - h[0] + .1, .10, th), on=[i for u, i in studs if abs(u - h[0]) < .3 or abs(u - h[1]) < .3][:2], strong=16000)
        near = lambda u, n=2: [i for _, i in sorted((abs(q - u), i) for q, i in studs)[:n]]
        for side, sk, col in ((1, skin, colour), (-1, lining, inside)):
            if not sk: continue
            kind, mat, du, dv, t, tags = SKIN[sk]; col = col if isinstance(col, (tuple, list)) else (col,); tg = ['face', 'skin', 'far+' if out > 0 else 'far-'] + tags if side > 0 else ['in'] + [x for x in tags if x != 'in']; last = {}
            for k, (a, b, c, d) in enumerate(cells(u0 - (th / 2 + t if side > 0 and sk != 'block' else 0), u1 + (th / 2 + t if side > 0 and sk != 'block' else 0), y0 - (.12 if side > 0 and sk not in ('block', 'glass') else 0), y1, du, dv, [(h[0], h[1], h[2] - (.2 if h[2] < y0 + .05 else 0), h[3]) for h in H], sk == 'block')):
                r = h01(s.id, ax, at, k, side); L = s.look(col[int(r * len(col) * .999)] if sk != 'block' or colour not in (0, (0,)) else 0, tg, round(paint + .15 * h01(k, s.id), 1) if mat != 'concrete' or side < 0 else (.4 if colour else 0), round(max(.05, age + .3 * (r - .5)), 1)); g = -.014 if sk == 'block' else .004 if mat != 'glass' else .03   # blocks lie in mortar: no light between them
                if mat == 'glass': L = s.c(0, 'face', age=.3)
                i = s.add(kind, mat, L, P((a + b) / 2, (c + d) / 2, out * side * (th / 2 + t / 2) if sk != 'block' else 0), S(b - a - g, d - c - (g if mat != 'wood' or sk == 'clap' else 0) + (.02 if sk == 'clap' else 0), t), on=near((a + b) / 2) if th else last.get(round((a + b), 1), [])[-1:], strong=4000 if th else 60000); last.setdefault(round((a + b), 1), []).append(i)
                if sk == 'block' and i and k and abs(s.P[i - 1][4] - s.P[i][4]) > .1 and math.dist(s.P[i][3:6], s.P[i - 1][3:6]) < 1: s.b['bonds'].append([i - 1, i, 'auto', *s.P[i][3:6], .03, 40000])
        for h in holes:
            if len(h) > 4 and h[4] == 'win': s.window(ax, at, h, out, th or .19, near, P, S)
            if len(h) > 4 and h[4] == 'board':
                for k in range(int((h[3] - h[2]) / .24)): s.add('plank', 'pine', s.c(0, 'face', age=.6), P((h[0] + h[1]) / 2, h[2] + .12 + k * .24, out * (th / 2 + .03)), S(h[1] - h[0] + .25, .19, .022), turn(Z if ax == 'x' else X, .08 * (h01(s.id, k, h[0]) - .5)), on=near((h[0] + h[1]) / 2))
            if len(h) > 4 and h[4] in ('win', 'door', 'trim'):
                T = s.c(TRIM if skin != 'tin' and skin != 'insul' and skin != 'block' else DARK, 'face', paint=.4, age=.5); m = 'wood' if skin in ('boards', 'clap') else 'steel'
                for u in (h[0] - .05, h[1] + .05): s.add('plank', m, T, P(u, (max(h[2], y0 - .02) + h[3]) / 2, out * ((th or .19) / 2 + .033)), S(.11, h[3] - max(h[2], y0 - .02) + .1, .022), on=near(u))
                s.add('plank', m, T, P((h[0] + h[1]) / 2, h[3] + .07, out * ((th or .19) / 2 + .036)), S(h[1] - h[0] + .3, .14, .026), on=near((h[0] + h[1]) / 2))
        if nav:
            for lo, hi, _, _ in cells(u0, u1, 0, 1, 99, 9, [(h[0], h[1], -1, 2) for h in doors]): s.boxnav(*((lo, hi, at - .12, at + .12) if ax == 'x' else (at - .12, at + .12, lo, hi)), y0 - .3, y1, 0)
        return studs
    def window(s, ax, at, h, out, th, near, P, S):
        a, b, c, d = h[:4]; F = s.c(TRIM, 'face', paint=.5, age=.5); m = near((a + b) / 2); n = max(1, round((b - a) / .75)); r = max(1, round((d - c) / .9)); fr = [s.add('beam', 'wood', F, P(u, (c + d) / 2, out * .02), S(.05, d - c, .06), on=m) for u in [a + (b - a) * k / n for k in range(n + 1)]]
        for k in range(r + 1): fr.append(s.add('beam', 'wood', F, P((a + b) / 2, c + (d - c) * k / r, out * .02), S(b - a, .045, .055), on=fr[:2]))
        for i in range(n):
            for k in range(r):
                if h01(s.id, a, i, k) < .06: continue                                                  # a pane that is gone
                s.add('glass', 'glass', s.c(0, 'face', age=.35), P(a + (b - a) * (i + .5) / n, c + (d - c) * (k + .5) / r, out * .02), S((b - a) / n - .045, (d - c) / r - .04, .005), on=[fr[i], fr[i + 1]], strong=400)
        s.add('plank', 'wood', F, P((a + b) / 2, c - .02, out * (th / 2 + .05)), S(b - a + .2, .03, .12), on=m)
    def door(s, name, ax, at, u0, u1, y0, y1, out, how='hinge', side=0, locked=0, colour='#4c5249', mat='steel', swing=1, vis=False, open_=0., axis=None):
        """how: hinge (side 0 = hung at u0, 1 = at u1), slide (side 0 = goes toward u0). swing 1 = opens outward"""
        P = lambda u, y, w=0.: (u, y, at + w) if ax == 'x' else (at + w, y, u); S = lambda l, h, t: (l, h, t) if ax == 'x' else (t, h, l); w, hgt = u1 - u0, y1 - y0; um, ym = (u0 + u1) / 2, (y0 + y1) / 2; L = s.look(colour, ['leaf', 'face', 'far2', 'n' + name], .25, .35); L2 = s.look(DARK, ['leaf', 'n' + name], .3, .4); off = out * (.115 if how == 'slide' else .0); post = s.nearest(P(u0 if side == 0 else u1, ym, 0)); t = .05
        if mat == 'wood':
            ids = [s.add('plank', 'wood', L, P((a + b) / 2, ym, off), S(b - a - .005, hgt - .02, .026), on=[]) for a, b in cuts(u0 + .012, u1 - .012, .2, [])]; bars = [s.add('plank', 'wood', L2 if False else s.look(TRIM, ['leaf', 'n' + name], .5, .5), P(um, y0 + f * hgt, off + out * .024), S(w - .04, .15, .022), on=ids) for f in (.09, .5, .92)]; main = bars[2]
        else:
            main = s.add('panel', 'steel' if how != 'slide' else 'sheetmetal', L if how != 'slide' else s.look(colour, ['leaf', 'face', 'ribbed', 'far2', 'n' + name], .3, .4), P(um, ym if not vis else y0 + hgt * .3, off), S(w - .02, hgt - .02 if not vis else hgt * .6 - .02, t if how != 'slide' else .02), on=[]); n = [s.add('beam', 'steel', L2, P(um, y0 + f * hgt, off + out * (.0 if how != 'slide' else .03)), S(w - .03, .09, t + .012 if how != 'slide' else .04), on=[main]) for f in ((.04, .96) if hgt < 3 else (.03, .33, .66, .97))]
            if how == 'slide':
                for u in cuts(u0, u1, 1.3, [])[1:]: s.add('beam', 'steel', L2, P(u[0], ym, off + out * .03), S(.08, hgt - .04, .038), on=[main])
            if vis: g = s.add('glass', 'glass', s.look(0, ['leaf', 'n' + name], 0, .2), P(um, y0 + hgt * .78, off), S(w - .16, hgt * .3, .008), on=[n[1]]); [s.add('beam', 'steel', L2, P(u, y0 + hgt * .78, off), S(.08, hgt * .36, t), on=[n[1], main]) for u in (u0 + .06, u1 - .06)]
        hu = u1 - .1 if side == 0 else u0 + .1
        for sg in (1, -1): s.add('handle', 'steel', s.look('#9a9c98', ['leaf', 'fine', 'n' + name], .1, .3), P(hu, y0 + 1.02, off + sg * .055), S(.022, .24 if how == 'slide' else .13, .03), on=[main], strong=600)
        if how == 'hinge': hinge = P(u0 if side == 0 else u1, ym, 0); a = axis or [0, 1, 0]; lim = [-2, 112] if swing > 0 else [-112, 2]; f = (1 if side == 0 else -1) * (1 if ax == 'x' else -1) * out; lim = [-2, 108] if f * swing < 0 else [-108, 2]
        else: hinge = P(um, y1, off); d = -1 if side == 0 else 1; a = [d, 0, 0] if ax == 'x' else [0, 0, d]; lim = [-(w - .05), 0]
        if s.f: x, y, z, yw = s.world_of(*hinge); hinge = (x, y, z)
        hinge = [round(v, 3) for v in hinge]; s.b['links'].append(dict(a=main, b=post, type=how, at=hinge, axis=a, limit=lim, motor=3 if how == 'hinge' else 60)); s.b['doors'].append(dict(name=name, type=how, limit=lim, at=hinge, axis=a, locked=locked)); s.lids.append((name, open_)); return main
    def lid(s, name, x, z, y, w, locked=0):
        """a hatch in a floor, hung at its north side"""
        L = s.look('#3d4448', ['leaf', 'n' + name], .3, .5); E = s.look(YELLOW, ['leaf', 'n' + name], .3, .6); post = s.nearest((x, y - .05, z - w / 2 - .1)); m = s.add('plate', 'steel', L, (x, y + .012, z), (w - .03, .016, w - .03), on=[]); [s.add('beam', 'steel', E, (x, y + .026, z + d), (w - .05, .012, .07), on=[m]) for d in (-w / 2 + .08, 0, w / 2 - .08)]; s.add('handle', 'steel', E, (x, y + .06, z + w / 2 - .2), (.24, .03, .03), on=[m])
        at = [round(v, 3) for v in (x, y + .01, z - w / 2)]; s.b['links'].append(dict(a=m, b=post, type='hinge', at=at, axis=[1, 0, 0], limit=[-105, 0], motor=3)); s.b['doors'].append(dict(name=name, type='hinge', limit=[-105, 0], at=at, axis=[1, 0, 0], locked=locked))
        F = s.c('#4d5557', 'in', 'foot', paint=.4, age=.6)
        for q, sz in (((x - w / 2 - .06, y + .01, z), (.12, .05, w + .24)), ((x + w / 2 + .06, y + .01, z), (.12, .05, w + .24)), ((x, y + .01, z - w / 2 - .06), (w, .05, .12)), ((x, y + .01, z + w / 2 + .06), (w, .05, .12))): s.add('beam', 'steel', F, q, sz, on=[])
    def nearest(s, at): x, y, z, _ = s.world_of(*at); return min((i for i, p in enumerate(s.P) if 'leaf' not in s.b['looks'][p[2]][1]), key=lambda i: s.gap(s.P[i], (x, y, z)), default=0)
    def gable(s, x0, x1, z0, z1, h, rise, over=.45, skin='tin', colour=('#6b6e6c', '#646765', '#727573'), ends=('boards', RED), holes=(), step=2.4, tie=True, ceiling=None, end_holes=((), ()), sky=(), frame=('beam', 'wood')):
        """a roof whose ridge runs along z. holes: (side -1|1, z0, z1, from ridge s0 to s1). sky: rows of clear sheets (side, z)"""
        m = (x0 + x1) / 2; half = (x1 - x0) / 2; full = half + over; a = math.atan2(rise, half); L = full / math.cos(a); top = h + rise; fr = s.c('#4d5557' if frame[1] == 'steel' else 0, 'dry', 'deep', 'rafter', paint=.3, age=.5); plates = [i for i, p in enumerate(s.P) if abs(p[4] - (h - .06)) < .02 and p[7] < .14]; raf = {}
        zs = [z0 + .06] + [z for _, z in cuts(z0, z1, step, [])][:-1] + [z1 - .06]
        for k, z in enumerate(zs):
            on = lambda x: sorted(plates, key=lambda i: s.gap(s.P[i], (x, h, z)))[:2]; r = []
            for sd in (-1, 1): r.append(s.add(*frame, fr, (m + sd * full / 2, top - rise * (full / 2) / half, z), (L, .16, .07), turn(Z, -sd * a), on=on(x1 if sd > 0 else x0) + r[:1], strong=60000)); raf.setdefault(sd, []).append((z, r[-1]))
            if tie and 0 < k < len(zs) - 1:
                t = s.add(*frame, fr, (m, h + .10, z), (x1 - x0 - .2, .16, .06), on=r + on(x0)[:1] + on(x1)[:1], strong=40000); s.add(*frame, fr, (m, h + rise * .5, z), (.10, rise - .25, .06), on=[t, *r], strong=20000)
                for sd in (-1, 1): s.rod('beam', frame[1], fr, (m + sd * .1, h + .25, z + .04), (m + sd * half * .5, h + rise * .5 - .12, z + .04), .07, on=[t, r[(sd + 1) // 2]], strong=9000)
        K, mat, du, dv, t, tg = SKIN[skin]; purl = {}
        for sd in (-1, 1):
            q = turn(Z, -sd * a); at = lambda d, up: (m + sd * (d * math.cos(a) + up * math.sin(a)), top - d * math.sin(a) + up * math.cos(a)); H = [(b0, b1, c0, c1) for w, b0, b1, c0, c1 in holes if w == sd]
            for d in [L * f for f in (.03, .28, .53, .78, .985)]:
                for u0, u1 in cuts(z0 - .3, z1 + .3, step * 1.5, [e for h_ in H for e in h_[:2]] if any(h_[2] < d < h_[3] for h_ in H) else []):
                    if any(h_[0] < (u0 + u1) / 2 < h_[1] and h_[2] < d < h_[3] for h_ in H): continue
                    x, y = at(d, .105); purl.setdefault(d, []).append((u0, u1, s.add('beam', 'wood', s.c(0, 'dry', 'deep', age=.55), (x, y, (u0 + u1) / 2), (.09, .05, u1 - u0 - .01), q, on=[i for _, i in sorted((abs(z - (u0 + u1) / 2), i) for z, i in raf[sd])[:3]], strong=9000)))
            for k, (u0, u1, d0, d1) in enumerate(cells(z0 - over * .7, z1 + over * .7, .0, L + .04, du, max(1.2, L / max(1, math.ceil(L / 3.4)) + .01), H)):
                x, y = at((d0 + d1) / 2, .135 + (.004 if d0 < .1 else 0)); clear = any(w == sd and abs((u0 + u1) / 2 - z) < .48 for w, z in sky) and d0 < L * .4; on = [i for d in purl for p0, p1, i in purl[d] if d0 - .1 < d < d1 + .1 and p0 < (u0 + u1) / 2 < p1][:4]; r = h01(s.id, sd, k)
                if clear: s.add('glass', 'glass', s.c('#cfd6cf', 'face', age=.6), (x, y, (u0 + u1) / 2), (d1 - d0 + .04, .008, u1 - u0 - .01), q, on=on, strong=900)
                else: s.add(K, mat, s.look(colour[int(r * len(colour) * .999)] if isinstance(colour, tuple) else colour, ['face', 'skin', *tg], round(.35 + .25 * r, 1), round(.35 + .3 * h01(k, sd), 1)), (x, y, (u0 + u1) / 2), (d1 - d0 + .05, t, u1 - u0 + (.02 if skin == 'tin' else -.01)), q, on=on, strong=1800)
            for z in (z0 - over * .7 - .02, z1 + over * .7 + .02): x, y = at(L / 2, .04); s.add('plank', 'wood', s.c(TRIM, 'face', paint=.45, age=.55), (x, y, z), (L + .02, .22, .025), q, on=[purl[d][0 if z < z1 else -1][2] for d in list(purl)[:4]])
        s.add('plate', 'sheetmetal', s.c(colour[0] if isinstance(colour, tuple) else colour, 'face', 'skin', paint=.4), (m, top + .16, (z0 + z1) / 2), (.34, .012, z1 - z0 + over * 1.3), on=[purl[d][0][2] for d in list(purl)[:1]]) if skin == 'tin' else None
        if ends:
            K, mat, du, dv, t, tg = SKIN[ends[0]]; cols = ends[1]
            for z, out, eh in ((z0, -1, end_holes[0]), (z1, 1, end_holes[1])):
                r = [i for zz, i in raf[-1] + raf[1] if abs(zz - z) < .2]
                for k, (u0, u1) in enumerate(cuts(x0 - .08, x1 + .08, du if du < .4 else .6, [e for h_ in eh for e in h_[:2]])):
                    mm = (u0 + u1) / 2; hi = top - rise * min(abs(u0 - m), abs(u1 - m)) / half + .02 if (u0 - m) * (u1 - m) > 0 else top; free = [(h - .02, max(h + .06, hi))]
                    for h_ in eh:
                        if h_[0] < mm < h_[1]: free = [q for lo, up in free for q in ((lo, min(up, h_[2])), (max(lo, h_[3]), up)) if q[1] - q[0] > .03]
                    for lo, up in free: s.add(K, mat, s.look(cols[int(h01(s.id, z, k) * len(cols) * .999)], ['face', 'skin', 'far+' if out > 0 else 'far-', *tg], .4, .5), (mm, (lo + up) / 2, z + out * (.06 + t / 2)), (u1 - u0 - .004, up - lo, t), on=r[:2], strong=3000)
        if ceiling:
            for a_, b_, c_, d_ in cells(x0 + .05, x1 - .05, z0 + .05, z1 - .05, 1.22, 2.44, []): s.add('plate', 'plywood' if ceiling == 'ply' else 'concrete', s.look(WHITE[1], ['in'], .6, .4), ((a_ + b_) / 2, h - .02, (c_ + d_) / 2), (b_ - a_ - .006, .014, d_ - c_ - .006), on=[i for i, p in enumerate(s.P) if p[2] == fr and abs(p[4] - h - .10) < .02 and abs(p[5] - (c_ + d_) / 2) < 2][:2], strong=1500)
        return raf
    def flat(s, x0, x1, z0, z1, h, fall=0., holes=(), parapet=.0, step=2.4, mat='tar', colour=OLIVE, ceiling=True, over=.12, legs=True):
        """a flat roof one walks on: beams, decking, felt. fall: how much lower it is at z1"""
        a = math.atan2(fall, z1 - z0); yy = lambda z: h - (z - z0) * math.tan(a); st = s.c('#5a6062', 'in', 'deep', 'rafter', paint=.3, age=.5); plates = [i for i, p in enumerate(s.P) if abs(p[4] - h) < fall + .4 and p[7] < .16 and p[1] in ('wood', 'steel') or p[0] == 'box' and p[1] == 'concrete' and p[4] > h - 1.2 - fall]; bm = []
        for _, z in [(0, z0 + .1)] + cuts(z0, z1, step, [])[:-1] + [(0, z1 - .1)]: bm.append((z, s.add('beam', 'steel', st, ((x0 + x1) / 2, yy(z) + .09, z), (x1 - x0, .18, .10), on=sorted(plates, key=lambda i: s.gap(s.P[i], (x0, h, z)))[:2] + sorted(plates, key=lambda i: s.gap(s.P[i], (x1, h, z)))[:2], strong=90000)))
        H = [(b[0], b[1], b[2], b[3]) for b in holes]; q = turn(X, a)
        for k, (a0, a1, c0, c1) in enumerate(cells(x0 - over, x1 + over, z0 - over, z1 + over, 1.25, step * 1.0, H)):
            m = (c0 + c1) / 2; on = [i for _, i in sorted((abs(z - m), i) for z, i in bm)[:2]]; d = s.add('sheet', 'sheetmetal', s.look(GREY[1], ['in', 'ribbed'], .35, .4), ((a0 + a1) / 2, yy(m) + .195, m), (a1 - a0 + .01, .006, c1 - c0 + .01), q, on=on, strong=12000); s.add('plate', 'tar' if mat == 'tar' else 'aluminium', s.look(0 if mat == 'tar' else GREY[0], ['face', 'skin'], 0, round(.4 + .3 * h01(s.id, 'r', k), 1)), ((a0 + a1) / 2, yy(m) + .24, m), (a1 - a0 - .004, .06, c1 - c0 - .004), q, on=[d] + on, strong=8000)
        T = s.c(colour[1], 'face', paint=.35)
        for ax, at, u0, u1 in (('x', z0 - over, x0 - over, x1 + over), ('x', z1 + over, x0 - over, x1 + over), ('z', x0 - over, z0, z1), ('z', x1 + over, z0, z1)):
            for a0, a1 in cuts(u0, u1, 2.4, []):
                m = (a0 + a1) / 2; y = yy(at if ax == 'x' else m) + .15 + parapet / 2; s.add('panel', 'aluminium', T, (m, y, at) if ax == 'x' else (at, y, m), (a1 - a0 - .004, .30 + parapet, .04) if ax == 'x' else (.04, .30 + parapet, a1 - a0 - .004), None or ((0, 0, 0, 1) if ax == 'x' else q), on=[i for _, i in sorted((abs(z - (at if ax == 'x' else m)), i) for z, i in bm)[:2]])
        return bm
    def steps(s, x, z, yaw, w=1.4, n=5, rise=.17, run=.30, mat='concrete'):
        """down from the floor to the ground: what is too deep stays under it. yaw 0 goes toward -z"""
        s.push(x, 0, z, yaw)
        for k in range(n): s.add('box', mat, s.c(0, 'foot', 'face', age=.5), (0, -rise * (k + 1) - .3 + .0, -run * (k + .5)), (w, .6, run + .01), on=[])
        s.pop()
    def ramp(s, x, z, yaw, w, long, drop, mat='concrete'): s.push(x, 0, z, yaw); a = math.atan2(drop, long); n = max(1, round(w / 2.4)); [s.add('plate', mat, s.c(0, 'foot', 'face', age=.55), (-w / 2 + w * (k + .5) / n, -drop / 2 - .11, -long / 2), (w / n - .012, .22, long / math.cos(a) + .06), turn(X, -a), on=[]) for k in range(n)]; s.pop()
    def ladder(s, x, z, y0, y1, yaw, w=.46, mat='steel'):
        """yaw: the way he looks while climbing. x, z: the ladder itself"""
        s.push(x, 0, z, yaw); c = s.c(STEEL if mat == 'steel' else 0, 'thing', paint=.15, age=.5); r = [s.rod('pipe', mat, c, (u, y0, 0), (u, y1 + .95, 0), .042) for u in (-w / 2, w / 2)]
        for k in range(int((y1 - y0) / .3) + 1): s.add('pipe', mat, c, (0, y0 + .22 + k * .3, 0), (w, .026, .026), on=r, strong=3500)
        s.pop(); f = s.world_of(x + math.sin(yaw) * .42, y0, z + math.cos(yaw) * .42, yaw); s.climbs.append((f[0], f[2], y0 + (s.f[-1][1] if s.f else 0), y1 + (s.f[-1][1] if s.f else 0), f[3], w))
    def rail(s, a, b, h=1.05, mats=('pipe', 'steel'), posts=2.2, colour=YELLOW, toe=True):
        c = s.c(colour, 'thing', paint=.35, age=.5); L = math.dist(a, b); n = max(1, round(L / posts)); P = [[a[i] + (b[i] - a[i]) * k / n for i in range(3)] for k in range(n + 1)]; ps = [s.add(mats[0], mats[1], c, (p[0], p[1] + h / 2, p[2]), (.045, h, .045)) for p in P]
        for k in range(n):
            for f in (h, h * .52): s.rod(mats[0], mats[1], c, (P[k][0], P[k][1] + f, P[k][2]), (P[k + 1][0], P[k + 1][1] + f, P[k + 1][2]), .04, on=[ps[k], ps[k + 1]])
    def bridge(s, a, b, w=1.0, posts=(), rails=(1, 1), legs=0.):
        """a catwalk from a to b (its top): two beams, gratings across, rails. legs: how deep to the ground at these shares of its length"""
        L = math.dist(a, b); d = [(b[i] - a[i]) / L for i in range(3)]; hx = math.hypot(d[0], d[2]); sx, sz = -d[2] / hx, d[0] / hx; yaw = math.atan2(-d[0], -d[2]); pitch = math.asin(d[1]); q = qm([0, math.sin(yaw / 2), 0, math.cos(yaw / 2)], turn(X, pitch)); B = s.c('#4d5557', 'thing', paint=.35, age=.55); bs = []
        for e in (-1, 1):
            n = max(1, math.ceil(L / 6)); bs.append([s.add('beam', 'steel', B, [a[i] + d[i] * L * (k + .5) / n + (sx, 0, sz)[i] * e * (w / 2 - .05) - (.12 if i == 1 else 0) for i in range(3)], (.07, .16, L / n), q, strong=60000) for k in range(n)])
            for u, v in zip(bs[-1], bs[-1][1:]): s.b['bonds'].append([u, v, 'auto', *s.P[v][3:6], .01, 60000])
        n = max(1, round(L / .62))
        for k in range(n): f = (k + .5) / n; j = min(len(bs[0]) - 1, int(f * len(bs[0]))); s.add('plate', 'steel', s.c('#6f7472', 'thing', 'ribbed' if k % 5 else 'face', paint=.45, age=round(.4 + .3 * h01(s.id, k), 1)), [a[i] + (b[i] - a[i]) * f - (.02 if i == 1 else 0) for i in range(3)], (w, .03, L / n - .025), q, on=[bs[0][j], bs[1][j]], strong=6000)
        for e, r in zip((-1, 1), rails):
            if r: s.rail([a[i] + (sx, 0, sz)[i] * e * (w / 2 - .02) for i in range(3)], [b[i] + (sx, 0, sz)[i] * e * (w / 2 - .02) for i in range(3)])
        for f, down in posts:
            p = [a[i] + (b[i] - a[i]) * f for i in range(3)]
            for e in (-1, 1): x, z = p[0] + sx * e * (w / 2 - .05), p[2] + sz * e * (w / 2 - .05); s.add('beam', 'steel', s.c('#4d5557', 'foot', 'leg', paint=.35, age=.6), (x, (p[1] - .2 - down) / 2, z), (.11, p[1] - .2 + down, .11), strong=90000); s.boxnav(x - .06, x + .06, z - .06, z + .06, -1, 3)
            for y0, y1 in ((.5, 3), (3, 5.5)):
                if p[1] > y1: s.rod('beam', 'steel', B, (p[0] - sx * (w / 2 - .05), y0, p[2] - sz * (w / 2 - .05)), (p[0] + sx * (w / 2 - .05), y1, p[2] + sz * (w / 2 - .05)), .05)
    def cable(s, pts, r=.022, colour='#17181a'):
        for a, b in zip(pts, pts[1:]): s.rod('pipe', 'rubber', s.c(colour, 'in', 'thing', 'fine'), a, b, r)
    # ---- what stands in rooms
    def seat(s, x, y, z): s.boxnav(x - .2, x + .2, z - .2, z + .2, y, y + .5, 4)
    def room(s, id, x0, x1, z0, z1, y0, y1, doors=(), sound=None): s.rooms.append((id, (x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2, y0, y1, list(doors)))
    def hide(s, kind, x, y, z, r=.7, k=.85, bodies=1): X_, Y_, Z_, _ = s.world_of(x, y, z); s.hides.append((kind, X_, Y_, Z_, r, k, bodies))
    def cov(s, x, y, z, r=.4, high=1): X_, Y_, Z_, _ = s.world_of(x, y, z); s.cover.append((X_, Y_, Z_, r, high))
    def spot(s, name, kind, x, y, z, yaw=0.): X_, Y_, Z_, a = s.world_of(x, y, z, yaw); s.spots.append((name, kind, X_, Y_, Z_, a))
    def find(s, id, x, y, z, yaw=0.): s.spot('find.' + id, 'find', x, y, z, yaw)
    def read(s, id, x, y, z, yaw=0.): s.spot('read.' + id, 'read', x, y, z, yaw); s.sheet(x, y, z, yaw + .4 * (h01(id) - .5)) if y else None
    def prop(s, name, x, y, z, yaw=0., nav=None): X_, Y_, Z_, a = s.world_of(x, y, z, yaw); s.props.append((name, X_, Y_, Z_, a)); nav and s.push(x, y, z, yaw).boxnav(-nav[0] / 2, nav[0] / 2, -nav[1] / 2, nav[1] / 2, 0, nav[2], 4) or (s.pop() if nav else None)
    def sheet(s, x, y, z, yaw=0., w=.21, h=.297, colour='#e7e3d6'): s.add('plate', 'paper', s.c(colour, 'in', 'thing', 'fine'), (x, y + .004, z), (w, .0015, h), turn(Y, yaw), strong=20)
    def poster(s, x, y, z, yaw, w=.6, h=.8, colour='#ded8c6'): s.push(x, y, z, yaw); s.add('plate', 'paper', s.c(colour, 'in', 'thing', 'fine'), (0, 0, 0), (w, h, .002), strong=30); [s.add('box', 'steel', s.c('#a03028', 'in', 'thing', 'fine'), (u * w * .46, h * .47, .004), (.012, .012, .006), strong=30) for u in (-1, 1)]; s.pop()
    def table(s, x, z, yaw, w=1.6, d=.75, h=.75, mat='plywood', y=0.):
        s.push(x, y, z, yaw); L = s.c('#4d5557', 'in', 'thing', paint=.3); legs = [s.add('beam', 'steel', L, (u * (w / 2 - .06), h / 2 - .02, v * (d / 2 - .06)), (.045, h - .04, .045)) for u in (-1, 1) for v in (-1, 1)]; [s.add('beam', 'steel', L, (0, h - .06, v * (d / 2 - .06)), (w - .12, .05, .03), on=legs) for v in (-1, 1)]; t = s.add('plate', mat, s.c('#a58a64' if mat != 'steel' else '#7c817c', 'in', 'thing', paint=.5 if mat != 'steel' else .2, age=.45), (0, h - .015, 0), (w, .03, d), on=legs, strong=5000); s.boxnav(-w / 2, w / 2, -d / 2, d / 2, 0, h, 4); s.pop(); return t
    def chair(s, x, z, yaw, y=0., colour='#3c4a42'):
        s.push(x, y, z, yaw); L = s.c('#3a3e40', 'in', 'thing', paint=.2); C = s.c(colour, 'in', 'thing', 'seat', paint=.4); lg = [s.rod('pipe', 'steel', L, (u * .2, 0, v * .2), (u * .19, .45 if v < 0 else .86, v * .2), .022) for u in (-1, 1) for v in (-1, 1)]; s.add('plate', 'plywood', C, (0, .455, 0), (.42, .018, .42), on=lg); s.add('plate', 'plywood', C, (0, .74, .19), (.40, .20, .016), turn(X, .12), on=lg); s.pop()
    WOOL = ('#55603f', '#4a5560', '#6a5a48', '#5d6266', '#6b3a34', '#3f5248', '#7a6a4c', '#39465a')
    def bedding(s, y, key, colour=None, messy=0, on=(), w=.86, l=1.88, tick=True, how=None, sheet=True, drop=.15):
        """what lies on a bed 2 m long, the pillow at +z: ticking, a sheet turned down, a blanket of wool as somebody left it; y: the slats"""
        q = h01(s.id, 'bed', *key); how = how or (('thrown' if q < .42 else 'slept' if q < .68 else 'folded' if q < .86 else 'bare') if messy else ('made' if q < .55 else 'slept' if q < .74 else 'thrown' if q < .82 else 'folded')); c = colour or s.WOOL[int(h01(s.id, 'wool', *key) * 7.99)]; plaid = h01(s.id, 'plaid', *key) < .16; W = s.c(c if not plaid else '#b9a58c', 'in', 'thing', *(['plaid'] if plaid else []), 'shape:spread:%s,%.2f' % (how, drop), paint=.6, age=.5) if how not in ('folded', 'bare') else s.c(c, 'in', 'thing', 'shape:folded', paint=.6, age=.5); t = y + .13
        m = s.add('bag', 'cloth', s.c('#cfc7ae', 'in', 'thing', *(['tick'] if tick else []), 'shape:mattress', paint=.6, age=.5), (0, y + .065, 0), (w, .13, l), on=list(on)); j = h01(s.id, 'lie', *key) - .5
        if how == 'folded': s.add('cloth', 'wool', W, (.03 * j, t + .055, -l * .32), (.56, .11, .40), turn(Y, .25 * j), on=[m])
        elif how != 'bare':
            s.add('cloth', 'wool', W, (0, t + .012, -l * .125), (w + .115, .022, l * .75), on=[m])
            if sheet and how != 'thrown': s.add('cloth', 'cloth', s.c('#d9d6c8', 'in', 'thing', 'shape:spread:sheet,%.2f' % (drop * .55), paint=.6, age=.4), (0, t + .028, l * .20), (w + .135, .012, .22), on=[m])
        if how != 'bare' or q > .93: s.add('bag', 'cloth', s.c(('#d9d4c4', '#cfcab6', '#c4c8c2')[int(h01(s.id, 'pil', *key) * 2.99)], 'in', 'thing', *(['tick'] if h01(s.id, 'pt', *key) < .3 else []), 'shape:pillow', paint=.6, age=.4), (.10 * j * (1 + 2 * messy), t + .062, l * .385 - .05 * messy * abs(j)), (min(.62, w * .74), .15, .38), turn(Y, .5 * j * messy + .06 * j), on=[m])
        return t
    def coat(s, x, y, z, yaw, colour, h=1.05, w=.48, on=None, mat='canvas', kind='coat'):
        """on a hook at x, y, z; yaw as for a poster: the wall is behind it"""
        s.push(x, y, z, yaw); i = s.add('bag', mat, s.c(colour, 'in', 'thing', 'shape:coat:' + kind, paint=.6, age=.5), (0, -h / 2 + .02, -.075), (w, h, .19), on=on); s.pop(); return i
    def bunk(s, x, z, yaw, colour='#55603f', messy=0, y=0.):
        """two beds over each other, 2 m long; the pillow lies at +z"""
        s.push(x, y, z, yaw); F = s.c('#6d7472', 'in', 'thing', paint=.35, age=.5); p = [s.add('beam', 'steel', F, (u * .46, .85, v * .98), (.05, 1.7, .05)) for u in (-1, 1) for v in (-1, 1)]
        for k, yb in enumerate((.36, 1.24)):
            fr = [s.add('beam', 'steel', F, (u * .46, yb, 0), (.035, .06, 1.92), on=p, strong=9000) for u in (-1, 1)] + [s.add('beam', 'steel', F, (0, yb, v * .98), (.88, .06, .035), on=p, strong=9000) for v in (-1, 1)]; [s.add('plank', 'pine', s.c(0, 'in', 'thing', age=.4), (0, yb + .035, -.8 + .4 * j), (.90, .018, .09), on=fr[:2]) for j in range(5)]
            s.bedding(yb + .046, (x, z, k), colour if (k + messy) % 2 == 0 else None, messy, fr)
        for j in range(4): s.add('pipe', 'steel', F, (.46, .35 + .3 * j, .6), (.03, .03, .02) if 0 else (.028, .028, .34), on=p[2:])
        s.boxnav(-.5, .5, -1, 1, 0, 1.7, 4); s.hide('under', 0, 0, 0, .6, .8); s.pop()
    def locker(s, x, z, yaw, n=3, colour='#5b6a74', y=0., open_=-1):
        s.push(x, y, z, yaw); C = s.c(colour, 'in', 'thing', paint=.25, age=.45); C2 = s.c('#47535b', 'in', 'thing', paint=.3, age=.5); D = s.c('#17191a', 'in', 'thing')
        for k in range(n):
            u = (k - (n - 1) / 2) * .40; b = s.add('panel', 'steel', C, (u, .95, .22), (.39, 1.85, .02)); w = [s.add('panel', 'steel', C, (u + e * .19, .95, 0), (.012, 1.85, .44), on=[b]) for e in (-1, 1)]; [s.add('plate', 'steel', C, (u, v, 0), (.38, .014, .44), on=w + [b]) for v in (.04, 1.55, 1.87)]
            if k == open_: s.add('panel', 'steel', C2, (u - .19 - .0, .95, -.40), (.014, 1.8, .37), on=w); s.coat(u, 1.60, .16, 0., ('#4a5040', '#5a4a3a', '#3f4a58')[int(h01(s.id, x, z, 'coat') * 2.99)], .95, .33, on=[b]); s.add('pipe', 'steel', s.c('#a5a7a2', 'in', 'thing', 'fine'), (u, 1.64, 0), (.36, .02, .02), on=w)
            else: d = s.add('panel', 'steel', C2, (u, .95, -.225), (.365, 1.80, .014), on=w); [s.add('box', 'steel', D, (u, 1.62 + .05 * j, -.234), (.20, .012, .004), on=[d]) for j in range(3)]; s.add('box', 'steel', s.c('#a5a7a2', 'in', 'thing', 'fine'), (u + .13, 1.0, -.24), (.02, .10, .025), on=[d])
        s.boxnav(-n * .2, n * .2, -.23, .23, 0, 1.9, 4); s.pop()
    def shelf(s, x, z, yaw, w=2., h=1.9, d=.5, n=4, y=0., load='box', seed=0, colour='#7c817c'):
        s.push(x, y, z, yaw); F = s.c(colour, 'in', 'thing', paint=.3, age=.5); p = [s.add('beam', 'steel', F, (u * (w / 2 - .02), h / 2, v * (d / 2 - .02)), (.04, h, .04)) for u in (-1, 1) for v in (-1, 1)]
        for k in range(n):
            yb = .12 + (h - .2) * k / (n - 1); b = s.add('plate', 'steel', F, (0, yb, 0), (w, .02, d), on=p, strong=9000); u = -w / 2 + .1; j = 0
            while load and k < n - 0 and u < w / 2 - .22 and yb < 1.75:
                r = h01(s.id, x, z, seed, k, j); j += 1; ww = .14 + .24 * r; hh = min(.12 + .22 * h01(k, j, x), (h - .2) / (n - 1) - .08); u += .03
                if u + ww > w / 2 - .04: break
                if r < .16: u += .2; continue
                m = u + ww / 2
                if load == 'food' and r > .55: [s.add('can', 'steel', s.c(('#9a3324', '#3d6b45', '#b58a2c', '#c9c4b2')[int(h01(j, e, k) * 3.99)], 'in', 'thing', paint=.3), (u + .05 + .085 * e, yb + .065, (-.1, .06)[g]), (.075, .11, .075), on=[b]) for e in range(int(ww / .085)) for g in (0, 1)]
                elif load == 'parts' and r > .6: s.add('box', 'electronics', s.c('#2b2f31', 'in', 'thing', paint=.1), (m, yb + hh * .4, 0), (ww, hh * .7, d * .6), on=[b]); s.add('cylinder', 'aluminium', s.c('#9a9c98', 'in', 'thing', paint=.05), (m, yb + hh * .8, 0), (.10, .07, .10), on=[b])
                elif load == 'jars' and r > .4: [s.add('bottle', 'glass', s.c(('#6d7f4a', '#8a5a2c', '#c9d4c9')[int(h01(j, e, k) * 2.99)], 'in', 'thing'), (u + .05 + .1 * e, yb + .11, (-.08, .08)[g]), (.08, .2, .08), on=[b]) for e in range(max(1, int(ww / .1))) for g in (0, 1)]
                else: s.add('box', 'paper' if r > .3 else 'plastic', s.c(('#a98a5e', '#9c7f56', '#b3956a')[j % 3] if r > .3 else ('#2f4a5a', '#6b2f28', '#39423c')[j % 3], 'in', 'thing', paint=.6), (m, yb + .01 + hh / 2, .02 * (r - .5)), (ww, hh, d * .8), turn(Y, .12 * (r - .5)), on=[b])
                u += ww
        s.boxnav(-w / 2, w / 2, -d / 2, d / 2, 0, h, 4); s.cov(0, 0, 0, .5, 1); s.pop()
    def rack(s, x, z, yaw, y=0., h=2.0, lights=6, colour=DARK, warm=True):
        """machines in a steel cabinet: fans, rows of lights, a warm back"""
        s.push(x, y, z, yaw); C = s.c(colour, 'in', 'thing', paint=.1, age=.2); a = [s.add('panel', 'steel', C, (e * .30, h / 2, 0), (.02, h, .95), on=None if e < 0 else None) for e in (-1, 1)]; [s.add('panel', 'steel', C, (0, v, 0), (.60, .03, .95), on=a) for v in (.04, h)]; g = s.c('#1b1d1e', 'in', 'thing', paint=.1); n = int((h - .2) / .22)
        for k in range(n):
            yy = .18 + k * .22; r = h01(s.id, x, z, k); b = s.add('box', 'electronics', s.c('#3a3f42' if r > .3 else '#22282b', 'in', 'thing', paint=.1), (0, yy + .09, .0), (.55, .195, .86), on=a)
            for j in range(2 if k % 2 else 3):
                if (k * 3 + j) % max(1, 9 - lights) == 0 or r > .4: s.add('box', 'electronics', s.look(('#3dff8c', '#53b7ff', '#ffb13d')[int(h01(x, k, j) * 2.4)], ['in', 'thing', 'led', 'fine'], 0, .05), (-.2 + .13 * j, yy + .13, -.434), (.035, .012, .006), on=[b])
            s.add('plate', 'steel', g, (0, yy + .05, -.434), (.46, .05, .004), on=[b])
        if warm: s.add('panel', 'steel', s.look('#2e3133', ['in', 'thing', 'heater'], .1, .2), (0, h * .55, .478), (.5, h * .8, .012), on=a)
        s.boxnav(-.31, .31, -.48, .48, 0, h, 4); s.cov(0, 0, 0, .5, 1); s.pop()
    def monitor(s, x, y, z, yaw, colour='#2a4a48', w=.52):
        s.push(x, y, z, yaw); C = s.c('#1b1d1e', 'in', 'thing', paint=.05); f = s.add('box', 'plastic', C, (0, .012, .02), (.24, .024, .18)); n = s.add('box', 'plastic', C, (0, .13, .03), (.05, .22, .03), on=[f]); b = s.add('box', 'plastic', C, (0, .32, 0), (w, w * .62, .035), on=[n]); s.add('plate', 'glass', s.look(colour, ['in', 'thing', 'screen'], 0, .05), (0, .32, -.0195), (w - .03, w * .62 - .03, .004), on=[b]); s.pop()
    def heater(s, x, z, yaw=0., y=0.):
        """a stove made of a drum"""
        s.push(x, y, z, yaw); C = s.c('#3b3634', 'in', 'thing', paint=.7, age=.8); b = s.add('cylinder', 'steel', C, (0, .62, 0), (.56, .86, .56)); [s.rod('pipe', 'steel', C, (u * .2, 0, v * .2), (u * .16, .25, v * .16), .03, on=[b]) for u in (-1, 1) for v in (-1, 1)]; s.add('plate', 'steel', s.look('#ff7a2a', ['in', 'thing', 'heater'], .3, .6), (0, .55, -.285), (.24, .20, .02), on=[b]); s.add('pipe', 'steel', C, (0, 1.9, 0), (.14, 1.75, .14), on=[b]); s.boxnav(-.3, .3, -.3, .3, 0, 1.1, 4); s.pop()
    def crate(s, x, z, yaw, w=.9, h=.7, d=.7, y=0., colour=0):
        s.push(x, y, z, yaw); C = s.c(colour, 'in' if colour else 'dry', 'thing', paint=.4, age=.5); b = s.add('crate', 'wood', C, (0, h / 2, 0), (w, h, d)); K = s.c(0, 'thing', age=.6); [s.add('plank', 'wood', K, (0, v, e * (d / 2 + .011)), (w, .09, .022), on=[b]) for e in (-1, 1) for v in (.06, h - .06)]; s.boxnav(-w / 2, w / 2, -d / 2, d / 2, 0, h, 4); s.cov(0, 0, 0, .45, 1 if h > 1 else 0); s.pop()
# ================================================================ the places
def drone(s, x, y, z, yaw=0., big=1., light='#3dff8c', arms=4, rotors=True):
    s.push(x, y, z, yaw); B = s.c('#2b2f31', 'in', 'thing', paint=.08, age=.2); C = s.c('#4a5054', 'in', 'thing', paint=.05, age=.2); b = s.add('box', 'plastic', B, (0, .10 * big, 0), (.22 * big, .10 * big, .36 * big)); s.add('wedge', 'plastic', B, (0, .17 * big, .02), (.18 * big, .05 * big, .24 * big), on=[b]); s.add('sphere', 'glass', s.c('#101214', 'in', 'thing', 'fine'), (0, .07 * big, -.2 * big), (.07 * big, .07 * big, .07 * big), on=[b])
    for k in range(arms):
        a = (k + .5) / arms * 2 * math.pi; e = (math.cos(a) * .38 * big, .13 * big, math.sin(a) * .38 * big); s.rod('pipe', 'plastic', C, (math.cos(a) * .1 * big, .12 * big, math.sin(a) * .1 * big), e, .026 * big, on=[b]); m = s.add('cylinder', 'aluminium', C, (e[0], e[1] + .02 * big, e[2]), (.05 * big, .05 * big, .05 * big), on=[b])
        if rotors and h01(s.id, x, y, z, k) > .12: s.add('plank', 'plastic', s.c('#161819', 'in', 'thing', 'fine'), (e[0], e[1] + .05 * big, e[2]), (.32 * big, .004, .028 * big), turn(Y, h01(k, x, z) * 3.1), on=[m])
    for u in (-1, 1): s.rod('pipe', 'plastic', C, (u * .16 * big, .015, -.15 * big), (u * .16 * big, .015, .15 * big), .018 * big, on=[b])
    if light: s.add('box', 'electronics', s.look(light, ['in', 'thing', 'led', 'fine'], 0, .05), (0, .13 * big, .182 * big), (.05 * big, .014, .006), on=[b])
    s.pop()
def hangar():
    s = Hut('hangar', 'Drone hangar', (-112, 299.10, 336), 0., sound='barn', floor=0, eave=6, ridge=9.2, w=16, l=24)
    s.base(-8, 8, -12, 12); s.floor(-7.9, 7.9, -11.9, 11.9, 'slab')
    win = lambda *z: [(a, a + 1.5, 1.5, 2.7, 'win') for a in z]
    s.wall('x', 12, -8, 8, 0, 6, 1, holes=[(-4.5, 4.5, -.02, 5.0, 'trim')]); s.wall('x', -12, -8, 8, 0, 6, -1, holes=[(-6.6, -5.7, .16, 1.05, 'open'), (-1.6, 1.6, 2.2, 3.6, 'win')])
    s.wall('z', 8, -12, 12, 0, 6, 1, holes=win(-9.6, -5.4, 3.0) + [(7.6, 8.55, -.02, 2.1, 'door')]); s.wall('z', -8, -12, 12, 0, 6, -1, holes=[(-8.4, -7.1, 4., 5.1, 'win'), (.6, 1.9, 4., 5.1, 'win'), (9.5, 10.45, -.02, 2.1, 'door')])
    s.gable(-8, 8, -12, 12, 6, 3.2, holes=[(-1, -6.65, -5.45, 6.0, 7.35)], sky=[(1, -7.4), (1, 0.), (1, 6.6), (-1, 3.), (-1, 9.)], end_holes=((), ((-1.0, 1.0, 6.6, 8.2),)))
    T = s.c(DARK, 'dry', paint=.3); s.add('beam', 'steel', T, (0, 5.13, 12.13), (18.4, .10, .06), strong=60000)                                       # the rail of the big doors
    s.door('hangarL', 'x', 12, -4.5, 0, .04, 5.0, 1, 'slide', 0, colour=RED[0], open_=.55); s.door('hangarR', 'x', 12, 0, 4.5, .04, 5.0, 1, 'slide', 1, colour=RED[0], open_=.55)
    s.door('hangarside', 'z', 8, 7.6, 8.55, .01, 2.08, 1, vis=True); s.door('hangarwest', 'z', -8, 9.5, 10.45, .01, 2.08, -1, side=1)
    s.ramp(0, 12.2, math.pi, 9.2, 4.2, 1.0); s.steps(8.2, 8.08, -math.pi / 2, 1.3); s.steps(-8.2, 9.98, math.pi / 2, 1.3)
    # paint on the floor: places for the machines
    for z in (-8, -3.5, 1.): [s.add('plate', 'painted', s.c(YELLOW, 'in', 'thing', 'fine', paint=.6, age=.8), (.4 + dx, .003, z + dz), sz, on=[]) for dx, dz, sz in ((0, -1.5, (3.4, .004, .10)), (0, 1.5, (3.4, .004, .10)), (-1.65, 0, (.10, .004, 2.9)), (1.65, 0, (.10, .004, 2.9)))]
    # the loft walkway along the west side, a stair of rungs, the hatch over it
    W = s.c('#4d5557', 'in', 'deep', 'leg', paint=.3, age=.5); cols = [s.add('beam', 'steel', W, (-5.45, 1.55, z), (.12, 3.1, .12), strong=90000) for z in (-11.6, -7.6, -3.6, .4, 4.4, 8.)]; [s.boxnav(-5.52, -5.38, z - .07, z + .07, 0, 3.2, 4) for z in (-11.6, -7.6, -3.6, .4, 4.4, 8.)]
    bm = [s.add('beam', 'steel', W, (x, 3.12, (a + b) / 2), (.10, .20, b - a), on=cols if x > -6 else None, strong=90000) for x in (-5.45, -7.86) for a, b in cuts(-11.9, 8.2, 5.1, [])]
    for a, b, c, d in cells(-7.92, -5.38, -11.9, 8.2, 2.6, .30, []): s.add('plank', 'wood', s.c(0, 'in', age=round(.4 + .3 * h01('lw', c), 1)), ((a + b) / 2, 3.245, (c + d) / 2), (b - a, .045, d - c - .008), on=bm[:] if 0 else [min(bm[:4], key=lambda i: abs(s.P[i][5] - c)), min(bm[4:], key=lambda i: abs(s.P[i][5] - c))], strong=9000)
    s.rail((-5.42, 3.27, -11.8), (-5.42, 3.27, 6.6)); s.rail((-7.8, 3.27, 8.15), (-6.6, 3.27, 8.15)); s.ladder(-6.0, 8.35, 0, 3.27, 0.); s.ladder(-6.35, -6.75, 3.27, 6.85, 0.)
    # racks for charging along the east wall: three floors of drones
    for k, z in enumerate((-10.2, -7.7, -5.2, -2.7, -.2)):
        s.push(7.1, 0, z, math.pi / 2); F = s.c('#50575a', 'in', 'thing', paint=.15, age=.3); p = [s.add('beam', 'steel', F, (u * 1.1, 1.35, v * .5), (.06, 2.7, .06)) for u in (-1, 1) for v in (-1, 1)]
        for r, y in enumerate((.55, 1.4, 2.25)):
            b = s.add('plate', 'aluminium', F, (0, y, 0), (2.2, .035, 1.05), on=p, strong=9000); s.add('box', 'electronics', s.c('#1d2022', 'in', 'thing', paint=.1), (0, y + .10, .47), (2.1, .16, .07), on=[b])
            for u in (-.55, .55):
                st = h01('dr', k, r, u); s.add('disc', 'rubber', s.c('#151718', 'in', 'thing'), (u, y + .025, 0), (.62, .012, .62), on=[b]); s.add('box', 'electronics', s.look('#3dff8c' if st > .45 else '#ffb13d', ['in', 'thing', 'led', 'fine'], 0, .05), (u, y + .13, .43), (.14, .02, .006), on=[b])
                if st > .24: drone(s, u, y + .03, 0, st * 1.2 - .6, .95, '#3dff8c' if st > .45 else '#ffb13d')
        s.cable([(.95, 2.6, .5), (.95, 3.4, .55), (.95, 5.2, .7)]); s.boxnav(-1.15, 1.15, -.55, .55, 0, 2.7, 4); s.cov(0, 0, -.2, .8, 1); s.pop()
    s.cable([(7.75, 5.2, -11.6), (7.75, 5.2, 2.)], .05); s.add('box', 'painted', s.c('#7c817c', 'in', 'thing', paint=.2), (7.78, 1.5, 2.3), (.24, .9, .7)); s.glow(7.65, 1.75, 2.15, .004, .05, .05, '#3dff8c', 'led', 'electronics'); s.spot('yard.rackpower', 'switch', 7.4, 1.4, 2.3, -math.pi / 2)
    # the heavy one on its trolley, its lid off
    s.push(.4, 0, -3.5, .35); t = s.table(0, 0, 0, 1.7, 1.2, .62, 'steel'); drone(s, 0, .63, 0, 0, 2.6, '#ffb13d', 6); s.add('box', 'battery', s.c('#c9661f', 'in', 'thing'), (.62, .72, .4), (.28, .18, .16)); s.sheet(-.6, .63, .4, .3); s.pop()
    drone(s, .4, .0, 1., 1.2, 1.5, None, 4, False); s.crate(1.7, 1.9, .3, 1.1, .8, .8); s.crate(1.9, 2.0, -.2, .8, .5, .6, .8)
    # the bench on the north wall, the desk of whoever counts them
    s.table(-1.9, -11.2, 0, 3.6, .8, .9); s.table(1.9, -11.2, 0, 3.2, .8, .9); s.monitor(1.4, .9, -11.3, math.pi); s.monitor(2.1, .9, -11.3, math.pi + .2, '#20383a'); s.chair(1.7, -10.5, 0.); s.prop('old_drill_press', -3.2, .9, -11.2, 0.); s.prop('metal_toolbox', -1.7, .9, -11.2, .2); s.prop('bench_vice_01', -.6, .9, -10.95, 0); s.prop('clipboard', 2.8, .9, -11.1, .4); s.prop('modified_thermos', .75, .9, -11.2, .4)
    s.prop('metal_tool_chest', -3.8, 0, -8.2, math.pi / 2, (.7, .5, .7)); s.prop('old_military_compressor', 5.7, 0, 5., 0, (.7, 1.7, 1.2)); s.prop('industrial_storage_cart', -2.6, 0, 6.2, .3, (1.6, 1.1, 1.4)); s.prop('wooden_military_crate', 6.6, 0, 8.2, .1, (1.0, .6, .5)); s.prop('wooden_military_crate', 6.7, 0, 7.4, -.15, (1.0, .6, .5)); s.prop('portable_welding_cart', 3.6, 0, -9.2, 2.2, (.8, .7, 1.5)); s.prop('korean_fire_extinguisher_01', 7.6, 0, 6.9, -1.57); s.prop('korean_fire_extinguisher_01', -4.9, 0, 11.5, 3.14); s.prop('hand_truck', -7.5, 0, 6.9, 1.57); s.prop('propane_tank', 7.3, 0, 9.9, 0); s.prop('propane_tank', 7.35, 0, 10.4, 1)
    s.shelf(-7.5, -10.4, math.pi / 2, 2.2, 2.1, .55, load='parts'); s.shelf(-7.5, -7.9, math.pi / 2, 2.2, 2.1, .55, seed=1); s.shelf(-7.5, -5.4, math.pi / 2, 2.2, 2.1, .55, load='parts', seed=2); s.crate(-7.2, -1.5, .1, 1.1, 1.05, .9); s.crate(-7.1, -.3, -.2, .9, .7, .8); s.crate(-7.2, 1.2, .05, 1.2, .9, .9)
    # the front half: what came in this week and nobody has put away: cover to walk by, two small drones on their pads, frames that hang from the ceiling
    for x, z, yw, w, h, d in ((-1.6, 8.6, .08, 1.5, 1.05, 1.1), (-1.5, 8.55, -.1, 1.1, .8, .9), (2.6, 9.3, .3, 1.2, .9, 1.0), (2.2, 3.9, -.12, 1.6, 1.15, 1.1), (-2.0, 2.6, .5, 1.0, .7, .8)): s.crate(x, z, yw, w, d, h) if (x, z) != (-1.5, 8.55) else None
    for x, z in ((.2, 5.9), (4.6, 1.6)): s.add('disc', 'rubber', s.c('#23262a', 'in', 'thing'), (x, .03, z), (1.5, .05, 1.5), on=[]); s.add('ring', 'painted', s.c(YELLOW, 'in', 'thing', 'fine', paint=.5), (x, .06, z), (1.36, .012, 1.36), on=[]); s.prop('robot/hunter', x, .07, z, x)
    for k, (x, z) in enumerate(((2.6, 6.6), (-1.0, .2), (3.4, -1.2))): s.add('pipe', 'steel', s.c('#8d918f', 'in', 'thing', 'fine'), (x, 4.45, z), (.012, 1.5, .012)); s.prop('robot/hunter', x, 3.45, z, k * 2.1)
    s.prop('car/atv', -3.2, 0, 4.4, 2.8, (1.1, 1.0, 1.9)); s.prop('plastic_crate_01', 2.6, 1.0, 9.3, .4); s.prop('plastic_crate_02', 3.7, 0, 8.3, 1.); s.cov(-1.6, 0, 8.6, .9, 0); s.cov(2.2, 0, 3.9, .9, 0); s.cov(-3.2, 0, 4.4, .9, 0)
    s.prop('Television_01', -7.4, 3.27, -10.6, 1.2); s.crate(-7.45, -10.6, 1.57, .8, .0 + .5, .6, 3.27) if 0 else None; s.prop('compost_bag_02', -7.4, 3.27, 3.0, .5); s.prop('trashbag', -7.3, 3.27, 4.2, 0); s.add('bag', 'cloth', s.c('#5a6048', 'in', 'thing', paint=.8), (-6.9, 3.38, -9.2), (.75, .16, 1.9)); s.add('bag', 'cloth', s.c('#cfc8b4', 'in', 'thing', paint=.8), (-6.9, 3.47, -9.95), (.5, .12, .3)); s.sheet(-6.4, 3.27, -9.2, .5)
    for z in (-9.6, -4.8, 0., 4.8, 9.6): s.tube(-1.8, 5.55, z, math.pi / 2, .45); s.tube(3.4, 5.55, z, math.pi / 2, .45) if z not in (4.8,) else None
    s.lamp(-6.6, 2.75, -2.6, .2); s.wall_lamp(5.9, 3.6, 12.05, math.pi); s.wall_lamp(8.05, 2.7, 8.08, -math.pi / 2)
    s.poster(-1.9, 1.9, -11.9, 0, 1.0, .7); s.poster(3.2, 1.7, -11.9, 0, .5, .7, '#e0d6b8')
    s.room('hangar', -7.9, 7.9, -11.9, 11.9, 0, 6.2, ['hangar', 'hangarside', 'hangarwest', 'hangarL', 'hangarR'])
    s.hide('crates', -6.3, 0, 2.6, .8, .85, 1); s.hide('loft', -7.0, 3.27, -10.4, .9, .9, 2)
    s.spot('fix.hangar', 'fix', .4, 0, -2.3, 0.); s.spot('coffee.hangar', 'coffee', .8, 0, -10.4, 0.); s.spot('sit.hangar', 'sit', 1.7, .46, -10.5, 0.); s.spot('lean.hangar', 'lean', 6.2, 0, 11.4, 0.); s.spot('pile.hangar', 'pile', -6.2, 0, .2, math.pi / 2); s.spot('smoke.hangar', 'smoke', 8.9, -.5, 5.9, -math.pi / 2)
    s.find('dronecards', 2.55, .95, -11.05); s.find('battery', -7.4, 1.2, -5.4, math.pi / 2); s.find('master1', 7.5, 1.4, 2.3, -math.pi / 2); s.read('drone_count', 2.3, .9, -10.95); s.read('hangar_rule', -1.9, 1.7, -11.7); s.read('loft_bed', -6.5, 3.29, -9.6); s.read('heavy_ticket', -.2, .63, -3.2)
    s.find('hangar_stash', -7.2, 3.35, -10.9)
    return s
def silo(id, title, at, r, h, open_=False, colour=STEEL):
    s = Hut(id, title, at, 0., sound='steel', floor=0, eave=h, ridge=h + 1.6, w=2 * r, l=2 * r); n = 16; w = 2 * r * math.tan(math.pi / n); F = s.c(0, 'foot', age=.5)
    for k in range(n): a = k / n * 2 * math.pi; s.add('box', 'concrete', F, (math.cos(a) * r, -.75, math.sin(a) * r), (.34, 1.45, w + .06), turn(Y, -a), on=[])
    s.floor(-r * .72, r * .72, -r * .72, r * .72, 'slab', [(-.7, .7, -.7, .7)] if open_ else []); [s.add('plate', 'concrete', s.c(0, 'in', 'foot', age=.6), (math.cos(k / 8 * 6.2832) * r * .84, -.075, math.sin(k / 8 * 6.2832) * r * .84), (r * .34, .14, r * .68), turn(Y, -k / 8 * 6.2832), on=[]) for k in range(8)]; s.floors[-1] = (-r * .9, r * .9, -r * .9, r * .9, 0.)
    P = s.c('#7c827f', 'dry', 'leg', paint=.25, age=.5); posts = []; rows = [(q, q2) for q, q2 in cuts(-.05, h, 2.4, [])]; last = {}
    door = (0, 1) if open_ else (); top = (0,) if open_ else ()                                       # to the east: the way in below, the catwalk's opening at 5.64
    for k in range(n): a = (k + .5) / n * 2 * math.pi; posts.append(s.add('beam', 'steel', P, (math.cos(a) * (r / math.cos(math.pi / n) + .03), h / 2, math.sin(a) * (r / math.cos(math.pi / n) + .03)), (.07, h + .1, .10), turn(Y, -a), on=[k, (k + 1) % n], strong=50000))
    for k in range(n):
        a = k / n * 2 * math.pi
        for j, (y0, y1) in enumerate(rows):
            if open_ and k == 0:
                for lo, hi in [(max(y0, p), min(y1, q)) for p, q in ((2.15, 5.64), (7.75, h))]:
                    if hi - lo > .1: s.add('sheet', 'sheetmetal', s.look(colour, ['face', 'skin', 'ribbed'], .3, .5), (math.cos(a) * r, (lo + hi) / 2, math.sin(a) * r), (.005, hi - lo, w + .03), turn(Y, -a), on=[posts[k], posts[k - 1]], strong=4000)
                continue
            v = h01(id, k, j); s.add('sheet', 'sheetmetal', s.look(colour if v > .12 else '#8a7a66', ['face', 'skin', 'ribbed'], round(.2 + .3 * v, 1), round(.3 + .4 * v, 1)), (math.cos(a) * r, (y0 + y1) / 2, math.sin(a) * r), (.005, y1 - y0 + .02, w + .03), turn(Y, -a), on=[posts[k], posts[k - 1]], strong=4000)
        if not (open_ and k == 0): s.push(math.cos(a) * r, 0, math.sin(a) * r, -a); s.boxnav(-.1, .1, -w / 2, w / 2, -.3, h); s.pop()
        q = qm(turn(Y, -a), turn(Z, -math.atan2(1.6, r))); L = math.hypot(1.6, r)
        for f0, f1, ww in ((.0, .5, w * .52), (.48, 1.06, w * 1.04)):
            m = (f0 + f1) / 2
            if open_ and k == 4 and f1 < 1: f1, m = .62, .31
            if open_ and k == 4 and f1 > 1: continue                                                  # the hatch in the roof, to the south, over the ladder
            s.add('panel', 'sheetmetal', s.look(colour, ['face', 'skin'], .35, .5), (math.cos(a) * r * m, h + 1.6 * (1 - m) + .05, math.sin(a) * r * m), (L * (f1 - f0), .006, ww), q, on=[posts[k], posts[k - 1]], strong=4000)
    s.add('cylinder', 'sheetmetal', s.c(colour, 'face', paint=.4), (0, h + 1.72, 0), (.8, .28, .8), on=posts[:2], strong=9000)
    for y in (h * .33, h * .66): [s.add('beam', 'steel', P, (math.cos(k / n * 6.2832) * (r + .05), y, math.sin(k / n * 6.2832) * (r + .05)), (.03, .08, w), turn(Y, -k / n * 6.2832), on=[posts[k], posts[k - 1]]) for k in range(n) if not (open_ and k == 0)]
    if not open_: s.ladder(0, r + .16, -.4, h, 0.); return s
    T = s.c(DARK, 'dry', paint=.3); d = [s.add('beam', 'steel', T, (r + .02, 1.05, u * .56), (.09, 2.2, .09), strong=20000) for u in (-1, 1)]; s.add('beam', 'steel', T, (r + .02, 2.13, 0), (.09, .09, 1.2), on=d + [posts[0], posts[15]], strong=20000); s.door('silodoor', 'z', r + .02, -.5, .5, .01, 2.07, 1); s.steps(r + .1, 0, -math.pi / 2, 1.3)
    s.lid('silohatch', 0, 0, 0, 1.4, 1)
    # the ring of gratings at the height of the catwalk, the ladder up to it, a second one on to the roof
    B = s.c('#4d5557', 'in', 'deep', paint=.35); y = 5.64
    for k in range(n):
        a = k / n * 2 * math.pi
        c = s.add('beam', 'steel', B, (math.cos(a) * (r - .6), y - .10, math.sin(a) * (r - .6)), (1.15, .10, .07), turn(Y, -a), on=[posts[k], posts[k - 1]], strong=30000); s.add('plate', 'steel', s.c('#6f7472', 'in', 'ribbed' if k % 3 else 'face', paint=.45, age=.6), (math.cos(a) * (r - .62), y - .02, math.sin(a) * (r - .62)), (1.18, .03, w * .98), turn(Y, -a), on=[c, posts[k]], strong=9000)
        a0, a1 = a - math.pi / n, a + math.pi / n; ri = r - 1.18; s.rail((math.cos(a0) * ri, y, math.sin(a0) * ri), (math.cos(a1) * ri, y, math.sin(a1) * ri), posts=9) if k not in (0, 4, 12) else None
    s.ladder(0, -2.05, 0, y, 0.); s.ladder(0., 2.0, y, h + .85, 0.)
    # grain that nobody fetched
    G = s.c('#b08a4a', 'in', 'thing', paint=.6)
    for x, z, w_, hh in ((-1.9, .5, 1.9, .75), (-1.2, 1.7, 1.7, .55), (-2.2, 1.6, 1.4, .9), (-.9, 2.3, 1.2, .3)): s.add('cone', 'hay', G, (x, hh / 2, z), (w_, hh, w_), on=[])
    s.hide('grain', -1.9, 0, 1.3, .9, .92, 1); s.cable([(r - .2, 5.4, .9), (.9, 5.4, .7), (.85, .06, .7)], .05); s.lamp(1.2, 5.05, -.2, .4); s.glow(r - .12, 2.6, .8, .02, .05, .05, '#ff3b26', 'led', 'electronics'); s.wall_lamp(r + .08, 2.45, .0, -math.pi / 2)
    s.add('shovel' if 0 else 'handle', 'wood', s.c(0, 'in', 'thing', age=.6), (-2.4, .75, -.7), (.035, 1.5, .035), turn(Z, .25)); s.prop('metal_stool_02', 1.6, 0, -1.5, .4); s.crate(1.9, 1.3, .6, .7, .5, .5); s.table(1.35, -2.05, .55, .9, .5, .75)
    s.room('silo_a', -r * .7, r * .7, -r * .7, r * .7, 0, h, ['silodoor'], 'steel'); s.spot('deep.silo', 'deep', 0, 0, 0, 0.); s.spot('view.silo', 'view', 0, h + 1.9, 0, 0.)
    s.read('silo_log', 1.35, .75, -2.05, .55); s.find('silo_card', 1.9, .52, 1.3); s.read('silo_wall', -2.6, 1.5, -.9)
    return s
def tower():
    s = Hut('tower_n', 'Guard tower', (-97, 298.80, 330), 0., sound='steel', floor=8.6, eave=11, ridge=12, w=3, l=3); L = s.c('#5a6163', 'foot', 'leg', paint=.3, age=.5); B = s.c('#4d5557', 'thing', paint=.35, age=.5); legs = []
    for u in (-1, 1):
        for v in (-1, 1): s.add('box', 'concrete', s.c(0, 'foot'), (u * 1.4, -.3, v * 1.4), (.6, .8, .6), on=[]); k = [s.add('beam', 'steel', L if j == 0 else s.c('#5a6163', 'leg', paint=.3, age=.5), (u * 1.4, 1.45 + 2.9 * j, v * 1.4), (.15, 2.9, .15), strong=120000) for j in range(3)]; k.append(s.add('beam', 'steel', s.c('#5a6163', 'leg', paint=.3, age=.5), (u * 1.4, 9.85, v * 1.4), (.09, 2.3, .09), on=[k[-1]], strong=60000)); legs.append(k); s.boxnav(u * 1.4 - .1, u * 1.4 + .1, v * 1.4 - .1, v * 1.4 + .1, 0, 3)
    for j in range(3):
        y0, y1 = 2.9 * j + .1, 2.9 * (j + 1) - .1
        for a, b in ((0, 1), (2, 3), (0, 2), (1, 3)):
            pa, pb = s.P[legs[a][j]][3:6], s.P[legs[b][j]][3:6]; s.rod('beam', 'steel', B, (pa[0], y1, pa[2]), (pb[0], y1, pb[2]), .09, on=[legs[a][j], legs[b][j]], strong=60000)
            if (a, b) != (2, 3) or j: s.rod('beam', 'steel', B, (pa[0], y0, pa[2]), (pb[0], y1 - .1, pb[2]), .05, on=[legs[a][j], legs[b][j]]) if not (j == 2 and (a, b) in ((0, 1),)) else None
    def deck(y, hole): [s.add('plank', 'wood', s.c(0, 'dry', age=round(.4 + .3 * h01(y, a), 1)), ((a + b) / 2, y - .025, (c + d) / 2), (b - a - .008, .05, d - c), strong=15000) for a, b, c, d in cells(-1.6, 1.6, -1.6, 1.6, .24, 3.3, [hole])]
    deck(6.3, (.35, 1.25, .5, 1.3)); deck(8.6, (-1.3, -.4, .5, 1.3)); s.ladder(.8, .55, 0, 6.3, 0.); s.ladder(-.85, .55, 6.3, 8.6, 0.)
    s.rail((-1.5, 6.3, 1.5), (1.5, 6.3, 1.5)); s.rail((1.5, 6.3, -1.5), (1.5, 6.3, 1.5)); s.rail((-1.5, 6.3, .6), (-1.5, 6.3, 1.5)); s.rail((-1.5, 6.3, -1.5), (-.55, 6.3, -1.5)); s.rail((.55, 6.3, -1.5), (1.5, 6.3, -1.5)); s.rail((-1.5, 6.3, -1.5), (-1.5, 6.3, -.55))
    O = [s.look(c, ['face', 'skin'], .4, .5) for c in OLIVE]
    for ax, at in (('x', -1.52), ('x', 1.52), ('z', -1.52), ('z', 1.52)):
        for k, (a, b) in enumerate(cuts(-1.55, 1.55, .8, [])): s.add('panel', 'steel', O[k % 3], ((a + b) / 2, 9.15, at) if ax == 'x' else (at, 9.15, (a + b) / 2), (b - a - .01, 1.1, .03) if ax == 'x' else (.03, 1.1, b - a - .01), strong=9000)
    top = [s.add('beam', 'steel', B, (0, 10.98, v * 1.4), (3.2, .10, .10), on=[legs[0][3], legs[2][3]] if v < 0 else [legs[1][3], legs[3][3]], strong=30000) for v in (-1, 1)]; [s.add('sheet', 'sheetmetal', s.look(GREY[k % 3], ['face', 'skin', 'ribbed'], .4, .5), (-1.9 + (k + .5) * .95, 11.10, 0), (.97, .005, 4.0), turn(X, .06), on=top, strong=6000) for k in range(4)]
    for k in range(7): s.add('bag', 'sandbag', s.c('#a89a78', 'thing', paint=.6), (-1.2 + .4 * k, 8.72 + 0, -1.3), (.42, .2, .28), turn(Y, .2 * (h01(k) - .5)))
    s.add('plate', 'steel', s.c('#4d5557', 'thing', paint=.35, age=.5), (.9, 9.71, -1.44), (.30, .02, .34), strong=4000); s.prop('portable_searchlight', .9, 9.72, -1.42, 0); s.prop('metal_stool_02', .8, 8.6, .4, .3); s.prop('vintage_radio_transceiver', -1.05, 8.62, -.6, math.pi / 2); s.spot('yard.towerradio', 'switch', -.95, 9.0, -.6); s.lamp(0, 10.6, 0, .25); s.prop('modified_thermos', 1.2, 8.6, -.9, 0); s.prop('ammo_box', -.05, 8.6, 1.2, 1.2); s.prop('ammo_box', .3, 8.6, 1.25, 1.5)
    s.bridge((-1.55, 6.3, 0), (-6.75, 6.42, 0), 1.0); s.bridge((0, 6.3, -1.55), (0, 4.75, -11.85), 1.0, posts=((.5, .4),))
    s.read('tower_book', 1.15, 8.62, .9, .3); s.read('tower_tally', -1.45, 9.4, .6, math.pi / 2); s.find('marksman', -1.1, 8.64, -1.0, .2); s.spot('view.tower', 'view', 0, 8.6, -.6, 0.); s.spot('yard.towerlight', 'switch', .9, 9.6, -1.2, 0.); s.cov(0, 8.6, -1.2, .6, 1); s.cov(1.2, 0, 1.2, .4, 0); s.hide('dark', 0, 0, .9, .8, .5)
    return s
def motorpool():
    s = Hut('motorpool', 'Motor pool', (-72, 299.25, 322), 0., sound='shed', floor=0, eave=4.4, ridge=4.4, w=22, l=9); s.base(-11, 11, -4.5, 4.5, mat='concrete'); s.floor(-10.9, 10.9, -4.4, 4.4, 'slab'); tin = dict(skin='tin', colour=BLUEISH, frame=('beam', 'steel'))
    s.wall('x', -4.5, -11, 11, 0, 4.4, -1, holes=[(-9.4, -8.4, 1.4, 2.4, 'win'), (-3, -1.4, 2.4, 3.3, 'win'), (2.6, 4.2, 2.4, 3.3, 'win'), (8.6, 9.55, -.02, 2.1, 'door')], **tin); s.wall('z', -11, -4.5, 4.5, 0, 4.1, -1, holes=[(1., 1.95, -.02, 2.1, 'door')], **tin); s.wall('z', 11, -4.5, 4.5, 0, 4.1, 1, holes=[(-2.4, -.8, 1.4, 2.6, 'win')], **tin)
    s.wall('z', -5.6, -4.5, 4.5, 0, 4.0, 1, skin='ply', lining='ply', colour=WHITE, frame=('beam', 'wood')); s.wall('x', 4.5, -11, -5.6, 0, 3.95, 1, holes=[(-9.6, -7.4, 1.3, 2.4, 'win')], **tin); C = s.c('#4d5557', 'leg', paint=.3)
    for x in (-5.55, -.15, 5.4, 10.95): s.add('beam', 'steel', C, (x, 1.95, 4.42), (.18, 3.9, .18), strong=120000); s.boxnav(x - .1, x + .1, 4.3, 4.55, 0, 4)
    for a, b in ((-5.55, -.15), (-.15, 5.4), (5.4, 10.95)): s.add('beam', 'steel', C, ((a + b) / 2, 3.99, 4.42), (b - a, .24, .14), strong=90000); s.ramp((a + b) / 2, 4.6, math.pi, 4.7, 2.6, .85)
    s.flat(-11, 11, -4.5, 4.5, 4.42, .30, over=.3, mat='tar', colour=BLUEISH); s.door('motorback', 'x', -4.5, 8.6, 9.55, .01, 2.08, -1); s.door('motorstore', 'z', -11, 1., 1.95, .01, 2.08, -1, locked=1); s.steps(9.08, -4.7, 0., 1.3); s.steps(-11.2, 1.48, math.pi / 2, 1.3)
    s.add('beam', 'steel', C, (-5.6, 1.05, 3.2), (.09, 2.1, .09)) if 0 else None
    # bay 1: a truck on the lift
    for u in (-1, 1): s.push(-2.9 + u * 1.55, 0, -.3, 0); m = s.add('beam', 'steel', s.c('#9c3526', 'in', 'thing', paint=.3), (0, 1.5, 0), (.28, 3.0, .32), strong=60000); s.add('plate', 'steel', s.c('#9c3526', 'in', 'thing', paint=.3), (0, .015, 0), (.6, .03, .7), on=[m]); [s.add('beam', 'steel', s.c(DARK, 'in', 'thing', paint=.2), (-u * .55, 1.02, v * .55), (1.0, .09, .10), turn(Y, -u * v * .55), on=[m], strong=60000) for v in (-1, 1)]; s.boxnav(-.2, .2, -.2, .2, 0, 3, 4); s.pop()
    s.prop('car/pickup', -2.9, 1.08, -.3, 0.); s.prop('metal_tool_chest', -4.9, 0, -3.6, 0, (.7, .5, .7)); s.prop('metal_trash_can', -.8, 0, -4., 0) if 0 else None; s.add('plate', 'tar', s.c('#0c0c0c', 'in', 'thing', 'fine'), (-2.7, .003, .4), (1.1, .004, .8), on=[]); s.prop('old_military_compressor', -.6, 0, -3.3, math.pi / 2, (1.7, .7, 1.2)); s.spot('fix.lift', 'fix', -2.9, 0, 2.9, 0.)
    # bay 2: the covered car nobody claims; bay 3: machines that wait for a mind
    s.prop('covered_car', 2.5, 0, -.6, .06, (1.9, 4.4, 1.4)); s.cov(2.5, 0, -.6, 1.2, 0); s.crate(4.7, -3.8, .1, 1.1, .8, .7); s.prop('rusted_wheel_rim_01', 4.9, 0, -2.8, .7)
    for k, (m, x, z) in enumerate((('robot/dog', 6.3, -3.3), ('robot/dog', 7.2, -3.3), ('robot/mule', 7.0, -.6), ('robot/sentry', 9.7, 1.4), ('robot/hand', 10.3, -3.6), ('robot/hand', 10.3, -2.8))): s.prop(m, x, 0, z, math.pi if k < 3 else math.pi / 2, (.6, .9, 1.0)); s.add('plate', 'painted', s.c(YELLOW, 'in', 'thing', 'fine', paint=.6, age=.8), (x, .003, z), (.9, .004, .07), on=[])
    s.add('box', 'painted', s.c('#7c817c', 'in', 'thing', paint=.2), (6.8, 1.3, -4.32), (1.6, .5, .16)); [s.glow(6.2 + .3 * k, 1.42, -4.23, .05, .04, .006, '#ffb13d' if k % 2 else '#ff3b26', 'led', 'electronics') for k in range(5)]
    # the store room at the west end
    s.shelf(-10.6, -3., math.pi / 2, 2.4, 2.1, .55, load='parts'); s.shelf(-10.6, -.4, math.pi / 2, 2.2, 2.1, .55, seed=4); s.shelf(-6.0, -2.8, -math.pi / 2, 2.6, 2.1, .5, load='parts', seed=5); s.table(-7.4, 3.6, 0, 2.2, .7, .85); s.monitor(-7.0, .85, 3.75, 0.); s.chair(-7.2, 2.9, 0) if 0 else s.chair(-7.2, 2.8, math.pi); s.prop('metal_toolbox', -8.1, .85, 3.6, 2.8); [s.add('wheel', 'rubber', s.c('#1a1a1a', 'in', 'thing'), (-6.3, .12 + .22 * k, .2 + .05 * (k % 2)), (.72, .22, .72)) for k in range(4)]; s.prop('plastic_crate_02', -9.4, 0, -4., .1); s.prop('plastic_crate_02', -9.4, .25, -4., .2); s.prop('propane_tank', -8.5, 0, -4.1, 0)
    for x in (-2.8, 2.6, 8.2): s.tube(x, 3.75, -1.6, 0, .3); s.tube(x, 3.7, 1.8, 0, .3)
    s.tube(-8.3, 3.7, 0, math.pi / 2, .3); s.wall_lamp(-.15, 3.3, 4.5, math.pi); s.wall_lamp(9.08, 2.6, -4.6, 0.); s.poster(-8.9, 1.8, -4.42, 0, .7, .9); s.poster(1.2, 1.8, -4.42, 0, 1.2, .9, '#2c4a3a')
    s.room('motorpool', -5.5, 10.9, -4.4, 4.4, 0, 4.1, ['motorback']); s.room('motorstore', -10.9, -5.7, -4.4, 4.4, 0, 4., ['motorstore'])
    s.spot('smoke.motor', 'smoke', 11.7, -.4, 2.8, -math.pi / 2); s.spot('lean.motor', 'lean', 4.95, 0, -4., math.pi); s.spot('drop.motor', 'drop', 5.0, 0, 3., 0.); s.hide('car', 3.9, 0, -1.9, .7, .8); s.hide('store', -6.2, 0, -4., .6, .85)
    s.find('fuse_box', -7.8, .88, 3.45); s.find('truckkey', -6.7, .88, 3.5); s.find('plates', -10.5, 1.45, -.4, math.pi / 2); s.read('motor_board', 1.2, 1.7, -4.2); s.read('covered_note', 2.6, 1.2, 1.7); s.read('robot_tags', 6.8, 1.1, -4.1); s.find('hoses', -10.5, 1.2, -3., math.pi / 2)
    return s
def workshop():
    s = Hut('workshop', 'Robot workshop', (-90, 299.0, 311), 0., sound='shed', floor=0, eave=4.2, ridge=4.4, w=10, l=14); s.base(-5, 5, -7, 7, mat='concrete'); s.floor(-4.9, 4.9, -6.9, 6.9, 'slab'); B = dict(skin='block', colour=0, stud=9)
    s.wall('x', 7, -5, 5, 0, 4.2, 1, holes=[(-3.8, -.6, -.02, 3.2, 'trim'), (1.6, 2.6, -.02, 2.2, 'door')], **B); s.wall('x', -7, -5, 5, 0, 4.2, -1, holes=[(-3, -1.4, 1.4, 2.6, 'win'), (1.4, 3., 1.4, 2.6, 'win')], **B); s.wall('z', -5, -7, 7, 0, 4.2, -1, holes=[(-4.6, -3., 1.4, 2.6, 'win'), (.2, 1.8, 1.4, 2.6, 'win')], **B); s.wall('z', 5, -7, 7, 0, 4.2, 1, holes=[(-5.4, -4.4, -.02, 2.2, 'door'), (0, 1.6, 1.4, 2.6, 'win')], **B)
    s.flat(-5, 5, -7, 7, 4.22, 0, holes=[(-4.3, -3.2, -6.2, -5.1)], parapet=.25, colour=OLIVE); s.ladder(-3.75, -6.25, 0, 4.5, 0.); s.push(-2.75, 4.5, -5.65, 0); s.add('plate', 'steel', s.c('#4d5557', 'face'), (0, .5, 0), (1.0, .03, 1.1), turn(Z, 1.25)); s.pop()
    s.add('beam', 'steel', s.c(DARK, 'dry', paint=.3), (-1.4, 3.33, 7.16), (7., .10, .06), strong=60000); s.door('workshopbig', 'x', 7, -3.8, -.6, .04, 3.2, 1, 'slide', 0 if 0 else 1, colour='#4c5a62', open_=0.); s.door('workshopdoor', 'x', 7, 1.6, 2.6, .01, 2.18, 1, vis=True, open_=0.); s.door('workshopeast', 'z', 5, -5.4, -4.4, .01, 2.18, 1)
    s.ramp(-2.2, 7.15, math.pi, 3.6, 2.4, .6); s.steps(2.1, 7.15, math.pi, 1.4, 4); s.steps(5.15, -4.9, -math.pi / 2, 1.4, 4)
    # two tables where they lie open, one that hangs from the chain
    for k, (z, m) in enumerate(((-2.6, 'robot/hand'), (1.2, 'robot/dog'))):
        s.table(-.2, z, math.pi / 2, 2.2, .95, .82, 'steel'); s.prop('robot/dog' if k else 'robot/hunter', -.2, .83, z, math.pi / 2 + .1 * k); s.push(-.2, 0, z, 0); s.lamp(0, 2.35, 0, 1.5); s.sheet(.35, .84, .85, .3); s.add('box', 'electronics', s.c('#c9661f', 'in', 'thing'), (.32, .87, -.9), (.16, .07, .24)); s.pop()
    I = s.c(YELLOW, 'in', 'thing', paint=.4); r = s.add('beam', 'steel', I, (2.6, 4.0, 0), (.12, .2, 8.), strong=60000); s.add('box', 'steel', I, (2.6, 3.75, 1.9), (.24, .3, .24), on=[r]); s.add('pipe', 'steel', s.c('#8d918f', 'in', 'thing'), (2.6, 2.95, 1.9), (.02, 1.3, .02), on=[r]); s.prop('robot/hand', 2.6, .55, 1.9, .4); s.add('pipe', 'steel', s.c('#8d918f', 'in', 'thing'), (2.6, 2.3, 1.9), (.3, .03, .03))
    s.table(-4.45, -1.4, math.pi / 2, 3.2, .75, .9); s.table(-4.45, 3.6, math.pi / 2, 3., .75, .9); s.table(1.4, -6.45, 0, 3.4, .75, .9); s.prop('bench_vice_01', -4.35, .9, -.4, math.pi / 2); s.prop('old_drill_press', -4.5, .9, 4.6, math.pi / 2); s.prop('metal_toolbox', -4.5, .9, -2.3, 1.3); s.prop('metal_tool_chest', -4.5, 0, 1.2, math.pi / 2, (.5, .7, .7)); s.prop('portable_welding_cart', 3.9, 0, 5.8, 2.6, (.8, .7, 1.5)); s.prop('korean_fire_extinguisher_01', 1.2, 0, 6.6, math.pi); s.prop('industrial_storage_cart', 3.9, 0, -2.4, math.pi / 2, (1.1, 1.6, 1.4)); s.prop('standing_chalkboard_01', 3.9, 0, 3.5, -1.3, (.8, .8, 1.5)); s.prop('metal_stool_02', -3.6, 0, 3.4, 0); s.prop('metal_stool_02', 1., 0, -2.8, 0); s.prop('boombox', 2.6, .9, -6.5, 0.); s.prop('modified_thermos', .4, .9, -6.4, 0)
    s.monitor(.8, .9, -6.6, math.pi); s.monitor(1.45, .9, -6.6, math.pi - .15, '#43301c'); s.chair(1.1, -5.7, 0.); s.shelf(4.6, -1.0 if 0 else 6.0, -math.pi / 2, 1.6, 2., .5, load='parts') if 0 else s.shelf(4.6, -.9, -math.pi / 2, 1.6, 2., .5, load='parts')
    for k in range(5): s.push(-4.72, 1.95 + .0 * k, 2.55 + .5 * k, math.pi / 2); s.rod('pipe', 'aluminium', s.c('#5a6062', 'in', 'thing', paint=.05), (0, .3, 0), (.05, -.05, -.1), .05); s.rod('pipe', 'aluminium', s.c('#3a3f42', 'in', 'thing', paint=.05), (.05, -.05, -.1), (0, -.42, -.06), .04); s.pop()      # arms on hooks
    for z in (-4.6, 0., 4.6): s.tube(-2.4, 3.8, z, math.pi / 2, .3); s.tube(1.6, 3.8, z, math.pi / 2, .3) if z else None
    s.wall_lamp(2.1, 2.7, 7.1, math.pi); s.wall_lamp(5.1, 2.7, -4.9, -math.pi / 2); s.poster(-4.88, 1.9, -5.6, math.pi / 2, .9, 1.2, '#dfe3e4'); s.poster(0, 1.9, -6.88, 0, .8, .6)
    s.add('box', 'painted', s.c('#7a2a20', 'in', 'thing', paint=.2), (4.86, 1.5, -3.6), (.16, .7, .5)); s.glow(4.77, 1.72, -3.6, .006, .06, .06, '#ff3b26', 'led', 'electronics'); s.find('master2', 4.6, 1.4, -3.6, -math.pi / 2)
    s.room('workshop', -4.9, 4.9, -6.9, 6.9, 0, 4.2, ['workshopbig', 'workshopdoor', 'workshopeast']); s.spot('fix.robot', 'fix', .9, 0, 1.2, math.pi / 2); s.spot('sit.workshop', 'sit', 1.1, .46, -5.7, 0.); s.spot('coffee.workshop', 'coffee', .3, 0, -5.8, 0.); s.hide('bench', 3.6, 0, 1.0, .6, .75)
    s.find('silokey', -4.4, .94, -1.6, math.pi / 2); s.find('dogwhistle', -4.4, .94, 3.1, math.pi / 2); s.find('scrambler', 2.2, .94, -6.35); s.read('repair_queue', 3.7, 1.1, 3.4); s.read('hunter_fault', .1, .84, -1.75, .3); s.read('radio_repair', 1.9, .9, -6.3)
    return s
def coldhouse():
    s = Hut('coldhouse', 'Cold-storage house', (-158, 301.80, 384), 0., sound='steel', floor=0, eave=3.6, ridge=3.9, w=10, l=16); s.base(-5, 5, -8, 8, mat='concrete'); s.floor(-4.9, 4.9, -7.9, 7.9, 'slab', [(2.7, 4.1, -6.7, -5.3)]); W = dict(skin='insul', lining='insul', colour=('#dfe1dc', '#d6d9d4', '#e4e6e1'), inside=('#dfe1dc',), frame=('beam', 'steel'), paint=.08, age=.35, stud=2.4)
    s.wall('x', 8, -5, 5, 0, 3.6, 1, holes=[(-1.4, 1.4, -.02, 2.6, 'door')], **W); s.wall('x', -8, -5, 5, 0, 3.6, -1, holes=[(-3.6, -2.6, -.02, 2.1, 'door')], **W); s.wall('z', -5, -8, 8, 0, 3.6, -1, holes=[(-1, .4, 2.5, 3.2, 'open')], **W); s.wall('z', 5, -8, 8, 0, 3.6, 1, holes=[(2.2, 3.2, -.02, 2.1, 'door')], **W); s.wall('x', 5.2, -5, 5, 0, 3.6, 1, holes=[(1.8, 2.8, -.02, 2.1, 'door')], nav=True, **W)
    s.flat(-5, 5, -8, 8, 3.62, 0, mat='alu', colour=('#c9ccc8', '#c2c5c1', '#cfd2ce')); s.add('beam', 'steel', s.c(DARK, 'dry', paint=.3), (0, 2.72, 8.18), (6., .10, .06), strong=60000)
    s.door('colddock', 'x', 8, -1.4, 1.4, .04, 2.6, 1, 'slide', 1, colour='#c9ccc8', locked=0); s.door('coldback', 'x', -8, -3.6, -2.6, .01, 2.08, -1, locked=1, colour='#aeb3b0'); s.door('colddoor', 'z', 5, 2.2, 3.2, .01, 2.08, 1, colour='#aeb3b0', vis=True); s.door('coldinner', 'x', 5.2, 1.8, 2.8, .01, 2.08, 1, colour='#aeb3b0', open_=.6)
    s.steps(5.15, 2.7, -math.pi / 2, 1.4, 5); s.steps(-3.1, -8.15, 0., 1.3, 5); s.ramp(0, 8.2, math.pi, 3.2, 3.2, .9)
    s.lid('coldhatch', 3.4, -6., 0, 1.4, 1); s.spot('deep.cold', 'deep', 3.4, 0, -6., 0.)
    for k in range(6): s.rack(-3.6, -6.9 + 1.0 + k * .75 if 0 else -5.6 + k * 1.45, -math.pi / 2, lights=5 + k % 3); s.rack(-1.3, -5.6 + k * 1.45, math.pi / 2, lights=4 + k % 4)
    for k in range(4): s.rack(1.7, -3.2 + k * 1.45, -math.pi / 2, lights=6)
    tray = s.c('#9ea19c', 'in', 'thing', 'ribbed', paint=.1); [s.add('sheet', 'sheetmetal', tray, (x, 2.55, -1.5), (.4, .004, 11.), strong=9000) for x in (-3.6, -1.3, 1.7)]; [s.add('pipe', 'steel', tray, (x + e * .18, 3.05, z), (.012, 1., .012)) for x in (-3.6, -1.3, 1.7) for e in (-1, 1) for z in (-5.6, -1.6, 2.6)]
    for x in (-3.6, -1.3, 1.7): [s.cable([(x + .06 * j - .09, 2.6, -6.6), (x + .06 * j - .09, 2.6, 4.)], .035, ('#17181a', '#b5541c', '#2c4f7a')[j % 3]) for j in range(4)]
    for z in (-4.4, 0.): s.add('box', 'aluminium', s.c('#c9ccc8', 'in', 'thing', paint=.05), (.2, 3.15, z), (1.6, .6, .9)); [s.add('disc', 'plastic', s.c('#1a1c1d', 'in', 'thing'), (u, 3.15, z - .46), (.46, .46, .03) if 0 else (.46, .03, .46), turn(X, math.pi / 2)) for u in (-.2, .6)]
    # outside: the coolers that blow the warm air out
    H = s.look('#5a5f60', ['thing', 'heater'], .1, .3)
    for k, z in enumerate((-5.6, -3.2, -.8 + 2., 3.6)): s.prop('exterior_aircon_unit', -5.55, .3, z, -math.pi / 2, (.5, 1.9, 1.2)); s.add('box', 'concrete', s.c(0, 'foot'), (-5.6, -.6, z), (.7, 1.3, 2.1), on=[]); s.add('plate', 'steel', H, (-5.86, .35, z), (.01, .5, 1.1))
    s.add('box', 'aluminium', s.c('#b9bdb9', 'thing', paint=.1), (1.5, 4.35, -3.), (2.2, .8, 1.6)); s.add('plate', 'steel', H, (1.5, 4.77, -3.), (1.8, .012, 1.3)); s.add('box', 'aluminium', s.c('#b9bdb9', 'thing', paint=.1), (1.5, 4.35, 2.), (2.2, .8, 1.6)); s.add('plate', 'steel', H, (1.5, 4.77, 2.), (1.8, .012, 1.3)); s.spot('yard.plume0', 'plume', 1.5, 4.9, -3.); s.spot('yard.plume1', 'plume', 1.5, 4.9, 2.); s.spot('yard.plume2', 'plume', -6.1, .6, -4.4)
    # the front room: a shelf of old apples, coats, the watchman's table
    s.table(-3.6, 7.35, 0, 1.8, .7, .75); s.monitor(-3.9, .75, 7.5, 0.); s.chair(-3.5, 6.6, math.pi) ; s.shelf(4.55, 6.6, -math.pi / 2, 1.8, 1.9, .5, load='food'); s.locker(-4.6, 6.1, -math.pi / 2, 2); s.prop('wall_clock', -1.9, 2.1, 5.34, 0.); s.prop('trashbag', 4.3, 0, 7.6, .4); s.prop('plastic_crate_01', 3.4, 0, 7.6, .3)
    s.add('box', 'painted', s.c('#7a2a20', 'in', 'thing', paint=.2), (4.86, 1.5, -.4), (.16, .7, .5)); s.glow(4.77, 1.72, -.4, .006, .06, .06, '#53b7ff', 'led', 'electronics'); s.spot('yard.coldpower', 'switch', 4.5, 1.4, -.4, -math.pi / 2)
    for z in (-6., -2.4, 1.6): s.tube(.35, 2.85, z, math.pi / 2, .1); s.tube(-2.45, 3.3, z, math.pi / 2)
    s.tube(0, 3.3, 6.6, 0); s.wall_lamp(5.08, 2.6, 2.7, -math.pi / 2); s.wall_lamp(0, 3.1, 8.1, math.pi); s.wall_lamp(-3.1, 2.6, -8.1, 0.)
    s.room('coldhouse', -4.9, 4.9, -7.9, 5.1, 0, 3.6, ['coldinner', 'coldback', 'colddoor'], 'steel'); s.room('coldfront', -4.9, 4.9, 5.3, 7.9, 0, 3.6, ['colddock', 'coldinner'], 'steel')
    s.spot('sit.cold', 'sit', -3.5, .46, 6.6, math.pi); s.spot('phone.cold', 'phone', 5.9, -.5, 4.4, -math.pi / 2); s.spot('lean.cold', 'lean', 4.4, 0, 5.75, math.pi); s.hide('racks', .2, 0, -7.2, .7, .85); s.read('cold_log', -3.2, .75, 7.2, .1); s.read('hatch_warning', 3.4, .02, -4.9); s.find('coldkey_spare', -4.5, 1.6, 5.7, math.pi / 2); s.read('apple_ledger', 4.4, 1.0, 6.6, -1.5); s.find('wardenkey', 1.7, 1.3, 2.3, 0.)
    return s
def chapel():
    s = Hut('chapel', 'Meeting house', (-3, 299.50, 367), .9, sound='house', floor=0, eave=4.4, ridge=8, w=9, l=16); s.base(-4.5, 4.5, -8, 8); s.floor(-4.4, 4.4, -7.9, 7.9, 'boards'); W = dict(skin='clap', lining='plaster', colour=WHITE, inside=('#cdc6b2', '#c5bea9', '#d2cbb8'), paint=.5)
    win = [(z, z + 1.1, 1.2, 3.7, 'win') for z in (-6.2, -2.9, .4, 3.7)]; s.wall('z', -4.5, -8, 8, 0, 4.4, -1, holes=win, **W); s.wall('z', 4.5, -8, 8, 0, 4.4, 1, holes=[win[0], (*win[1][:4], 'board'), *win[2:]], **W); s.wall('x', -8, -4.5, 4.5, 0, 4.4, -1, holes=[(2.6, 3.5, -.02, 2.1, 'door')], **W); s.wall('x', 8, -4.5, 4.5, 0, 4.4, 1, holes=[(-.95, .95, -.02, 2.6, 'open'), (-3.6, -2.6, 1.2, 3.2, 'win'), (2.6, 3.6, 1.2, 3.2, 'win')], **W)
    s.gable(-4.5, 4.5, -8, 8, 4.4, 3.7, colour=('#4a4d4f', '#434648', '#515456'), ends=('boards', WHITE), end_holes=(((-.5, .5, 5.6, 6.8),), ((-1.45, 1.45, 4.3, 8.2),))); s.door('chapelback', 'x', -8, 2.6, 3.5, .01, 2.08, -1, mat='wood', colour='#3e4f46')
    # the steeple in front: porch below, bell above. It is seen from everywhere
    P = s.c(0, 'foot', 'dry', 'leg', age=.5); w = 1.45; legs = [s.add('beam', 'wood', P, (u * w, 5.0, 9.5 + v * w), (.2, 12.6, .2), strong=120000) for u in (-1, 1) for v in (-1, 1)]; s.base(-1.6, 1.6, 8.3, 11., 1.8); s.floor(-1.5, 1.5, 8.0, 10.95, 'boards'); O = [s.look(c, ['face', 'skin', 'far2'], .5, .5) for c in WHITE]
    for side, (ax, at, a, b) in enumerate((('x', 11.03, -1.55, 1.55), ('z', -1.55, 7.98, 11.03), ('z', 1.55, 7.98, 11.03), ('x', 7.96, -1.55, 1.55))):
        H = [(-.95, .95, -1, 2.6)] if side == 0 else [(-9, 99, -1, 6.6)] if side == 3 else [(9.0, 10., 1.2, 2.6)]; H.append(((-.75, .75) if ax == 'x' else (8.75, 10.25)) + (8.6, 10.3))
        for k, (u0, u1, v0, v1) in enumerate(cells(a, b, -.1, 11.2, 3.2, .21, H)): m = (u0 + u1) / 2; s.add('plank', 'wood', O[k % 3], (m, (v0 + v1) / 2, at) if ax == 'x' else (at, (v0 + v1) / 2, m), (u1 - u0, v1 - v0 + .02, .022) if ax == 'x' else (.022, v1 - v0 + .02, u1 - u0), on=sorted(legs, key=lambda i: math.dist(s.P[i][3:6:2], (m, at) if ax == 'x' else (at, m)))[:2], strong=3000)
        if side: s.boxnav(*((a, b, at - .1, at + .1) if ax == 'x' else (at - .1, at + .1, a, b)), 0, 4) if side < 3 else None
        else: s.boxnav(-1.55, -.95, 10.95, 11.12, 0, 4); s.boxnav(.95, 1.55, 10.95, 11.12, 0, 4)
    for y, hole in ((3.4, (-1.2, -.3, 8.2, 9.1)), (8.2, (.4, 1.3, 8.2, 9.1))): [s.add('plank', 'wood', s.c(0, 'in', age=.6), ((a + b) / 2, y - .03, (c + d) / 2), (b - a - .006, .06, d - c), on=legs, strong=9000) for a, b, c, d in cells(-1.45, 1.45, 8.05, 10.95, .24, 3., [hole])]
    s.ladder(-.75, 8.95, 0, 3.4, math.pi, mat='wood'); s.ladder(.85, 8.95, 3.4, 8.2, math.pi, mat='wood'); B = s.c('#8a6a34', 'in', 'thing', paint=.3); y_ = s.add('beam', 'wood', s.c(0, 'dry'), (0, 10.2, 9.5), (2.8, .16, .16), on=legs, strong=20000); s.add('cone', 'copper', B, (0, 9.75, 9.5), (.78, .62, .78), on=[y_], strong=9000); s.add('cylinder', 'copper', B, (0, 9.42, 9.5), (.86, .10, .86), on=[y_], strong=9000); s.add('rope', 'rope', s.c(0, 'in', 'thing'), (.15, 6.6, 9.5), (.03, 6., .03), on=[y_])
    SP = [s.look(c, ['face', 'skin'], .4, .5) for c in ('#4a4d4f', '#434648')]                        # the spire: four long sides that lean together
    for k in range(4):
        a = k * math.pi / 2; lean = math.atan2(1.85, 5.6); L = math.hypot(1.85, 5.6)
        for j in range(6): f0, f1 = j / 6, (j + 1) / 6; m = (f0 + f1) / 2; r = 1.85 * (1 - m); q = qm(turn(Y, -a), turn(Z, lean)); s.add('plate', 'wood', SP[(j + k) % 2], (math.cos(a) * r, 11.25 + 5.6 * m, 9.5 + math.sin(a) * r), (.03, L / 6 + .03, 2 * 1.85 * (1 - f0) + .02), q, on=legs if j == 0 else [len(s.P) - 1], strong=30000)
    s.add('pipe', 'iron', s.c(DARK, 'dry'), (0, 17.4, 9.5), (.04, 1.4, .04), strong=9000); s.add('plank', 'copper', s.c('#4f7a68', 'dry'), (.1, 17.7, 9.5), (.8, .16, .02), strong=9000); s.prop('robot/bird', 0, 16.85, 9.5, .6) if 0 else None
    s.door('chapelL', 'x', 11.03, -.95, 0, .01, 2.58, 1, side=0, mat='wood', colour='#3e4f46', open_=.0); s.door('chapelR', 'x', 11.03, 0, .95, .01, 2.58, 1, side=1, mat='wood', colour='#3e4f46', open_=.0); s.steps(0, 11.2, math.pi, 2.6, 7)
    # the command room: benches pushed to the walls, tables across the middle, screens where the pulpit was
    D = s.c('#3d2a1c', 'in', 'thing', paint=.1, age=.3)
    for k, (x, z, yw) in enumerate(((-3.7, 5.2, -math.pi / 2), (-3.7, 2.6, -math.pi / 2), (3.7, 5.2, math.pi / 2), (3.7, 2.6, math.pi / 2), (3.75, -.6, math.pi / 2), (2.7, 7.4, .05))):
        s.push(x, 0, z, yw); e = [s.add('plank', 'wood', D, (u * 1.1, .45, 0), (.04, .9, .45)) for u in (-1, 1)]; s.add('plank', 'wood', D, (0, .44, -.02), (2.2, .035, .38), on=e, strong=6000); s.add('plank', 'wood', D, (0, .72, .2), (2.2, .34, .025), turn(X, .1), on=e, strong=6000); s.boxnav(-1.1, 1.1, -.25, .25, 0, .9, 4); s.pop()
    s.table(-1.1, -.6, 0, 2.4, 1.1, .76); s.table(1.3, -.6, 0, 2.4, 1.1, .76); s.sheet(-.9, .76, -.6, 0, 1.9, .95, '#d8dccb'); s.add('box', 'plastic', s.c('#a03028', 'in', 'thing', 'fine'), (-.6, .79, -.5), (.03, .05, .03)); s.add('box', 'plastic', s.c('#2c4f7a', 'in', 'thing', 'fine'), (-1.4, .79, -.8), (.03, .05, .03)); s.chair(-1.6, .5, 0.); s.chair(.4, .55, .3); s.chair(1.8, .5, -.2); s.chair(-.4, -1.8, math.pi + .2); s.prop('classic_laptop', 1.6, .76, -.6, .2); s.prop('modified_thermos', 2.2, .76, -.3, 0); s.prop('office_notepads', .8, .76, -.55, .1); s.prop('wooden_bookshelf_worn', 4.05, 0, .4, -math.pi / 2, (.5, 1.2, 1.9)); s.prop('old_gas_mask', -1.9, .76, -.95, .5)
    pul = s.add('box', 'wood', s.c('#7d6a4a', 'in', 'thing', paint=.5), (0, .15, -6.3), (5.2, .3, 2.6), on=[]); s.push(0, .3, 0, 0)
    for k, x in enumerate((-1.75, -.6, .6, 1.75)):
        for j in range(2): m = s.add('box', 'plastic', s.c('#1b1d1e', 'in', 'thing', paint=.05), (x, 1.35 + .72 * j, -7.45), (1.1, .66, .06)); s.add('plate', 'glass', s.look(('#1f4a52', '#3a2c18', '#1f3a5a', '#24443a')[(k + j) % 4], ['in', 'thing', 'screen'], 0, .05), (x, 1.35 + .72 * j, -7.415), (1.04, .60, .004), on=[m])
    s.table(0, -6.2, 0, 3.4, .8, .74); s.monitor(-.9, .74, -6.3, math.pi); s.monitor(.0, .74, -6.35, math.pi); s.monitor(.9, .74, -6.3, math.pi, '#3a2c18'); s.chair(0, -5.4, 0.) if 0 else s.chair(0, -5.35, 0.); s.pop(); s.rack(-3.9, -6.6, math.pi / 2, lights=6); s.rack(-3.9, -5.9, math.pi / 2, lights=5); s.cable([(-3.5, .05, -5.6), (-1.6, .05, -4.8), (-1.2, .05, -1.2), (.3, .05, -.9)], .04); s.cable([(-3.5, .05, -5.7), (-1.5, .35, -5.0)], .04)
    s.prop('standing_chalkboard_01', 3.3, 0, -3.4, -.9, (.8, .8, 1.5)); s.prop('vintage_radio_transceiver', 1.4, 1.04, -6.0, 0.); s.prop('drawer_cabinet', -4.1, 0, -2.4, math.pi / 2, (.5, 1.2, 1.9)); s.prop('hanging_picture_frame_01', -4.36, 1.9, -.2 + 2.1, math.pi / 2) ; s.prop('hanging_picture_frame_01', 4.36, 1.9, 2.1, -math.pi / 2); s.heater(-3.4, .9, -1.2); s.poster(-4.36, 1.9, -4.1, math.pi / 2, 1.5, 1.1, '#cfd6c6')
    s.lamp(-1.1, 2.7, -.6, 1.8); s.lamp(1.3, 2.7, -.6, 1.8); s.lamp(0, 3.0, 4.2, 1.5); s.tube(0, 4.1, -5.6, 0, .4); s.wall_lamp(0, 3.0, 11.1, math.pi); s.wall_lamp(3.05, 2.6, -8.1, 0.); s.lamp(0, 7.3, 9.5, .4); s.steps(3.05, -8.2, 0., 1.3, 6)
    s.room('chapel', -4.4, 4.4, -7.9, 7.9, 0, 4.4, ['chapelback'], 'house'); s.room('steeple', -1.45, 1.45, 8., 10.95, 0, 3.4, ['chapelL', 'chapelR'], 'house')
    s.spot('sit.chapel', 'sit', 0, .76, -5.35, 0.); s.spot('view.chapel', 'view', -.4, 0, .9, 0.); s.spot('warm.chapel', 'warm', -2.6, 0, 1.4, math.pi / 2); s.spot('coffee.chapel', 'coffee', 2.6, 0, .4, .4); s.spot('sit.pew', 'sit', 3.72, .46, 5.2, math.pi / 2); s.spot('view.steeple', 'view', 0, 8.2, 10.3, math.pi); s.hide('pews', 3.8, 0, 7.2, .7, .85); s.hide('belfry', -.9, 3.4, 10.2, .7, .9)
    s.find('codebook', 1.55, 1.06, -5.75); s.find('campmap', -1.3, .78, -.35); s.find('chapelsafe', -4.0, .9, -2.4, math.pi / 2); s.find('orderdesk', 0, 1.1, -5.9); s.read('order_board', 3.1, 1.1, -3.3); s.read('minister_letter', -3.85, 1.0, -2.4, 1.5); s.read('village_photo', 4.2, 1.75, 2.1); s.read('bell_rope', .15, 3.42, 9.7); s.spot('yard.bell', 'switch', .15 + .1,  3.42 + .45,  9.7); s.read('hymn_board', -4.2, 1.8, 1.9); s.read('meeting_minutes', 2.3, .77, -.8, .4)
    s.find('belfry_box', -1.0, 8.24, 10.4)
    return s
def bunkhouse():
    s = Hut('bunkhouse', 'Bunkhouse', (-12, 298.40, 425), .5, sound='house', floor=0, eave=3, ridge=5, w=8, l=20); s.base(-4, 4, -10, 10); s.floor(-3.9, 3.9, -9.9, 9.9, 'boards'); W = dict(skin='boards', colour=OLIVE, inside=('#b9a37a', '#ad966c', '#c2ad86')); L = dict(lining='ply')
    win = lambda *q: [(a, a + 1.2, 1.1, 2.2, 'win') for a in q]; s.wall('z', -4, -10, 10, 0, 3, -1, holes=win(-8.6, -5.4, -2.2, 3.4), **W, **L); s.wall('z', 4, -10, 10, 0, 3, 1, holes=win(-7., -3.8, 1.5) + [(4.4, 5.35, -.02, 2.1, 'door'), (7.4, 8.2, 1.7, 2.3, 'win')], **W, **L); s.wall('x', 10, -4, 4, 0, 3, 1, holes=[(-2.6, -1.8, 1.7, 2.3, 'win')], **W, **L); s.wall('x', -10, -4, 4, 0, 3, -1, holes=[(-.5, .45, -.02, 2.1, 'door')], **W, **L)
    s.wall('x', 0, -3.94, 3.94, 0, 2.98, 1, skin='ply', lining='ply', colour=('#b9a37a', '#ad966c', '#c2ad86'), inside=('#b9a37a', '#ad966c'), holes=[(.9, 1.85, -.02, 2.1, 'door')]); s.wall('x', 6.2, -3.94, 3.94, 0, 2.98, 1, skin='ply', lining='ply', colour=('#cfd6d6',), inside=('#b9a37a', '#ad966c'), holes=[(-1.4, -.5, -.02, 2.1, 'door')])
    s.gable(-4, 4, -10, 10, 3, 2.1, ends=('boards', OLIVE), ceiling='ply', colour=('#5b615f', '#545a58', '#626866')); s.door('bunkfront', 'z', 4, 4.4, 5.35, .01, 2.08, 1, mat='wood', colour='#6a3a2a'); s.door('bunkend', 'x', -10, -.5, .45, .01, 2.08, -1, mat='wood', colour='#6a3a2a'); s.door('bunkinner', 'x', 0, .9, 1.85, .01, 2.08, 1, mat='wood', colour='#8a7a58', open_=.8); s.door('bunkwash', 'x', 6.2, -1.4, -.5, .01, 2.08, 1, mat='wood', colour='#8a7a58', open_=.5); s.steps(4.2, 4.88, -math.pi / 2, 1.6); s.steps(0, -10.2, 0., 1.5)
    # ten beds, and what ten people put round them
    cols = ('#55603f', '#6a3a34', '#3f5560', '#6a5a48', '#4a4a56')
    for k, z in enumerate((-8.7, -6.3, -3.9, -1.5)):
        s.bunk(-3.0, z, -math.pi / 2, cols[k % 5], k % 2); s.spot(f'sleep.bunk{k}', 'sleep', -3.0, .58, z, -math.pi / 2); s.crate(-1.65, z + .85, .1, .55, .42, .4); s.lamp(-2.6, 2.35, z + 1.2, .5) if k % 2 else None
        if k < 3: s.bunk(3.0, z + .2, math.pi / 2, cols[(k + 2) % 5], (k + 1) % 2); s.spot(f'sleep.bunk{k + 4}', 'sleep', 3.0, .58, z + .2, math.pi / 2)
    s.locker(3.72, -1.2, math.pi / 2, 3, open_=1); s.spot('locker.bunk', 'locker', 2.9, 0, -1.2, -math.pi / 2); s.add('cloth', 'wool', s.c('#6b4a3a', 'in', 'thing', paint=.8), (.6, .008, -5.4), (1.6, .012, 2.6), on=[]); s.prop('boombox', -1.65, .44, -7.85, 1.9); s.prop('trashbag', .9, 0, -9.4, .2); [s.poster(-3.9, 1.55 + .1 * (k % 2), -7.3 + 2.4 * k, math.pi / 2, .3, .4, ('#c9b48a', '#8aa0b0', '#d8d2c0')[k]) for k in range(3)]
    s.cable([(-3.8, 2.7, -9.6), (3.8, 2.6, -6.5)], .008, '#c9c0a8'); [s.add('cloth', 'cloth', s.c(('#c9c4b2', '#4a5040', '#5a3a34')[k], 'in', 'thing', paint=.8), (-1.6 + 1.5 * k, 2.36, -8.72 + .62 * k), (.42, .55, .03), turn(Y, -.39)) for k in range(3)]
    # the kitchen: stove, a long table, cards that were laid down in the middle of a hand
    s.prop('electric_stove', 3.5, 0, 1.0, -math.pi / 2, (.6, .7, .9)); s.table(3.55, 2.6, math.pi / 2, 2.1, .65, .9); s.prop('vintage_microwave', 3.5, .9, 3.2, -math.pi / 2); s.shelf(-3.6, 5.2, math.pi / 2, 1.8, 2., .5, load='food', seed=2); s.prop('barrel_stove', -3.3, 0, .8, math.pi / 2, (.6, .6, .9)); s.add('pipe', 'steel', s.c('#3b3634', 'in', 'thing', paint=.7), (-3.3, 1.9, .8), (.15, 2.1, .15)); s.spot('warm.bunk', 'warm', -2.3, 0, 1.0, math.pi / 2)
    s.table(-.9, 3.1, math.pi / 2, 3.0, .9, .76); [s.chair(-1.75, z, -math.pi / 2, colour=c) for z, c in ((2.1, '#3c4a42'), (3.1, '#6a3a2a'), (4.1, '#3c4a42'))]; [s.chair(-.05, z, math.pi / 2, colour=c) for z, c in ((2.2, '#6a3a2a'), (3.9, '#3c4a42'))]
    for k in range(22): a = h01('card', k); s.add('plate', 'paper', s.c('#e9e4d6' if k % 3 else '#8a2f2a', 'in', 'thing', 'fine'), (-.9 + .55 * (a - .5) + (.25 if k % 4 == 0 else 0), .763 + .0009 * k, 2.7 + .8 * (h01('c2', k) - .5)), (.063, .0009, .088), turn(Y, a * 9), on=[]) if 0 else s.add('plate', 'paper', s.c('#e9e4d6' if k % 3 else '#8a2f2a', 'in', 'thing', 'fine'), (-.9 + .55 * (a - .5), .7625 + .0009 * k, 2.7 + .8 * (h01('c2', k) - .5)), (.063, .0012, .088), turn(Y, a * 9))
    for k in range(3): s.add('cylinder', 'plastic', s.c(('#a03028', '#2c4f7a', '#e0dccf')[k], 'in', 'thing', 'fine'), (-.9 + .08 * k, .78, 3.25), (.04, .03, .04))
    for k, (x, z) in enumerate(((-1.15, 2.1), (-.62, 2.3), (-1.2, 3.9))): s.add('can', 'steel', s.c('#d8d4c6', 'in', 'thing', paint=.1), (x, .81, z), (.08, .1, .08))
    s.spot('cards.bunk', 'cards', -1.75, .46, 2.1, -math.pi / 2); s.spot('cards.bunk2', 'cards', -.05, .46, 2.2, math.pi / 2); s.spot('eat.bunk', 'eat', -1.75, .46, 4.1, -math.pi / 2); s.spot('eat.bunk2', 'eat', -.05, .46, 3.9, math.pi / 2); s.spot('coffee.bunk', 'coffee', 2.8, 0, 2.2, -math.pi / 2); s.prop('medical_box', 3.4, .9, 2.45, -1.5); s.prop('painted_wooden_chair_01', 2.4, 0, 3.4, 2.2); s.prop('dartboard', -1.2, 1.75, .1, 0.); s.prop('wall_clock', 3.86, 2.2, 3.4, -math.pi / 2); s.prop('Television_01', 3.5, .9, 1.95, -1.9); s.prop('sofa_03', 1.3, 0, 5.75, math.pi, (2.7, .9, .8)); s.spot('sit.sofa', 'sit', 1.8, .46, 5.55, 0.)
    # the shower
    T = s.c('#cfd6d6', 'in', 'thing', paint=.3); [s.add('plate', 'plastic', T, (-1.9 - .9 * k, 1.1, 9.05), (.03, 2.1, 1.6)) for k in range(3)]; [s.rod('pipe', 'steel', s.c(STEEL, 'in', 'thing', paint=.05), (-2.35 - .9 * k, 1.0, 9.8), (-2.35 - .9 * k, 2.15, 9.8), .03) for k in range(2)]; [s.add('cone', 'steel', s.c(STEEL, 'in', 'thing', paint=.05), (-2.35 - .9 * k, 2.12, 9.62), (.16, .09, .16)) for k in range(2)]
    [s.add('bucket' if 0 else 'box', 'concrete', s.c('#e6e8e6', 'in', 'thing', paint=.1), (3.6, .82, 7. + .9 * k), (.42, .16, .55)) for k in range(2)]; s.add('plate', 'glass', s.c('#9fb0b0', 'in', 'thing'), (3.88, 1.6, 7.45), (.006, .7, 1.5)); s.locker(1.6, 9.7, 0., 4, '#6b7a70', open_=2); s.spot('locker.wash', 'locker', 1.6, 0, 8.9, math.pi); s.spot('pee.wash', 'pee', .1, 0, 9.3, math.pi); s.prop('trashbag', 3.5, 0, 9.4, 1)
    s.table(-3.4, 7.2, math.pi / 2, .9, .6, .8); s.add('cloth', 'cloth', s.c('#d8d4c6', 'in', 'thing', paint=.8), (-3.4, .84, 7.2), (.5, .08, .4))
    for x, z in ((0, -7.4), (0, -2.8), (-.9, 3.1), (2.4, 3.), (0, 8.2)): s.lamp(x, 2.3, z, .55)
    s.wall_lamp(4.08, 2.6, 4.88, -math.pi / 2); s.wall_lamp(0, 2.6, -10.1, 0.); s.room('bunks', -3.9, 3.9, -9.9, -.1, 0, 3, ['bunkend', 'bunkinner'], 'house'); s.room('mess', -3.9, 3.9, .1, 6.1, 0, 3, ['bunkfront', 'bunkinner', 'bunkwash'], 'house'); s.room('wash', -3.9, 3.9, 6.3, 9.9, 0, 3, ['bunkwash'], 'house')
    s.find('guardcard', 2.9 + .75, 1.2, -1.2, -math.pi / 2); s.find('pillow_pistol', -3.0, .66, -9.45); s.find('aid_bunk', 3.5, .95, 2.4, -math.pi / 2); s.find('washkey', 1.4, 1.2, 9.5, math.pi); s.read('card_score', -.9, .79, 3.6, .3); s.read('letter_home', -1.65, .43, -5.45, .4); s.read('duty_roster', -.2, 1.7, .25); s.read('kids_drawing', -3.8, 1.5, -4.9); s.read('stew_note', 3.45, .93, 1.7, 1.5); s.read('diary', 3.0, .66, -8.0, .4); s.read('mirror_note', 3.8, 1.5, 7.2)
    return s
def kennel():
    s = Hut('kennel', 'Kennels', (0, 297.75, 398), 0., sound='shed', floor=0, eave=2.8, ridge=3, w=10, l=8); s.base(-5, 5, -4, 4, mat='concrete'); s.floor(-4.9, 4.9, -3.9, 3.9, 'slab'); W = dict(skin='boards', colour=('#6b6a5c', '#626154', '#747363'), age=.7)
    s.wall('x', -4, -5, 5, 0, 2.8, -1, holes=[(1.8, 2.75, -.02, 2.1, 'door')], **W); s.wall('z', 5, -4, 4, 0, 2.5, 1, holes=[(-3., -1.8, 1.2, 2.1, 'win')], **W); s.wall('z', -5, -4, 4, 0, 2.5, -1, **W); s.flat(-5, 5, -4, 4, 2.82, .3, over=.4, colour=('#5b615f', '#545a58', '#626866')); s.door('kennelback', 'x', -4, 1.8, 2.75, .01, 2.08, -1, mat='wood', colour='#4a4a3e'); s.steps(2.28, -4.2, 0., 1.3)
    M = s.c(0, 'mesh'); F = s.c(STEEL, 'thing', paint=.2)
    for k in range(4):                                                                                    # runs open to the south, a door of mesh for each
        x0, x1 = -4.9 + 2.0 * k, -2.9 + 2.0 * k; p = [s.add('pipe', 'steel', F, (x, 1.2, z), (.05, 2.4, .05)) for x in (x0, x1) for z in (.2, 3.9)]
        for ax, at, a, b in (('z', x1, .2, 3.9), ('x', .2, x0, x1), ('x', 3.9, x0, x0 + 1.05)): [s.add('sheet', 'wire', M, ((u + v) / 2, 1.2, at) if ax == 'x' else (at, 1.2, (u + v) / 2), (v - u, 2.3, .006) if ax == 'x' else (.006, 2.3, v - u), on=p) for u, v in cuts(a, b, .9, [])]; s.boxnav(*((a, b, at - .05, at + .05) if ax == 'x' else (at - .05, at + .05, a, b)), 0, 2.4, 2)
        s.push(x0 + 1.55, 0, 3.6, .9 + .3 * k); d = s.add('pipe', 'steel', F, (0, 1.1, 0), (.04, 2.1, .04)); s.add('sheet', 'wire', M, (0, 1.1, -.42), (.006, 2.05, .8), on=[d]); s.pop()
        s.push(x0 + 1.0, 0, 1.0, math.pi); C = s.c('#8a6a44', 'in', 'thing', age=.6); [s.add('plank', 'pine', C, q, z) for q, z in (((0, .05, 0), (1.1, .04, .9)), ((-.55, .4, 0), (.03, .75, .9)), ((.55, .4, 0), (.03, .75, .9)), ((0, .4, .44), (1.1, .75, .03)), ((0, .80, 0), (1.25, .035, 1.05)))]; s.add('bag', 'hay', s.c(0, 'in', 'thing'), (0, .13, 0), (.95, .14, .75)); s.pop()
        s.add('bucket', 'steel', s.c('#9a9c98', 'in', 'thing', paint=.2), (x0 + .3, .13, 2.6), (.26, .24, .26))
        if k in (0, 1, 3): s.prop('robot/dog', x0 + 1.0, .0, 2.3, math.pi + .5 * (k - 1)); s.add('box', 'electronics', s.c(DARK, 'in', 'thing'), (x0 + 1.0, .03, 2.3), (.7, .05, 1.0), on=[])
    s.table(-3.2, -3.3, 0, 2.4, .7, .85); s.shelf(.4, -3.6, 0, 1.6, 1.9, .5, load='food', seed=9); s.prop('compost_bag_02', 4.3, 0, -3.3, .5); s.prop('compost_bag_02', 4.4, 0, -2.7, 1.2); s.prop('metal_stool_02', -2.6, 0, -2.4, 0); s.add('ring', 'leather', s.c('#7a2f22', 'in', 'thing'), (-3.6, 1.55, -3.85), (.16, .16, .03) if 0 else (.16, .03, .16), turn(X, math.pi / 2)); s.lamp(-2.2, 2.15, -2., .5); s.lamp(2.4, 2.15, -1.8, .5); s.wall_lamp(2.28, 2.6, -4.1, 0.)
    s.room('kennel', -4.9, 4.9, -3.9, .2, 0, 2.7, ['kennelback']); s.hide('straw', 4.0, 0, -.8, .8, .9); s.spot('feed.kennel', 'pile', -2.6, 0, -2.6, 0.); s.spot('smoke.kennel', 'smoke', 5.8, -.3, -1, -math.pi / 2); s.find('kennelremote', -3.4, .89, -3.2); s.find('meat', .4, 1.0, -3.5); s.read('dog_names', -2.4, .86, -3.2, .2); s.read('old_collar', -3.6, 1.5, -3.7); s.spot('yard.kennel', 'switch', -3.4, .9, -3.0, 0.)
    return s
def greenhouse():
    s = Hut('greenhouse', 'Greenhouse', (-28, 297.95, 434), 1.2, sound='house', floor=0, eave=2.4, ridge=3.9, w=7, l=16); s.base(-3.5, 3.5, -8, 8, mat='concrete'); s.floor(-3.4, 3.4, -7.9, 7.9, 'slab'); W = dict(skin='glass', frame=('beam', 'aluminium'), stud=.95, th=.06, nav=True)
    for ax, at, a, b, o, H in (('z', -3.5, -8, 8, -1, []), ('z', 3.5, -8, 8, 1, []), ('x', -8, -3.5, 3.5, -1, [(-.5, .5, -.02, 2.1, 'open')]), ('x', 8, -3.5, 3.5, 1, [(-.5, .5, -.02, 2.1, 'open')])): s.wall(ax, at, a, b, 0, 2.4, o, holes=H, **W)
    s.gable(-3.5, 3.5, -8, 8, 2.4, 1.6, over=.12, skin='glass', ends=None, step=1.9, tie=False, frame=('beam', 'aluminium'))
    for z in (-8, 8): [s.add('glass', 'glass', s.c(0, 'face', age=.4), (x, 2.4 + (1.6 * (1 - (abs(x) + .3) / 3.5)) / 2, z), (.6, max(.1, 1.6 * (1 - (abs(x) + .3) / 3.5)), .006)) for x in (-2.7, -2.1, -1.5, -.9, -.3, .3, .9, 1.5, 2.1, 2.7)]
    s.door('greenN', 'x', -8, -.5, .5, .01, 2.08, -1, vis=True, colour='#b9beb9', open_=.3) if 0 else s.door('greennorth', 'x', -8, -.5, .5, .01, 2.08, -1, vis=True, colour='#b9beb9', open_=.35); s.door('greensouth', 'x', 8, -.5, .5, .01, 2.08, 1, vis=True, colour='#b9beb9'); s.steps(0, -8.1, 0., 1.4, 4); s.steps(0, 8.1, math.pi, 1.4, 4)
    G = ['#4a6a32', '#5a7a3a', '#3f5c2c', '#7a8a3a']; st = s.c('#8a6a44', 'in', 'thing', age=.7)
    for x in (-2.75, 2.75):
        for z in (-6., -3.1, -.2, 2.7, 5.6): s.table(x, z, math.pi / 2, 2.6, 1.1, .8)
    for x in (-2.75, 2.75):
        for k in range(26):
            z = -7.1 + k * .55; r = h01('gh', x, k)
            if r < .12: continue
            mid = min((-6., -3.1, -.2, 2.7, 5.6), key=lambda q: abs(q - z)); z = max(mid - 1.15, min(mid + 1.15, z)) if r < .82 else max(mid - .82, min(mid + .82, z))     # nothing in the air between two tables
            if r < .5: pot = s.add('bucket', 'plastic', s.c('#7a4a34', 'in', 'thing', paint=.4), (x + .3 * (h01(k, x) - .5), .90, z), (.22, .20, .22)); hh = .25 + .5 * h01(k, x, 1); s.add('rod' if 0 else 'stick', 'greenwood', st, (x + .3 * (h01(k, x) - .5), 1.0 + hh / 2, z), (.012, hh, .012), on=[pot]); [s.add('sphere', 'leaf', s.look(G[int(h01(k, j, x) * 3.99)], ['in', 'thing'], .6, .3), (x + .3 * (h01(k, x) - .5) + .22 * (h01(k, j) - .5), 1.0 + hh * (.35 + .3 * j), z + .22 * (h01(j, k) - .5)), (.24, .18, .24), on=[pot]) for j in range(3)]; [s.add('sphere', 'plastic', s.c('#a8301c', 'in', 'thing', 'fine', paint=.1), (x + .16 * (h01(k, j, 5) - .5), 1.05 + hh * .5 * h01(j, k, 7), z + .16 * (h01(j, 9, k) - .5)), (.05, .05, .05), on=[pot]) for j in range(2 if r > .3 else 0)]
            elif r < .7: s.prop('seeding_tray_01', x, .8, z, r * 9); s.prop('seeding_tray_01', x + .28, .8, z, r * 7)
            elif r < .82: s.prop('potted_plant_04', x + .2, .8, z, r * 20)
            elif r < .92: s.prop('planter_box_01', x, .8, z, math.pi / 2)
    for z in (-6., 0., 6.): s.add('box', 'aluminium', s.c('#3a3d3e', 'in', 'thing', paint=.05), (2.75, 2.15, z), (.35, .08, 1.3)); s.glow(2.75, 2.10, z, .05, .02, .60, '#d49aff')
    s.lamp(0, 2.6, -3., .7); s.lamp(0, 2.6, 4., .7); s.prop('watering_can_metal_01', .6, 0, -5.2, 1.); s.prop('compost_bag_02', -1.4, 0, 7.4, .4); s.prop('compost_bag_02', -1.9, 0, 7.3, 2.); s.prop('compost_bag_02', -1.65, .4, 7.35, 1.2); s.prop('painted_wooden_bench', 1.2, 0, -7.4, 0.); s.spot('sit.green', 'sit', 1.2, .46, -7.3, math.pi); s.spot('water.green', 'fix', 1.7, 0, 1., -math.pi / 2); s.crate(-2.8, 7.2, .1, .9, .6, .6) if 0 else None
    s.room('greenhouse', -3.4, 3.4, -7.9, 7.9, 0, 2.6, ['greennorth', 'greensouth']); s.hide('plants', -2.75, 0, .9, .8, .85); s.find('greenstash', -2.6, .12, 5.6, math.pi / 2); s.find('herbs', 2.6, .95, -3.); s.read('garden_book', -2.4, .81, -6.6, 1.2); s.read('stash_hint', 1.2, .5, -7.4, .4)
    return s
def watertank():
    """a tank of staves on four legs, the highest thing in the north field: one sees the road from up there, and is seen"""
    s = Hut('watertank', 'Water tower', (-27, 300.36, 329), .35, sound='steel', floor=0, eave=9, ridge=13.6, w=5.4, l=5.4); L = s.c('#5a6163', 'foot', 'leg', paint=.35, age=.7); B = s.c('#4d5557', 'thing', paint=.35, age=.6); W = lambda k: s.c(0, 'face', 'skin', 'dry', age=round(.45 + .45 * h01('tank', k), 1)); legs = []; H = 9.
    for u in (-1, 1):
        for v in (-1, 1): s.add('box', 'concrete', s.c(0, 'foot'), (u * 1.9, -.3, v * 1.9), (.7, .9, .7), on=[]); legs.append([s.add('beam', 'steel', L, (u * 1.9, 1.5 + 3 * j, v * 1.9), (.18, 3., .18), strong=140000) for j in range(3)]); s.boxnav(u * 1.9 - .12, u * 1.9 + .12, v * 1.9 - .12, v * 1.9 + .12, -1, 3); s.cov(u * 2.3, 0, v * 2.3, .4, 0)
    for j in range(3):
        for a, b in ((0, 1), (2, 3), (0, 2), (1, 3)):
            pa, pb = s.P[legs[a][j]][3:6], s.P[legs[b][j]][3:6]; y0, y1 = 3 * j + .15, 3 * j + 2.9; s.rod('beam', 'steel', B, (pa[0], y1, pa[2]), (pb[0], y1, pb[2]), .10, on=[legs[a][j], legs[b][j]], strong=60000)
            for p, q in ((pa, pb), (pb, pa)): s.rod('pipe', 'steel', B, (p[0], y0, p[2]), (q[0], y1 - .1, q[2]), .028, on=[legs[a][j], legs[b][j]])
    J = [s.add('beam', 'steel', B, (x, H - .16, 0), (.12, .22, 5.4), on=[q[2] for q in legs], strong=90000) for x in (-1.9, -.65, .65, 1.9)]
    for k in range(22): z = -2.6 + .247 * k; s.add('plank', 'wood', W(k), (0, H - .025, z), (5.3, .05, .235), on=J, strong=15000)
    s.floors.append((-2.6, 2.6, -2.6, 2.6, H)) if 0 else None
    # the tank: eighteen staves, four hoops, a hat of tin, a pipe down the middle
    n, r = 18, 1.72; st = []
    for k in range(n): a = k / n * 2 * math.pi; st.append(s.add('plank', 'wood', W(k * 7), (math.cos(a) * r, H + 1.62, math.sin(a) * r), (.06, 3.2, 2 * r * math.tan(math.pi / n) + .02), turn(Y, -a), strong=22000))
    for y in (.35, 1.15, 2.0, 2.9):
        for k in range(n): a = k / n * 2 * math.pi; s.add('beam', 'steel', s.c('#5a3a26', 'thing', paint=.8, age=.9), (math.cos(a) * (r + .04), H + y, math.sin(a) * (r + .04)), (.012, .06, 2 * (r + .04) * math.tan(math.pi / n)), turn(Y, -a), on=[st[k], st[(k + 1) % n]], strong=9000)
    s.add('cylinder', 'water', s.c('#33443f', 'in', 'deep'), (0, H + 2.5, 0), (2 * r - .16, .02, 2 * r - .16), on=st[:4]); s.add('cone', 'sheetmetal', s.look('#7a5a44', ['face', 'skin'], .55, .8), (0, H + 3.72, 0), (4.0, 1.0, 4.0), on=st, strong=9000); s.add('pipe', 'iron', s.c('#4a4642', 'dry', paint=.4, age=.8), (0, H / 2 - .4, 0), (.22, H + .8, .22), on=[]); s.add('disc', 'iron', s.c('#8a2f22', 'thing', paint=.3), (.2, 1.1, 0), (.34, .03, .34), turn(Z, math.pi / 2))
    e = 2.55; [s.rail(a, b) for a, b in (((-e, H, -e), (e, H, -e)), ((-e, H, -e), (-e, H, e)), ((e, H, -e), (e, H, e)), ((-e, H, e), (-.4, H, e)), ((.4, H, e), (e, H, e)))]; s.ladder(0, 2.72, -.4, H, 0.)
    s.glow(2.45, H + 1.35, 2.45, .07, .10, .07, '#ff3b26', 'led'); s.prop('metal_stool_02', 2.2, H, -2.15, .4); s.prop('modified_thermos', 1.7, H, -2.25, 1.); s.spot('view.tank', 'view', 2.1, H, -1.6, 1.); s.read('tank_carving', -2.3, H + .55, 1.6, math.pi / 2); s.read('tank_count', 1.9, H + .01, 2.2, .3); s.find('tankbag', -2.2, H + .1, -2.2, .4)
    s.prop('utility_box_02', -1.2, 0, 2.2, 0); s.spot('fx.drip.tank', 'fx', .6, H - .1, .4); s.hide('tankfoot', 0, 0, 0, .8, .6); return s
def infirmary():
    """a long tent on pipes: cots, a lamp over a table, a corner behind a sheet where one speaks quietly"""
    s = Hut('infirmary', 'Hospital tent', (-48, 298.98, 347), .12, sound='shed', floor=0, eave=2.1, ridge=3.3, w=6, l=11); w, l, h, up = 3., 5.5, 2.1, 1.2; F = s.c(STEEL, 'foot', 'dry', paint=.2); C = [s.look(c, ['face', 'skin'], .85, round(.3 + .1 * k, 1)) for k, c in enumerate(('#a9a184', '#a1997c', '#b0a88c'))]; ang = math.atan2(up, w); sl = math.hypot(up, w); fr = []
    s.floor(-w + .1, w - .1, -l + .1, l - .1, 'boards')
    for k in range(6):
        z = -l + 2.2 * k; a, b = [s.add('pipe', 'steel', F, (u * w, h / 2 - .25, z), (.05, h + .5, .05), on=[], strong=20000) for u in (-1, 1)]; c = [s.rod('pipe', 'steel', F, (u * w, h, z), (0, h + up, z), .045, on=[p]) for u, p in ((-1, a), (1, b))]; s.b['bonds'].append([c[0], c[1], 'auto', 0, h + up, z, .01, 20000]); s.add('pipe', 'steel', F, (0, h + .35, z), (3.6, .03, .03), on=c) if k in (1, 2, 3, 4) else None; fr.append((a, b, *c))
    for k in range(5):
        z = -l + 1.1 + 2.2 * k; p, q = fr[k], fr[k + 1]
        for u, i in ((-1, 0), (1, 1)):
            if not (u > 0 and k == 3): s.add('sheet', 'canvas', C[k % 3], (u * (w + .02), h / 2, z), (.006, h + .05, 2.21), on=[p[i], q[i]], strong=1500)                    # the fourth bay in the east is rolled up
            else: s.add('cylinder', 'canvas', C[0], (u * (w + .05), h - .1, z), (.2, 2.15, .2), turn(X, math.pi / 2), on=[p[i], q[i]])
            for m in (0, 1): f = .25 + .5 * m; s.add('sheet', 'canvas', C[(k + m) % 3], (u * w * (1 - f), h + up * f + .03, z), (sl / 2 + .03, .006, 2.22), turn(Z, -u * ang), on=[p[2 + i], q[2 + i]], strong=1500)
        s.boxnav(-w - .05, -w + .05, z - 1.1, z + 1.1, 0, 2, 2); s.boxnav(w - .05, w + .05, z - 1.1, z + 1.1, 0, 2, 2) if k != 3 else None
    for v, i in ((-1, 0), (1, 5)):
        for k in range(8):
            x = -w + .375 + .75 * k; y1 = h + up * (1 - (abs(x) + .375) / w)
            if k in (3, 4): s.add('sheet', 'canvas', C[1], (x, (2.15 + y1) / 2, v * (l + .02)), (.755, y1 - 2.15, .006), on=list(fr[i][2:]), strong=1500); continue
            s.add('sheet', 'canvas', C[k % 3], (x, y1 / 2, v * (l + .02)), (.755, y1, .006), on=list(fr[i]), strong=1500)
        for u in (-1, 1): s.add('sheet', 'canvas', C[1], (u * w / 2, h + up / 2 - .15, v * (l + .04)), (sl + .10, .40, .006), turn(Z, -u * ang), on=[fr[i][2 + (u + 1) // 2]], strong=1500)     # a border along the slope: the panels under it end in steps
        for u in (-1, 1): s.push(u * .74, 0, v * (l + .05), u * v * 1.1); s.add('sheet', 'canvas', C[2], (-u * .33, 1.05, 0), (.66, 2.1, .006), on=[fr[i][(u + 1) // 2]]); s.pop(); s.boxnav(min(u * .75, u * w), max(u * .75, u * w), v * l - .05, v * l + .05, 0, 2, 2)
        for u in (-1, 1): s.rod('rope', 'rope', s.c(0, 'thing', 'fine'), (u * w, h, v * l), (u * (w + 1.1), -.2, v * (l + .9)), .012, on=[fr[i][(u + 1) // 2]])
    M = s.c('#d9d6c8', 'in', 'thing', paint=.9)
    for k, (x, z) in enumerate(((-2.2, -4.2), (-2.2, -2.4), (-2.2, -.6), (-2.2, 1.2), (2.2, -4.2), (2.2, -2.4), (2.2, -.6))):
        s.push(x, 0, z, math.pi / 2 * (1 if x < 0 else -1)); Q = s.c('#6d7472', 'in', 'thing', paint=.3); p = [s.add('pipe', 'steel', Q, (u * .4, .22, v * .85), (.03, .44, .03)) for u in (-1, 1) for v in (-1, 1)]; b = [s.add('beam', 'steel', Q, (u * .4, .43, 0), (.035, .035, 1.9), on=p) for u in (-1, 1)]; c = s.add('plate', 'canvas', s.c('#5c6348', 'in', 'thing', paint=.8), (0, .45, 0), (.78, .012, 1.88), on=b); s.add('bag', 'cloth', M, (0, .51, -.78 + 0), (.46, .10, .30), on=[c])
        s.add('cloth', 'wool', s.c(('#6a5a48', '#8a8f8c', '#47566a')[k % 3], 'in', 'thing', paint=.8), (.05 * (k % 2), .485, .3), (.84, .03, 1.1 if k != 2 else .5), on=[c]); s.boxnav(-.42, .42, -.95, .95, 0, .55, 4); s.hide('under', 0, 0, 0, .55, .75); s.pop()
        if k in (0, 1, 4): R = s.c(STEEL, 'in', 'thing', paint=.1); o = s.add('pipe', 'steel', R, (x + (.4 if x < 0 else -.4), .95, z - .6), (.02, 1.9, .02), on=[]); s.add('pipe', 'steel', R, (x + (.4 if x < 0 else -.4), 1.88, z - .6), (.26, .015, .015), on=[o]); s.add('bag', 'plastic', s.look('#c9d8d4', ['in', 'thing'], .1, .1), (x + (.4 if x < 0 else -.4) + .1, 1.72, z - .6), (.11, .24, .05), on=[o])
    for z in (2.4, 3.9): s.add('sheet', 'cloth', s.c('#c9ccc0', 'in', 'thing', paint=.9), (-1.7 if z < 3 else -.5, 1.05, 2.45 if z < 3 else 3.95), (2.4, 1.9, .01) if z < 3 else (.01, 1.9, 2.8), on=[])
    s.boxnav(-2.9, -.5, 2.4, 2.5, 0, 1.9); s.table(-2.3, 4.0, math.pi / 2, 1.6, .7, .75); s.chair(-1.4, 4.0, math.pi / 2); s.monitor(-2.4, .75, 4.4, math.pi / 2); s.table(1.9, 4.6, 0, 1.8, .7, .85, 'steel'); s.shelf(2.55, 3.0 if 0 else 1.0, -math.pi / 2, 1.1, 1.7, .4, load='jars'); s.prop('medical_box', 2.3, .85, 4.6, .2); s.prop('trashbag', 1.0, 0, 5.0, .3); s.prop('metal_stool_02', 1.0, 0, 3.9, .3); s.prop('plastic_crate_02', -2.6, 0, 5.1, .1)
    s.lamp(0, 2.05, -3.4, .3); s.lamp(0, 2.05, -.2, .3); s.lamp(-1.7, 2.05, 4.0, .3); s.add('sheet', 'painted', s.c('#d8d4c6', 'thing', 'fine', paint=.5), (1.9, 1.5, 5.54), (.8, .8, .004), on=[fr[5][1]]); [s.add('sheet', 'painted', s.c('#a03028', 'thing', 'fine', paint=.5), (1.9, 1.5, 5.548), q, on=[fr[5][1]]) for q in ((.56, .16, .003), (.16, .56, .003))]
    s.steps(0, -l - .1, 0., 1.4, 3); s.steps(0, l + .1, math.pi, 1.4, 3); s.room('infirmary', -2.9, 2.9, -5.4, 5.4, 0, 2.4, [])
    s.spot('sleep.infirmary', 'sleep', -2.2, .5, -4.2, math.pi / 2); s.spot('sit.infirmary', 'sit', -1.4, .46, 4.0, math.pi / 2); s.spot('view.infirmary', 'view', 0, 0, -3., math.pi); s.find('aid_tent', 2.3, .9, 4.5, 0.); s.find('sleepers', -2.6, .78, 3.4, math.pi / 2); s.read('patient_chart', -2.5, .56, -1.2, .2); s.read('nurse_note', -2.3, .76, 3.9, 1.3); s.read('eye_test', 1.4, .86, 4.6, .2); return s
def sawmill():
    """an open shed on posts over a slope: the bench with a log in it, half cut, the way they left it"""
    s = Hut('sawmill', 'Sawmill', (-160, 300.35, 355), 0., sound='shed', floor=0, eave=3.4, ridge=5.2, w=8, l=14); P = s.c(0, 'foot', 'leg', age=.7); posts = {}
    for i, x in enumerate((-3.9, 3.9)):
        for j in range(5): z = -6.8 + 3.4 * j; posts[i, j] = s.add('beam', 'wood', P, (x, .9, z), (.20, 5.0, .20), on=[], strong=60000); s.boxnav(x - .1, x + .1, z - .1, z + .1, 0, 3); s.add('box', 'stone', s.c(0, 'foot', age=.7), (x, -1.3, z), (.55, .9, .55), on=[])
        for j in range(4): s.add('beam', 'wood', P, (x, 3.3, -5.1 + 3.4 * j), (.18, .20, 3.4), on=[posts[i, j], posts[i, j + 1]], strong=40000); [s.rod('beam', 'wood', P, (x, 2.4, -6.8 + 3.4 * (j + e)), (x, 3.2, -6.8 + 3.4 * j + (.8 if e == 0 else 2.6)), .10, on=[posts[i, j + e]]) for e in (0, 1)]
    s.floor(-3.8, 3.8, -6.8, 6.8, 'boards'); s.gable(-4, 4, -7, 7, 3.4, 1.8, over=.7, colour=('#7a5a44', '#6b6e6c', '#846450'), ends=None, sky=[(1, 0.)])
    for k in range(7): s.add('plank', 'wood', s.c(0, 'face', 'skin', 'dry', age=round(.5 + .4 * h01('mw', k), 1)), (-4.03, .25 + .30 * k, -3.4), (.03, .27, 6.9), on=[posts[0, 0], posts[0, 1], posts[0, 2]], strong=9000)
    s.boxnav(-4.1, -3.95, -6.8, 0, 0, 2.2)
    # rails, the carriage, the log with the cut half through, the big wheel of the blade in its hood
    I = s.c('#5a3a26', 'in', 'thing', paint=.7, age=.8); G = s.c('#3f5a46', 'in', 'thing', paint=.35, age=.6); R = [s.add('beam', 'iron', I, (x, .10, -.4), (.06, .10, 11.), on=[]) for x in (-1.0, .1)]; Cg = [s.add('beam', 'steel', G, (-.45, .32, z), (1.5, .14, .16), on=R) for z in (-3.6, -1.8, 0.)]; [s.add('wheel', 'iron', I, (x, .22, z), (.05, .2, .2), on=Cg) for x in (-1.0, .1) for z in (-3.6, 0.)]
    s.add('log', 'greenwood', s.c(0, 'in', 'dry', age=.4), (-.55, .68, -2.1), (.62, .62, 4.4) if 0 else (.60, 4.4, .60), turn(X, math.pi / 2), on=Cg, strong=30000); s.add('plank', 'pine', s.c(0, 'in', 'thing', age=.2), (-.10, .70, -1.2), (.05, .50, 2.6), on=Cg); hood = s.add('box', 'steel', G, (.95, 1.0, .9), (.55, 1.7, 1.5), on=[]); s.add('wheel', 'steel', s.c('#8d918f', 'in', 'thing', paint=.05), (.64, 1.05, .9), (.05, 1.5, 1.5), on=[hood]); s.add('sheet', 'steel', s.c('#b9bcb8', 'in', 'thing', paint=.0), (.1, 1.06, .85), (.9, .14, .003), on=[hood]); s.boxnav(-1.3, 1.3, -4.4, 1.8, 0, 1.3)
    e = s.add('box', 'iron', s.c('#8a6a22', 'in', 'thing', paint=.4, age=.6), (2.6, .55, .9), (.9, .9, 1.3), on=[]); s.add('pipe', 'steel', I, (2.9, 2.2, 1.2), (.10, 2.6, .10), on=[e]); s.add('wheel', 'iron', I, (2.05, .7, .9), (.10, .7, .7), on=[e]); s.add('sheet', 'rubber', s.c('#1a1a1a', 'in', 'thing'), (1.6, 1.05, .9), (.9, .01, .12), turn(Z, -.3), on=[e, hood]); s.boxnav(2.1, 3.1, .2, 1.6, 0, 1.1, 4)
    D = s.c('#c9a46a', 'in', 'foot', paint=.6); [s.add('cone', 'hay', D, (x, hh / 2, z), (w_, hh, w_), on=[]) for x, z, w_, hh in ((1.2, 3.1, 2.2, .7), (2.3, 4.0, 1.8, .55), (.6, 4.3, 1.4, .35))]
    for k in range(6): s.add('plank', 'pine', s.c(0, 'in', 'dry', age=.4), (-2.9 + .02 * k, .06 + .065 * k, 3.6), (.30, .05, 4.2), on=[] if k == 0 else None); s.add('plank', 'pine', s.c(0, 'in', 'dry', age=.4), (-2.5 + .02 * k, .06 + .065 * k, 3.6), (.28, .05, 4.0), on=[] if k == 0 else None)
    for k, (x, z) in enumerate(((5.6, -4.6), (5.55, -4.0), (6.1, -4.35), (5.8, -4.3))): s.add('log', 'greenwood', s.c(0, 'foot', 'dry', age=.6), (x, .35 + (.5 if k == 3 else 0), z + 1.), (.5, 5., .5), turn(X, math.pi / 2), on=[])
    s.boxnav(5.2, 6.4, -6., .5 if 0 else -.8, 0, 1.); s.table(3.3, -5.4, math.pi / 2, 1.8, .6, .85); s.prop('metal_toolbox', 3.3, .85, -5.9, 1.5); s.prop('painted_wooden_chair_01', 2.5, 0, -5.0, 1.2); s.prop('old_gas_mask', 3.3, .86, -4.8, 1.2); s.prop('korean_fire_extinguisher_01', 3.6, 0, -3.2, 0.)
    s.lamp(-.2, 2.7, -1.5, .6); s.lamp(2.2, 2.7, -4.6, .6); s.steps(-2.4, 7.0, math.pi, 1.6, 6); s.ramp(4.0, 3.4, math.pi / 2 * -1, 3., 2.6, .35) if 0 else s.steps(3.95, 3.4, -math.pi / 2, 1.6, 3)
    s.room('sawmill', -3.8, 3.8, -6.8, 6.8, 0, 3.4, []); s.hide('undermill', -3.2, -1.1, -2.6, .9, .92, 2); s.hide('sawdust', 2.3, 0, 4.4, .8, .8); s.cov(1.6, 0, .9, .6, 1); s.cov(-1.5, 0, -2, .6, 0); s.cov(-2.7, 0, 1.2, .5, 0); s.spot('yard.mill', 'switch', 2.6, 1.0, .2, math.pi); s.spot('smoke.mill', 'smoke', 2.9, 0, 5.9, 2.4); s.spot('sit.mill', 'sit', 2.5, .46, -5.0, 1.2); s.find('millcash', 3.35, .88, -5.35, math.pi / 2); s.find('millpass', 1.2, .3, 3.0, .4); s.read('mill_order', 3.3, .86, -5.1, 1.4); s.read('mill_beam', -3.85, 1.55, 3.4, math.pi / 2); return s
def icehouse():
    """thick walls, sawdust, blocks cut from the pond in February. Something else lies here now"""
    s = Hut('icehouse', 'Ice house', (15, 299.10, 422), -.35, sound='house', floor=0, eave=2.3, ridge=3.4, w=6, l=7); s.base(-3, 3, -3.5, 3.5); s.floor(-2.9, 2.9, -3.4, 3.4, 'slab', colour='#6a6258') if 0 else s.floor(-2.9, 2.9, -3.4, 3.4, 'slab'); W = dict(skin='block', colour=0, stud=9)
    s.wall('x', 3.5, -3, 3, 0, 2.3, 1, holes=[(-.55, .55, -.02, 2.0, 'door')], **W); s.wall('x', -3.5, -3, 3, 0, 2.3, -1, holes=[(-.4, .4, 1.3, 1.9, 'open')], **W); s.wall('z', 3, -3.5, 3.5, 0, 2.3, 1, **W); s.wall('z', -3, -3.5, 3.5, 0, 2.3, -1, **W); s.gable(-3, 3, -3.5, 3.5, 2.3, 1.1, over=.35, ends=('boards', ('#5a4636', '#53402f', '#604c3a')), colour=('#4f5a3c', '#57624a', '#48533a'), tie=True); s.door('icedoor', 'x', 3.5, -.55, .55, .01, 1.98, 1, mat='wood', colour='#4a4a3e')
    for u in (-1, 1):
        for k in range(9): s.add('chunk', 'soil', s.c('#4a4a30', 'foot', age=.7), (u * (3.55 + .25 * (k % 2)), .35 + .1 * h01(k, u), -3.2 + .8 * k), (1.3, 1.5, 1.1), turn(Y, h01(k, u, 2)), on=[])
    ice = s.look('#b9d4d8', ['in', 'thing'], .15, .05); D = s.c('#b9975e', 'in', 'foot', paint=.6)
    for x, z, n_ in ((-2.2, -2.4, 3), (-1.3, -2.45, 3), (-2.25, -1.6, 2), (2.2, -2.5, 2), (2.2, -1.7, 1), (-2.2, .2, 1)): [s.add('box', 'plastic', ice, (x + .03 * j, .30 + .46 * j, z), (.80, .44, .62), turn(Y, .06 * (h01(x, z, j) - .5)), on=[] if j == 0 else None) for j in range(n_)]; s.boxnav(x - .42, x + .42, z - .32, z + .32, 0, .5 * n_, 4)
    [s.add('cone', 'hay', D, (x, .1, z), (w_, .22, w_), on=[]) for x, z, w_ in ((-1.7, -.9, 1.6), (1.7, -.9, 1.5), (.2, -2.7, 1.8), (-2.1, 1.2, 1.4))]
    s.add('pipe', 'iron', s.c('#4a4642', 'in', 'thing', paint=.4), (0, 2.2, .4), (5.6, .05, .05), strong=20000); [s.add('pipe', 'iron', s.c('#8d918f', 'in', 'thing', paint=.1), (x, 1.98, .4), (.015, .4, .015)) for x in (-1.6, -.6, .8, 1.8)]; s.add('bag', 'burlap', s.c(0, 'in', 'thing', paint=.8), (1.8, 1.25, .4), (.5, 1.1, .42), on=[len(s.P) - 1])
    s.table(1.9, 1.9, math.pi / 2, 1.8, .7, .85, 'steel'); s.push(1.9, .87, 1.9, math.pi / 2); s.prop('robot/hand', 0, 0, 0, 0) ; s.pop(); s.prop('wooden_crate_02', -2.3, 0, 2.7, .1); s.lamp(1.6, 1.75, 2.0, .35); s.steps(0, 3.6, math.pi, 1.4, 3)
    s.room('icehouse', -2.9, 2.9, -3.4, 3.4, 0, 2.3, ['icedoor']); s.hide('ice', -.5, 0, -2.6, .7, .9); s.read('ice_book', 2.1, .86, 1.15, 1.4); s.read('ice_label', 1.7, .86, 2.6, 1.7); s.find('icebox', -2.3, .75, 2.6, .2); s.spot('smoke.ice', 'smoke', 1.6, -.4, 5.2, 2.8); return s
def graves():
    """the Kellers' own ground: seven stones in an iron fence, and one that is new"""
    s = bit('y-graves', 'Burial ground', ('stone',)); I = s.c('#23272a', 'foot', 'thing', paint=.35, age=.7); I2 = s.c('#23272a', 'thing', 'fine', paint=.35, age=.7)
    for ax, at in (('x', -3.6), ('x', 3.6), ('z', -4.2), ('z', 4.2)):
        lim = 4.2 if ax == 'x' else 3.6; gap = ax == 'x' and at > 0; pos = cuts(-lim, lim, 1.8, [])
        P = lambda u, y: (u, y, at) if ax == 'x' else (at, y, u); ps = {u: s.add('pipe', 'iron', I, P(u, .5), (.06, 1.7, .06), on=[]) for u in sorted({round(q, 3) for a in pos for q in a})}
        for a, b in pos:
            if gap and a <= 0 <= b: continue
            on = [ps[round(a, 3)], ps[round(b, 3)]]; [s.rod('beam', 'iron', I2, P(a, y), P(b, y), .025, on=on) for y in (.25, 1.05)]; k = int((b - a) / .16); [s.add('pipe', 'iron', I2, P(a + (b - a) * (j + .5) / k, .68), (.016, 1.15, .016), on=on) for j in range(k)]; m = (a + b) / 2; q = (m - (b - a) / 2, m + (b - a) / 2); s.boxnav(*((q[0], q[1], at - .04, at + .04) if ax == 'x' else (at - .04, at + .04, q[0], q[1])), 0, 1.2, 2)
    for k, (x, z, h, w, lean) in enumerate(((-3.0, -2.2, .95, .55, .05), (-1.7, -2.25, .8, .5, -.09), (-.4, -2.2, 1.15, .6, .03), (1.0, -2.3, .7, .46, .14), (2.6, -2.2, .85, .5, -.05), (-2.6, .6, .5, .36, .10), (-1.2, .65, .5, .36, -.05), (2.0, .7, 1.0, .56, 0.))):
        new = k == 7; L = s.look('#c9cac4' if new else 0, ['foot', 'face'], .1, .05 if new else round(.5 + .3 * h01(k), 1)); b = s.add('box', 'stone', L, (x, .0, z), (w + .2, .25, .32), on=[]); s.add('box', 'stone', L, (x, .1 + h / 2, z), (w, h, .11), turn(X, lean), on=[b], strong=20000); s.add('cylinder', 'stone', L, (x, .1 + h, z + .0), (w, .11, w), qm(turn(X, math.pi / 2 + lean), [0, 0, 0, 1]), on=[b], strong=20000) if k % 2 == 0 and not new else None
        if k == 6: s.add('bucket', 'iron', s.c('#3a3632', 'thing', paint=.6), (x + .4, .25, z + .35), (.26, .30, .26), on=[])
    G = s.c('#5a4a36', 'foot', age=.6); [s.add('chunk', 'soil', G, (2.0 + dx, .08, 1.9 + dz), (.95, .34, .9), turn(Y, dx * 9), on=[]) for dx, dz in ((-.1, -.6), (.1, .1), (0., .8))]; s.add('handle', 'wood', s.c(0, 'thing', age=.5), (3.1, .75, 2.2), (.035, 1.5, .035), turn(X, .18), on=[]); s.add('plate', 'steel', s.c('#7a7d7a', 'thing', paint=.1), (3.1, .02, 2.33), (.24, .30, .01), turn(X, .3), on=[]); s.add('log', 'wood', s.c(0, 'foot', age=.7), (-3.2, 1.6, 2.9), (.42, 4.4, .42), turn(Z, .06), on=[]); s.add('plank', 'wood', s.c(0, 'foot', 'dry', age=.7), (-1.4, .42, 2.9), (1.6, .06, .36), on=[]); [s.add('box', 'stone', s.c(0, 'foot', age=.6), (x, .15, 2.9), (.24, .5, .34), on=[]) for x in (-2., -.8)]
    s.hide('stones', -.4, 0, -2.9, .7, .7); [s.cov(x, 0, -1.8, .5, 0) for x in (-1.7, -.4, 1.)]; s.spot('sit.graves', 'sit', -1.4, .45, 2.9, math.pi); s.spot('read.grave_new', 'read', 2.0, .75, .85); s.spot('read.grave_ruth', 'read', -.4, .8, -2.05); s.find('gravetin', -.8, .28, 1.0); return s
# ================================================================ what stands outside: parts used many times
def bit(name, title, tags=('yard',)): return Hut(name, title, (0, 0, 0), 0., tags, 'yard')
def span(cut=0):
    """twelve metres of chain link fence, three strands of barbed wire leaning out. cut 1: somebody opened it at the foot; 2: a tree came down on it"""
    s = bit('y-span' + ('', 'cut', 'down')[cut], 'Chain-link fence', ('fence', 'steel')); F = s.c(STEEL, 'foot', paint=.2, age=.4); G = s.c(STEEL, 'thing', paint=.2, age=.5); M = s.c(0, 'mesh'); B = s.c('#8d8f8a', 'thing', 'fine', paint=.4, age=.6); lean = lambda k: .55 if cut == 2 and k in (1, 2, 3) else 0
    top = lambda k, y: (-6 + 3 * k, y * math.cos(lean(k)), y * math.sin(lean(k)))
    ps = [s.rod('pipe', 'steel', F, top(k, -.6), top(k, 2.45), .06, on=[]) for k in range(5)]; arm = [s.rod('pipe', 'steel', G, top(k, 2.42), [a + b for a, b in zip(top(k, 2.42), (0, .32, -.26))], .035, on=[ps[k]]) for k in range(5)]
    for k in range(4):
        for y in (.06, 2.38): s.rod('pipe', 'steel', G, top(k, y), top(k + 1, y), .042 if y > 1 else .014, on=[ps[k], ps[k + 1]])
        for j in range(4):
            a, b = [top(k, 1.22)[i] + (top(k + 1, 1.22)[i] - top(k, 1.22)[i]) * (j + .5) / 4 for i in range(3)], (lean(k) + lean(k + 1)) / 2; hole = cut == 1 and k == 2 and j in (1, 2)
            if cut == 2 and k == 2 and j in (0, 1, 2): continue
            s.add('sheet', 'wire', M, (a[0], a[1] + (.45 if hole else 0), a[2]), (.752, 2.28 if not hole else 1.38, .006), turn(X, b), on=[ps[k], ps[k + 1]], strong=2500)
            if hole: s.add('sheet', 'wire', M, (a[0] + (.42 if j == 2 else -.42), .42, .30), (.55, .85, .006), turn(Y, 1.0 if j == 2 else -1.0), on=[ps[k + (j == 2)]])
        for w in range(3): s.rod('pipe', 'wire', B, [a + b * (.35 + .3 * w) for a, b in zip(top(k, 2.42), (0, .34, -.28))], [a + b * (.35 + .3 * w) for a, b in zip(top(k + 1, 2.42), (0, .34, -.28))], .012, on=[arm[k], arm[k + 1]])
    if cut == 0: s.add('plate', 'aluminium', s.c('#d8d4c6', 'thing', 'fine', paint=.1), (1.5, 1.55, -.02), (.42, .30, .004), on=[ps[2]]); s.add('plate', 'painted', s.c('#a03028', 'thing', 'fine', paint=.1), (1.5, 1.66, -.024), (.38, .05, .003), on=[ps[2]])
    if cut == 2: s.rod('log', 'greenwood', s.c(0, 'foot', 'dry', age=.7), (1.85, .2, -4.4), (2.25, 1.0, 5.6), .34, on=[]); [s.rod('stick', 'greenwood', s.c(0, 'dry', 'thing', age=.7), (2.1 + .02 * k, .8, 1.2 + k * .8), (2.1 + (1.4 + .1 * k if k % 2 == 0 else -.35), 1.6 + .2 * h01(k) + (.9 if k % 2 else 0), 2. + k * .8), .07) for k in range(5)]   # the trunk lies at one side of the gap and its boughs point away from it: before, they barred the way in at the height of the chest
    s.boxnav(-6, 6 if not cut else 1. if cut == 1 else .0, -.06, .06, 0, 2.5, 2)
    if cut: s.boxnav(2.1 if cut == 1 else 1.75, 6, -.06, .06, 0, 2.5, 2)
    if cut == 1: s.boxnav(.9, 2.1, -.06, .06, 0, 2.5, 2)
    return s
def gate():
    """two leaves of mesh that stand open"""
    s = bit('y-gate', 'Yard gate', ('fence', 'steel')); F = s.c(STEEL, 'foot', paint=.2); G = s.c(STEEL, 'thing', paint=.25); M = s.c(0, 'mesh')
    for u in (-1, 1):
        p = s.add('pipe', 'steel', F, (u * 4.0, 1.1, 0), (.12, 3.4, .12), on=[]); s.push(u * 4.0, 0, 0, u * -1.25); e = [s.rod('pipe', 'steel', G, a, b, .05, on=[p]) for a, b in (((0, .2, 0), (-u * 3.6, .2, 0)), ((0, 2.2, 0), (-u * 3.6, 2.2, 0)), ((-u * 3.6, .2, 0), (-u * 3.6, 2.2, 0)), ((0, .2, 0), (-u * 3.6, 2.2, 0)))]; [s.add('sheet', 'wire', M, (-u * (.45 + .9 * k), 1.2, 0), (.9, 1.95, .006), on=e) for k in range(4)]; s.boxnav(-3.6 if u > 0 else 0, 0 if u > 0 else 3.6, -.05, .05, 0, 2.2, 2); s.pop()
    return s
def container(name='y-container', colour='#6d3a2a', open_=True):
    s = bit(name, 'Shipping container', ('steel',)); C = s.look(colour, ['face', 'skin', 'ribbed', 'foot'], .3, .6); E = s.c(colour, 'foot', paint=.35, age=.7); fr = [s.add('beam', 'steel', E, (u * 1.17, y, 0), (.10, .14, 6.0), on=[], strong=60000) for u in (-1, 1) for y in (.09, 2.52)] + [s.add('beam', 'steel', E, (u * 1.17, 1.3, v * 2.95), (.12, 2.5, .12), strong=60000) for u in (-1, 1) for v in (-1, 1)]
    for u in (-1, 1): [s.add('sheet', 'sheetmetal', C, (u * 1.19, 1.3, (a + b) / 2), (.005, 2.36, b - a + .01), on=fr, strong=6000) for a, b in cuts(-2.9, 2.9, 1.2, [])]
    [s.add('sheet', 'sheetmetal', s.look(colour, ['face', 'skin', 'ribbed'], .5, .8), (0, 2.58, (a + b) / 2), (2.42, .005, b - a + .01), on=fr, strong=6000) for a, b in cuts(-2.9, 2.9, 1.2, [])]; [s.add('plate', 'plywood', s.c(0, 'in', 'foot', age=.7), (0, .15, (a + b) / 2), (2.26, .03, b - a - .01), on=[]) for a, b in cuts(-2.9, 2.9, 1.2, [])]
    s.add('sheet', 'sheetmetal', C, (0, 1.3, -2.97), (2.3, 2.36, .005), on=fr, strong=6000)
    for u in (-1, 1): s.push(u * 1.14, 0, 3.0, u * (1.9 if open_ else 0)); d = s.add('panel', 'steel', E, (-u * .57, 1.3, 0), (1.12, 2.36, .05)); [s.add('pipe', 'steel', s.c(STEEL, 'thing', paint=.3), (-u * (.3 + .5 * k), 1.3, .05), (.03, 2.3, .03), on=[d]) for k in range(2)]; s.pop()
    s.boxnav(-1.25, -1.13, -3, 3, 0, 2.6); s.boxnav(1.13, 1.25, -3, 3, 0, 2.6); s.boxnav(-1.2, 1.2, -3.05, -2.93, 0, 2.6); [s.cov(u * 1.6, .5, v, .6, 1) for u in (-1, 1) for v in (-2, 0, 2)]; s.hide('container', 0, .16, -1.8, .9, .9, 2); s.crate(-.6, -2.2, .1, .9, .8, .8, .16); s.crate(.5, -2.4, -.1, .7, .5, .6, .16); return s
def duct():
    """a trough for cables, a metre high, half its lids gone: one crawls along in it"""
    s = bit('y-duct', 'Cable duct', ('stone',)); C = s.c(0, 'foot', age=.55); K = s.c('#17181a', 'thing', 'fine')
    for u in (-1, 1): [s.add('box', 'concrete', C, (u * .66, .12, -2.25 + 1.5 * k), (.14, 1.44, 1.48), on=[]) for k in range(4)]
    for k in range(6):
        if k in (1, 4): continue
        s.add('plate', 'concrete', s.c(0, 'thing', age=round(.4 + .3 * h01('lid', k), 1)), (0, .88 + (.03 if k == 2 else 0), -2.5 + k * 1.0), (1.5, .08, .97), turn(Y, .07 if k == 2 else 0), strong=3000)
    s.add('plate', 'concrete', s.c(0, 'thing', age=.6), (.95, .42, -1.45), (1.2, .08, .9), turn(Z, 1.15)); [s.rod('pipe', 'rubber', K, (-.52 + .1 * k, .10 + .04 * k, -3), (-.52 + .1 * k, .10 + .04 * k, 3), .05) for k in range(4)]
    s.boxnav(-.75, -.57, -3, 3, 0, .9); s.boxnav(.57, .75, -3, 3, 0, .9); s.hide('duct', 0, 0, 1.0, .8, .9); return s
def pipe():
    """the old drain under the bank: ten staves of concrete round 1.35 m, eight metres long, a grille at one end that hangs on one bolt"""
    s = bit('y-drain', 'Drainage pipe', ('stone',)); r = .74
    for z in (-3, -1, 1, 3):
        for k in range(10): a = (k + .5) / 10 * 2 * math.pi; s.add('box', 'concrete', s.look(0, ['foot'], 0, round(.5 + .4 * h01(z, k), 1)), (math.cos(a) * r, .62 + math.sin(a) * r, z), (.12, .50, 1.98), turn(Z, a), on=[])
    for z in (-4.1, 4.1): s.add('box', 'stone', s.c(0, 'foot', age=.7), (-1.35, .55, z), (1.0, 2.1, .5), on=[]); s.add('box', 'stone', s.c(0, 'foot', age=.7), (1.35, .55, z), (1.0, 2.1, .5), on=[]); s.add('box', 'stone', s.c(0, 'foot', age=.7), (0, 1.75, z), (3.7, .45, .55), on=[])
    s.push(.62, .62, 4.35, -1.2); [s.add('pipe', 'iron', s.c(0, 'thing', age=.9), (-.12 - .2 * k, 0, 0), (.025, 1.25, .025), on=[]) for k in range(6)]; s.add('beam', 'iron', s.c(0, 'thing', age=.9), (-.6, .3, 0), (1.2, .05, .02)); s.pop(); s.add('chunk', 'soil', s.c(0, 'foot', age=.8), (0, .05, 0), (1.0, .14, 7.), on=[]); s.boxnav(-.9, -.6, -4, 4, 0, 1.4); s.boxnav(.6, .9, -4, 4, 0, 1.4); s.hide('drain', 0, .1, 0, .9, .95); return s
def bags():
    s = bit('y-bags', 'Sandbags', ('barrier',))
    for r in range(5):
        for k in range(9 - (r % 2)): a = -1.15 + 2.3 * (k + (r % 2) * .5) / 8; s.add('bag', 'sandbag', s.look('#a89a78' if h01(r, k) > .3 else '#968a6c', ['thing', *(['foot'] if r == 0 else [])], .6, .5), (math.sin(a) * 1.7, .09 + r * .19, 1.7 - math.cos(a) * 1.7), (.48, .23, .32), turn(Y, -a + .1 * (h01(k, r) - .5)), on=[] if r == 0 else None)
    s.boxnav(-1.5, 1.5, -.1, .25, 0, 1.0); [s.cov(x, 0, .6, .5, 0) for x in (-1, 0, 1)]; return s
def scrap():
    s = bit('y-scrap', 'Scrap heap', ('steel',)); cols = ('#6b4a36', '#5a5f60', '#7a6a4a', '#3f4a52', '#7d3a2a')
    for k in range(46):
        a, d = h01('s', k) * 6.283, 1.9 * h01('d', k) ** .7; y = .15 + 1.15 * (1 - d / 2.1) * h01('y', k); L = s.look(cols[k % 5], ['thing', *(['foot'] if k < 16 else [])], round(.4 + .4 * h01(k, 2), 1), round(.6 + .3 * h01(k, 3), 1)); w, h = .4 + 1.1 * h01(k, 4), .3 + .7 * h01(k, 5); q = turn([math.sin(a), 0, math.cos(a)], (h01(k, 6) - .5) * 1.6); at = (math.cos(a) * d, y, math.sin(a) * d)
        if k % 5 == 0: s.add('pipe', 'steel', L, at, (.06 + .1 * h01(k, 7), w * 1.4, .06 + .1 * h01(k, 7)), turn([math.sin(a), 0, math.cos(a)], 1.2), on=[])
        elif k % 7 == 0: s.add('wheel', 'rubber', s.c('#1a1a1a', 'thing'), at, (.68, .22, .68), q, on=[])
        elif k % 3 == 0: s.add('box', 'steel', L, at, (w * .7, h * .6, h * .7), qm(turn(Y, a), q), on=[])
        else: s.add('sheet' if k % 2 else 'panel', 'sheetmetal', L, at, (w, .012, h), qm(turn(Y, a), q), on=[])
    s.boxnav(-1.5, 1.5, -1.5, 1.5, 0, 1.2); [s.cov(math.cos(a) * 2, 0, math.sin(a) * 2, .6, 0) for a in (0, 1.57, 3.14, 4.71)]; return s
def wreck(name, colour, seed):
    """a car pressed flat to the axles, stacked on another"""
    s = bit(name, 'Wreck', ('steel',)); P = s.look(colour, ['face', 'foot'], .5, .8); R = s.c('#5a3a26', 'thing', 'foot', paint=.8, age=.9); K = s.c('#17181a', 'thing'); y = 0
    for j in range(2):
        s.push((h01(seed, j) - .5) * .4, y, (h01(seed, j, 1) - .5) * .5, (h01(seed, j, 2) - .5) * .3 + (math.pi if j else 0)); b = s.add('box', 'steel', R, (0, .28, 0), (1.55, .22, 4.1), on=[]); L = P if j == 0 else s.look(('#3f5a6a', '#8a8d85', '#5a2a26')[seed % 3], ['face'], .5, .8)
        for u in (-1, 1): [s.add('panel', 'sheetmetal', L, (u * .84, .62, z), (.03, .50, l), qm(turn(Z, .08 * u), turn(Y, .05 * (h01(z, u) - .5))), on=[b]) for z, l in ((-1.35, 1.25), (0, 1.35), (1.4, 1.35))]
        s.add('panel', 'sheetmetal', L, (0, .86, -1.45), (1.6, .03, 1.2), turn(X, .06), on=[b]); s.add('panel', 'sheetmetal', L, (0, .84, 1.55), (1.6, .03, .95), turn(X, -.05), on=[b]); s.add('panel', 'sheetmetal', L, (0, 1.05, .1), (1.45, .03, 1.5), turn(Z, .10), on=[b]); s.add('box', 'steel', R, (0, .6, -1.5), (.9, .4, .8), on=[b]); [s.add('box', 'cloth', K, (u * .4, .62, .1), (.5, .5, .5), on=[b]) for u in (-1, 1)]
        [s.add('beam', 'steel', L, (u * .72, .95, z), (.05, .3, .05), turn(X, .5 if z < 0 else -.5), on=[b]) for u in (-1, 1) for z in (-.75, .95)]
        if j == 0: [s.add('wheel', 'rubber', s.c('#1a1a1a', 'thing', 'foot'), (u * .74, .26, z), (.22, .56, .56), on=[]) for u in (-1, 1) for z in (-1.35, 1.35)]
        s.pop(); y += 1.08
    s.boxnav(-.95, .95, -2.15, 2.15, 0, 2); [s.cov(u * 1.4, 0, z, .7, 1) for u in (-1, 1) for z in (-1.2, 1.2)]; return s
def logs():
    s = bit('y-logs', 'Stacked boards', ('wood',))
    for r in range(8):
        if r % 2 == 0: [s.add('beam', 'pine', s.c(0, 'dry', *(['foot'] if r == 0 else []), age=.5), (0, .05 + r * .16, z), (1.3, .08, .09), on=[] if r == 0 else None, strong=9000) for z in (-1.6, 0, 1.6)]
        [s.add('plank', 'pine', s.look(0, ['dry'], 0, round(.3 + .4 * h01(r, k), 1)), (-.52 + .26 * k, .13 + r * .16 - (.08 if r % 2 else 0) + .02, .1 * (h01(r, k, 3) - .5)), (.24, .06, 4.2 - .5 * h01(r, k, 4)), strong=6000) for k in range(5)]
    s.boxnav(-.7, .7, -2.1, 2.1, 0, 1.4); [s.cov(u * 1.1, 0, z, .6, 1) for u in (-1, 1) for z in (-1, 1)]; return s
def pole():
    """a lamp post: light on a goose neck over the paths"""
    s = bit('y-post', 'Lamp post', ('lamp', 'steel')); p = s.add('pipe', 'steel', s.c('#3b3e40', 'foot', 'thing', paint=.2), (0, 1.9, 0), (.09, 5.0, .09), on=[]); a = s.rod('pipe', 'steel', s.c('#3b3e40', 'thing', paint=.2), (0, 4.35, 0), (0, 4.6, -.9), .05, on=[p]); h = s.add('cone', 'painted', s.c('#3c4a42', 'thing', paint=.15), (0, 4.5, -.95), (.42, .16, .42), on=[a]); s.glow(0, 4.40, -.95, .11, .11, .11, '#ffd9a0', on=[h]); s.add('box', 'painted', s.c('#7c817c', 'thing', paint=.1), (0, 1.3, .08), (.18, .3, .1), on=[p]); return s
def sign(name, colour):
    s = bit(name, 'Sign', ('wood',)); p = s.add('beam', 'wood', s.c(0, 'foot', 'dry', age=.6), (0, .7, 0), (.09, 2.2, .09), on=[]); [s.add('plank', 'wood', s.c(colour, 'face', paint=.6, age=.6), (.05 * (-1) ** k, 1.62 - .22 * k, -.055), (.95, .18, .022), turn(Z, .03 * (-1) ** k), on=[p]) for k in range(3)]; return s
# ================================================================ where everything stands
def heights(data):
    import json, lzma, os, numpy as np
    J = json.loads(lzma.decompress(open(os.path.join(data, 'land/land.json.xz'), 'rb').read())); N = 2049; q = np.frombuffer(lzma.decompress(open(os.path.join(data, 'land/height.xz'), 'rb').read()), 'u1').reshape(2, N, N).astype(np.uint32); q = q[0] | q[1] << 8
    q = q.astype(np.uint32); q[:, 1:] = np.cumsum(q[:, 1:], 0, dtype=np.uint32); H = J['lo'] + (np.cumsum(q, 1, dtype=np.uint32) & 0xffff).astype(np.float32) * (J['hi'] - J['lo']) / 65535
    def g(x, z): x, z = x + 1024, z + 1024; i, j = int(x), int(z); u, v = x - i, z - j; return float(H[j, i] * (1 - u) * (1 - v) + H[j, i + 1] * u * (1 - v) + H[j + 1, i] * (1 - u) * v + H[j + 1, i + 1] * u * v)
    return g
YARD0 = 298.9
FENCE = [[(19.2, 338), (30, 352), (36, 395), (37, 420)], [(31, 436), (20, 447), (-30, 463), (-62, 464)], [(-70, 464), (-110.1, 459.5)], [(-113.9, 459.5), (-150, 452), (-164, 437)], [(-171, 423), (-184, 380), (-182, 335), (-152, 303), (-148, 302.6)], [(-144, 302), (-129, 300.5)], [(-121, 300), (-60, 297), (-10, 309), (12.9, 323.3)]]
def extend(doc, data):
    g = heights(data); T, plan = doc['things'], doc['plan']; Hut.ALL.clear(); out = dict(walls=[], floors=[], props=[], clear=[], spots=[], start={}); ids = set()
    huts = [hangar(), silo('silo_a', 'Grain silo', (-130, 299.46, 346), 3.2, 11., True), silo('silo_b', 'Grain silo', (-130, 299.08, 338), 2.7, 9.2, False, '#8a8f88'), tower(), motorpool(), workshop(), coldhouse(), chapel(), bunkhouse(), kennel(), greenhouse(), watertank(), infirmary(), sawmill(), icehouse()]
    cat = Hut('catwalks', 'Catwalks', (-120, 299.10, 344), 0., ('building', 'steel'), sound='steel', floor=0, eave=6, ridge=6, w=10, l=10)
    cat.bridge((-6.9, 6.0, 2.), (-.35, 6.12, 2.), 1.1, posts=((.5, .5),)); [cat.boxnav(-.02, .02, 0, .04, 0, .1)]; cat.nav.pop(); cat.bridge((24.6 if 0 else 24.9, 4.10 + .12, -21.8), (37.0, 4.30, -21.8), .55, rails=(0, 0)) if 0 else None; huts.append(cat)
    plank = Hut('roofplank', 'A plank between two roofs', (-84, 299.0, 314.6 + 4.2), 0., ('building', 'wood'), sound='shed', floor=0, eave=4, ridge=4, w=3, l=1); [plank.add('plank', 'wood', plank.c(0, 'foot', 'dry', age=.6), (0, 4.60, -.16 + .32 * k), (3.4, .05, .29), turn(Z, -.02), on=[]) for k in range(3)]; huts.append(plank)
    def emit(s, x, y, z, yaw, of):
        c, q = math.cos(yaw), math.sin(yaw); W = lambda px, pz: (x + px * c + pz * q, z - px * q + pz * c)
        for (a, b, yw, hx, hz, y0, y1, fl) in s.nav: X_, Z_ = W(a, b); lo, hi = y + y0 - YARD0, y + y1 - YARD0; out['walls'].append((X_, Z_, yw + yaw, hx, hz, lo, max(hi, .8) if y1 - max(y0, 0) > .4 else hi, fl))
        for (x0, x1, z0, z1, fy) in s.floors: out['floors'].append((x, z, c, q, y + fy - YARD0, x0, x1, z0, z1))
        for kind, px, py, pz, r, k, n in s.hides: X_, Z_ = W(px, pz); plan['hides'].append(dict(kind=kind, of=of, x=X_, y=y + py, z=Z_, r=r, k=k, bodies=n))
        for px, py, pz, r, hi in s.cover: X_, Z_ = W(px, pz); plan['cover'].append([X_, y + py, Z_, r, hi])
        for px, pz, y0, y1, yw, w in s.climbs: X_, Z_ = W(px, pz); plan['climb'].append(dict(kind='ladder', of=of, x=X_, z=Z_, y0=y + y0, y1=y + y1, yaw=yw + yaw, w=w))
        for n, k, px, py, pz, yw in s.spots: X_, Z_ = W(px, pz); out['spots'].append((n, k, X_, y + py, Z_, yw + yaw))
        for n, px, py, pz, yw in s.props: X_, Z_ = W(px, pz); out['props'].append((n, X_, y + py, Z_, yw + yaw))
        for id, px, pz, hx, hz, y0, y1, doors in s.rooms: X_, Z_ = W(px, pz); plan['rooms'].append(dict(id=id, of=of, x=X_, z=Z_, c=c, s=q, hx=hx, hz=hz, y0=y + y0, y1=y + y1, doors=doors, yaw=yaw))
        for n, o in s.lids: out['start'][n] = o
    for s in huts:
        x, y, z = s.at; doc['bps'][s.id] = s.b; m = s.more; T.append(dict(id=s.id, bp=s.id, x=x, y=y, z=z, yaw=s.yaw, kind='house', name=s.b['name'], floor=m.get('floor', 0), eave=m.get('eave', 3), ridge=m.get('ridge', 4), w=m.get('w', 5), l=m.get('l', 5), cellar=0, sound=s.sound, cabin=False)); emit(s, x, y, z, s.yaw, s.id); out['clear'].append((x, z, s.yaw, m.get('w', 5) / 2 + 3.4, m.get('l', 5) / 2 + 3.4)) if s.id not in ('roofplank',) else None
    bits = {b.id: b for b in (span(), span(1), span(2), gate(), container(), container('y-container2', '#3a5a6a', False), duct(), pipe(), bags(), scrap(), wreck('y-wreck1', '#7a7d70', 1), wreck('y-wreck2', '#6b2f28', 2), wreck('y-wreck3', '#3f4a52', 3), logs(), graves(), pole(), sign('y-sign1', '#4f6a52'), sign('y-sign2', '#8a3a2a'))}
    for n, b in bits.items(): doc['bps'][n] = b.b
    num = {}
    def put(bp, x, z, yaw=0., dy=0., long=0., kind='yard', loose=False, wide=0., clear=1.2):
        """on the ground; long: metres along local z (wide: along x) over which it follows the slope"""
        num[bp] = num.get(bp, 0) + 1; id = f'{bp if bp.startswith("y-") else "y-" + bp}_{num[bp]}'; c, q = math.cos(yaw), math.sin(yaw); y = g(x, z); Q = None
        if long: a, b = g(x - q * long / 2, z - c * long / 2), g(x + q * long / 2, z + c * long / 2); y = (a + b) / 2 if long > 7 else y; Q = qm([0, math.sin(yaw / 2), 0, math.cos(yaw / 2)], turn(X, math.atan2(a - b, long)))
        if wide: a, b = g(x - c * wide / 2, z + q * wide / 2), g(x + c * wide / 2, z - q * wide / 2); y = (a + b) / 2; Q = qm([0, math.sin(yaw / 2), 0, math.cos(yaw / 2)], turn(Z, math.atan2(b - a, wide)))
        T.append(dict(id=id, bp=bp, x=round(x, 3), y=round(y + dy, 4), z=round(z, 3), yaw=yaw, q=Q or 0, kind=kind, loose=loose, lamp=-1, under=0)); clear and out['clear'].append((x, z, yaw, clear + (wide or 1) / 2, clear + (long or 1) / 2)); b = bits.get(bp); b and emit(b, x, y + dy, z, yaw, id); return y + dy
    def spot(n, k, x, z, dy=0., yaw=0.): out['spots'].append((n, k, x, g(x, z) + dy, z, yaw))
    # ---- the fence round it all: old in the south and west, holes where people and trees went through
    n = 0
    for line in FENCE:
        for (ax, az), (bx, bz) in zip(line, line[1:]):
            L = math.dist((ax, az), (bx, bz)); k_ = max(1, round(L / 12.05)); yaw = math.atan2(-(bz - az), bx - ax)
            for k in range(k_):
                f = (k + .5) / k_; n += 1; x, z = ax + (bx - ax) * f, az + (bz - az) * f; inside = (x + 75) * math.sin(yaw) + (z - 385) * math.cos(yaw) > 0; what = 'y-spancut' if n in (3, 17, 31, 44) else 'y-spandown' if n in (9, 26, 38) else 'y-span'; put(what, x, z, yaw + (math.pi if inside else 0) * 0, wide=12, kind='fence', clear=.9)
    put('y-gate', 16.1, 330.7, math.atan2(-(338 - 323.3), 19.2 - 12.9), kind='fence', wide=8); put('y-gate', -167.5, 430, math.atan2(-(423 - 437), -171 + 164), kind='fence', wide=14 if 0 else 8)
    # ---- the checkpoint on the road from the east: nothing stands on the road itself (the van comes this way)
    d = (-.86, .51); nn = (.51, .86); C = (-6, 341); at = lambda a, b: (C[0] + d[0] * a + nn[0] * b, C[1] + d[1] * a + nn[1] * b); ry = math.atan2(-d[0], -d[1])
    put('booth', *at(0, 6.4), ry + math.pi / 2, dy=.1, clear=2); put('y-container', *at(-6, -8.5), ry, long=6, clear=2); put('y-bags', *at(-5, 5.2), ry + math.pi); put('y-bags', *at(-3, -5.2), ry + math.pi); [put('barrier', *at(a, b), ry + math.pi / 2 + .2 * h01(a, b), loose=True) for a, b in ((-10, 4.6), (-10, -4.6), (4, 4.8), (5.5, -5.0), (-14, 5.2))]; put('floodstand', *at(3, 6.8), ry + 2.6); put('y-sign2', *at(-13, 6.6), ry); put('campole', *at(2, -5.6), ry); put('drum', *at(-1.5, -5.0), 0); put('utility', *at(3, 8.4), ry); x, z = at(-4.4, 5.0); spot('guard.gate', 'guard', x, z, 0, ry + math.pi); x, z = at(.5, 4.4); spot('read.gate_log', 'read', x, z, 1.05, ry); spot('phone.gate', 'phone', *at(4.5, 7.2), 0, ry); x, z = at(-6, -8.9); spot('find.gatebox', 'find', x, z, .95)
    put('y-graves', 18, 368, -1.2, long=8, clear=5)
    # ---- the junk yard and the stacks
    J = (-112, 444)
    for bp, x, z, yw in (('y-wreck1', -118, 441, .3), ('y-wreck2', -118.5, 446.2, .1), ('y-wreck3', -113.8, 440.2, 1.4), ('y-wreck1', -107.6, 441.4, -.4), ('y-wreck2', -102.8, 443.6, .2), ('y-scrap', -112.6, 446.2, 0), ('y-scrap', -106.9, 447.6, 1.3), ('y-scrap', -122.6, 443.8, 2.), ('y-container2', -101., 450.2, 1.35), ('tyres', -110.2, 442.6, .4), ('tyres', -104.4, 447.2, 1.8), ('drum2', -115.8, 443.6, 0), ('drum', -115.1, 443.9, 0), ('drum2', -109.4, 449.4, 0), ('old_truck', -121.5, 449.4, .5), ('skidder', -98.4, 444.6, 2.7), ('barrow', -112.2, 449.6, 1.)): put(bp, x, z, yw, long=4 if bp[:7] == 'y-wreck' else 6 if 'cont' in bp else 0, clear=2.4)
    x, z = -112, 459.5; put('y-drain', x, z, 0., dy=-.10, long=8, clear=1.6); spot('read.drain_note', 'read', -112.4, 458, .25); spot('find.junkradio', 'find', -112.6, 444.4, .5); spot('read.junk_tag', 'read', -104.4, 442.0, 1.0); spot('find.junkstash', 'find', -118.4, 448.8, .4); spot('smoke.junk', 'smoke', -109.6, 445.2)
    for k, (x, z, yw) in enumerate(((-66, 334, .2), (-62.6, 334.6, .15), (-58.6, 333.8, 1.4), (-90, 438, .4), (-86.8, 437.2, .3), (-30, 392 - 14, .9), (-140, 392, .1), (-137.5, 391.6, .2), (-96, 352, 1.2), (-24, 408, .5))): put('y-logs', x, z, yw, long=4.2, clear=1.6)
    # ---- the trough for the cables from the line in the north to the cold house: a quiet way in
    for k in range(12): put('y-duct', -146, 303 + 6.0 * k, 0., dy=-.04, long=6, clear=1.)
    spot('read.duct_tag', 'read', -146, 322, .5); spot('way.duct', 'way', -146, 299.5); spot('way.drain', 'way', -112, 465); spot('find.ductbag', 'find', -146.2, 345, .25)
    # ---- between the buildings: lamps, floods, signs, things people leave
    for x, z, yw in ((-120, 352, 0.), (-99, 352, 2.), (-80, 336, 0.), (-52, 330, 1.2), (-24, 350, -.6), (-8, 384, 2.4), (-6, 408, .4), (-24, 420, 1.), (-146, 380, -1.4), (-134, 366, 1.), (-100, 436, .4), (-40, 436, 2.)): put('y-post', x, z, yw)
    for x, z, yw in ((-103, 357, .5), (-64, 340, .3), (-140, 356, -.9), (-150, 397, 2.0), (-20, 398, 2.3), (-104, 455, .3), (-86, 328, -1.7)): put('floodstand', x, z, yw)
    for bp, x, z, yw in (('y-sign1', -36, 351, .9), ('y-sign1', -98, 357.5, .2), ('crate', -103.0, 341.6, .1), ('crate', -103.1, 340.4, 1.5), ('pallets', -102.9, 338.6, .1), ('drum', -84.2, 326.6, 0), ('drum2', -84.4, 325.9, 0), ('drum', -84.0, 325.2, 0), ('fueltank', -86.6, 322.6, 1.57), ('spool', -139.5, 379, .4), ('spool', -150, 398, 1.2), ('pallets', -148.8, 391.5, .3), ('crate', -149.4, 393, .2), ('utility', -151.6, 377.4, 1.57), ('utility', -121.6, 330, 1.57), ('jerry', -84.9, 324.3, .5), ('doghouse', 7.6, 396, 1.57), ('washing', -20.4, 415.4, .9), ('barrow', -21, 430, 2.), ('spades', -31.6, 425.4, 1.2), ('trough', 3, 405.4, 0), ('bins', -5.6, 416.5, .5), ('tarp', -97.4, 347.6, .3), ('tyres', -60, 327.4, 1.), ('blocks', -152, 372, .2), ('cement', -152.4, 370.6, .4), ('campole', -100.6, 326, 0), ('campole', -150.6, 389, 0), ('campole', -5.2, 377.6, 0), ('campole', -20.6, 417.6, 0), ('chopblock', -19, 419.6, 0), ('woodpile', -6.6, 432, 2.07)): put(bp, x, z, yw)
    for x, z, yw in ((-41, 353, .8), (-152, 348, -1.), (8, 416, 2.), (10, 374, 1.2)): put('y-post', x, z, yw)
    spot('warm.yard', 'warm', -101, 348.6, 0, 1.); spot('find.woodaxe', 'find', -19, 419.6, .5)
    for k, (m, x, z, yw) in enumerate((('car/suv', -52, 327.5, .3), ('car/pickup', -47.4, 328.6, .15), ('car/atv', -99.6, 344.4, 1.2), ('car/atv', -21.5, 377, 2.), ('car/trailer', -88, 330.6, 1.5), ('concrete_road_barrier_02', -34, 357.0 - 6, .6), ('wooden_picnic_table', -23.6, 412.2, .6), ('wooden_picnic_table', -105.6, 353.6, .2), ('metal_trash_can', -21.4, 417.2, .5), ('plastic_monobloc_chair_01', -101.6, 349.8, 2.4), ('plastic_monobloc_chair_01', -99.9, 349.6, 3.6), ('propane_tank', -2.8, 432.4, 0), ('utility_box_02', -124.2, 326.2, 1.57), ('trashbag', -5.0, 417.2, 0), ('trashbag', -4.6, 416.8, 2), ('portable_welding_cart', -96.6, 340, 1.), ('covered_car', -57.4, 337.4, 1.3))): out['props'].append((m, x, g(x, z), z, yw)); out['clear'].append((x, z, yw, 2.4, 3.)) if m[:4] in ('car/', 'cove') else None
    for x, z, yw in ((-52, 327.5, .3), (-47.4, 328.6, .15), (-57.4, 337.4, 1.3)): out['walls'].append((x, z, yw, 1., 2.4, g(x, z) - YARD0, max(.8, g(x, z) + 1.5 - YARD0), 0)); [plan['cover'].append([x + math.cos(a) * 1.7, g(x, z), z + math.sin(a) * 1.7, .7, 0]) for a in (0, 1.6, 3.1, 4.7)]
    spot('eat.picnic', 'eat', -24.04, 411.55, .46, .6 + math.pi); spot('sit.picnic', 'sit', -23.16, 412.85, .46, .6); spot('lean.hangarfront', 'lean', -104.6, 348.6, 0, math.pi); spot('smoke.bunk', 'smoke', -3.6, 420.4, 0, .5); spot('pee.trees', 'pee', 8, 412, 0, -1.5); spot('coffee.motor', 'coffee', -63, 328.6, 0, 1.); spot('phone.kennel', 'phone', 9, 402, 0, -2.); spot('view.junk', 'view', -100, 456, 0, math.pi)
    # ---- small things that live by themselves (src/fx: spots called fx.*): bad contacts, drops, flies, a grinder left running, dust out of old ceilings
    def abs_(n, x, y, z, yaw=0.): out['spots'].append((n, 'fx', x, y, z, yaw))
    abs_('fx.arc.rack', -105.6, 301.0, 331.5, 1.57); abs_('fx.arc.cold', -161.4, 304.0, 380.2, -1.57); abs_('fx.arc.motor', -61.8, 301.4, 318.4, 0); abs_('fx.grind.bench', -93.8, 300.05, 308.6, 1.57); abs_('fx.drip.silo', -129.2, 305.6, 345.1); abs_('fx.drip.cold', -156.2, 305.4, 388.4); abs_('fx.drip.wash', -14.6, 300.9, 433.0)
    abs_('fx.dust.chapel', -3.0, 304.4, 368.4); abs_('fx.dust.hangar', -113.0, 304.8, 340.2); abs_('fx.leak.cold', -152.4, 303.0, 386.2, 1.57); abs_('fx.leak.green', -28.6, 300.0, 431.0, 1.2); [spot(f'fx.flies{k}', 'fx', x, z, h_) for k, (x, z, h_) in enumerate(((-106.9, 447.6, 1.1), (3.4, 396.2, .5), (-20.6, 429.4, .8)))]
    out['spots'].append(('deep.house', 'deep', *[(t_['x'], t_['y'] + .02, t_['z']) for t_ in T if t_['id'] == 'house'][0], 0.))
    # ---- the old houses have something to tell, too
    TT = {t_['id']: t_ for t_ in T}
    for n, k, h_, px, py, pz in (('read.kitchen_list', 'read', 'house', 4.0, 1.48, 3.2), ('read.stove_note', 'read', 'house', -2.4, 1.48, 3.3), ('read.upstairs_box', 'read', 'house', -2.9, 3.38, -1.35), ('read.cellar_shelf', 'read', 'house', -2.5, -1.10, -1.95), ('read.ell_calendar', 'read', 'ell', 2.6, .90, -3.25), ('read.milk_card', 'read', 'milk', .9, 1.05, 1.75),
                                 ('read.shed_bench', 'read', 'shed', -5.9, .88, .5), ('read.tractor_log', 'read', 'machine', -2.9, .88, .8), ('read.camp_table', 'read', 'camp_cabin', 2.14, .63, .55), ('read.sugar_book', 'read', 'sugarhouse', 1.45, 1.17, -.3),
                                 ('find.hayloft', 'find', 'barn', -2.0, 3.30, -5.9), ('find.keller_tin', 'find', 'house', 1.3, 3.97, -2.6), ('find.shed_shelf', 'find', 'shed', 5.0, 1.05, 2.7), ('find.cellar_jars', 'find', 'house', -2.5, -1.68, -1.7)):
        t_ = TT.get(h_)
        if t_ and not t_.get('q'): c_, q_ = math.cos(t_['yaw']), math.sin(t_['yaw']); out['spots'].append((n, k, t_['x'] + px * c_ + pz * q_, t_['y'] + py, t_['z'] - px * q_ + pz * c_, t_['yaw']))
    out['clear'] += [(-86, 337, 0., 20, 13), (-120, 356, 0., 14, 7), (-18, 424, .5, 9, 12), (-6, 382, .4, 7, 8), (-150, 398, 0., 12, 6), (-110, 446, 0., 14, 10), (-8, 344, .5, 12, 7), (-48, 347, .12, 6, 9), (-156, 355, 0., 10, 10)]   # trodden yard: nothing higher than grass
    # ---- wires: three new lines of poles
    P = {}
    for k, (x, z, yw) in enumerate(((-19, 385, .8), (-9, 408, .2), (-86, 339, 1.4), (-101, 321.6, .4), (-138, 372, 1.2))): put('linepost', x, z, yw); P[k] = f'y-linepost_{k + 1}'
    doc['runs'] += [['line5', P[0], 1, 1], [P[0], ['chapel', -4.3, 4.2, 6.], 1, 1], [P[0], P[1], 1, 1], [P[1], ['bunkhouse', 3.9, 2.9, 0.], 1, 0], [P[1], ['kennel', -4.8, 2.6, 0.], 1, 0], ['line3', P[2], 1, 1], [P[2], ['hangar', 7.9, 5.8, 9.], 1, 1], [P[2], P[3], 1, 1], [P[3], ['workshop', -4.8, 4.3, 0.], 1, 1], [P[2], ['motorpool', -9., 4.1, 4.3], 1, 0], ['line1', P[4], 1, 1], [P[4], ['coldhouse', 4.9, 3.5, -5.], 1, 1], [P[4], ['silo_a', -2., 9., 2.6], 1, 0]]
    # ---- rounds of the new people
    def way(id, pair, *pts): plan['routes'].append(dict(id=id, pair=pair, pts=[dict(x=p[0], z=p[1], y=g(p[0], p[1]), wait=p[2] if len(p) > 2 else 0, **({'yaw': p[3]} if len(p) > 3 else {})) for p in pts]))
    way('y.hangar', False, (-112, 352.5, 6, math.pi), (-121.5, 352, 0), (-123.4, 342, 3), (-122, 322, 0), (-112, 320.6, 5, 0.), (-102, 322, 0), (-101.6, 338, 3), (-101, 352, 0)); way('y.graves', False, (10, 374, 6, 1.2), (8, 384, 0), (12, 400, 0), (10, 415, 5, 2.4), (12, 401, 0), (7, 386, 0)); way('y.mill', False, (-151, 352, 6, -1.5), (-152, 342, 0), (-151, 364, 4, -2.), (-150.5, 372, 0), (-151, 362, 0)); way('y.gate', True, (-9, 347, 8, -1.2), (-22, 353, 0), (-30, 361, 4), (-15, 379, 0), (-9, 384, 3), (-19, 372, 0), (-20, 357, 0)); way('y.motor', False, (-72, 331, 6, 0.), (-84.5, 329.5, 3), (-90, 321.4, 4, 0.), (-82.6, 312.6, 0), (-72, 314.6, 4), (-58.6, 316, 0), (-57.6, 329, 3)); way('y.cold', False, (-150.6, 386.6, 6, 1.57), (-150.8, 374.6, 0), (-161, 373.6, 5, math.pi), (-165.6, 384, 0), (-164, 394.4, 3), (-157.6, 397, 4), (-148, 396, 0)); way('y.south', True, (-23, 414.6, 5), (-20, 426, 0), (-22.6, 438, 4), (-41, 441, 0), (-60, 446, 3), (-90, 443, 0), (-97, 448.6, 5), (-84, 440, 0), (-42, 432, 0)); way('y.kennel', False, (0, 405, 6, 0.), (-8, 402, 0), (-7.4, 392.6, 0), (1, 391.8, 4), (8, 394, 0), (7.6, 404, 0))
    # the shed over the hatches until the ground below is dug: a grating with the dark under it
    have = {t['id'] for t in T}; assert len(have) == len(T), [t['id'] for t in T if sum(q['id'] == t['id'] for q in T) > 1][:4]
    return out
