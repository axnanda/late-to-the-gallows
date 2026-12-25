"""The halls under the farm: a shelter of the cold war (level 1), its works (level 2), the old granite quarry with ice tunnels and the flooded hall (level 3).
Everything is a list of VOIDS, boxes of air in the rock, in world coordinates. From them come: the lining (walls, floors, ceilings with holes where voids touch; nothing has to be cut by hand), rooms with sky 0,
the blocks DVOI (where air is under the ground), DWLK (where one walks, by layers), DWAL (what stands in the way there) and DHOL (holes in the land). What stands in the rooms: farm_deep_rooms.furnish(deep), if that file exists.
Called by cook_farm.py after farm_yard. Structures are called d1-*, d2-*, d3-*. North is -z."""
import math, importlib
import farm_soft
import farm_deep_stone as stone
from farm_more import turn
from farm_yard import Hut, cells, cuts, h01, heights, X, Y, Z, DARK, YELLOW, STEEL
L1, L2, L3, WATER, BED = 291.5, 284.5, 272.5, 272.0, 268.3
T = .2                                                                   # how thick the lining is
LOOKS = {  # walls below, walls above, height of the paint, floor, ceiling
    'shelter': ('#5f7263', '#b4b3a4', 1.35, '#6d6a62', '#a9a89c'), 'red': ('#7c4a3e', '#b4b3a4', 1.35, '#6d6a62', '#a9a89c'), 'blue': ('#4c6273', '#b0b3ae', 1.35, '#66686a', '#a5a8a4'), 'tile': ('#b9c4bd', '#c4c6bc', 1.75, '#7d827d', '#b4b5aa'),
    'works': ('#59646a', '#8f938f', 1.1, '#5d5f5e', '#7f8380'), 'raw': (0, 0, 9, 0, 0), 'shaft': (0, 0, 99, 0, 0), 'rock': None, 'ice': None}
def skin(look, part, k=0.):
    """the scan a wall, floor or ceiling wears (tools/cook_farm.py, SKINS); without the pictures it stays plain concrete or stone"""
    if part == 'floor': n = {'tile': 'tilefloor', 'red': 'tilered', 'works': 'concwet' if k < .35 else 'concfloor'}.get(look, 'concbroken' if k < .08 else 'concfloor')
    elif part == 'low': n = {'tile': 'tilewhite', 'shelter': 'concgreen'}.get(look, 'concwet' if k < .15 else 'concraw')
    elif part == 'rock': n = 'quarry'   # quarrywet is a picture of black rock (it gives back 1 % of the light): whole walls went missing in it
    else: n = 'concbroken' if k < .07 else 'concraw'
    return 'skin:' + n
class Void:
    def __init__(s, name, of, x0, x1, z0, z1, y0, h, look='shelter', y1=None, layer=0, room=True, open_=(), floor=True, title=None):
        s.name, s.of, s.x0, s.x1, s.z0, s.z1, s.y0, s.h, s.look, s.layer, s.room, s.open, s.floor = name, of, x0, x1, z0, z1, y0, h, look, layer, room, open_, floor; s.y1 = y0 if y1 is None else y1; s.gate = False; s.top = max(s.y0, s.y1) + h; s.low = min(s.y0, s.y1)
    def at(s, z): return s.y0 + (s.y1 - s.y0) * min(1, max(0, (z - s.z0) / (s.z1 - s.z0)))
    def has(s, x, y, z, e=0.): f = s.at(z); return s.x0 - e < x < s.x1 + e and s.z0 - e < z < s.z1 + e and f - e < y < f + s.h + e
class Deep:
    def __init__(d, g): d.V, d.g, d.H, d.by, d.walls, d.walk, d.holes, d.start, d.doors = [], g, {}, {}, [], [], [], {}, []; d.K = {}
    # ---- voids
    def room(d, name, of, x0, x1, z0, z1, y, h, look='shelter', layer=1, **k): v = Void(name, of, x0, x1, z0, z1, y, h, look, layer=layer, **k); d.V.append(v); d.by[name] = v; return v
    def gate(d, of, x0, x1, z0, z1, y, h=2.12, layer=1, door=None, look=None, room=False, **k):
        """an opening through a wall. door: name, or (name, dict of Hut.door)"""
        v = d.room(f'g{len(d.V)}', of, x0, x1, z0, z1, y, h, look or 'raw', layer, room=room); v.gate = True; v.door = (door, {}) if isinstance(door, str) else door; v.more = k; return v
    def hut(d, of):
        """the structure a void belongs to; its frame is the world"""
        if of not in d.H:
            vs = [v for v in d.V if v.of == of]; x, z, y = (min(v.x0 for v in vs) + max(v.x1 for v in vs)) / 2, (min(v.z0 for v in vs) + max(v.z1 for v in vs)) / 2, min(v.low for v in vs); x, y, z = round(x, 1), round(y, 2), round(z, 1)
            H = Hut(of, 'Under the farm', (x, y, z), 0., ('building', 'deep'), sound='bunker' if of[1] != '3' else 'cave', floor=0, eave=4, ridge=4, w=5, l=5); H.f = [(-x, -y, -z, 0.)]; d.H[of] = H
        return d.H[of]
    def into(d, name, x=0., z=0., y=0., yaw=0.):
        """the hut of a room with the frame on its floor, in its middle. Give it back with .pop()"""
        v = d.by[name]; H = d.hut(v.of); H.push((v.x0 + v.x1) / 2 + x, v.y0 + y, (v.z0 + v.z1) / 2 + z, yaw); return H
    def inside(d, x, y, z, but=None): return any(v is not but and v.has(x, y, z) for v in d.V)
    # ---- lining
    def faces(d, v):
        """the six sides of a box of air: (axis across, sign, plane, u axis, u0, u1, w0, w1) with holes where other voids touch"""
        for ax, sg in ((0, -1), (0, 1), (2, -1), (2, 1), (1, -1), (1, 1)):
            lo, hi = (v.x0, v.low, v.z0), (v.x1, v.top, v.z1); plane = (lo if sg < 0 else hi)[ax]
            if (ax, sg) in v.open or ax == 1 and sg < 0 and not v.floor: continue
            a, b = [i for i in (0, 2, 1) if i != ax]; H = []                                  # a: along, b: up (for walls) or z (for floors)
            for w in d.V:
                if w is v: continue
                p = [0, 0, 0]; p[ax] = plane + sg * .03; wl, wh = [w.x0, w.low, w.z0], [w.x1, w.top, w.z1]
                if w.y0 != w.y1: q = w.at(p[2] if ax == 2 else w.z0 if abs(plane - w.z0) < 1 else (v.z0 + v.z1) / 2); wl[1], wh[1] = q, q + w.h
                if not (wl[ax] - .001 < p[ax] < wh[ax] + .001): continue
                u0, u1, w0, w1 = max(wl[a], lo[a]), min(wh[a], hi[a]), max(wl[b], lo[b]), min(wh[b], hi[b])
                if u1 - u0 > .02 and w1 - w0 > .02: H.append((u0, u1, w0, w1))
            e = [0, 0, 0, 0]                                                                  # where a neighbour's own lining already fills the first 20 cm
            for k, (c, s2) in enumerate(((a, -1), (a, 1), (b, -1), (b, 1))):
                m = [(lo[i] + hi[i]) / 2 for i in range(3)]; m[1] = v.low + min(1., v.h / 2) if ax != 1 else m[1]; m[ax] = plane + sg * .1; m[c] = (lo if s2 < 0 else hi)[c] + s2 * .1
                if d.inside(*m, but=v): e[k] = T - .01
            yield ax, sg, plane, a, b, lo[a] + e[0], hi[a] - e[1], lo[b] + e[2], hi[b] - e[3], H, e
    @staticmethod
    def lap(r, ra, holes, e=.24):
        """a rock reaches behind its neighbours, else light comes through between them; into a doorway or a window it does not"""
        q = list(r)
        for k, s in enumerate((-1, 1, -1, 1)):
            t = list(q); t[k] += s * e; t[k] = max(t[k], ra[k]) if s < 0 else min(t[k], ra[k])
            if not any(min(t[1], h[1]) - max(t[0], h[0]) > .01 and min(t[3], h[3]) - max(t[2], h[2]) > .01 for h in holes): q = t
        return tuple(q)
    def piece(d, H, ax, sg, plane, a, b, r, kind, mat, look, t=T, out=0.):
        c, s = [0, 0, 0], [0, 0, 0]; c[ax] = plane + sg * (t / 2 + out); s[ax] = t; c[a] = (r[0] + r[1]) / 2; s[a] = r[1] - r[0]; c[b] = (r[2] + r[3]) / 2; s[b] = r[3] - r[2]; return H.add(kind, mat, look, c, s, on=[])
    def line(d, v):
        H = d.hut(v.of); rock = v.look in ('rock', 'ice'); C = LOOKS[v.look]
        if v.y0 != v.y1: return d.slope(v)
        if v.name in stone.CAVES: return stone.cave(d, v)                     # ice and quarry have shapes of their own: farm_deep_stone.py
        if v.name == 'deep.hall': return stone.quarry(d, v)
        for ax, sg, plane, a, b, u0, u1, w0, w1, holes, e in d.faces(v):
            if u1 - u0 < .03 or w1 - w0 < .03: continue
            if rock and not (ax == 1 and sg < 0 and v.look == 'rock' and v.floor != 'crag'):
                side = 'xyz'[ax] + ('+' if sg > 0 else '-'); g = .5; ra = (u0 - (g if not e[0] else 0), u1 + (g if not e[1] else 0), w0 - (g if not e[2] else 0), w1 + (g if not e[3] else 0)); mat = 'ice' if v.look == 'ice' and h01(v.name, ax, sg) < .8 else 'stone'
                for k, r in enumerate(d.lap(r, ra, holes) for r in cells(*ra, 3.6 if v.top - v.low > 5 else 2.6, 3.6, holes)): d.piece(H, ax, sg, plane, a, b, r, 'crag', mat if ax != 1 or sg > 0 else 'stone', H.look(0, ['dry', 'foot', 'bed', side, *(['calm'] if ax == 1 and sg < 0 or v.h < 4 else []), *([skin('rock', 'rock', h01(v.name, ax, sg, 'skin'))] if mat == 'stone' else [])], 0, .3), t=.3)
                continue
            if rock:
                for k, r in enumerate(cells(u0, u1, w0, w1, 3., 3., holes, .5)): d.piece(H, ax, sg, plane, a, b, r, 'crag', 'stone', H.look(0, ['dry', 'foot', 'bed', 'y-', 'calm', skin('rock', 'rock', h01(v.name, 'floor'))], 0, .3), t=.3)
                continue
            if ax == 1:
                col = C[3] if sg < 0 else C[4]; tone = 0.
                for k, r in enumerate(cells(u0, u1, w0, w1, 2.4, 3.0, holes, .5)): d.piece(H, ax, sg, plane, a, b, r, 'plate', 'concrete', H.look(col, ['dry', 'foot', 'bed', skin(v.look, 'floor' if sg < 0 else 'top', h01(v.name, sg, 'skin'))], .4 if col else 0, round(.3 + .4 * h01(v.name, sg, k), 1)))
                continue
            y = v.y0 + C[2]; bands = [(w0, w1, C[0])] if y >= w1 - .1 or C[2] > 9 else [(w0, y, C[0]), (y, w1, C[1])]
            if v.gate: bands = [(w0, w1, '#8d8f88')]
            # floor, wall and ceiling would only touch at an edge, and their worn edges leave a slit into nothing: a wall reaches 15 cm behind its neighbours, but never into a doorway
            g = .15; dn, up = (0 if e[2] else g), (0 if e[3] else g); f0, f1 = w0, w1; holes = [(p, q, m - g if m < f0 + .02 else m, n + g if n > f1 - .02 else n) for p, q, m, n in holes]
            if ax == 0: u0, u1 = u0 - (0 if e[0] else g), u1 + (0 if e[1] else g)
            bands = [(lo - dn if lo == f0 else lo, hi + up if hi == f1 else hi, c) for lo, hi, c in bands]; w0 = f0 - dn
            for lo, hi, col in bands:
                for k, r in enumerate(cells(u0, u1, lo, hi, 2.4, 3.4, holes)): d.piece(H, ax, sg, plane, a, b, r, 'plate', 'concrete', H.look(col, ['dry', 'foot', 'bed', skin(v.look, 'low' if lo == w0 and len(bands) > 1 else 'top', h01(v.name, ax, sg, 'skin'))], .4 if col else 0, round(.3 + .4 * h01(v.name, ax, sg, k), 1)))
    def slope(d, v):
        """a passage that climbs along z"""
        H = d.hut(v.of); L = v.z1 - v.z0; n = max(1, round(L / 2.6)); a = math.atan2(v.y1 - v.y0, L); q = turn(X, -a); m = (v.x0 + v.x1) / 2; w = v.x1 - v.x0; c = math.cos(a)
        for k in range(n):
            z0, z1 = v.z0 + L * k / n, v.z0 + L * (k + 1) / n; zm = (z0 + z1) / 2; ym = v.at(zm); drop = abs(v.at(z1) - v.at(z0)); ln = (z1 - z0) / c + .02; ice = v.look == 'ice'; raw = v.look in ('rock', 'ice')
            for sg in (-1, 1):
                x = v.x0 if sg < 0 else v.x1; mat = 'ice' if ice and h01(v.name, k, sg) < .75 else 'stone' if raw else 'concrete'
                H.add('crag' if raw else 'plate', mat, H.look(0, ['dry', 'foot', 'bed', 'x+' if sg > 0 else 'x-', 'calm'], 0, .4), (x + sg * (.15 if raw else .1), ym + v.h / 2, zm), (.3 if raw else T, v.h + drop + .5, z1 - z0 + (.44 if raw else .02)), on=[])
            H.add('crag' if raw else 'plate', 'ice' if ice and k % 3 else 'stone' if raw else 'concrete', H.look(0, ['dry', 'foot', 'bed', 'y+', 'calm'], 0, .4), (m, ym + (v.h + (.15 if raw else .1)) / 1, zm), (w + 1., .3 if raw else T, ln), q, on=[])
            H.add('crag' if raw else 'plate', 'stone' if raw else 'concrete', H.look(0, ['dry', 'foot', 'bed', 'y-', 'calm'], 0, .4), (m, ym - (.15 if raw else .1), zm), (w + .8, .3 if raw else T, ln), q, on=[])
    def portal(d, v, w=.36):
        """a frame of concrete where a passage meets the rock"""
        H = d.hut(v.of); C = H.look('#77766c', ['dry', 'foot', 'bed'], .4, .6); horiz = v.x1 - v.x0 > v.z1 - v.z0 if not v.gate else abs(v.x1 - v.x0) < abs(v.z1 - v.z0)
        for end in (0, 1):
            if horiz: x = (v.x0, v.x1)[end]; p = lambda u, y: (x, y, u); s = lambda l, h: (.7, h, l); u0, u1, t = v.z0, v.z1, (x + (.3 if end else -.3), v.z0 - .3 if 0 else (v.z0 + v.z1) / 2)
            else: z = (v.z0, v.z1)[end]; p = lambda u, y: (u, y, z); s = lambda l, h: (l, h, .7); u0, u1, t = v.x0, v.x1, ((v.x0 + v.x1) / 2, z + (.3 if end else -.3))
            y = v.at(v.z1 if end and not horiz else v.z0); o = [q for q in d.V if q is not v and q.has(t[0], y + .5, t[1], .01)]
            if not o or o[0].look not in ('rock', 'ice'): continue
            for u in (u0 - w / 2, u1 + w / 2): H.add('box', 'concrete', C, p(u, y + v.h / 2 - .2), s(w, v.h + .4), on=[])
            H.add('box', 'concrete', C, p((u0 + u1) / 2, y + v.h + w / 2), s(u1 - u0 + 2 * w, w), on=[])
    def hang_door(d, v):
        """the leaf in a gate, on the side of the smaller coordinate"""
        name, k = v.door; H = d.hut(v.of); k = dict(k); alongx = v.x1 - v.x0 > v.z1 - v.z0
        way = lambda x, z: any(q.name.split('.')[-1].startswith(('ring', 'low', 'spine', 'lobby', 'lockpass')) or q.name.endswith('way') for q in d.V if q.room and q.x0 < x < q.x1 and q.z0 < z < q.z1 and q.y0 - .5 < v.y0 + .5 < q.y0 + q.h)
        mx, mz = (v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2; lo, hi = (way(mx, v.z0 - .5), way(mx, v.z1 + .5)) if alongx else (way(v.x0 - .5, mz), way(v.x1 + .5, mz))
        if 'out' not in k and lo and not hi: k['out'] = 1                                   # never into a passage: there an open leaf bars the way for everybody
        at = (v.z1 - .12 if alongx else v.x1 - .12) if k.get('out', -1) > 0 else v.z0 + .12 if alongx else v.x0 + .12; u0, u1 = (v.x0, v.x1) if alongx else (v.z0, v.z1); F = H.look('#3c4246', ['dry', 'foot', 'bed'], .3, .5); P = lambda u, y: (u, y, at) if alongx else (at, y, u); S = lambda l, h: (l, h, .16) if alongx else (.16, h, l); f = .05
        for u in (u0 + f / 2, u1 - f / 2): H.add('beam', 'steel', F, P(u, v.y0 + v.h / 2), S(f, v.h), on=[])
        H.add('beam', 'steel', F, P((u0 + u1) / 2, v.y0 + v.h - f / 2), S(u1 - u0 - 2 * f, f), on=[]); k.setdefault('colour', '#56615c'); side = k.get('side', 0); main = H.door(name, 'x' if alongx else 'z', at, u0 + f, u1 - f, v.y0 + .015, v.y0 + v.h - f - .01, k.pop('out', -1), **k); d.leaf(H, name, main, alongx, at, u0 + f, u1 - f, v.y0 + .015, v.y0 + v.h - f - .01, side, k['colour']); d.doors.append((name, (v.x0 + v.x1) / 2, v.y0, (v.z0 + v.z1) / 2, 1 if alongx else 0))
    def leaf(d, H, name, main, alongx, at, u0, u1, y0, y1, side, colour):
        """what makes a steel plate a door of a shelter: a pressed frame and two stiffeners, rivets, three hinges, a lever on a plate, dirt where boots push, and its number"""
        P = lambda u, y, w=0.: (u, y, at + w) if alongx else (at + w, y, u); S = lambda l, h, t: (l, h, t) if alongx else (t, h, l); T = ['leaf', 'n' + name]; w, m = u1 - u0, (u0 + u1) / 2; ym = (y0 + y1) / 2
        H.P[main][2] = H.look(colour, T + ['face', 'far2', 'in', 'skin:steelblue'], .35, .5); R = H.look(colour, T + ['in', 'skin:steelblue'], .4, .5); hs = -1 if side == 0 else 1; [H.P[j].__setitem__(slice(3, 9), [*(round(v, 4) for v in P(m - hs * (w / 2 - .13), y0 + 1.09, sg * .055)), .03, .03, .03]) for j, sg in ((-2, 1), (-1, -1))]      # the plain grips of door() go behind the lever
        D = H.look('#2c3133', T + ['in'], .3, .5); C = H.look('#a5a7a2', T + ['in', 'fine'], .1, .35)                  # hs: where the hinges are
        for sg in (-1, 1):
            z = sg * .028; [H.add('panel', 'steel', R, P(m + e * (w / 2 - .055), ym, z), S(.07, y1 - y0 - .06, .014), on=[main]) for e in (-1, 1)]; [H.add('panel', 'steel', R, P(m, y, z), S(w - .19, .07, .013), on=[main]) for y in (y0 + .30, y0 + .92, y1 - .42)]
            [H.add('cylinder', 'steel', C if (k + e) % 4 else D, P(m + e * (w / 2 - .055), y0 + .14 + (y1 - y0 - .28) * k / 6, sg * .037), S(.016, .016, .008), on=[main]) for e in (-1, 1) for k in range(7)]
            H.add('panel', 'steel', H.look('#7c817c', T + ['in', 'skin:rustplate'], .3, .6), P(m, y0 + .145, sg * .030), S(w - .20, .20, .006), on=[main]); H.add('panel', 'steel', C, P(m - hs * (w / 2 - .13), y0 + 1.05, sg * .037), S(.055, .24, .012), on=[main]); H.add('pipe', 'steel', C, P(m - hs * (w / 2 - .13), y0 + 1.09, sg * .060), S(.022, .022, .05), on=[main]); H.add('pipe', 'steel', C, P(m - hs * (w / 2 - .19), y0 + 1.09, sg * .082), S(.14, .020, .020), on=[main]); H.add('cylinder', 'steel', D, P(m - hs * (w / 2 - .13), y0 + .98, sg * .044), S(.022, .022, .008), on=[main])
            words = {'deeplockin': 'A 1', 'deeplockout': 'A 2', 'deepdorma': 'A 3', 'deepdormb': 'A 4', 'deepdormc': 'A 5', 'deepcanteen': 'A 6', 'deepkitchen': 'A 7', 'deepmap': 'A 8', 'deepmapback': 'A 9', 'deeparchive': 'A 10', 'deepgenside': 'A 11', 'deepgensouth': 'A 12', 'deepsick': 'A 13', 'deepwash': 'A 14', 'deepradio': 'A 15', 'deepcistern': 'A 16', 'deepoffice': 'A 17', 'deepplant': 'B 1', 'deepplantside': 'B 2', 'deepassembly': 'B 3', 'deepnursery': 'B 4', 'deeppumps': 'B 5', 'deeppumpside': 'B 6', 'deepgalleryw': 'B 7', 'deepgallerye': 'B 8', 'deepgallerystair': 'B 9', 'deepvault': 'C 1'}.get(name)
            if words: H.push(*P(m, y0 + 1.40, sg * .0275), (0. if sg < 0 else math.pi) if alongx else (math.pi / 2 if sg < 0 else -math.pi / 2)); H.add('plate', 'painted', H.look('#d8d2c0', T + ['in', f'shape:say:S:{words}'], .5, .5), (0, 0, 0), (farm_soft.width(words, .16, 'S'), .16, .003), on=[main]); H.pop()
        [H.add('cylinder', 'steel', D, P(m + hs * (w / 2 - .005), y, 0.), (.034, .13, .034), on=[main]) for y in (y0 + .24, ym, y1 - .24)]
    def ladder(d, of, x, z, y0, y1, yaw, over=0., w=.46):
        H = d.hut(of); c = H.c(STEEL, 'thing', 'foot', paint=.15, age=.6); sx, sz = math.cos(yaw), -math.sin(yaw); r = [H.rod('pipe', 'steel', c, (x + sx * u, y0, z + sz * u), (x + sx * u, y1 + over, z + sz * u), .042) for u in (-w / 2, w / 2)]
        for k in range(int((y1 - y0) / .3)): H.rod('pipe', 'steel', c, (x - sx * w / 2, y0 + .25 + k * .3, z - sz * w / 2), (x + sx * w / 2, y0 + .25 + k * .3, z + sz * w / 2), .026, on=r)
        for k in range(1, int((y1 - y0) / 2.4)): [H.rod('pipe', 'steel', c, (x + sx * u, y0 + k * 2.4, z + sz * u), (x + sx * u - math.sin(yaw) * .15, y0 + k * 2.4, z + sz * u - math.cos(yaw) * .15), .03, on=r) for u in (-w / 2, w / 2)]
        X0, Y0, Z0, _ = H.f[-1]; H.climbs.append((x + math.sin(yaw) * .42 + X0, z + math.cos(yaw) * .42 + Z0, y0 + Y0, y1 + Y0, yaw, w))
    def stair(d, of, x0, x1, z0, z1, y0, y1, mat='concrete', rails=(), rise=.19):
        """one flight along z, from (z0, y0) to (z1, y1); solid under each step"""
        H = d.hut(of); n = max(2, math.ceil(abs(y1 - y0) / rise)); up = 1 if y1 > y0 else -1
        for k in range(n):
            f = (k + (1 if up > 0 else 0)) / n; y = y0 + (y1 - y0) * f if up > 0 else y0 - (y0 - y1) * (k + 1) / n; a, b = z0 + (z1 - z0) * k / n, z0 + (z1 - z0) * (k + 1) / n
            if mat == 'steel': H.add('plate', 'steel', H.look('#6b706f', ['dry', 'foot', 'bed', 'ribbed'], .3, .5), ((x0 + x1) / 2, y - .02, (a + b) / 2), (x1 - x0, .04, abs(b - a) + .03), on=[])
            else: H.add('box', 'concrete', H.look('#7b7a72', ['dry', 'foot', 'bed'], .3, .6), ((x0 + x1) / 2, y - .16, (a + b) / 2), (x1 - x0, .32, abs(b - a) + .02), on=[])
        if mat == 'steel':
            for x in (x0 - .03, x1 + .03): H.rod('beam', 'steel', H.look('#474d4f', ['dry', 'foot', 'bed'], .3, .5), (x, y0 - .12, z0), (x, y1 - .12, z1), .10 if 0 else .09, on=[])
        for x in rails: H.rail((x, y0, z0), (x, y1, z1), posts=1.6)
        zz = (z0, z1) if z1 > z0 else (z1, z0); yy = (y0, y1) if z1 > z0 else (y1, y0); return (x0, x1, *zz, *yy)
    def step(d, r, layer): d.walk.append(((r[0] + r[1]) / 2, (r[2] + r[3]) / 2, 0., (r[1] - r[0]) / 2, (r[3] - r[2]) / 2, r[4], r[5], layer))
    def tubes(d, name, nx, nz, drop=.12, part=.7, yaw=0., wire=0.):
        """lamps under the ceiling of a room, some of them dead"""
        v = d.by[name]; H = d.hut(v.of)
        for i in range(nx):
            for k in range(nz):
                if h01('tube', name, i, k) < part: H.tube(v.x0 + (v.x1 - v.x0) * (i + .5) / nx, v.y0 + v.h - drop, v.z0 + (v.z1 - v.z0) * (k + .5) / nz, yaw, wire)
# ================================================================ the plan
def plan(d):
    R, G = d.room, d.gate; g = d.g
    # ---- level 1: the shelter
    R('deep.pit', 'd1-west', -133, -127, 343, 349, L1, 3.2, 'raw'); R('deep.siloshaft', 'd1-west', -130.75, -129.25, 345.25, 346.75, L1 + 3.2, 299.30 - L1 - 3.2, 'shaft', 0, open_=((1, 1),), floor=False)
    R('deep.lockpass', 'd1-west', -131, -129, 349, 355.6, L1, 2.6, 'red'); R('deep.lock', 'd1-west', -134, -126, 356, 363, L1, 3.0, 'tile')
    G('d1-west', -130.7, -129.3, 355.6, 356, L1, 2.2, door=('deeplockin', dict(colour='#59624f', open_=.35))); G('d1-west', -130.7, -129.3, 363, 363.4, L1, 2.2, door=('deeplockout', dict(colour='#59624f', side=1)))
    for n, *b in (('deep.ringwest', -131, -129, 363.4, 414), ('deep.ringnorth', -129, -77.6, 363.4, 365.6), ('deep.spine', -129, -80, 390.6, 392.8), ('deep.ringeast', -80, -77.6, 365.6, 414), ('deep.ringsouth', -129, -80, 412, 414)): R(n, 'd1-ring', *b, L1, 2.7, 'shelter')
    R('deep.dorm1', 'd1-sleep', -128, -112, 366.2, 377.4, L1, 3.0, 'blue'); R('deep.dorm2', 'd1-sleep', -128, -112, 378, 390, L1, 3.0, 'blue'); R('deep.canteen', 'd1-mess', -111.4, -95, 366.2, 381, L1, 3.2, 'shelter'); R('deep.kitchen', 'd1-mess', -111.4, -95, 381.6, 390, L1, 3.2, 'tile')
    R('deep.maproom', 'd1-command', -94.4, -80.6, 366.2, 378, L1, 3.4, 'red'); R('deep.archive', 'd1-command', -94.4, -80.6, 378.6, 390, L1, 3.0, 'shelter'); R('deep.generator', 'd1-power', -128, -111, 393.4, 411.4, L1, 4.6, 'works')
    R('deep.sickbay', 'd1-care', -110.4, -99, 393.4, 402, L1, 3.0, 'tile'); R('deep.washroom', 'd1-care', -110.4, -99, 402.6, 411.4, L1, 3.0, 'tile'); R('deep.radio', 'd1-east', -98.4, -88, 393.4, 402, L1, 3.0, 'red'); R('deep.office', 'd1-east', -87.4, -80.6, 393.4, 402, L1, 3.0, 'shelter'); R('deep.cistern', 'd1-east', -98.4, -80.6, 402.6, 411.4, L1, 3.4, 'raw')
    G('d1-sleep', -129, -128, 371, 372.1, L1, door='deepdorma'); G('d1-sleep', -129, -128, 383, 384.1, L1, door=('deepdormb', dict(open_=1.))); G('d1-sleep', -118, -116.9, 377.4, 378, L1); G('d1-sleep', -112, -111.4, 373, 374.1, L1, door='deepdormc')
    G('d1-mess', -104.6, -103, 365.6, 366.2, L1, 2.2, door=('deepcanteen', dict(open_=1.))); G('d1-mess', -100, -98.9, 381, 381.6, L1); G('d1-mess', -109, -104, 381, 381.6, L1 + 1.0, 1.1, 0); G('d1-mess', -97.4, -96.3, 390, 390.6, L1, door='deepkitchen')
    G('d1-command', -88, -86.8, 365.6, 366.2, L1, door='deepmap'); G('d1-command', -95, -94.4, 370, 371.1, L1, door='deepmapback'); G('d1-command', -80.6, -80, 384, 385.1, L1, door=('deeparchive', dict(locked=1, colour='#3b4a3e'))); G('d1-command', -92.2, -91.4, 378, 378.6, L1, .8, 1)
    G('d1-power', -122.4, -120.4, 392.8, 393.4, L1, 2.5); G('d1-power', -129, -128, 402, 403.1, L1, door='deepgenside'); G('d1-power', -116, -114.9, 411.4, 412, L1, door='deepgensouth')
    G('d1-care', -106, -104.8, 392.8, 393.4, L1, door='deepsick'); G('d1-care', -106, -104.9, 411.4, 412, L1, door='deepwash'); G('d1-care', -102, -100.9, 402, 402.6, L1)
    G('d1-east', -94, -92.9, 392.8, 393.4, L1, door='deepradio'); G('d1-east', -90, -88.9, 411.4, 412, L1, door='deepcistern'); G('d1-east', -80.6, -80, 396, 397.1, L1, door='deepoffice'); G('d1-east', -88, -87.4, 398, 399.1, L1)
    R('deep.cellarway', 'd1-cellar', -77.6, -71, 412.2, 413.8, L1, 2.4, 'shelter'); R('deep.cellarfoot', 'd1-cellar', -71, -64, 410, 417, L1, 3.9, 'raw')
    R('deep.coldpit', 'd1-cold', -158, -151, 374, 382, L1, 3.2, 'raw'); R('deep.coldshaft', 'd1-cold', -155.35, -153.85, 377.25, 378.75, L1 + 3.2, 301.64 - L1 - 3.2, 'shaft', 0, open_=((1, 1),), floor=False); R('deep.coldway', 'd1-cold', -151, -131, 377, 379, L1, 2.6, 'blue')
    # ---- between the levels
    R('deep.stairs', 'd1-stairs', -76, -72, 380, 390, L2, L1 + 3. - L2, 'raw', 2); G('d1-stairs', -77.6, -76, 380.5, 381.9, L1, 2.2); G('d1-stairs', -77.6, -76, 380.5, 381.9, L2, 2.2, 2)
    R('deep.liftshaft', 'd3-lift', -141, -137, 397, 403, L3 - .3, L1 + 3.6 - L3, 'raw', 0); R('deep.lobby1', 'd3-lift', -137, -131, 399, 401.4, L1, 2.6, 'works', 1); R('deep.lobby2', 'd3-lift', -137, -131, 399, 401.4, L2, 2.6, 'works', 2); R('deep.lobby3', 'd3-lift', -137, -127, 399, 401.4, L3, 2.6, 'works', 3)
    # ---- level 2: the works
    for n, *b in (('deep.lowwest', -131, -129, 376, 411.6), ('deep.lowspine', -129, -80, 390.6, 392.8), ('deep.loweast', -80, -77.6, 376, 411.6)): R(n, 'd2-ring', *b, L2, 2.8, 'works', 2)
    R('deep.coldplant', 'd2-north', -128, -108.6, 370, 390, L2, 4.8, 'works', 2); R('deep.assembly', 'd2-north', -108, -80.6, 370, 390, L2, 4.8, 'works', 2); R('deep.nursery', 'd2-nursery', -128, -104, 393.4, 411, L2, 5.4, 'raw', 2); R('deep.pumps', 'd2-pumps', -103.4, -80.6, 393.4, 411, L2, 5.4, 'works', 2); R('deep.gallery', 'd2-gallery', -131, -64, 412, 417.5, L2, 3.2, 'blue', 2)
    G('d2-north', -120, -118.4, 390, 390.6, L2, 2.4, 2, door=('deepplant', dict(open_=1.))); G('d2-north', -129, -128, 380, 381.1, L2, layer=2, door='deepplantside'); G('d2-north', -108.6, -108, 378, 380.4, L2, 2.8, 2); G('d2-north', -96, -94, 390, 390.6, L2, 2.5, 2); G('d2-north', -80.6, -80, 386, 387.1, L2, layer=2, door='deepassembly')
    G('d2-nursery', -117, -115, 392.8, 393.4, L2, 2.5, 2); G('d2-nursery', -129, -128, 404, 405.1, L2, layer=2, door='deepnursery'); G('d2-nursery', -104, -103.4, 400, 401.8, L2, 2.4, 2); G('d2-pumps', -92, -90.8, 392.8, 393.4, L2, layer=2, door='deeppumps'); G('d2-pumps', -80.6, -80, 405, 406.1, L2, layer=2, door='deeppumpside')
    G('d2-gallery', -130.6, -129.4, 411.6, 412, L2, layer=2, door=('deepgalleryw', dict(open_=1.))); G('d2-gallery', -79.4, -78.2, 411.6, 412, L2, layer=2, door='deepgallerye')
    for k in range(9): G('d2-gallery', -110.8 + 4.6 * k, -107.0 + 4.6 * k, 417.5, 418, L2 + .95, 1.6, 0).window = True
    G('d2-gallery', -67, -65.6, 417.5, 418, L2, 2.2, 2, door=('deepgallerystair', dict(side=1)))
    R('deep.icehead', 'd2-west', -158, -151, 374, 382, L2, 3.4, 'ice', 2); R('deep.fallwest', 'd2-west', -151, -145.4, 377, 379, L2, 2.3, 'rock', 2); R('deep.crawl', 'd2-west', -145.4, -137, 377.3, 378.7, L2, 1.0, 'rock', 2); R('deep.falleast', 'd2-west', -137, -131, 377, 379, L2, 2.4, 'works', 2)
    R('deep.iceshaft', 'd2-west', -157.2, -155.8, 380.2, 381.6, L2 + 3.4, L1 - L2 - 3.4, 'shaft', 0, open_=((1, 1),), floor=False)
    # ---- level 3: the deep
    R('deep.hall', 'd3-hall', -112, -64, 418, 460, BED, 287.6 - BED, 'rock', 0, floor='crag'); R('deep.turbine', 'd3-turbine', -134, -116, 407, 428, L3, 5.4, 'works', 3); R('deep.liftway', 'd3-turbine', -129.6, -127.4, 401.4, 407, L3, 2.6, 'works', 3); R('deep.turbineway', 'd3-turbine', -116, -112, 423.6, 426.4, L3, 2.7, 'raw', 3)
    R('deep.icetunnel', 'd3-ice', -155.8, -153.2, 382, 440, L2, 2.5, 'ice', 3, y1=L3); R('deep.icecave', 'd3-ice', -163, -146, 440, 456, L3, 6.4, 'ice', 3); R('deep.quarryway', 'd3-ice', -146, -112, 446, 448.4, L3, 2.5, 'rock', 3); R('deep.vault', 'd3-ice', -132, -118, 432, 442, L3, 3.6, 'raw', 3); G('d3-ice', -126, -124.6, 442, 446, L3, 2.2, 3, door=('deepvault', dict(locked=1, colour='#3b3f43')))
    R('deep.wayout', 'd3-out', -66.2, -64.2, 460, 500, L3, 2.3, 'rock', 3, y1=L3 + 8.); R('deep.wellroom', 'd3-out', -67.2, -63.2, 500, 507, L3 + 8., 2.4, 'rock', 3); top = g(-65.2, 505.5) + .12; R('deep.well', 'd3-out', -65.9, -64.5, 504.8, 506.2, L3 + 10.4, top - L3 - 10.4, 'shaft', 0, open_=((1, 1),), floor=False); d.top = top
def fittings(d):
    """stairs, ladders, the lift, quays: what one needs to get about; lamps, sparse"""
    A = lambda of: d.hut(of); g = d.g
    d.ladder('d1-west', -130, 346.68, L1, 299.46, math.pi, -.06); d.ladder('d1-cold', -154.6, 378.68, L1, 301.80, math.pi, -.06); d.ladder('d2-west', -156.5, 381.52, L2, L1, math.pi, .9); d.ladder('d3-out', -65.2, 506.12, L3 + 8., d.top, math.pi, -.08)
    # the stairs between 1 and 2
    S = A('d1-stairs'); W = lambda *r: d.step(r, 1); C = S.look('#7b7a72', ['dry', 'foot', 'bed'], .3, .6); mid = (L1 + L2) / 2; S.add('plate', 'concrete', C, (-74, L1 - .11, 381.1), (4, .22, 2.2), on=[]); S.add('plate', 'concrete', C, (-74, mid - .11, 388.9), (4, .22, 2.2), on=[])
    W(*d.stair('d1-stairs', -73.95, -72, 382.2, 387.8, L1, mid)); W(*d.stair('d1-stairs', -76, -74.05, 387.8, 382.2, mid, L2)); W(-76, -72, 380, 382.2, L1, L1); W(-76, -72, 387.8, 390, mid, mid); S.rail((-74., L1, 382.3), (-74., mid, 387.8)); S.rail((-76, L1, 382.25), (-74.1, L1, 382.25)); d.walk.append((-74, 381.1, 0., 2, 1.1, L2, L2, 2))
    # the big lift: one platform that rides up and down like a sliding door; 0 = at the bottom
    F = A('d3-lift'); x0, z0 = -139, 400; L = lambda c, **k: F.look(c, ['leaf', 'ndeeplift', 'dry', *k.get('t', [])], .3, .5); main = F.add('plate', 'steel', L('#59605f'), (x0, L3 - .06, z0), (3.86, .12, 5.86), on=[]); [F.add('beam', 'steel', L('#3a4042'), (x0 + u, L3 - .19, z0), (.14, .16, 5.8), on=[main]) for u in (-1.7, 0, 1.7)]
    for z in (z0 - 2.85, z0 + 2.85):
        p = [F.add('beam', 'steel', L(YELLOW), (x0 + u, L3 + .55, z), (.06, 1.1, .06), on=[main]) for u in (-1.85, 0, 1.85)]; [F.add('beam', 'steel', L(YELLOW), (x0, L3 + h, z), (3.7, .05, .05), on=p) for h in (.55, 1.08)]
    p = [F.add('beam', 'steel', L(YELLOW), (x0 - 1.88, L3 + .55, z0 + v), (.06, 1.1, .06), on=[main]) for v in (-1.9, 0, 1.9)]; [F.add('beam', 'steel', L(YELLOW), (x0 - 1.88, L3 + h, z0), (.05, .05, 5.7), on=p) for h in (.55, 1.08)]
    post = F.add('box', 'steel', L('#8c2f24'), (x0 + 1.7, L3 + .62, z0 + 2.3), (.14, 1.24, .14), on=[main]); F.add('box', 'steel', L('#c9a227'), (x0 + 1.62, L3 + 1.2, z0 + 2.3), (.10, .30, .22), on=[post])
    X0, Y0, Z0, _ = F.f[-1]; at = [round(x0 + X0, 3), round(L3 + Y0, 3), round(z0 + Z0, 3)]; F.b['links'].append(dict(a=main, b=0, type='slide', at=at, axis=[0, 1, 0], limit=[-(L1 - L3), 0], motor=60)); F.b['doors'].append(dict(name='deeplift', type='slide', limit=[-(L1 - L3), 0], at=at, axis=[0, 1, 0], locked=0)); F.lids.append(('deeplift', 1.0))
    rail = F.look('#4a5153', ['dry', 'foot', 'bed'], .3, .6); [F.add('beam', 'steel', rail, (-140.93 if u < 0 else -137.05, (L1 + 3 + L3) / 2, 400 + v), (.10, L1 + 3 - L3, .14), on=[]) for u in (-1, 1) for v in (-1.9, 1.9)]
    for y, n in ((L1, 1), (L2, 2), (L3, 3)): F.spot(f'deep.lift{n}', 'deeplift', -136.4, y, 401.0, math.pi / 2); F.add('box', 'steel', F.look('#c9a227', ['dry', 'foot'], .3, .5), (-136.0, y + 1.25, 401.36), (.16, .26, .07), on=[]); d.walk.append((-139, 400, 0., 1.9, 2.9, y, y, n))
    # the flooded hall: quays round the water, an island for the machine that thinks, bridges, the stair from the gallery
    H = A('d3-hall'); Q = lambda c: H.look(c, ['dry', 'foot', 'bed'], .4, .6)
    def quay(x0, x1, z0, z1, y=L3, layer=3):
        for a, b, c, e in cells(x0, x1, z0, z1, 4.2, 4.2, []): H.add('box', 'concrete', Q('#6f6e66' if h01(a, c) < .6 else '#78766c'), ((a + b) / 2, (y + BED - .1) / 2, (c + e) / 2), (b - a - .015, y - BED + .1, e - c - .015), on=[])
        d.step((x0, x1, z0, z1, y, y), layer)
    quay(-112, -64, 418, 422.6); quay(-112, -107.4, 422.6, 449.6); quay(-68.6, -64, 422.6, 460); quay(-95, -81, 434, 446)
    def bridge(a, b, w=1.5): H.bridge((a[0], L3 + .02, a[1]), (b[0], L3 + .02, b[1]), w); x0_, x1_, z0_, z1_ = min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]); w /= 2; d.step((x0_, x1_, z0_ - w, z1_ + w, L3, L3) if x1_ - x0_ > z1_ - z0_ else (x0_ - w, x1_ + w, z0_, z1_, L3, L3), 3)
    bridge((-88, 422.6), (-88, 434)); bridge((-107.4, 440), (-95, 440)); bridge((-81, 440), (-68.6, 440))
    for a, b in (((-112, 422.6), (-88.8, 422.6)), ((-87.2, 422.6), (-68.6, 422.6)), ((-107.4, 422.6), (-107.4, 439.2)), ((-107.4, 440.8), (-107.4, 449.6)), ((-68.6, 422.6), (-68.6, 439.2)), ((-68.6, 440.8), (-68.6, 455.6))): H.rail((a[0] + (0 if a[1] == b[1] else -.06 if a[0] < -90 else .06), L3, a[1] - (.06 if a[1] == b[1] else 0)), (b[0] + (0 if a[1] == b[1] else -.06 if a[0] < -90 else .06), L3, b[1] - (.06 if a[1] == b[1] else 0)), posts=2.6)
    d.stair('d3-hall', -112, -109.6, 449.6, 455.6, L3, BED + .2); d.stair('d3-hall', -95, -92.6, 446, 451, L3, BED + .2)                  # out of the water again
    P = H.look('#5d6361', ['dry', 'foot', 'bed', 'ribbed'], .3, .5); H.add('plate', 'steel', P, (-66.6, L2 - .05, 419.3), (5.2, .10, 2.6), on=[]); d.step((-69.2, -64, 418, 420.6, L2, L2), 2); H.rail((-69.1, L2, 418.1), (-69.1, L2, 420.5)); H.rail((-69.1, L2, 420.55), (-66.1, L2, 420.55)); half = (L2 + L3) / 2
    d.step(d.stair('d3-hall', -65.9, -64.3, 420.6, 428.2, L2, half, 'steel', (-65.95,)), 2); H.add('plate', 'steel', P, (-65.1, half - .05, 429.1), (1.8, .10, 1.8), on=[]); d.step((-66, -64.2, 428.2, 430, half, half), 2); d.step(d.stair('d3-hall', -65.9, -64.3, 430, 437.6, half, L3, 'steel', (-65.95,)), 2); H.rail((-65.95, half, 428.3), (-65.95, half, 430))
    for z in (421, 424.6, 428.4, 429.8, 433.4): y = L2 if z < 421 else L2 - (L2 - half) * (z - 420.6) / 7.6 if z < 428.3 else half if z < 430 else half - (half - L3) * (z - 430) / 7.6; H.add('beam', 'steel', Q('#474d4f'), (-65.98, (y - .15 + L3) / 2, z), (.12, y - .15 - L3, .12), on=[])
    # big pipes in and out of the water, up the walls: the cold for the machine
    pipe = lambda a, b, r, c='#59666b': H.rod('pipe', 'steel', H.look(c, ['dry', 'thing', 'foot'], .4, .6), a, b, r, on=[])
    for k, x in enumerate((-93.6, -92.4, -83.6, -82.4)): pipe((x, BED + .1, 433.3), (x, L3 + 1.7, 433.3), .55, ('#59666b', '#7a4a2c')[k % 2]); pipe((x, L3 + 1.7, 433.3), (x, L3 + 1.7, 436.), .55, ('#59666b', '#7a4a2c')[k % 2])
    for k, x in enumerate((-93.6, -92.4, -83.6, -82.4)):                    # over the edge of the island and down into its floor, each through a flange
        c = ('#59666b', '#7a4a2c')[k % 2]; pipe((x, L3 + 1.7, 436.), (x, L3, 436.), .55, c); H.boxnav(x - .5, x + .5, 433.2, 436.45, L3, L3 + 2.1, 0); H.add('cylinder', 'steel', Q('#474d4f'), (x, L3 + .04, 436.), (.86, .08, .86), on=[]); [H.add('sphere', 'steel', H.look(c, ['dry', 'thing', 'foot'], .4, .6), (x, L3 + 1.7, z), (.62, .62, .62), on=[]) for z in (433.3, 436.)]
    for x, c in ((-104.6, '#59666b'), (-103.4, '#7a4a2c')): pipe((x, BED, 419.), (x, 287.4, 419.), .7, c); [H.add('ring' if 0 else 'cylinder', 'steel', Q('#474d4f'), (x, y, 419.), (.95, .10, .95), on=[]) for y in (275., 279., 283.)]
    d.V_glass = 0
    for v in d.V:
        if getattr(v, 'window', 0): B = A(v.of); F_ = B.look('#3c4246', ['dry', 'foot', 'bed'], .3, .5); [B.add('beam', 'steel', F_, (x, v.y0 + v.h / 2, 417.75), (.06, v.h, .10), on=[]) for x in (v.x0 + .03, v.x0 + 1.27, v.x1 - 1.27, v.x1 - .03)]; [B.add('glass', 'glass', B.c(0, 'dry', 'foot', age=.3), ((a + b) / 2, v.y0 + v.h / 2, 417.75), (b - a, v.h - .02, .008), on=[]) for a, b in ((v.x0 + .06, v.x0 + 1.24), (v.x0 + 1.3, v.x1 - 1.3), (v.x1 - 1.24, v.x1 - .06)) if h01(v.name, a) > .12]
    # where the roof came down: boulders that leave a hole to crawl through
    F2 = A('d2-west'); k = 0
    for x, z, y, s in ((-146.2, 377.0, .33, .9), (-146.6, 378.93, .3, .9), (-146.0, 378.5, 1.5, 1.2), (-146.1, 377.5, 1.6, 1.1), (-136.4, 377.3, .3, .8), (-136.2, 378.7, .4, .9), (-136.3, 378.2, 1.7, 1.2), (-147.4, 377.2, .2, .5), (-135.2, 378.8, .15, .45)): k += 1; F2.add('rock', 'stone', F2.look(0, ['dry', 'foot', 'bed'], 0, .5), (x, L2 + y, z), (s, s * .8, s * .9), turn(Y, k * 1.3), on=[])
    I = A('d3-ice'); stone.furnish(d)                                     # pillars, icicles, slabs, frost; fallen blocks and bolts of the quarry
    # the well by the brook: a ring of stones, a lid of planks one opens from inside
    O = A('d3-out')
    for r in range(2):
        for k in range(10): a = (k + .5 * r) / 10 * 2 * math.pi; O.add('box', 'stone', O.look(0, ['foot'], 0, .6), (-65.2 + math.cos(a) * 1.18, d.top - .12 + .28 * r - .10, 505.5 + math.sin(a) * 1.18), (.34, .27, .70), turn(Y, -a), on=[])
    for x, z, sx, sz in ((-66.9, 505.5, 1.9, 5.2), (-63.5, 505.5, 1.9, 5.2), (-65.2, 503.85, 1.5, 1.9), (-65.2, 507.15, 1.5, 1.9)): O.add('plate', 'concrete', O.look('#7b7a6e', ['foot', 'bed'], .5, .8), (x, d.top - .33, z), (sx, .26, sz), on=[])   # a collar under the leaves: the ground's own collider is open here a little wider than the ring
    O.lid('deepwell', -65.2, 505.5, d.top, 1.4, 1)
    # ---- lamps: room by room in farm_deep_light.py
    import farm_deep_light; farm_deep_light.hang(d)
    S.wall_lamp(-74, L1 + 2.3, 380.03, math.pi); S.wall_lamp(-74, mid + 2.3, 389.97, 0.); S.wall_lamp(-74, L2 + 2.2, 380.03, math.pi); I.wall_lamp(-150, L3 + 2.4, 455.6, 0.); O.wall_lamp(-65.2, L3 + 9.9, 506.9, 0.); F2.wall_lamp(-154.5, L2 + 2.5, 374.1, math.pi)
    for k in range(5): z = 388 + 10.5 * k; I.wall_lamp(-153.3, d.by['deep.icetunnel'].at(z) + 1.95, z, math.pi / 2) if k != 2 else None
    for k in range(3): z = 468 + 12. * k; O.wall_lamp(-64.3, d.by['deep.wayout'].at(z) + 1.8, z, math.pi / 2) if k != 1 else None
def cellar(d, doc):
    """the breach in the west wall of the cellar and the stair behind it, in the frame of the house"""
    h = next(t for t in doc['things'] if t['id'] == 'house'); b = doc['bps'][h['bp']]; P, look = b['parts'], b['looks']; x1, z0, z1, floor, top = -3.02, -.86, .16, -1.72, .17
    hut = Hut('d1-breach', 'Under the farm', (h['x'], h['y'], h['z']), h['yaw'], ('building', 'deep'), sound='bunker', floor=0, eave=3, ridge=3, w=3, l=3)
    jars = {i for i, p in enumerate(P) if p[3] is not None and p[0] != 'rock' and -3.1 < p[3] < -2.6 and -.3 < p[5] < 1.5 and floor < p[4] < .1 and 'thing' in look[p[2]][1]}   # the jar shelf stood half before the door: a hand's breadth was left to go through
    for i in jars: P[i][5] += .27
    for q in b['bonds']:
        if q[0] in jars or q[1] in jars: q[5] += .27
    post = {i for i, p in enumerate(P) if p[3] is not None and p[0] == 'beam' and p[1] == 'wood' and abs(p[3] + 2.2) < .06 and abs(p[5] + .3) < .1 and p[6] < .2 and p[8] < .2 and p[4] < .1}; [P[i].__setitem__(5, P[i][5] - .95) for i in post]   # and a post stood right in front of it
    for q in b['bonds']:
        if q[0] in post or q[1] in post: q[5] -= .95
    for i in range(len(P)):                                                # what stands in the way becomes a crumb; big sheets of mortar are cut in two
        p = P[i]
        if p[1] not in ('stone', 'brick', 'concrete', 'soil'): continue
        q = abs(p[10])
        if not (abs(q - .7071) < .08 or q < .2 or q > .98): continue        # the stones of a wall lie a little askew: they are meant too
        side = .5 < q < .9; ex, ez = (p[8], p[6]) if side else (p[6], p[8]); k = 6 if side else 8
        if not (p[3] + ex / 2 > -4.75 and p[3] - ex / 2 < x1 and p[5] + ez / 2 > z0 and p[5] - ez / 2 < z1 and p[4] + p[7] / 2 > floor + .03 and p[4] - p[7] / 2 < top): continue
        a, c = p[5] - ez / 2, p[5] + ez / 2; lo, hi = p[4] - p[7] / 2, p[4] + p[7] / 2; new = []
        for u, v in ((a, z0), (z1, c)):
            if v - u > .10: n = list(p); n[5] = (u + v) / 2; n[k] = v - u; new.append(n)
        if ez > 1. and hi > top + .05: n = list(p); u, v = max(a, z0), min(c, z1); n[5] = (u + v) / 2; n[k] = v - u; n[4] = (hi + top) / 2; n[7] = hi - top; new.append(n)
        if not new: p[4] = floor - .25; p[6:9] = [.02, .02, .02]; continue
        p[:] = new[0]
        for n in new[1:]: P.append(n); b['bonds'].append([i, len(P) - 1, 'auto', *n[3:6], .01, 9000])
    for t in doc['things']:                                                # the stones under the wing beside it hung into the stair at the height of his head
        if t['id'] != 'ell': continue
        c, q = math.cos(h['yaw']), math.sin(h['yaw']); ct, st = math.cos(t['yaw']), math.sin(t['yaw'])
        for p in doc['bps'][t['bp']]['parts']:
            if p[0] != 'rock' or p[1] != 'stone' or p[3] is None: continue
            dx, dz = t['x'] + p[3] * ct + p[5] * st - h['x'], t['z'] - p[3] * st + p[5] * ct - h['z']; x, z, y = dx * c - dz * q, dx * q + dz * c, t['y'] + p[4] - h['y']; r = max(p[6], p[8]) / 2
            if -8 < x < -3.2 and z0 - r < z < z1 + r and y - p[7] / 2 < .52 + .68 * (x + 3.3) + .1: p[6:9] = [.02, .02, .02]
    C = hut.look(0, ['dry', 'foot', 'bed'], 0, .6); O = hut.look(0, ['dry', 'foot'], 0, .6); m = (z0 + z1) / 2; w = z1 - z0; hut.add('beam', 'wood', O, (-3.6, top + .07, m), (1.3, .15, w + .5), on=[]); [hut.add('beam', 'wood', O, (x, (floor + top) / 2, z), (.14, top - floor, .12), on=[]) for x in (-3.1, -4.15) for z in (z0 - .04, z1 + .04)]
    X0 = -3.30; run, rise = 7.6, h['y'] + floor - L1; n = math.ceil(rise / .19); slope = rise / run; a = math.atan2(rise, run); head = 2.2; long = run / math.cos(a)
    hut.add('plate', 'concrete', C, (-3.15, floor - .1, m), (.34, .2, w + .3), on=[])
    hut.add('plate', 'concrete', C, (-.2, floor - .1, m), (5.6, .2, 6.5), on=[])   # the floor of the cellar: its earth is taken away below (d.holes), whoever came down the ladder fell through the world
    for k in range(n): x = X0 - run * (k + .5) / n; y = floor - rise * (k + 1) / n; hut.add('box', 'concrete', C, (x, y - .16, m), (run / n + .02, .32, w + .1), on=[])
    k = 32                                                                 # the walls stand upright in slices (leaning slabs would stick out into the room below), the ceiling follows the stair
    for i in range(k):
        f = (i + .5) / k; x = X0 - run * f; y = floor - rise * f; lo, hi = max(y - .55, L1 - h["y"] - .1), min(y + head + .09, top + .12)
        for z in (z0 - .1, z1 + .1): hut.add('plate', 'concrete', C, (x, (lo + hi) / 2, z), (run / k + .004, hi - lo, .2), on=[])
    hut.add('plate', 'concrete', C, (X0 - 1. - (run - 1.) / 2, floor + head - slope * (1. + (run - 1.) / 2) + .1, m), ((run - 1.) / math.cos(a), .2, w + .4), turn(Z, a), on=[])
    hut.door('deephouse', 'z', -3.06, z0 + .04, z1 - .04, floor + .02, top - .02, -1, mat='wood', colour='#5a5248', swing=1, side=1); hut.b['doors'][-1]['limit'] = hut.b['links'][-1]['limit'] = [max(v, -88) if v < 0 else min(v, 88) for v in hut.b['doors'][-1]['limit']]; hut.wall_lamp(X0 - 3.9, floor - rise * .51 + 1.75, z1 - .02, 0.)
    c, q = math.cos(h['yaw']), math.sin(h['yaw']); W = lambda x, z: (h['x'] + x * c + z * q, h['z'] - x * q + z * c)
    wx, wz = W(X0 - run / 2, m); d.breach = (wx, wz, h['yaw'] + math.pi / 2, w / 2, run / 2, L1, h['y'] + floor, head); wx, wz = W(-3.02 + .1, m); d.H['d1-breach'] = hut; wx, wz = W(-3.8, m); d.holes.append((wx, wz, h['yaw'], 5.5, 2.2, h['y'] - .75)); wx, wz = W(-3.7, m); d.holes.append((wx, wz, h['yaw'], .75, w / 2 + .2, h['y'] - .02));   # the earth between the two walls of the cellar stood like a sill at the height of his chest
    d.foot = W(X0 - run, m); d.gatein = W(X0 + .7, m)
def extend(doc, data, more):
    d = Deep(heights(data)); plan(d); cellar(d, doc); b = d.breach; cut = Void('cut', 'x', -64.35, -63.6, 0, 0, L1, 3.2)
    # the stair of the cellar comes in through the east wall of its room, askew
    fx, fz = b[0], b[1]; ux, uz = -math.sin(b[2]), -math.cos(b[2]); s = next(k * .05 for k in range(400) if fx + ux * k * .05 < -64.) ; zc = fz + uz * s; d.V.append(Void('deep.breachcut', 'none', -64., -63.4, zc - 1.05, zc + 1.05, L1, 3.55, 'raw', room=False))
    H = d.hut('d1-cellar'); look = H.look(0, ['dry', 'foot', 'bed', 'skin:concraw'], .1, .6); steep = (b[6] - b[5]) / (2 * b[4]); half = b[3] / abs(ux)          # what the askew stair leaves open in the straight hole of that wall is closed round its mouth
    for k in range(12):
        dz = -1.2 + 2.4 * (k + .5) / 12; t = s + dz * uz; y0 = L1 - .1 if abs(dz) > half + .13 else L1 + max(0., (b[4] - t) * steep) + b[7] + .10; y0 < L1 + 3.7 and H.add('plate', 'concrete', look, (-63.97, (y0 + L1 + 3.75) / 2, zc + dz), (.06, L1 + 3.75 - y0, .204), on=[])
    for v in d.V:
        if v.of == 'none': continue
        d.line(v)
        if v.look not in ('rock', 'ice') or v.name in ('deep.quarryway', 'deep.wayout', 'deep.icetunnel', 'deep.fallwest', 'deep.crawl'): d.portal(v)
        if v.gate and v.door: d.hang_door(v)
        if v.layer and v.floor: d.walk.append(((v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2, 0., (v.x1 - v.x0) / 2, (v.z1 - v.z0) / 2, v.y0, v.y1, v.layer))
    d.V = [v for v in d.V if v.of != 'none']; fittings(d); d.walk.append((b[0], b[1], b[2], b[3], b[4], b[5], b[6], 1))
    try: rooms = importlib.import_module('farm_deep_rooms')
    except ModuleNotFoundError: rooms = None
    if rooms: rooms.furnish(d)
    import farm_deep_perils; farm_deep_perils.furnish(d); stone.seal(d)
    more['deep'] = out = dict(voids=[], walk=d.walk, walls=[], holes=d.holes, doors=[]); yard0 = 298.9
    for x, z, w, below in ((-130, 346, .74, 1e9), (-154.6, 378, .74, 1e9), (-65.2, 505.5, .74, 1e9)): d.holes.append((x, z, 0., w, w, below))
    for v in d.V: out['voids'].append((v.name if v.room else '', (v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2, 0., (v.x1 - v.x0) / 2, (v.z1 - v.z0) / 2, v.y0, v.y1, v.h, 1 if v.layer else 0))
    gx, gz = d.gatein; out['voids'].append(('', gx, gz, b[2], b[3] + .1, .75, b[6], b[6], 1.95, 1)); d.walk.append((gx, gz, b[2], b[3], .75, b[6], b[6], 1)); out['voids'].append(('deep.breach', b[0], b[1], b[2], b[3], b[4], b[5], b[6], b[7] + .3, 1)); pl = doc['plan']
    for s in d.H.values():
        x, y, z = s.at; doc['bps'][s.id] = s.b; doc['things'].append(dict(id=s.id, bp=s.id, x=x, y=y, z=z, yaw=s.yaw, kind='house', name=s.b['name'], floor=0, eave=4, ridge=4, w=5, l=5, cellar=0, sound=s.sound, cabin=False)); c, q = math.cos(s.yaw), math.sin(s.yaw); W = lambda px, pz: (x + px * c + pz * q, z - px * q + pz * c)
        for a, e, yw, hx, hz, y0, y1, fl in s.nav: X_, Z_ = W(a, e); out['walls'].append((X_, Z_, yw + s.yaw, hx, hz, y + y0, y + y1, fl))
        for px, pz, y0, y1, yw, w in s.climbs: X_, Z_ = W(px, pz); pl['climb'].append(dict(kind='ladder', of=s.id, x=X_, z=Z_, y0=y + y0, y1=y + y1, yaw=yw + s.yaw, w=w))
        for n, k, px, py, pz, yw in s.spots: X_, Z_ = W(px, pz); more['spots'].append((n, k, X_, y + py, Z_, yw + s.yaw))
        for n, px, py, pz, yw in s.props: X_, Z_ = W(px, pz); more['props'].append((n, X_, y + py, Z_, yw + s.yaw))
        for kind, px, py, pz, r, k, n in s.hides: X_, Z_ = W(px, pz); pl['hides'].append(dict(kind=kind, of=s.id, x=X_, y=y + py, z=Z_, r=r, k=k, bodies=n))
        for n, o in s.lids: more['start'][n] = o
    for v in d.V:
        if v.room and v.y0 == v.y1: pl['rooms'].append(dict(id=v.name, of=v.of, x=(v.x0 + v.x1) / 2, z=(v.z0 + v.z1) / 2, c=1, s=0, hx=(v.x1 - v.x0) / 2, hz=(v.z1 - v.z0) / 2, y0=v.y0, y1=v.top, doors=[], yaw=0.))
        elif v.room:
            n = 5; [pl['rooms'].append(dict(id=v.name, of=v.of, x=(v.x0 + v.x1) / 2, z=v.z0 + (v.z1 - v.z0) * (k + .5) / n, c=1, s=0, hx=(v.x1 - v.x0) / 2, hz=(v.z1 - v.z0) / 2 / n, y0=min(v.at(v.z0 + (v.z1 - v.z0) * (k + j) / n) for j in (0, 1)), y1=max(v.at(v.z0 + (v.z1 - v.z0) * (k + j) / n) for j in (0, 1)) + v.h, doors=[], yaw=0.)) for k in range(n)]
    doc['P']['lights'] += getattr(d, 'reds', [])                              # red ones with a battery of their own
    pl['rooms'].append(dict(id='deep.breach', of='d1-breach', x=b[0], z=b[1], c=math.cos(b[2]), s=math.sin(b[2]), hx=b[3], hz=b[4], y0=L1, y1=b[6] + b[7], doors=['deephouse'], yaw=b[2]))
    for v in d.V: more['spots'].append(('at.' + v.name, 'deeproom', (v.x0 + v.x1) / 2, v.at((v.z0 + v.z1) / 2), (v.z0 + v.z1) / 2, 0.)) if v.room and v.layer else None
    more['spots'] = [s if s[0] != 'deep.house' else (s[0], s[1], d.foot[0], L1, d.foot[1], 0.) for s in more['spots']]; out['doors'] = d.doors; out['wet'] = (-88., 439., 24., 21., WATER, BED)
    return d
