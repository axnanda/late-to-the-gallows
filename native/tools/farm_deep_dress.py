"""Every room under the farm gets its own face and a small story, on top of the first layer of farm_deep_rooms.py, which calls dress(d) last.
R = Room(d, 'deep.canteen'): x east, z south from the middle of the room, y over its floor. R.wall / near / on search a free place for a scanned thing (pack yard.pack, sizes in yard_sizes.json); what finds none is left out.
Before something stands on the floor the room is walked through on the same half-metre cells the game uses (src/deep/ways.cpp): every way in stays joined with every other, and with every place where somebody stands."""
import json, math
import numpy as np
from pathlib import Path
import farm_soft as soft
from farm_yard import h01, turn, qm, X, Y, Z, DARK, YELLOW
from farm_deep_rooms import size, pipe, flanges, drum, box, led, bench, free, gauge, handwheel
PI = math.pi; SIZES = json.loads((Path(__file__).parent / 'yard_sizes.json').read_text()) if (Path(__file__).parent / 'yard_sizes.json').exists() else {}
BACK = {'n': (0., 0, -1), 's': (PI, 0, 1), 'w': (PI / 2, -1, 0), 'e': (-PI / 2, 1, 0)}      # back to this wall: how a scanned thing is turned (it looks along +z), and the way to the wall
LEANS = {'picke_dirty_01', 'rusted_spade_01', 'sledgehammer_01', 'ladder_sectioned_01', 'vintage_crutches_01'}
LOST = []; COUNT = dict(props=0, spots=0)
def turned(w, d, yaw): c, q = abs(math.cos(yaw)), abs(math.sin(yaw)); return (w * c + d * q) / 2, (w * q + d * c) / 2
class Room:
    def __init__(r, d, name, rect=None, y=None):
        r.d, r.name, v = d, name, d.by[name]; r.v = v; r.H = H = d.hut(v.of); r.X0, r.X1, r.Z0, r.Z1 = rect or (v.x0, v.x1, v.z0, v.z1); r.y0 = v.y0 if y is None else y; r.cx, r.cz = (r.X0 + r.X1) / 2, (r.Z0 + r.Z1) / 2; r.hx, r.hz = (r.X1 - r.X0) / 2, (r.Z1 - r.Z0) / 2; r.h = v.top - r.y0
        r.ox, r.oy, r.oz = H.at; r.lo, r.hi = np.zeros((0, 3)), np.zeros((0, 3)); r.nP = r.nS = r.nN = 0; H.push(r.cx, r.y0, r.cz)
        r.gx = np.arange(math.floor(r.X0) - .75, r.X1 + .8, .5); r.gz = np.arange(math.floor(r.Z0) - .75, r.Z1 + .8, .5); GX, GZ = np.meshgrid(r.gx, r.gz); r.GX, r.GZ = GX, GZ; r.can = (GX > r.X0) & (GX < r.X1) & (GZ > r.Z0) & (GZ < r.Z1); r.open = []; r.keep = []
        for w in d.V:
            if w is v or not w.layer or not w.room and not w.gate or abs(w.at(r.cz) - r.y0) > .5 or w.x1 < r.X0 - .05 or w.x0 > r.X1 + .05 or w.z1 < r.Z0 - .05 or w.z0 > r.Z1 + .05: continue
            a, b, c, e = max(w.x0, r.X0), min(w.x1, r.X1), max(w.z0, r.Z0), min(w.z1, r.Z1); r.keep.append((min(a, b), max(a, b), min(c, e), max(c, e))); m = r.can & (GX > min(a, b) - .75) & (GX < max(a, b) + .75) & (GZ > min(c, e) - .75) & (GZ < max(c, e) + .75); m.any() and r.open.append(m)
        r.sync()
    def done(r): r.H.pop()
    # ---- what is in the way
    def sync(r):
        H = r.H; P = [p for p in H.P[r.nP:] if p[3] is not None]; r.nP = len(H.P); L, U = [], []
        if P:
            at = np.array([p[3:6] for p in P], float) + (r.ox, r.oy, r.oz); half = np.array([p[6:9] for p in P], float) / 2; x, y, z, w = np.array([p[9:13] for p in P], float).T
            M = np.abs(np.stack([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)], 1).reshape(-1, 3, 3)); h = np.einsum('nij,nj->ni', M, half); lo, hi = at - h, at + h
            k = (hi[:, 0] > r.X0 + .01) & (lo[:, 0] < r.X1 - .01) & (hi[:, 2] > r.Z0 + .01) & (lo[:, 2] < r.Z1 - .01) & (hi[:, 1] > r.y0 + .035) & (lo[:, 1] < r.y0 + r.h); L.append(lo[k]); U.append(hi[k])
        for n, x, y, z, a in H.props[r.nS:]:
            w, t, e = SIZES.get(n, (.6, 1.2, .6)); hx, hz = turned(w, e, a); L.append(np.array([[x + r.ox - hx, y + r.oy, z + r.oz - hz]])); U.append(np.array([[x + r.ox + hx, y + r.oy + t, z + r.oz + hz]]))
        r.nS = len(H.props)
        for b in H.nav[r.nN:]: r.can &= ~r.stands(b)
        r.nN = len(H.nav)
        if L: r.lo, r.hi = np.concatenate([r.lo, *L]), np.concatenate([r.hi, *U])
    def stands(r, b):
        x, z, yaw, hx, hz, y0, y1 = b[:7]; y0, y1 = y0 + r.oy, y1 + r.oy
        if y1 < r.y0 + .4 or y0 > r.y0 + 1.6: return np.zeros_like(r.can)
        c, s = math.cos(yaw), math.sin(yaw); dx, dz = r.GX - x - r.ox, r.GZ - z - r.oz; return (np.abs(dx * c - dz * s) < hx + .22) & (np.abs(dx * s + dz * c) < hz + .22)
    def joined(r, x, z, yaw, hx, hz):
        """does the room stay one room with this in it"""
        from scipy.ndimage import label
        m = r.stands((x - r.ox, z - r.oz, yaw, hx, hz, r.y0 - r.oy, r.y0 - r.oy + 1.)); four = [[0, 1, 0], [1, 1, 1], [0, 1, 0]]; A, _ = label(r.can, four); B, _ = label(r.can & ~m, four)
        if not A.any(): return False
        a = np.bincount(A[A > 0]).argmax()
        if not B.any(): return False
        b = np.bincount(B[B > 0]).argmax()
        if (A == a).sum() - (B == b).sum() > ((A == a) & m).sum() + 3: return False
        for o in r.open:
            if ((A == a) & o).any() and not ((B == b) & o).any(): return False
        return True
    def free(r, x, y, z, hx, t, hz, skin=.012, door=.95):
        """world"""
        if x - hx < r.X0 or x + hx > r.X1 or z - hz < r.Z0 or z + hz > r.Z1 or y + t > r.y0 + r.h: return False
        lo, hi = r.lo, r.hi
        if len(lo) and ((lo[:, 0] < x + hx + skin) & (hi[:, 0] > x - hx - skin) & (lo[:, 2] < z + hz + skin) & (hi[:, 2] > z - hz - skin) & (lo[:, 1] < y + t) & (hi[:, 1] > y + .03)).any(): return False
        if y < r.y0 + 2.: 
            for a, b, c, e in r.keep:
                if math.hypot(max(a - x - hx, x - hx - b, 0), max(c - z - hz, z - hz - e, 0)) < door: return False
        for n, k, px, py, pz, _ in r.H.spots:
            if k in ('fx', 'deeproom'): continue
            px, py, pz = px + r.ox, py + r.oy, pz + r.oz
            if y - 1.6 < py < y + t + .6 and math.hypot(max(abs(px - x) - hx, 0), max(abs(pz - z) - hz, 0)) < (.42 if y < r.y0 + .3 else .16): return False
        return True
    def floor_ok(r, x, z, yaw, w, d, t): return t < .4 or max(w, d) < .3 or r.joined(x, z, yaw, w / 2, d / 2)
    # ---- scanned things
    def put(r, n, x, y, z, yaw):
        w, t, d = SIZES[n]; r.H.prop(n, x - r.cx, y - r.y0, z - r.cz, yaw); COUNT['props'] += 1
        if y < r.y0 + .3 and t >= .4 and max(w, d) >= .3: x_, z_ = x - r.cx, z - r.cz; r.H.push(x_, 0, z_, yaw); r.H.boxnav(-w / 2, w / 2, -d / 2, d / 2, 0, max(t, .5), 4); r.H.pop(); t > .75 and w * d > .2 and r.H.cov(x_, 0, z_, .45, 1 if t > 1.2 else 0)
        r.sync()
    def wall(r, side, u, *names, y=0., reach=2.4, twist=0., gap=.03):
        a, dx, dz = BACK[side]; back = 0.
        for n in names:
            if n not in SIZES: LOST.append((r.name, n)); continue
            w, t, d = SIZES[n]; yaw = a + twist; hx, hz = turned(w, d, yaw); ok = False; big = r.hx if dz else r.hz; h = hx if dz else hz
            for k in range(int(reach / .1) * 2 + 1):
                v = u + (k + 1) // 2 * .1 * (1 if k % 2 else -1)
                if abs(v) > big - h - .04: continue
                for back in ((0, .08, .2, .34) if y < .3 else (0,)):     # what hangs, hangs on the wall
                    x, z = (r.cx + v, r.cz + dz * (r.hz - hz - gap - back)) if dz else (r.cx + dx * (r.hx - hx - gap - back), r.cz + v)
                    if r.free(x, r.y0 + y, z, hx, t, hz, .006) and (y > .3 or r.floor_ok(x, z, yaw, w, d, t)): ok = True; break
                if ok: break
            if ok: r.put(n, x, r.y0 + y, z, yaw); u = v + 2 * h + .08
            else: LOST.append((r.name, n))
        return r
    def near(r, n, x, z, yaw=0., reach=1.6, y=0.):
        if n not in SIZES: LOST.append((r.name, n)); return False
        w, t, d = SIZES[n]; hx, hz = turned(w, d, yaw)
        if n in LEANS and y == 0:                                                # what cannot stand by itself goes to the nearest wall
            for side in sorted('nswe', key=lambda q: (r.hz + z, r.hz - z, r.hx + x, r.hx - x)['nswe'.index(q)]):
                m = len(LOST); r.wall(side, x if side in 'ns' else z, n, reach=3.)
                if len(LOST) == m: return True
                del LOST[m:]
        for rad in np.arange(0, reach, .13):
            for k in range(1 if rad == 0 else 12):
                a = k / 12 * 2 * PI + rad; X_, Z_ = r.cx + x + math.cos(a) * rad, r.cz + z + math.sin(a) * rad
                if r.free(X_, r.y0 + y, Z_, hx, t, hz) and (y > .3 or r.floor_ok(X_, Z_, yaw, w, d, t)): r.put(n, X_, r.y0 + y, Z_, yaw); return True
        LOST.append((r.name, n)); return False
    def on(r, n, x, z, yaw=0., a=.55, b=1.15, reach=1.3):
        """on a table, a bench, a shelf: the highest flat thing between two heights"""
        if n not in SIZES: LOST.append((r.name, n)); return False
        w, t, d = SIZES[n]; hx, hz = turned(w, d, yaw); k = (r.hi[:, 1] > r.y0 + a) & (r.hi[:, 1] < r.y0 + b) & (r.hi[:, 0] - r.lo[:, 0] > .3) & (r.hi[:, 2] - r.lo[:, 2] > .3); L, U = r.lo[k], r.hi[k]
        if not len(L): LOST.append((r.name, n)); return False
        for rad in np.arange(0, reach, .08):
            for j in range(1 if rad == 0 else 14):
                q = j / 14 * 2 * PI + rad; X_, Z_ = r.cx + x + math.cos(q) * rad, r.cz + z + math.sin(q) * rad; m = (L[:, 0] < X_ - hx * .85) & (U[:, 0] > X_ + hx * .85) & (L[:, 2] < Z_ - hz * .85) & (U[:, 2] > Z_ + hz * .85)
                if not m.any(): continue
                top = float(U[m, 1].max())
                if r.free(X_, top + .001, Z_, hx, t, hz, .004): r.put(n, X_, top + .001, Z_, yaw); return True
        LOST.append((r.name, n)); return False
    # ---- built things: fn(H) writes round its own middle when there is room for w x d x h
    def make(r, x, z, w, d, h, yaw, fn, reach=.0, nav=True):
        hx, hz = turned(w, d, yaw)
        for rad in np.arange(0, reach + .01, .2):
            for k in range(1 if rad == 0 else 10):
                a = k / 10 * 2 * PI + rad; X_, Z_ = r.cx + x + math.cos(a) * rad, r.cz + z + math.sin(a) * rad
                if r.free(X_, r.y0, Z_, hx, h, hz) and (not nav or r.floor_ok(X_, Z_, yaw, w, d, h)): r.H.push(X_ - r.cx, 0, Z_ - r.cz, yaw); fn(r.H); r.H.pop(); r.sync(); return True
        LOST.append((r.name, 'made')); return False
    def spot(r, kind, x, z, yaw=0., y=0., reach=1.2):
        """a place for one of them (kinds of src/mind/life.cpp); standing places are moved to a free cell that belongs to the room"""
        X_, Z_ = r.cx + x, r.cz + z; yaw += PI                                    # written here as (sin, cos), the game looks along (-sin, -cos)
        if kind not in ('sit', 'sleep', 'eat'):
            from scipy.ndimage import label
            A, _ = label(r.can)
            if A.any():
                m = A == np.bincount(A[A > 0]).argmax(); D = np.where(m, np.hypot(r.GX - X_, r.GZ - Z_), 9e9); i = np.unravel_index(D.argmin(), D.shape)
                if D[i] > reach: return
                if D[i] > .36: X_, Z_ = float(r.GX[i]), float(r.GZ[i])
        COUNT['spots'] += 1; r.H.spot(f"hall.{kind}.{r.name[5:]}{COUNT['spots']}", kind, X_ - r.cx, y, Z_ - r.cz, yaw)
    def fx(r, kind, x, y, z, yaw=0.): yaw += PI; COUNT['spots'] += 1; r.H.spot(f"fx.{kind}.{r.name[5:]}{COUNT['spots']}", 'fx', x, y, z, yaw)
    def beds(r): return sorted({(round(b[0] + r.ox - r.cx, 2), round(b[1] + r.oz - r.cz, 2)) for b in r.H.nav if abs(b[3] - .5) < .01 and abs(b[4] - 1.) < .01 and b[6] - b[5] > 1.6 and abs(b[0] + r.ox - r.cx) < r.hx and abs(b[1] + r.oz - r.cz) < r.hz})
    def left(r, beds, names, often):
        """what people left on their beds, below and above: small things on the blanket, a towel over the rail at the foot"""
        H = r.H
        for k, (x, z) in enumerate(beds):
            foot = 1 if z < 0 else -1
            for lv, y in ((0, .565), (1, 1.445)):
                if h01(r.name, 'left', k, lv) < often:
                    n = names[int(h01(r.name, 'which', k, lv) * len(names))]
                    if n in SIZES and max(SIZES[n][0], SIZES[n][2]) < .75: H.prop(n, x + .16 * (h01(k, lv) - .5), y, z + foot * (.15 + .3 * h01(lv, k)), 6.3 * h01(k, lv, 2)); COUNT['props'] += 1
            if h01(r.name, 'towel', k) < .34: u = .22 * (h01(k, 'u') - .5); w = .34 + .1 * h01(k, 'w'); c = H.c(('#a9a48f', '#8fa0a6', '#b08d7c', '#d2cdbd')[k % 4], 'in', 'thing', 'fine', paint=.6, age=.4); H.add('sheet', 'cloth', c, (x + u, 1.24 - .20, z + foot * 1.012), (w, .46, .008), on=[]); H.add('box', 'cloth', c, (x + u, 1.275, z + foot * .985), (w * .97, .030, .075), on=[])
        r.sync()
    # ---- on the walls
    def at(r, side, u, y, off=.004):
        a, dx, dz = BACK[side]; return (dx * (r.hx - off) if dx else u, y, dz * (r.hz - off) if dz else u), {'s': 0., 'n': PI, 'e': PI / 2, 'w': -PI / 2}[side]
    def text(r, side, u, y, words, h=.2, colour='#c9c4b2', worn=.6, drip=False):
        """painted letters; u, y: middle of the line. Read from inside the room. Red ones were not painted by the house: a hand did them"""
        hand = colour == '#6d1f18' or colour == '#8c2f24' and ' ' in words and words != 'SICK ROOM'; (px, py, pz), yaw = r.at(side, u, y); r.letters(px, py, pz, yaw, words, h * (1.12 if hand else 1.), colour, worn, 'H' if hand else 'S')
    def letters(r, px, py, pz, yaw, words, h, colour, worn, font='B', glow=False):
        """the same anywhere: read by whoever looks along yaw (0 = south, PI / 2 = east). One part for a line (farm_soft.py say)"""
        H = r.H; w = soft.width(words, h, font); old = sum((3 if q not in 'MW' else 5) + 1 if q != ' ' else 2.4 for q in words) * h / 5; w = min(w, max(old * 1.08, h)); H.push(px, py, pz, yaw); H.add('plate', 'painted', H.look(colour, ['dry', 'foot', 'bed'] + ['lume'] * glow + [f'shape:say:{font}:{words}'], worn, .5), (0, 0, 0), (w, h, .003), turn(Z, .05 * (h01(words) - .5)) if font == 'H' else (0, 0, 0, 1), on=[]); H.pop()
    def enamel(r, w, t, back=False):
        """a sheet of dark enamel with a pale line round it, in the frame that is set"""
        H = r.H; H.add('panel', 'painted', H.look('#22382f', ['dry', 'foot', 'bed'], .25, .4), (0, 0, 0), (w, t, .014), on=[])
        for a in (0., PI)[:2 if back else 1]: H.add('plate', 'painted', H.look('#e6e0cc', ['dry', 'foot', 'bed', 'shape:rim'], .2, .4), (0, 0, 0), (w, t, .0165), turn(Y, a), on=[])
    def board(r, x, z, yaw, *lines, y=2.12, back=()):
        """an enamelled board on two rods under the ceiling, across a way: < left, > right, ^ straight on. back: what the other side says"""
        H = r.H; h = .105; n = max(len(lines), len(back)); wide = max(soft.width(l, h) for l in (*lines, *back)) + .16; t = n * .15 + .07; H.push(x, y, z, yaw); r.enamel(wide, t, bool(back)); [H.rod('pipe', 'steel', H.look('#59605f', ['dry', 'foot', 'bed', 'fine'], .3, .5), (u * wide * .4, t / 2, 0), (u * wide * .4, r.h - y, 0), .012, on=[]) for u in (-1, 1)]; H.pop()
        for L, a in ((lines, yaw), (back, yaw + PI)): [r.letters(x - math.sin(a) * .0085, y + (len(L) - 1) * .075 - .15 * k, z - math.cos(a) * .0085, a, l, h, '#e6e0cc', .2) for k, l in enumerate(L)]
    def plaque(r, side, u, y, words, h=.10):
        """the name of a door on dark enamel beside it"""
        (px, py, pz), yaw = r.at(side, u, y, .008); H = r.H; w = soft.width(words, h) + .13; H.push(px, py, pz, yaw); r.enamel(w, h + .11); [H.add('cylinder', 'steel', H.look('#a5a7a2', ['dry', 'foot', 'bed', 'fine'], .1, .4), (e * (w / 2 - .028), 0, -.008), (.012, .006, .012), turn(X, PI / 2), on=[]) for e in (-1, 1)]; H.pop(); dx, dz = BACK[side][1:]; r.letters(px - dx * .009, py, pz - dz * .009, yaw, words, h, '#e6e0cc', .2)
    def flag(r, side, u, words, y=2.17, h=.075):
        """the same standing out from the wall over the door's edge, read along the corridor from both ends"""
        (px, py, pz), yaw = r.at(side, u, y, 0.); dx, dz = BACK[side][1:]; H = r.H; w = soft.width(words, h) + .11; cx, cz = px - dx * (w / 2 + .05), pz - dz * (w / 2 + .05); a = yaw + PI / 2; H.push(cx, py, cz, a); r.enamel(w, .165, True); H.pop(); H.rod('pipe', 'steel', H.look('#59605f', ['dry', 'foot', 'bed', 'fine'], .3, .5), (px, py + .095, pz), (px - dx * (w + .05), py + .095, pz - dz * (w + .05)), .018, on=[])
        for b in (a, a + PI): r.letters(cx - math.sin(b) * .0085, py, cz - math.cos(b) * .0085, b, words, h, '#e6e0cc', .2)
    def warn(r, side, u, y=1.75, s=.34, colour='#d1a21c', mark='!'):
        """a yellow triangle with a black edge: !, a bolt, or waves (mark '~')"""
        (px, py, pz), yaw = r.at(side, u, y, .008); H = r.H; H.push(px, py, pz, yaw); T = ['dry', 'foot', 'bed']; k = H.look('#141516', T + ['shape:triangle:1.12'], .2, .4); H.add('plate', 'painted', k, (0, 0, 0), (s, s, .006), on=[]); H.add('plate', 'painted', H.look(colour, T + ['shape:triangle:.90'], .35, .5), (0, .0, -.0005), (s, s, .0065), on=[])
        L = lambda q: H.look('#141516', T + [f'shape:say:B:{q}'], .2, .3); q = {'!': '!', 'bolt': chr(1)}.get(mark)
        if q: h = s * .42; H.add('plate', 'painted', L(q), (0, -s * .045, -.001), (soft.width(q, h), h, .007), on=[])
        else: [H.add('plate', 'painted', L('-'), (0, -s * .16 + s * .11 * j, -.001), (s * (.46 - .13 * j), s * .42, .007), turn(Z, .18 * (-1) ** j), on=[]) for j in range(3)]
        H.pop()
    def stripe(r, side, u0, u1, y=1.35, h=.10, colour='#8c2f24'):
        (px, py, pz), yaw = r.at(side, (u0 + u1) / 2, y, .003); H = r.H; H.push(px, py, pz, yaw); H.add('plate', 'painted', H.look(colour, ['dry', 'foot', 'bed'], .5, .6), (0, 0, 0), (abs(u1 - u0), h, .003), on=[]); H.pop()
    def zebra(r, x0, x1, z, w=.24):
        """yellow and black bars painted on the floor"""
        n = max(2, int((x1 - x0) / .3)); H = r.H; [H.add('plate', 'painted', H.look('#c9a227' if k % 2 else '#1b1c1d', ['dry', 'foot', 'bed', 'fine'], .6, .7), (x0 + (k + .5) * (x1 - x0) / n, .003, z), ((x1 - x0) / n, .004, w), on=[]) for k in range(n)]
    def tally(r, side, u, y, days, h=.13, colour='#d8d2c0'):
        (px, py, pz), yaw = r.at(side, u, y); H = r.H; c = H.look(colour, ['dry', 'foot', 'bed', 'fine'], .5, .4); H.push(px, py, pz, yaw)
        for k in range(days):
            g, i, row = k // 5 % 9, k % 5, k // 45; X_ = -(g * .24 + (i if i < 4 else 1.5) * .04); H.add('plate', 'painted', c, (X_, -row * h * 1.5 + .008 * (h01(k, days) - .5), 0), (.010, h * (1 if i < 4 else 1.35), .002), turn(Z, .06 * (h01(k, 3) - .5) if i < 4 else 1.05), on=[])
        H.pop()
    def puddle(r, x, z, w=1.4, d=1.):
        """water has no outline of a plate: one shape with tongues (farm_soft.pool), a film a millimetre over the floor"""
        H = r.H; H.add('plate', 'glass', H.look('#1c2221', ['dry', 'foot', 'bed', 'fine', 'shape:pool'], 0, .05), (x, .0034, z), (w * 1.35, d * 1.35, .003), qm(turn(Y, 6.28 * h01(r.name, x, z)), turn(X, PI / 2)), on=[])
    def clothes(r, x, z, k=0, colour='#5a4a3a'):
        """something somebody dropped: a soft heap, a sleeve, an end that lies flat"""
        H = r.H; c = H.look(colour, ['in', 'dry', 'foot', 'fine'], .8, .5); a = 6 * h01(k, 2); s, q = math.sin(a), math.cos(a); H.add('bag', 'cloth', c, (x, .045, z), (.44 + .1 * h01(k), .11, .30), turn(Y, a), on=[]); H.add('bag', 'cloth', c, (x + .26 * q, .03, z - .26 * s), (.42, .07, .13), turn(Y, a + .7), on=[]); H.add('bag', 'cloth', c, (x - .20 * q + .1 * s, .022, z + .20 * s + .1 * q), (.36, .05, .26), turn(Y, a - .5), on=[])
    def papers(r, x, z, n=8, spread=1., y=0.): [r.H.add('plate', 'paper', r.H.look('#ddd8c8', ['in', 'dry', 'foot', 'fine'], .1, .4), (x + spread * (h01(r.name, k, x) - .5) * 2, y + .003 + .0012 * k, z + spread * (h01(r.name, k, z, 1) - .5) * 2), (.21, .0012, .297), turn(Y, 6 * h01(k, x)), on=[]) for k in range(n)]
    def wires(r, side, u, y1, n=4, y0=.1, colour='#101214'):
        """a bundle that comes down a wall and goes into the floor"""
        (px, _, pz), yaw = r.at(side, u, 0, .05); H = r.H; H.push(px, 0, pz, yaw); [H.rod('pipe', 'rubber', H.look(colour if k else '#7a2a20', ['in', 'dry', 'foot', 'fine'], .1, .3), (.045 * (k - n / 2), y0, 0), (.045 * (k - n / 2) + .03 * (h01(k, u) - .5), y1, 0), .034, on=[]) for k in range(n)]; [H.add('box', 'steel', H.look('#474d4f', ['in', 'dry', 'foot', 'fine'], .3, .5), (0, y, .0), (.05 * n + .06, .03, .07), on=[]) for y in np.arange(y0 + .3, y1, .8)]; H.pop()
# ================================================================ level 1: the shelter
def lock(d):
    r = Room(d, 'deep.lock'); r.text('n', -2.6, 2.35, 'STAND ON THE GRATE', .11); r.text('s', 2.3, 2.3, 'ONE DOOR AT A TIME', .11); r.text('e', -1.2, 1.35, 'WASH. WAIT. WALK.', .14, '#8c2f24'); r.warn('w', 1.9, 2.2)
    r.wall('n', 3.1, 'metal_trash_can__metal_trash_can_rust', reach=1.5); r.wall('e', 2.2, 'old_gas_mask', y=.02); r.wall('w', -2.2, 'old_gas_mask'); r.wall('s', -3.1, 'rubber_boots', 'rubber_boots'); r.wall('w', 2.6, 'metal_stool_01'); r.wall('s', 2.6, 'WetFloorSign_01'); r.wall('n', 2.2, 'korean_fire_extinguisher_01'); r.wall('e', .4, 'fire_alarm', y=1.55)
    r.zebra(-1.1, 1.1, -r.hz + .55); r.zebra(-1.1, 1.1, r.hz - .55); r.near('painted_wooden_bench', -2.7, -2.2, PI, .9); r.clothes(-2.4, .9, 1); r.clothes(-1.9, 1.3, 2, '#8a8f6a'); r.puddle(.4, -.9, 1.8, 1.2); r.puddle(-1.3, 1.5, .9, .7); r.fx('drip', .7, 2.9, -.6); r.fx('drip', -3.5, 2.4, .7); r.fx('steam', 3.4, 2.4, -1.9); r.wires('w', -3.0, 2.8); r.spot('guard', 1.6, 2.4, PI); r.spot('smoke', -2.9, 2.6, .6); r.done()
    r = Room(d, 'deep.pit'); r.text('n', 1.7, 1.9, 'LEVEL 1', .24); r.warn('n', -1.8); r.text('w', 0, 1.5, 'ONCE IN, STAY IN', .13, '#8c2f24'); r.near('hand_truck', -2.2, 1.5, .8); r.wall('e', 1.4, 'wooden_military_crate', 'wooden_crate_02'); r.near('wooden_military_crate', 2.1, -2.0, .3); r.near('trashbag', -2.3, -2.2, 1.); r.fx('dust', .6, 3.1, -.9); r.fx('drip', -1.4, 3.1, 1.2); r.puddle(-1.4, 1.2, .8, .7); r.wires('e', -2.4, 3.1, 5); r.spot('lean', -2.66, -.9, PI / 2); r.done()
    r = Room(d, 'deep.lockpass'); r.text('e', 0, 1.7, 'NO LIGHTS NO TALKING', .12); r.wall('w', -2.0, 'wooden_military_crate', reach=1.); r.wall('w', 1.4, 'vintage_suitcase', 'vintage_suitcase'); r.clothes(-.3, 1.9, 4, '#6a3a34'); r.done()
def dorms(d):
    # dorm1: nine live here, tidy, afraid: somebody counts
    r = Room(d, 'deep.dorm1'); r.text('w', 0, 2.45, 'DORMITORY 1', .2); r.text('n', 0, 2.55, 'QUIET. IT LISTENS TO BREATHING', .10, '#8c2f24', .3); r.tally('s', 3.2, 2.35, 41)
    for x in (-6.6, -3.2, .2, 3.6, 6.6): r.wall('n', x, 'painted_wooden_nightstand', reach=.8)
    for x, z, n in ((-4.9, .1, 'chess_set'), (-4.2, .1, 'pastic_torch_6v'), (-.3, 0, 'cassette_player'), (.5, .1, 'tea_set_01'), (4.3, .1, 'book_encyclopedia_set_01'), (5., -.1, 'vintage_oil_lamp')): r.on(n, x, z, .4 * x)
    r.near('rubber_boots', -5.8, -2.6, .3); r.near('rubber_boots', 2.4, 2.6, 2.9); r.wall('e', 2.8, 'vintage_grandfather_clock_01'); r.wall('w', 3.9, 'painted_wooden_cabinet'); r.wall('n', 1.9, 'hanging_picture_frame_01', y=1.7); r.wall('e', -3.6, 'wall_clock', y=2.1); r.wires('e', -4.6, 2.9)
    beds = r.beds(); [r.spot('sleep', x, z, 0. if z < 0 else PI, .58) for x, z in beds[1::5]]   # only where a bunk stands
    r.left(beds, ('book_encyclopedia_set_01__book_encyclopedia_set_01_book01', 'dirty_football', 'vintage_flashlight', 'alarm_clock_01', 'throw_pillows_01', 'office_notepads__office_notepads_yellow_pad'), .30); r.spot('sit', -5.1, -.8, 0., .46); r.spot('cards', 0, .1); r.spot('locker', -6.9, 1.7, -PI / 2); r.fx('dust', -1., 2.9, 2.2); r.done()
    # dorm2: left in one minute. suitcases half packed, chairs over, the water came in at one end
    r = Room(d, 'deep.dorm2'); r.text('w', -3.6, 2.45, 'DORMITORY 2', .2); r.text('e', 1.2, 1.75, 'THERE ARE TEN OF US NOW', .16, '#6d1f18', .3); r.tally('n', 1., 2.3, 117)
    for k, (x, z) in enumerate(((-5.8, -2.4), (-2.6, 2.6), (.4, -2.2), (2.4, 2.4), (5.4, -2.5), (6.2, 1.2))): (r.near('vintage_suitcase', x, z, k * 1.3) if k % 3 else r.near('cardboard_box_01', x, z, k)); r.clothes(x + .7, z + .3, k, ('#6a3a34', '#3a4a5a', '#8a8f6a', '#5a4a3a')[k % 4]); r.clothes(x - .5, z + .5, k + 20, ('#9a9284', '#4a3a4a')[k % 2])
    r.sync(); r.left(r.beds(), ('vintage_suitcase', 'binder_notebook', 'cassette_player', 'garden_gloves_01', 'book_encyclopedia_set_01__book_encyclopedia_set_01_book18', 'metal_jug', 'old_gas_mask'), .45); r.near('street_rat', 6.6, 3.2, 2.); r.near('trashbag', 7., -3.8, 0); r.near('old_bed_frame', 5.6, 4.6, PI / 2 + .2); r.near('vintage_crutches_01', -6.9, 0, .4); r.near('Lantern_01', 1.4, .9, 0); r.papers(-1, .5, 9, 1.6); r.wall('n', -4., 'mousetrap', reach=1.); r.wall('w', 2.6, 'painted_wooden_shelves'); r.on('alarm_clock_01', -4.6, 0); r.on('can_rusted', 0, .1); r.on('vintage_flashlight', 4.6, .1, .8)
    r.puddle(4.6, 2.2, 2.6, 1.8); r.puddle(6.4, .1, 1.4, 1.); r.fx('drip', 4.9, 2.95, 2.1); r.fx('drip', 5.6, 2.95, .4); r.fx('arc', -7.8, 2.7, -2.2, PI / 2); r.fx('dust', 2., 2.95, -2.); r.H.hide('dark', 6.8, 0, 4.9, .7, .8); r.wires('s', -7.2, 2.9); r.done()
def mess(d):
    # the canteen: trays of one meal, all put down at the same moment
    r = Room(d, 'deep.canteen'); H = r.H; r.text('n', -5.2, 2.55, '400 PERSONS', .26); r.text('n', 4.6, 2.5, 'ONE LADLE EACH', .16); r.text('e', 4.2, 1.9, 'IT EATS NOTHING. IT WATCHES.', .11, '#6d1f18', .3)
    tops = [(p[3] + r.ox - r.cx, p[4] + r.oy - r.y0 + p[7] / 2, p[5] + r.oz - r.cz, p[6], i) for i, p in enumerate(H.P) if p[0] == 'plate' and p[1] == 'plywood' and 3 < p[6] < 3.8 and abs(p[3] + r.ox - r.cx) < r.hx and abs(p[5] + r.oz - r.cz) < r.hz]
    for j, (x, y, z, w, top) in enumerate(tops):
        for k in range(8):
            u, s = x - 1.35 + .9 * (k % 4), 1 if k < 4 else -1
            if h01('tray', j, k) < .34: continue
            t = H.add('plate', 'plastic', H.look(('#8a6a4a', '#5a6f66', '#8a6a4a')[k % 3], ['in', 'thing', 'fine'], .2, .4), (u, y + .010, z + s * .24), (.40, .014, .28), turn(Y, .3 * (h01('tr', j, k) - .5)), on=[top], strong=60)
            q = h01('food', j, k); q < .7 and H.add('cylinder', 'painted', H.look('#e2dfd2', ['in', 'thing', 'fine'], .1, .3), (u + .05, y + .026, z + s * .24), (.19, .018, .19), on=[t], strong=30); q < .5 and H.add('sphere', 'soil', H.look('#5a4a30', ['in', 'thing', 'fine'], .2, .5), (u + .05, y + .038, z + s * .24), (.11, .03, .09), on=[t], strong=20); H.add('box', 'aluminium', H.look('#a9aba8', ['in', 'thing', 'fine'], .05, .2), (u - .13, y + .021, z + s * .24), (.018, .004, .17), turn(Y, .5 * (q - .5)), on=[t], strong=20)
    for x in (-5.4, -3.3, -1.2): H.add('box', 'steel', H.look('#59605f', ['dry', 'foot', 'bed', 'fine'], .3, .5), (x, .86, r.hz - .15), (.04, .22, .28), on=[])
    H.add('plate', 'steel', H.look('#8d938c', ['dry', 'foot', 'bed'], .15, .45), (-3.3, .985, r.hz - .2), (5., .03, .40), on=[]); H.boxnav(-5.8, -.8, r.hz - .4, r.hz, .8, 1., 4)
    for x, n in ((-5.3, 9), (-4.75, 5), (-1.3, 7)): [H.add('plate', 'plastic', H.look('#8a6a4a' if (k + n) % 4 else '#5a6f66', ['in', 'dry', 'foot', 'fine'], .2, .4), (x + .02 * h01(k, n), 1.008 + .017 * k, r.hz - .2), (.40, .014, .28), turn(Y, .12 * (h01(n, k) - .5)), on=[]) for k in range(n)]
    r.sync()
    for x, z, n in ((-5.6, -3.2, 'metal_jug'), (-.2, -3.4, 'russian_food_cans_01'), (4.6, -3.4, 'can_rusted'), (-4.4, .2, 'plastic_thermos'), (4.8, 3.1, 'metal_jug')): r.on(n, x, z, x)
    r.on('vintage_microwave', 5.6, 7., PI, .8, 1.1); r.on('cassette_player', -2.2, 7.2, PI, .8, 1.1); r.wall('w', 5.6, 'industrial_storage_cart', reach=3.); r.wall('w', -5.6, 'metal_trash_can', reach=3.); r.wall('e', -5.4, 'painted_wooden_bench', reach=3.); r.wall('e', -6.4, 'korean_public_payphone_01', y=1.05, reach=1.); r.wall('e', 1.0, 'dartboard', y=1.6); r.wall('n', -1.2, 'wall_clock', y=2.2); r.near('television_02', 7.2, 6.6, PI + .5) or r.near('Television_01', 7.2, 6.6, PI + .5); r.near('dining_chair_02', 2.4, 5.4, 1.1); r.near('potted_plant_04', -7.6, 6.9)
    for x, z, yaw in ((-6.1, -3.55, 0.), (-4., -3.55, 0.), (5.8, .05, 0.), (.6, 3.65, 0.)): r.spot('eat', x, z, PI + yaw, .46)
    r.spot('cards', 5., 5.7); r.spot('coffee', -3.2, 6.3, 0.); r.spot('lean', 7.7, 2.6, -PI / 2); r.fx('flies', -5., 1.0, -4.2); r.fx('drip', 2.6, 3.1, 1.6); r.H.hide('under', 0, 0, 3., .8, .8); r.H.hide('under', -5, 0, -4.4, .8, .8); r.wires('w', 6.9, 3.1); r.done()
    r = Room(d, 'deep.kitchen'); r.text('n', 5.0, 2.6, 'WASTE NOTHING', .15); r.warn('w', -2.6, mark='~'); r.wall('n', 6.0, 'electric_stove', 'electric_stove', reach=3.); r.wall('n', 1.1, 'basin_01', y=.62, reach=.8); r.wall('w', 1.8, 'worn_metal_rack', 'metal_trash_can__metal_trash_can_handle_left', reach=2.5); r.wall('e', -1.8, 'steel_frame_shelves_02', 'plastic_crate_03', reach=2.5)
    for n, x, z in (('pot_enamel_01', -3.4, -.4), ('russian_food_cans_01', -.4, -.3), ('brass_pan_01', 3.6, -.4), ('vintage_electric_kettle', 4.0, -.6)): r.on(n, x, z, x, .7, 1.2)
    r.near('street_rat', 6.6, 2.4, 1.); r.near('compost_bag_02', -6.8, 1.6, .5); r.near('compost_bag_02', -6.4, 2.2, 1.5); r.papers(1.2, 1.4, 4, .6); r.puddle(1.1, -3.2, 1.3, .9); r.fx('drip', 1.1, 1.2, -3.9); r.fx('steam', 3.4, 1.35, -.4); r.fx('flies', 6.4, .8, 2.); r.spot('fix', 3.2, .8, PI); r.spot('coffee', 0, .8, PI); r.done()
def command(d):
    # the map room: the county under glass, a chalkboard with a sum that does not end, a film still in the projector
    r = Room(d, 'deep.maproom'); r.text('n', 0, 2.95, 'KNOW WHERE THEY SLEEP', .18, '#d8d2c0'); r.near('standing_chalkboard_01', 3.9, 4.2, PI - .5); r.near('filmstrip_projector_8mm', 0, 0, y=.88) or r.on('filmstrip_projector_8mm', .9, .5, .4, .8, .95); r.wall('s', -2.6, 'projector_screen', reach=3.); r.on('Megaphone_01', -1.2, .6, .4, .8, .95); r.on('binoculars', 1.5, -.7, 1., .8, .95); r.on('desk_lamp_arm_01', -1.9, -.8, .3, .8, .95); r.on('stationery_supplies', .2, .8, 0, .8, .95)
    r.wall('e', 1.6, 'drawer_cabinet', reach=3.); r.wall('s', 5.4, 'painted_wooden_cabinet_02', reach=2.); r.wall('w', 0, 'binder_notebook', y=.76, reach=3.); r.wall('n', -6.2, 'vintage_grandfather_clock_01', reach=1.); r.near('potted_plant_04', 6.4, -5.4); r.papers(1.8, 2.4, 14, 1.4); r.papers(0, 0, 6, .9, .865)
    H = r.H; T = [(-1.6, -.7), (-.8, .5), (.1, -.4), (.9, .6), (1.5, -.2), (.4, .1)]                    # red thread from pin to pin over the table, one end runs over the edge and down to the floor
    for a, b in zip(T, T[1:]): H.rod('pipe', 'cloth', H.look('#a01f18', ['in', 'dry', 'foot', 'fine'], .1, .2), (a[0], .905, a[1]), (b[0], .905, b[1]), .006, on=[])
    H.rod('pipe', 'cloth', H.look('#a01f18', ['in', 'dry', 'foot', 'fine'], .1, .2), (.4, .905, .1), (.6, .88, 1.21), .006, on=[]); H.rod('pipe', 'cloth', H.look('#a01f18', ['in', 'dry', 'foot', 'fine'], .1, .2), (.6, .88, 1.21), (.75, .01, 1.5), .006, on=[])
    [(H.chair(-4.1 + .86 * i + .08 * h01('film', i, j), 3.2 - 1.05 * j, PI + .3 * (h01('film', j, i) - .5), colour='#4a3a2e') if (i, j) != (2, 1) else None) for i in range(4) for j in range(2) if r.free(r.cx - 4.1 + .86 * i, r.y0, r.cz + 3.2 - 1.05 * j, .32, 1., .32)]; r.sync()
    r.near('drawer_cabinet', 6.3, -2.4, -PI / 2, .5); r.near('painted_wooden_shelves', 6.4, 4.0, -PI / 2, .7); r.stripe('n', -r.hx, r.hx, 1.72, .05, '#c9a227')
    r.spot('view', 0, 1.9, PI); r.spot('phone', -5.2, -2.4, -PI / 2); r.spot('sit', -5.6, 1.2, -PI / 2, .46); r.spot('guard', 4.8, -4.6, .4); r.fx('dust', 2, 3.3, -2); r.fx('arc', 6.85, 2.6, -3.2, -PI / 2); r.H.hide('under', 0, 0, 0, .9, .85); r.wires('e', -4.2, 3.3, 7); r.done()
    # the archive: a life in every box, shelves gone through by something that does not need light
    r = Room(d, 'deep.archive'); r.text('n', -3., 2.55, 'BIRTHS A-K', .15); r.text('n', 2.4, 2.55, 'DEATHS A-K', .15); r.text('s', 0, 2.5, 'L-Z: SEE BELOW', .15); r.near('ladder_sectioned_01', -2.93, .6, PI / 2, .4); r.near('cardboard_box_01', -1.2, 1.7, .4); r.near('cardboard_box_01', 1.2, -1.2, 1.4); r.near('cardboard_box_01', 3.8, 2.0, .9); r.wall('w', 4.2, 'drawer_cabinet', reach=2.); r.wall('s', 5.2, 'SchoolDesk_01', reach=2.); r.near('SchoolChair_01', 5.2, 4.2, .4); r.on('desk_lamp_arm_01', 5.2, 5.2, PI); r.on('vintage_video_camera', 5.0, 5.2, 1.)
    r.papers(-3.7, -1.2, 12, 1.2); r.papers(1.3, .9, 16, 1.5); r.papers(3.8, -.6, 10, 1.); r.near('street_rat', -6.3, 5.1, 1.); r.fx('dust', -1, 2.95, -1); r.fx('dust', 3.6, 2.95, 2.4); r.H.hide('racks', -3.7, 0, 3.3, .7, .85); r.H.hide('racks', 3.8, 0, -2.6, .7, .85); r.spot('pile', 1.2, 2.2); r.wires('e', 4.8, 2.9); r.done()
def power(d):
    r = Room(d, 'deep.generator'); r.text('w', -4.5, 3.4, 'DIESEL 1', .3); r.text('e', -4.5, 3.4, 'DIESEL 2', .3); r.text('n', 5.4, 2.6, 'EARS', .3, '#c9a227'); r.warn('s', -5.4, 2.5, mark='bolt'); r.warn('w', 3.2, mark='bolt'); r.zebra(-1.4, .4, -3.6); r.zebra(-1.4, .4, 3.8)
    r.wall('w', -6.2, 'metal_tool_chest', 'tool_cart', reach=3.); r.wall('e', 0., 'steel_frame_shelves_02', 'steel_frame_shelves_02', reach=3.); r.wall('n', -7.2, 'old_military_compressor', reach=2.); r.wall('e', 4.4, 'Barrel_02', 'Barrel_02', 'small_lpg_tank', reach=3.); r.wall('w', 6.0, 'utility_box_01', 'utility_box_01', reach=2.); r.wall('e', -7.4, 'modular_industrial_pipes_01', reach=2.); r.wall('n', 3.4, 'power_box_01', y=1.3)
    r.near('metal_toolbox', -1.3, -2.2, .7); r.near('oil_tin', -5.4, -1.8, .4); r.near('oil_tin', 4.6, 1.8, .4); r.near('metal_jerrycan', 4.8, -2.4, .4); r.near('pipe_wrench', -1.5, -1.4, 1.); r.near('metal_stool_02', -.4, -5.6, 1.); r.wall('s', 2.6, 'ladder_sectioned_01', reach=3.); r.clothes(-5.4, 1.6, 9, '#3a3c40'); r.puddle(-3.6, 4.4, 1.8, 1.1); r.puddle(2.8, -5., 1.2, .8)
    H = r.H; [flanges(H, (x, 3.8, -8.6), (x, 3.8, 8.6), rr, c, 2.6) for x, rr, c in ((-7.9, .28, '#8a4a32'), (-7.3, .18, '#c9a227'), (7.9, .22, '#59666b'))]
    r.fx('leak', -7.3, 3.6, 1.2, PI / 2); r.fx('steam', 2.6, 4.4, -2.6); r.fx('drip', -3.6, 4.3, 4.4); r.fx('arc', 8.4, 1.8, 6.4, -PI / 2); r.spot('fix', -.6, -.8, PI / 2); r.spot('lean', 7.9, 1.8, -PI / 2); r.spot('smoke', -.6, 6.4, PI); r.spot('pile', 5.6, 6.4); r.H.hide('dark', 6.6, 0, -8.2, .7, .8); r.wires('n', 6.6, 4.4, 8); r.wires('s', 1.2, 4.4, 6); r.done()
def care(d):
    # the sick room: a wheelchair that faces the wall, straps on the last bed
    r = Room(d, 'deep.sickbay'); r.text('n', 0, 2.6, 'SICK ROOM', .2, '#8c2f24'); H = r.H; [H.add('plate', 'painted', H.look('#a03028', ['dry', 'foot', 'bed', 'fine'], .4, .5), (4.6, 2.4, r.hz - .003), s, on=[]) for s in ((.5, .15, .004), (.15, .5, .005))]; r.text('w', -2.4, 1.6, 'IT KNOWS MY NAME', .12, '#6d1f18', .3)
    r.near('wheelchair_01', 4.9, 2.2, PI / 2 + .1); r.wall('s', 0., 'painted_wooden_cabinet', 'medical_box', reach=2.5); H.table(-5.32, 1.3, PI / 2, 2., .7, .8, 'steel'); r.sync(); r.on('chemistry_set', -5.32, 1.7, PI / 2, .75, .85); r.on('industrial_microscope', -5.3, .6, PI / 2, .75, .85); r.wall('e', -.6, 'pedestal_sink_02', reach=2.5); r.wall('s', -1.8, 'vintage_crutches_01', reach=1.5); r.near('metal_stool_01', -4.6, 1.1); r.near('metal_stool_01', 1.2, .9); r.near('medical_box', 3.4, .4, .5); r.near('medical_tape', 2.8, .1, .5); r.wall('n', 5.2, 'small_lpg_tank', reach=1.)
    for k, x in enumerate((-4.4, 4.4)): [H.add('cloth', 'canvas', H.look('#6b4a2c', ['in', 'dry', 'foot', 'fine'], .5, .5), (x, .668, -r.hz + 1.12 + v), (.99, .010, .055), on=[]) for v in (-.05, .3, .7)]
    r.papers(-3.6, -.2, 6, .7); r.clothes(2.1, 1.6, 31, '#c7ccc6'); r.spot('sleep', -2.2, -3.15, 0., .66); r.spot('fix', 2.2, .2, PI); r.fx('drip', -2.8, 2.95, 2.); r.fx('drip', 5.3, 1.2, -.6); r.fx('dust', 1., 2.95, -1.); r.wires('e', 3.4, 2.9); r.done()
    # the wash room: every mirror taken off but one, one shower running since nobody knows when
    r = Room(d, 'deep.washroom'); r.text('n', 3.9, 2.4, '2 MINUTES', .16); r.wall('w', .3, 'toilet_01', reach=1.); r.wall('w', 1.16, 'toilet_02', reach=.4); r.wall('w', 2.02, 'toilet_02', reach=.4); r.wall('e', 1.4, 'pedestal_sink_03', 'pedestal_sink_02', reach=2.5)
    for x in (-4.4, -2.3, -.1): r.wall('n', x, 'shower_01', y=.55, reach=.5)
    wc = sorted(z for n, x, y, z, a in r.H.props if n[:7] == 'toilet_' and n != 'toilet_roll' and abs(x + r.ox - r.X0) < 1.2 and r.Z0 < z + r.oz < r.Z1); H = r.H
    for z in {round(q + r.oz - r.cz + e * .43, 2) for q in wc for e in (-1, 1)}: H.add('panel', 'painted', H.c('#6f8a84', 'in', 'thing', paint=.35, age=.6), (-r.hx + .62, 1.05, z), (1.2, 1.7, .03)); H.add('pipe', 'steel', H.c('#59605f', 'in', 'thing', 'fine'), (-r.hx + 1.2, 1.0, z), (.034, 2.0, .034))
    r.sync(); r.wall('e', -2.6, 'painted_wooden_bench', reach=2.); r.near('plastic_broom', 4.9, 3.6, .2); r.near('multi_cleaner_5_litre', 4.6, 3.8, .4); r.near('multi_cleaner_5_litre', 4.2, 3.9, .4); r.near('wooden_bucket_01', 2.4, -1.2); r.near('WetFloorSign_01', 1.6, .8, .5); r.near('toilet_roll', -4.9, 1.7, .5); r.clothes(3.8, -2.2, 41, '#d5d3c6'); r.clothes(-2.2, -1.4, 42, '#7f9a94')
    r.puddle(-2.4, -2.9, 2.2, 1.6); r.puddle(-.2, -1.5, 1.4, .8); r.puddle(.6, 2.6, .9, .7); r.fx('drip', -2.3, 2.15, -3.9); r.fx('steam', -2.3, 1.7, -3.7); r.fx('drip', -.1, 2.15, -3.9); r.fx('drip', 2.4, 2.95, 1.8); r.H.hide('dark', -4.8, 0, -3.4, .7, .8); r.spot('pee', -4.0, 2.02, -PI / 2); r.text('e', 3.4, 1.7, 'DO NOT LOOK FOR IT IN HERE', .09, '#6d1f18', .3); r.done()
    # the radio room: every receiver tuned to the same number station: itself
    r = Room(d, 'deep.radio'); r.text('n', 0, 2.65, 'LISTEN. DO NOT ANSWER.', .15, '#d8d2c0'); r.wall('w', .6, 'vintage_telephone_wall_clock', y=1.35, reach=1.5); r.wall('w', 2.4, 'wooden_bookshelf_worn', reach=2.); r.wall('e', -1.8, 'metal_office_desk', reach=2.); r.on('vintage_radio_transceiver', 4.6, -1.8, -PI / 2); r.on('cassette_player', 4.5, -.9, -PI / 2); r.on('vintage_spacecraft_instrument', 1.8, -3.7, 0); r.on('cassette_player', -2.6, -3.8, .3); r.on('modified_thermos', 3.0, -3.7); r.on('binder_notebook', -3.2, -3.6)
    H = r.H
    for x in (-1.0, 1.0): H.table(x, .55, 0, 1.96, 1.0, .76, 'steel'); H.chair(x + .15, 1.45, 0., colour='#23282a')
    r.sync(); [r.on(n, x, z, a, .7, .85, .6) for n, x, z, a in (('vintage_radio_transceiver', -1.4, .5, 0.), ('vintage_radio_transceiver', -.5, .5, .1), ('vintage_radio_transceiver', .8, .5, -.1), ('desk_lamp_arm_01', 1.7, .5, PI))]; r.spot('sit', 1.15, 1.45, PI, .46)
    r.near('GreenChair_01', 3.6, .6, 2.4) or r.near('sofa_03', 1., 1.3, PI); r.wall('e', 2.4, 'retro_multimeter', y=.0); r.near('Megaphone_01', -4.2, -.6, 1.); r.papers(-.2, -1.0, 11, 1.3); H = r.H; [H.cable([(-3.6 + 2.4 * k, .78, -3.95), (-3.4 + 2.4 * k, 1.8, -4.18), (-3.0 + 2.1 * k, 2.9, -4.2)], .02) for k in range(4)]; r.sync()
    for x in (-3.6, 3.6): r.spot('sit', x, -3.0, PI, .46)
    r.spot('phone', -4.4, .6, -PI / 2); r.fx('arc', 2.75, 1.7, 3.2, PI); r.H.hide('racks', 4.7, 0, 3.6, .6, .8); r.wires('s', .4, 2.9, 7); r.done()
    # the office: somebody meant to stay: a real armchair, a carpet, brandy for two
    r = Room(d, 'deep.office'); r.text('n', 0, 2.5, 'DIRECTOR', .14, '#c9a227'); r.wall('w', 3.7, 'modern_arm_chair_01', reach=2., twist=-.3); r.wall('e', 2.6, 'sofa_02', reach=1.6); r.wall('s', 0, 'wooden_bookshelf_worn', reach=2.4); r.near('round_wooden_table_01', .2, 1.8) or r.near('painted_wooden_stool', .2, 1.6); r.on('jug_01', .2, 1.8, 0, .4, 1.1); r.on('desk_lamp_arm_01', .8, -1.8, 2.6); r.on('book_encyclopedia_set_01', -.8, -1.3, .2); r.on('vintage_stapler', .2, -1.3, .6); r.wall('e', -2.2, 'hanging_picture_frame_01', y=1.5); r.wall('w', -1.4, 'bull_head', y=1.7); r.wall('w', -3.2, 'potted_plant_04'); r.wall('n', 2.4, 'wall_clock', y=2.); r.papers(1.4, -2.9, 5, .5); r.spot('sit', 0, -2.5, 0., .46); r.spot('smoke', -1.8, .4, 0); r.fx('dust', 1., 2.95, 1.); r.wires('e', 3.9, 2.9, 3); r.done()
    # the cistern: planks over the wet floor, a boat somebody never finished
    r = Room(d, 'deep.cistern'); r.text('n', -2., 2.4, 'DRINKING WATER', .22); r.text('n', -2., 2.05, 'NOT ANY MORE', .13, '#6d1f18', .3); [r.puddle(-7 + 3.4 * k, 2.4 * (h01('cp', k) - .5) + (2 if k % 2 else -2), 1.7 + .7 * h01(k), 1.3) for k in range(5)]
    r.wall('w', 0, 'modular_industrial_pipes_01', reach=3.); r.wall('e', 1.6, 'life_jacket', 'lifebuoy', reach=2.); r.near('wooden_bucket_02', 1.0, 2.8); r.near('plastic_container', -1.4, -3.2, .4); r.near('plastic_jerrycan', 1.8, -3.2, 1.); r.near('plastic_jerrycan', 2.3, -3.3, .3); r.near('street_rat', -8., 3.5, 1.); r.wall('s', -4.6, 'ladder_sectioned_01', reach=3.)
    H = r.H; pl = H.look('#7a6a50', ['dry', 'foot', 'bed'], .3, .7); [H.add('plank', 'wood', pl, (-1.2 + 1.9 * k, .035, 3.35 + .05 * h01(k)), (1.86, .05, .3), turn(Y, .05 * (h01(k, 1) - .5)), on=[]) for k in range(4)]; [flanges(H, (-8.6, y, -4.1), (8.6, y, -4.1), .2, c, 2.6) for y, c in ((2.75, '#59666b'), (.35, '#7a4a2c'))]
    [r.fx('drip', x, 3.3, z) for x, z in ((-6.4, 2.), (-1., -1.8), (2.2, 2.6), (6.8, 1.))]; r.fx('leak', 3.4, 2.6, -3.9, 0); r.H.hide('dark', 8.2, 0, -3.7, .7, .9); r.done()
def signs(d):
    """the way is written wherever two ways meet: down is the lift (west) and the stairs (east), up is the lock, the cold house, the cellar"""
    r = Room(d, 'deep.ringwest'); z = lambda w: w - r.cz
    r.board(0, z(367.4), 0., '^ LIFT', '< CANTEEN  MAPS', back=('^ WAY UP',)); r.board(0, z(397.4), 0., '> LIFT DOWN', '^ DIESEL', back=('^ LOCK  WAY UP',)); r.board(0, z(404.6), PI, '< LIFT DOWN', '^ LOCK  WAY UP', back=('^ WATER  CELLAR',))
    r.text('e', z(378.), 1.55, '< LOCK   LIFT >', .17, '#c9a227'); r.text('w', z(391.7), 1.55, '< LIFT   LOCK >', .17, '#c9a227'); r.text('w', z(364.5), 1.5, '< LIFT   LOCK >', .13, '#c9a227'); r.done()
    r = Room(d, 'deep.ringeast'); z = lambda w: w - r.cz
    r.board(0, z(379.), 0., '< STAIRS DOWN', '^ CELLAR', back=('^ LOCK  WAY UP',)); r.board(0, z(383.6), PI, '> STAIRS DOWN', '^ LOCK  WAY UP', back=('^ CELLAR',)); r.text('e', z(364.6), 1.5, 'STAIRS >', .15, '#c9a227'); r.text('e', z(391.7), 1.55, '< STAIRS   CELLAR >', .16, '#c9a227'); r.done()
    r = Room(d, 'deep.ringsouth'); r.board(r.hx - 1.5, 0, -PI / 2, '^ LIFT DOWN', '> STAIRS DOWN', back=('^ CELLAR  WAY UP',)); r.board(-r.hx + 1.2, 0, PI / 2, '^ CELLAR  WAY UP', back=('> LIFT DOWN',)); r.done()
    r = Room(d, 'deep.ringnorth'); r.board(3.2, 0, PI / 2, '^ STAIRS DOWN', back=('^ LOCK  WAY UP',)); r.done()
    r = Room(d, 'deep.lobby1'); r.text('n', .4, 1.9, 'LIFT', .3, '#c9a227'); r.done()
    # level 2: one long corridor between the lift (west) and the stairs (east)
    r = Room(d, 'deep.lowwest'); z = lambda w: w - r.cz; r.board(0, z(394.2), 0., '> LIFT', '^ GALLERY', back=('> PUMPS  STAIRS', '^ COLD PLANT')); r.board(0, z(388.8), 0., '< PUMPS  STAIRS', '^ LIFT', back=('^ OLD TUNNEL',)); r.done()
    r = Room(d, 'deep.lowspine'); r.board(-18., 0, PI / 2, '< COLD PLANT', '> NURSERY', back=('^ LIFT',)); r.board(6., 0, PI / 2, '< ASSEMBLY', '> PUMPS', back=('^ LIFT  NURSERY',)); r.board(22.4, 0, PI / 2, '^ STAIRS UP', back=('^ LIFT  PUMPS',)); r.done()
    r = Room(d, 'deep.loweast'); z = lambda w: w - r.cz; r.board(0, z(389.2), PI, '> STAIRS UP', back=('> LIFT', '^ GALLERY')); r.done()
    r = Room(d, 'deep.lobby2'); r.text('n', .4, 1.9, 'LIFT', .3, '#c9a227'); r.done()
# ================================================================ level 2: the works
def works(d):
    r = Room(d, 'deep.coldplant'); r.text('n', -5., 3.6, 'COLD COMES FIRST', .28); r.text('w', -4., 2.5, '-31', .5, '#c9d8dc'); r.warn('e', 5.4, 2.1, .4, mark='~'); r.warn('s', -6.4, 2.1, .4); r.zebra(-9., 9., -.7)
    r.wall('n', 0, 'modular_industrial_pipes_01', 'utility_box_02', reach=4.); r.wall('n', 7.6, 'modular_industrial_pipes_01', reach=2.); r.wall('w', 5.6, 'metal_tool_chest', 'small_lpg_tank', 'small_lpg_tank', reach=3.); r.wall('e', -6.4, 'exterior_aircon_unit', 'exterior_aircon_unit', reach=4.); r.wall('s', 7.4, 'power_box_01', y=1.3); r.wall('s', 4.6, 'industrial_storage_cart', reach=3.); r.near('portable_welding_cart', 3.2, .7, 1.2); r.near('hand_truck', -3.0, .6, 2.); r.near('oil_tin', 1.2, -7.6); r.near('adjustable_wrench', 3., 1.6, 1.); r.near('tool_cart', -8.8, .6, PI / 2)
    H = r.H
    for x, z, k in ((-3.3, -4.6, 1), (2.9, 4.2, 2), (8.4, -4.2, 3), (-8.8, 5.9, 4)):    # meltwater that froze again round the feet of the tanks: a sheet and what broke off it
        for j in range(7): q = 6.28 * h01('ice', k, j); f = 0 if not j else .32 + .5 * h01('if', k, j); w = .8 if not j else .14 + .26 * h01('iw', k, j); H.add('rock', 'ice', H.look(0, ['in', 'dry', 'foot', 'fine'], 0, .3), (x + f * math.cos(q), .015, z + f * math.sin(q)), (w, .07 + .10 * h01('ih', k, j) * (j > 0), w * .8), turn(Y, q), on=[])
    [H.add('cone', 'ice', H.look(0, ['in', 'dry', 'foot', 'fine'], 0, .2), (-9. + 1.13 * k, 3.86 - .1 * h01('ici', k), -9.5 + (.6 if k % 2 else 0)), (.06, .2 + .35 * h01('ici', k), .06), turn(Z, PI), on=[]) for k in range(17)]
    for k in range(4): x = -7.5 + 5 * k; H.prop('modular_airduct_rectangular_01__modular_airduct_rectangular_01_tripple_01', x, 4.1, 8.9, PI / 2) if 'modular_airduct_rectangular_01__modular_airduct_rectangular_01_tripple_01' in SIZES else None
    [r.fx('steam', x, .4, z) for x, z in ((-6.7, -3.0), (5.7, 5.6), (-.5, 5.6))]; r.fx('leak', -6.2, 3.9, -8.9, 0.); r.fx('drip', 4., 4.6, -.4); r.fx('dust', -2, 4.7, 1.); r.spot('fix', 3.4, .2, 0.); r.spot('guard', -8., -.2, PI / 2); r.spot('view', 7.6, .2, PI); r.spot('pile', 5.4, 7.6); r.H.hide('dark', 0, 0, -9., .7, .8); r.H.hide('dark', 9., 0, 8.8, .7, .8); r.wires('w', 8.4, 4.6, 8); r.done()
    # where hands make hands: a line of benches that does not wait for people any more
    r = Room(d, 'deep.assembly'); r.text('n', -8., 3.7, 'LINE 1', .34); r.text('n', 0, 3.7, 'LINE 2', .34); r.text('n', 8., 3.7, 'LINE 3', .34); r.text('e', 2., 3.2, '0 DAYS WITHOUT A BIRTH', .22, '#c9a227'); r.warn('w', 5., 2.1, .4); r.warn('s', 6., 2.1, .4, mark='bolt'); r.zebra(-13, 13, -2.8, .2); r.zebra(-13, 13, 2.75, .2); H = r.H
    r.wall('n', -11., 'steel_frame_shelves_03', 'steel_frame_shelves_03', reach=3.); r.wall('n', -2., 'steel_frame_shelves_03', 'old_drill_press', reach=3.); r.wall('n', 5.8, 'worn_metal_rack', 'worn_metal_rack', 'steel_frame_shelves_02', reach=3.); r.wall('n', 12., 'utility_box_02', reach=2.); r.wall('e', -6., 'industrial_storage_cart', 'plastic_container', reach=4.); r.wall('w', -7., 'portable_welding_cart', 'metal_tool_chest', reach=3.); r.wall('s', -11.6, 'wooden_military_crate', 'wooden_military_crate', 'wooden_military_crate', reach=3.); r.wall('s', 9., 'plastic_container', 'plastic_container', 'industrial_pastic_container', reach=4.); r.wall('w', 7.8, 'Barrel_02', 'Barrel_02', reach=2.)
    for x, z, n in ((-8.8, -5.5, 'bench_vice_01'), (-4., -5.6, 'retro_multimeter'), (-2.6, -5.5, 'circuit_board'), (2.6, -5.6, 'drill_press_01'), (4., -5.4, 'screwdrivers_02'), (9., -5.5, 'Drill_01'), (-9.9, 0, 'pliers'), (-3., 0, 'circuit_board'), (3.6, .1, 'vintage_hand_drill'), (9.4, 0, 'desk_lamp_arm_01'), (-9.2, 5.6, 'metal_toolbox'), (-4.3, 5.4, 'bench_vice_01'), (3.4, 5.6, 'retro_multimeter'), (9.8, 5.5, 'bench_vice_01')): r.on(n, x, z, x * .7, .8, 1.0)
    for k, x in enumerate((-6.4, 0., 6.4)): r.near('metal_stool_02', x, -4.2, k)
    # the ones that failed: a heap in the corner with the light turned away
    for k in range(7):
        x, z = 11.9 + 1.2 * (h01('heap', k) - .5), -8.2 + 1.6 * (h01('heap', k, 2) - .5); H.rod('pipe', 'aluminium', H.look('#8d9290', ['in', 'dry', 'foot', 'fine'], .1, .4), (x, .06 + .08 * k, z), (x + .6 * math.cos(k * 2.1), .10 + .1 * k, z + .6 * math.sin(k * 2.1)), .075, on=[]); H.add('box', 'steel', H.look('#3a3f42', ['in', 'dry', 'foot', 'fine'], .1, .4), (x + .2, .10 + .08 * k, z - .1), (.12, .05, .16), turn(Y, k * 1.9), on=[])
    r.fx('grind', -8.8, 1.05, -5.4, .6); r.fx('grind', 3.6, 1.1, .2, 2.4); r.fx('arc', 13.6, 2.4, 5., -PI / 2); r.fx('arc', -3., 1.05, .1, 1.); r.fx('steam', 9., .2, 8.6); r.fx('dust', 0, 4.7, 3.); r.spot('fix', -9.4, -4.4, PI); r.spot('fix', 3.2, 6.8, PI); r.spot('guard', -12.6, 2.8, PI / 2); r.spot('lean', 13.2, -1., -PI / 2); r.spot('pile', 9.6, 8.); r.spot('drop', -11., 7.6); r.H.hide('racks', -12.8, 0, -8.8, .7, .8); r.H.hide('crates', 12.6, 0, 8.8, .7, .8); r.wires('s', 0, 4.6, 9); r.wires('w', 2., 4.6, 6); r.done()
    # the nursery: a child's room built from the wrong instructions
    r = Room(d, 'deep.nursery'); r.text('n', 0, 3.9, 'HANDS', .5, '#d8d2c0'); r.text('s', 0, 3.6, 'HUSH. THEY ARE ONLY WAITING.', .22, '#d8d2c0'); r.text('w', -3., 2.5, 'FOUR AT A TIME', .2, '#8c2f24'); r.warn('e', 3., 2.2, .4); H = r.H; r.zebra(-2.4, 2.4, -7.6); r.zebra(-2.4, 2.4, 7.4)
    for k, (n, x, z) in enumerate((('painted_wooden_stool', -1.4, -.6), ('SchoolChair_01', 1.6, .5), ('garden_gnome', 10.6, 7.9), ('dirty_football', 3.2, .3), ('SchoolDesk_01', 10.2, -7.6), ('dirty_football', -6.8, .2))): r.near(n, x, z, k * 1.1)
    for k in range(10): x, z = -10.4 + 2.3 * k, .1 * (h01(k) - .5); H.add('box', 'electronics', H.look('#ffb13d' if k % 4 else '#ff4a3d', ['in', 'dry', 'foot', 'led', 'fine'], 0, .05), (x, .03, -.86), (.10, .012, .02), on=[]); H.add('box', 'electronics', H.look('#ffb13d', ['in', 'dry', 'foot', 'led', 'fine'], 0, .05), (x, .03, .86), (.10, .012, .02), on=[])
    for k in range(26):                                                   # somebody had them press their hands on the wall when they were done, low, as with children
        side, u = ('n', -9.6 + 1.02 * (k % 19) + .3 * h01('hp', k)) if k < 19 else ('s', 3.4 + .95 * (k - 19)); y = .78 + .5 * h01('hy', k)
        if side == 'n' and -2.6 < u < 2.6 and False or not free(d, 'deep.nursery', u, -r.hz if side == 'n' else r.hz, .5): continue
        (px, _, pz), a = r.at(side, u, y, .004); c = H.look(('#d8d2c0', '#c9a227', '#8c2f24', '#4c6f86')[k % 4], ['dry', 'foot', 'bed', 'fine'], .55, .6); H.push(px, y, pz, a); H.add('plate', 'painted', c, (0, 0, 0), (.105, .12, .003), on=[]); [H.add('plate', 'painted', c, (-.042 + .028 * j, .115 + .012 * (1.5 - abs(j - 1.5)), 0), (.019, .10, .003), turn(Z, .10 * (j - 1.5) * -1), on=[]) for j in range(4)]; H.add('plate', 'painted', c, (.078 * (1 if k % 2 else -1), .01, 0), (.02, .085, .003), turn(Z, -.7 * (1 if k % 2 else -1)), on=[]); H.pop()
    for z in (-7.9, 7.9): [H.rod('pipe', 'rubber', H.look('#101214', ['in', 'dry', 'foot', 'fine'], .1, .3), (-11.6, 4.6 - .06 * k, z + .05 * k), (11.6, 4.6 - .06 * k, z + .05 * k), .045, on=[]) for k in range(4)]
    r.wall('n', 9., 'tool_cart', reach=2.); r.wall('s', -9., 'wooden_military_crate', 'plastic_container', reach=3.); r.fx('drip', -5., 5.2, 0); r.fx('drip', 7., 5.2, 3.); r.fx('dust', 2, 5.3, -3.6); r.fx('arc', -11.9, 3., 5.8, PI / 2); r.fx('steam', 10.8, .3, 0); r.spot('view', 0, .1, 0.); r.spot('guard', 1., -7.9, 0.); r.H.hide('dark', -11.3, 0, 8.1, .7, .9); r.H.hide('dark', 11.3, 0, -8.1, .7, .9); r.wires('w', 6.8, 5.2, 8); r.wires('e', -6.8, 5.2, 8); r.done()
    # the pumps: one of five is red, has been mended with everything there was
    r = Room(d, 'deep.pumps'); r.text('n', -6.4, 3.4, 'IF THEY STOP IT DROWNS', .24); [r.text('n', x, 2.5, str(k + 1), .5, '#c9a227') for k, x in enumerate((-8, -4, 1.6, 4, 8))]; r.warn('s', 4., 2.2, .4); r.warn('w', -6., 2.2, .36, mark='bolt'); r.zebra(-10, 10, -1.8); H = r.H
    r.wall('s', -8.6, 'modular_industrial_pipes_01', 'utility_box_01', 'modular_industrial_pipes_01', reach=4.); r.wall('s', 6.8, 'modular_industrial_pipes_01', 'tool_cart', reach=4.); r.wall('e', -5.8, 'steel_frame_shelves_02', 'Barrel_02', 'plastic_jerrycan', reach=3.); r.wall('w', 5.8, 'metal_tool_chest', 'metal_jerrycan', reach=3.); r.wall('n', 9.4, 'metal_office_desk', reach=3.); r.on('desk_lamp_arm_01', 9.4, -8.1); r.on('plastic_thermos', 9., -8.1); r.near('metal_stool_03', 9.2, -6.9); r.near('pipe_wrench', .9, 3.6, .4); r.near('sledgehammer_01', -.9, 3.8, 1.4); r.near('wooden_bucket_01', 1.4, .2); r.near('lubricant_spray', -1.2, 3.); r.near('WetFloorSign_01', -2., -3.2, .4)
    [r.puddle(-7.6 + 3.6 * k, -4.6 + 1.6 * h01('pp', k), 2.4, 1.6) for k in range(5)]; [H.rod('pipe', 'rubber', H.look('#2c2f30', ['in', 'dry', 'foot', 'fine'], .1, .4), (-.6 + .15 * k, .05, 3.2 + .2 * k), (-1.8 + .5 * k, .05, 6.6), .08, on=[]) for k in range(3)]
    r.fx('leak', .3, 2.9, .7, PI / 2); r.fx('drip', 0, 3.5, -.2); r.fx('drip', -4.4, 5.2, -4.); r.fx('drip', 5.2, 5.2, -4.6); r.fx('drip', 8.2, 3.5, -.5); r.fx('steam', -8, 4.1, .7); r.fx('arc', -11.3, 2., -6., PI / 2); r.spot('fix', 0, -.9, 0.); r.spot('guard', -10.2, -3.6, PI / 2); r.spot('coffee', 7.8, -6.8, PI); r.H.hide('dark', 10.6, 0, 8.2, .7, .85); r.wires('e', 4.9, 5.2, 7); r.done()
    # the gallery: five of the chairs are warm
    r = Room(d, 'deep.gallery'); r.text('n', -28.5, 2.7, 'OPERATORS ONLY', .16); r.text('n', -9., 2.7, 'WHAT THEY SEE IT SEES', .16); r.text('n', 12., 2.7, 'BLINK EVERY 20 SECONDS', .12, '#c9a227'); r.text('e', .6, 1.8, 'DOWN', .3, '#c9a227'); H = r.H
    for x, n in ((-30., 'modified_thermos'), (-21.5, 'plastic_thermos'), (-13.4, 'clipboard'), (-5., 'vintage_electric_kettle'), (3.2, 'vintage_spacecraft_instrument'), (11.4, 'modified_thermos'), (19.6, 'clipboard'), (18.4, 'alarm_clock_01')): r.on(n, x, 2., x)
    r.wall('n', -29.6, 'drawer_cabinet', 'metal_trash_can__metal_trash_can_rust', reach=4.); r.wall('n', -18.6, 'sofa_03', reach=3.5); r.wall('n', -8.8, 'steel_frame_shelves_02', 'potted_plant_04', reach=3.); r.wall('n', 1.8, 'vintage_day_bed', reach=3.); r.wall('n', 12., 'korean_public_payphone_01', 'painted_wooden_bench', reach=3.); r.wall('n', 22.6, 'worn_metal_rack', 'cardboard_box_01', reach=3.); r.wall('n', 30., 'korean_fire_extinguisher_01'); r.wall('n', -2.6, 'wall_clock', y=2.1)
    [r.wires('s', -13.7 + 4.6 * k, 3.15, 5) for k in range(10)]                    # down the wall between two panes
    r.sync(); r.papers(-20, 0, 6, .8); r.papers(4.4, .3, 8, 1.); r.clothes(27.4, -.4, 51, '#23282a')
    for x in (-30.5 + 4.1, -30.5 + 16.4, -30.5 + 32.8, -30.5 + 45.1): r.spot('sit', x, 1.05, 0., .46)
    r.spot('view', -8.7, 1.9, 0.); r.spot('view', 23.2, 1.9, 0.); r.spot('guard', 31.8, -.6, -PI / 2); r.spot('lean', -24.8, -2.3, 0.); r.spot('sleep', 1.8, -2.2, PI / 2, .58); r.fx('arc', -13.7, 1.9, -1.7, 0.); r.fx('drip', 15., 3.1, .4); r.fx('dust', -22., 3.1, 0.); r.H.hide('racks', 17.3, 0, -1.4, .6, .75); r.done()
# ================================================================ level 3: the deep
def below(d):
    # the hall: a shrine. people have carried things here, over the bridges, and put them down where the light ends
    r = Room(d, 'deep.hall', (-95, -81, 434, 446), 272.5); H = r.H; blue = '#6fd8ff'                         # the island: core at (0, 0), tables of farm_deep_rooms at (3.9, 5)
    for k in range(18):
        a = 2 * PI * k / 18 + .1; R_ = 4.55 + .5 * h01('cand', k); x, z = R_ * math.cos(a), R_ * math.sin(a); t = .08 + .2 * h01('cand', k, 1)
        if not r.free(r.cx + x, r.y0, r.cz + z, .05, t, .05, .01, .4): continue
        H.add('cylinder', 'cloth', H.look('#d8cfae', ['in', 'dry', 'foot', 'fine'], .2, .2), (x, t / 2, z), (.07, t, .07), on=[]); h01('lit', k) < .3 and H.add('sphere', 'glass', H.look('#ffb060', ['in', 'dry', 'foot', 'bulb', 'fine'], 0, .05), (x, t + .025, z), (.018, .045, .018), on=[])
    r.sync()
    for k, (n, x, z) in enumerate((('vintage_radio_transceiver', -4.9, -.9), ('Television_01', -4.8, 1.0), ('wheelchair_01', 0.9, -5.0), ('hanging_picture_frame_01', -3.4, -4.0), ('vintage_suitcase', 3.4, -4.4), ('alarm_clock_01', -3.9, 3.4), ('cassette_player', -2.8, 4.6), ('old_gas_mask', 4.9, -2.6), ('vintage_telephone_wall_clock', 4.8, 1.4), ('throw_pillows_01', 1.2, 4.9), ('book_encyclopedia_set_01', -5.3, 2.4), ('dirty_football', 5.4, -.9), ('chess_set', -4.4, -2.9), ('tea_set_01', 2.4, 4.9), ('spinning_wheel_01', -6.1, -3.2), ('Rockingchair_01', 6.0, 3.0))): r.near(n, x, z, math.atan2(-x, -z), .9)
    r.papers(-3.2, -3.6, 9, .8); r.papers(3.4, 3., 9, .9); [H.add('pipe', 'rubber', H.look('#0c0e0f', ['in', 'dry', 'foot', 'fine'], .05, .2), (0, .03 + .001 * k, 0), (.09, .01, .09), on=[]) for k in range(1)]
    for k in range(10):                                                        # veins over the floor, all to the middle
        a = 2 * PI * k / 10 + .2 * h01('vein', k); p = [(R_ * math.cos(a + .10 * math.sin(R_ * 2 + k)), .03, R_ * math.sin(a + .10 * math.sin(R_ * 2 + k))) for R_ in (2.3, 3.2, 4.2, 5.2)]; [H.rod('pipe', 'rubber', H.look('#0c0e0f', ['in', 'dry', 'foot', 'fine'], .05, .2), p[j], p[j + 1], .055, on=[]) for j in range(3)]; k % 2 or H.add('box', 'electronics', H.look(blue, ['in', 'dry', 'foot', 'led', 'fine'], 0, .05), (p[2][0], .062, p[2][2]), (.05, .008, .05), on=[])
    r.fx('drip', 5.6, 14., -4.); r.fx('drip', -5.2, 14., 3.2); r.fx('steam', 0, 5.9, 0); r.fx('arc', -1.6, 4.9, 1.4, PI); r.spot('view', 0, -5.2, 0.); r.done()
    q = Room(d, 'deep.hall', (-112, -64, 418, 422.6), 272.5); q.text('n', 6., 2.2, 'WATER IS 4 METRES DEEP', .24); q.text('n', -6., 2.2, 'IT IS AWAKE. WALK SOFTLY.', .2, '#6d1f18', .3); q.text('n', -17.6, 2.2, 'LEVEL 3', .4); q.wall('n', -13.6, 'wooden_military_crate', 'plastic_container', reach=3.); q.wall('n', -3., 'life_jacket', 'lifebuoy', reach=3.); q.wall('n', 9.6, 'Barrel_02', 'Barrel_02', 'metal_jerrycan', reach=3.); q.wall('n', 16., 'portable_searchlight', 'wooden_crate_02', reach=3.); q.near('concrete_road_barrier_02', -10.6, .4, .3); q.near('concrete_road_barrier_02', 4.2, .5, -.2); q.near('concrete_road_barrier_02', 13.8, .3, .1)
    q.spot('guard', -2.4, .9, 0.); q.spot('smoke', 11.2, 1.2, 0.); q.spot('view', 6.6, 1.5, 0.); [q.fx('drip', x, 13., z) for x, z in ((-15, .5), (2., -.6), (17., .8))]; q.puddle(-15, .5, 1.6, 1.); q.puddle(2., -.6, 1.4, 1.); q.H.hide('crates', 21.6, 0, -1.6, .8, .9); q.done()
    for rect, n in (((-112, -107.4, 426, 449.6), 'w'), ((-68.6, -64, 441.6, 460), 'e')): q = Room(d, 'deep.hall', rect, 272.5); q.wall(n, -4., 'wooden_military_crate', 'Barrel_02', reach=3.); q.wall(n, 4., 'plastic_container', 'cement_bag', 'wooden_crate_02', reach=3.); q.warn(n, 0, 1.9, .4); q.spot('guard', .2, 1.5, PI / 2 if n == 'w' else -PI / 2); q.puddle(.6, -2., 1.8, 1.2); q.fx('drip', .6, 9., -2.); q.done()
    r = Room(d, 'deep.turbine'); r.text('w', -5., 3.8, '412 KW', .4, '#c9a227'); r.text('e', -2., 3.6, 'FALLING WATER OWES NOTHING', .18); r.warn('n', 4., 2.3, .4, mark='bolt'); r.warn('s', -4., 2.3, .4, mark='bolt'); r.zebra(-8, 8, -8.6)
    r.wall('n', -4., 'utility_box_02', 'utility_box_01', 'utility_box_01', reach=4.); r.wall('w', -8., 'metal_tool_chest', 'tool_cart', reach=3.); r.wall('w', 3., 'modular_industrial_pipes_01', 'modular_industrial_pipes_01', reach=3.); r.wall('s', -6., 'steel_frame_shelves_03', 'Barrel_02', reach=3.); r.wall('s', 4., 'wooden_crate_02', 'plastic_container', reach=3.); r.near('metal_stool_01', 6.2, -3.); r.near('metal_toolbox', 5.2, 3.1); r.near('oil_tin', -6.6, 3.1); r.near('hand_truck', 6.6, 8.8, 2.); r.near('adjustable_wrench', 5., -3.2, .4)
    r.fx('leak', 1.5, 4.3, 0, PI / 2); r.fx('steam', 1.5, 5., 6.); r.fx('drip', -4., 5.3, 3.); r.fx('grind', 3., 1.2, -6., PI / 2); r.fx('arc', 8.9, 2.2, -5.6, -PI / 2); r.puddle(-4., 3., 2.2, 1.2); r.spot('fix', 4.4, 2.9, PI); r.spot('guard', 6.4, -8.6, PI); r.H.hide('dark', -8.2, 0, 9.6, .7, .85); r.wires('n', 7.8, 5.2, 9); r.done()
    # the vault: deeds, and the only comfortable chair on this level
    r = Room(d, 'deep.vault'); r.text('n', 0, 2.9, 'WHAT IT BOUGHT', .22, '#c9a227'); r.wall('w', 3.8, 'painted_wooden_cabinet_02', reach=2.); r.wall('e', 3.6, 'metal_office_desk', reach=2.); r.near('modern_arm_chair_01', 1.6, 2.6, 2.4); r.on('desk_lamp_arm_01', .7, 0, 0.); r.on('book_encyclopedia_set_01', -.6, .1, .3); r.on('binder_notebook', .1, .2, .6); r.wall('n', -3., 'hanging_picture_frame_01', 'hanging_picture_frame_01', y=1.5); r.near('ladder_sectioned_01', -2.4, -2.8, .3); r.near('vintage_oil_lamp', 1.4, -.9); r.papers(0, 1.9, 14, 1.4); r.fx('dust', -1, 3.5, 1.); r.H.hide('racks', 6.3, 0, -3.8, .7, .85); r.wires('e', -4.2, 3.5, 5); r.done()
def ice(d):
    # the ice: what it keeps, it shows
    r = Room(d, 'deep.icecave'); H = r.H
    for k, (x, z, yaw) in enumerate(((-6.9, -2.2, .5), (3.9, 5.4, 2.6), (-2.6, 5.9, 3.5))):                     # three machines in blocks of ice, from before the shelter had a door to them
        def frozen(H, k=k):                                                # it stands to the chest in a block that grew up round it; behind it the ice goes on over its head
            C = H.look(0, ['in', 'dry', 'foot'], 0, .1); H.prop('robot/hand', 0, .06, 0, .2)
            for j in range(9): a = PI * (.05 + j / 8 * .9) ; e = .46 + .10 * h01(k, j, 1); t = 1.15 + .95 * math.sin(a) * h01(k, j, 2) ** .5; H.add('cone', 'ice', C, (e * math.cos(a), t / 2 - .05, -e * math.sin(a) + .05), (.62, t * 1.25, .56), turn(X, .10), on=[])
            for j in range(6): a = PI * (1.1 + j / 5 * .8); H.add('rock', 'ice', C, (.44 * math.cos(a), .18 + .12 * h01(k, j, 3), -.40 * math.sin(a)), (.62, .75 + .3 * h01(k, j, 4), .52), turn(Y, a + k), on=[])
            H.add('floe', 'glass', H.look(0, ['dry', 'foot', 'bed'], 0, .1), (0, 1.02, .04), (1.42, 1.95, 1.30), turn(Y, k + .3), on=[]); H.add('mound', 'ice', H.look(0, ['dry', 'foot', 'bed', 'frost'], 0, .1), (0, .12, .1), (2.1, .34, 1.9), turn(Y, k), on=[]); H.add('hoar', 'ice', H.look(0, ['dry', 'foot', 'bed', 'fine'], 0, .1), (0, 1.62, 0), (.55, .05, .22), on=[])   # clear ice round it, frost where it comes out
            H.boxnav(-.7, .7, -.7, .7, 0, 1.9, 0); H.cov(0, 0, 0, .7, 1)
        r.make(x, z, 1.4, 1.4, 1.9, yaw, frozen, 1.6)
    r.near('Lantern_01', .6, 2.9); r.near('wooden_crate_01', 1.2, 3.3, .7); r.near('picke_dirty_01', 1.6, 2.6, 1.2); r.near('rusted_spade_01', .2, 3.6, .3); r.near('rubber_boots', 2.1, 3.2, 1.); r.near('metal_detector', -4.6, -4.6, 1.); r.near('namaqualand_boulder_05', 6.6, -5.6, .4)
    r.fx('drip', -3., 5.6, -1.); r.fx('drip', 3., 5.8, -3.); r.fx('steam', -5.4, .1, 2.8); r.H.hide('dark', -7.4, 0, 6.6, .8, .95); r.done()
    r = Room(d, 'deep.icehead'); r.near('Lantern_01', -1.6, -2.4); r.near('hand_truck', 2.2, -2.8, .8); r.near('life_jacket', 2.4, 2.2); r.fx('steam', 0, .1, 2.); r.fx('drip', 1.4, 3.2, -1.); r.text('n', -.6, 1.7, 'NORTH IS DOWN', .16, '#8fb4c0', .3); r.near('barrel_stove', 1.9, 1.2); r.spot('warm', 1.8, .6); r.done()
    r = Room(d, 'deep.coldpit'); r.text('n', 1.2, 2.1, 'COLD WAY', .2, '#8fb4c0'); r.warn('e', 2.8, 2.); r.wall('w', -1.6, 'exterior_aircon_unit', reach=2.); r.wall('s', -2.2, 'propane_tank', 'propane_tank', reach=1.5); r.near('life_jacket', 2.6, -2.8, .4); r.near('rubber_boots', 2.8, -2.1, 1.); r.fx('drip', 2., 3.1, 1.); r.fx('leak', -3.4, 1.6, -.4, PI / 2); r.wires('n', -2.8, 3.1, 5); r.done()
    r = Room(d, 'deep.falleast'); r.text('s', .8, 1.8, 'CLOSED 1983. OPEN 2029.', .11, '#8c2f24'); r.near('picke_dirty_01', -1.6, -.6, .5); r.near('sledgehammer_01', -1.2, .6, 1.); r.near('wooden_bucket_02', 1.9, -.7); r.near('Lantern_01', -1.9, .7); r.fx('dust', -2.2, 2.3, .2); H = r.H
    for k in range(11): s = .10 + .26 * h01('fall', k) ** 2; H.add('chunk', 'stone', H.look(0, ['dry', 'foot', 'bed', 'fine'], 0, .5), (-2.8 + 2.4 * h01('fall', k, 1) ** 1.6, s * .3, (1 if k % 2 else -1) * (.42 + .4 * h01('fall', k, 2))), (s * 1.3, s * .8, s), turn(Y, k), on=[])
    for x in (-2.6, .6): [H.add('beam', 'wood', H.look(0, ['dry', 'foot', 'bed'], 0, .6), (x, 1.15, u * .9), (.16, 2.3, .14), on=[]) for u in (-1, 1)]; H.add('beam', 'wood', H.look(0, ['dry', 'foot', 'bed'], 0, .6), (x, 2.31, 0), (.18, .16, 1.98), on=[])
    r.done()
    r = Room(d, 'deep.fallwest'); H = r.H; r.near('pastic_torch_6v', 1.2, .4, 1.4); r.near('garden_gloves_01', .8, .3); r.fx('dust', 2.2, 2.2, 0); r.fx('dust', -.8, 2.2, .4)
    for k in range(14):
        s = .1 + .3 * h01('fw', k) ** 2
        H.add('chunk', 'stone', H.look(0, ['dry', 'foot', 'bed', 'fine'], 0, .5), (2.7 - 2.6 * h01('fw', k, 1) ** 1.6, s * .3, (1 if k % 2 else -1) * (.56 + .28 * h01('fw', k, 2))), (s * 1.3, s * .8, s), turn(Y, k), on=[])
    for x in (-1.6, .5): [H.add('beam', 'wood', H.look(0, ['dry', 'foot', 'bed'], 0, .7), (x, 1.1, u * .9), (.16, 2.2, .14), turn(X, .05 * u), on=[]) for u in (-1, 1)]; H.add('beam', 'wood', H.look(0, ['dry', 'foot', 'bed'], 0, .7), (x, 2.2, 0), (.18, .16, 1.98), turn(X, .06), on=[])
    r.done(); r = Room(d, 'deep.quarryway'); H = r.H
    for k in range(9): x = -14.4 + 3.6 * k + (1.3 if k == 5 else 0); [H.add('beam', 'wood', H.look(0, ['dry', 'foot', 'bed'], 0, .6), (x, 1.2, u * 1.02), (.17, 2.4, .15), on=[]) for u in (-1, 1)]; H.add('beam', 'wood', H.look(0, ['dry', 'foot', 'bed'], 0, .6), (x, 2.4, 0), (.19, .17, 2.2), on=[])
    r.wall('n', -8., 'wooden_crate_01', 'can_rusted', reach=2.); r.wall('n', 6.8, 'wooden_bucket_01', reach=2.); r.near('vintage_oil_lamp', 13.6, -.8); r.wall('n', 12., 'cement_bag', reach=2.); r.fx('drip', -4., 2.4, .3); r.puddle(-4., .3, 1.4, .8); r.fx('dust', 5., 2.4, 0); r.done()
    # the foot of the cellar: a gallery dug by hand, pit props under the rock, spoil nobody carried off, the tools still in it
    r = Room(d, 'deep.cellarfoot'); H = r.H; hx, hz = r.hx, r.hz; W_ = lambda k=0: H.look(('#6f5a40', '#7a6448', '#5f4d38')[k % 3], ['dry', 'foot', 'bed'], .2, .8)
    for k, z in enumerate((-2.3, .15, 2.6)):
        H.add('beam', 'wood', W_(k), (0, r.h - .16, z), (2 * hx - .1, .24, .22), turn(Y, .012 * (-1) ** k), on=[])
        for u in (-1, 1):
            x = u * (hx - .22)
            if r.free(r.cx + x, r.y0, r.cz + z, .13, r.h - .4, .13, .0, .3): H.add('beam', 'wood', W_(k + 1), (x, (r.h - .28) / 2, z), (.20, r.h - .28, .20), turn(Z, .02 * u), on=[]); H.boxnav(x - .11, x + .11, z - .11, z + .11, 0, 3, 0)
    r.sync()
    for n, (x, z, w) in enumerate(((-2.5, -2.9, 1.5), (2.4, -2.8, 1.3), (.2, 3.0, 1.2), (-2.75, 2.9, 1.0))):    # spoil: big at the wall, small in front
        if not r.free(r.cx + x, r.y0, r.cz + z, w * .42, .6, w * .30, .0, .7): continue
        for k in range(16): f = h01('sp', n, k) ** .6; a = 6.28 * h01('sq', n, k); s_ = (.46 - .34 * f) * (.7 + .5 * h01('ss', n, k)); H.add('rock', 'stone', H.look(('#6b675f', '#7a756b', '#5d5a53')[k % 3], ['dry', 'foot', 'bed'], .2, .7), (x + math.cos(a) * f * w * .55, s_ * .26, z + math.sin(a) * f * w * .36), (s_, s_ * .72, s_ * .85), turn(Y, 6 * h01(k, n)), on=[])
        H.add('sphere', 'soil', H.look('#4a4238', ['dry', 'foot', 'bed'], .1, .9), (x, .02, z), (w * 1.05, .52, w * .72), on=[]); H.boxnav(x - w * .42, x + w * .42, z - w * .3, z + w * .3, 0, .5, 4); r.sync()
    r.wall('n', .3, 'rusted_spade_01', 'picke_dirty_01', reach=1.6); r.wall('s', 2.7, 'sledgehammer_01', reach=1.); r.near('Lantern_01', 1.2, -2.2, .4, .8); r.near('wooden_bucket_01', -1.4, -2.4, .3, .9)
    r.board(-hx + .9, r.d.by['deep.cellarway'].z0 + .8 - r.cz, -PI / 2, '^ LEVEL 1', y=2.62)
    r.near('wooden_crate_02', -2.6, -2.6, .3); r.wall('n', 1.4, 'wooden_bookshelf_worn', reach=1.5); r.wall('w', 2.4, 'wine_barrel_01', reach=1.5); r.near('vintage_suitcase', 1.6, 2.7, .4); r.wall('s', -1.4, 'spinning_wheel_01', reach=2.); r.text('s', .8, 2.3, 'WE DUG THE LAST METRE BY HAND', .09, '#c9c4b2', .3); r.fx('dust', 0, 3.8, 1.); r.fx('drip', -1.8, 3.8, -.6); r.wires('w', -2.6, 3.7, 4); r.done()
    r = Room(d, 'deep.wellroom'); r.near('Lantern_01', .9, -1.6); r.near('russian_food_cans_01', 1.0, -2.3, .4); r.near('vintage_suitcase', -1.2, .6, .3); r.near('rubber_boots', 1.3, .4, 1.); r.tally('w', -1., 1.5, 23, .11); r.text('e', 0, 1.5, 'WAIT FOR THE WIND', .11, '#c9c4b2', .3); r.done()
# ================================================================ corridors: names on doors, the way out, and one bundle of cable that everybody can follow down
NAMES = {'deeplockout': 'LOCK', 'deepdorma': 'DORMITORY 1', 'deepdormb': 'DORMITORY 2', 'deepcanteen': 'CANTEEN', 'deepkitchen': 'KITCHEN', 'deepmap': 'MAP ROOM', 'deeparchive': 'RECORDS', 'deepgenside': 'POWER', 'deepgensouth': 'POWER', 'deepsick': 'SICK ROOM', 'deepwash': 'WASH ROOM', 'deepradio': 'RADIO', 'deepcistern': 'WATER', 'deepoffice': 'OFFICE', 'deepplant': 'COLD PLANT', 'deepplantside': 'COLD PLANT', 'deepassembly': 'ASSEMBLY', 'deepnursery': 'NURSERY', 'deeppumps': 'PUMPS', 'deeppumpside': 'PUMPS', 'deepgalleryw': 'GALLERY', 'deepgallerye': 'GALLERY', 'deepvault': 'DEEDS'}
def rocks(d):
    """the quarry's own stone: at the foot of its walls, half in the water, never on a quay"""
    H = d.hut('d3-hall')
    for k, (n, x, y, z, yaw) in enumerate((('rock_face_01', -101., 268.2, 456.6, PI), ('namaqualand_boulder_02', -96.5, 268.4, 454., .6), ('namaqualand_boulder_03', -78., 268.2, 455.4, 2.), ('namaqualand_boulder_04', -90.6, 268.2, 456.4, .9), ('boulder_01', -74.6, 268.3, 452.6, 1.4), ('namaqualand_boulder_04', -104.6, 268.2, 429., 2.6), ('namaqualand_boulder_05', -99.4, 268.3, 427.2, .3), ('namaqualand_boulder_06', -72.4, 268.3, 428.6, 1.1), ('rock_face_02', -83.4, 268.2, 457.6, PI))):
        if n in SIZES: H.prop(n, x, y, z, yaw)
def halls(d):
    for n, floor in (('deep.ringwest', 1), ('deep.ringnorth', 1), ('deep.spine', 1), ('deep.ringeast', 1), ('deep.ringsouth', 1), ('deep.lowwest', 2), ('deep.lowspine', 2), ('deep.loweast', 2), ('deep.coldway', 1), ('deep.liftway', 3), ('deep.turbineway', 3), ('deep.lobby1', 1), ('deep.lobby2', 2), ('deep.lobby3', 3), ('deep.quarryway', 0), ('deep.cellarway', 0)):
        r = Room(d, n); H = r.H; long = r.hx > r.hz; L = max(r.hx, r.hz); sides = 'ns' if long else 'we'
        for v in d.V:
            if not (v.gate and v.door and v.door[0] in NAMES) or abs(v.y0 - r.y0) > .3: continue
            x, z = (v.x0 + v.x1) / 2, (v.z0 + v.z1) / 2; side = 'n' if abs(z - r.Z0) < .5 and r.X0 < x < r.X1 else 's' if abs(z - r.Z1) < .5 and r.X0 < x < r.X1 else 'w' if abs(x - r.X0) < .5 and r.Z0 < z < r.Z1 else 'e' if abs(x - r.X1) < .5 and r.Z0 < z < r.Z1 else ''
            if side: u = x - r.cx if side in 'ns' else z - r.cz; n_ = NAMES[v.door[0]]; r.plaque(side, u - 1.3 if u > -L + 2.4 else u + 1.3, 1.62, n_, .09 if len(n_) > 8 else .11); min(r.hx, r.hz) > .9 and r.flag(side, u + .72 if u < L - 1.2 else u - .72, n_)
        if L > 6 and floor:
            for k in range(int(L / 7) + 1):
                u = -L + 5.2 + k * 13.5; s = sides[k % 2]
                if u < L - 2: r.text(s, u, 2.12, f'LEVEL {floor}', .17, '#c9a227')
            for k in range(int(L / 4)):
                u = -L + 3.3 + k * 8. + 1.5 * h01(n, 'st', k); s = sides[(k + 1) % 2]
                if u > L - 1.5: continue
                q = h01(n, 'what', k)
                if q < .16: r.wall(s, u, 'korean_fire_extinguisher_01', reach=3.)
                elif q < .30: r.wall(s, u, 'painted_wooden_bench', reach=3.) if min(r.hx, r.hz) > .95 else None
                elif q < .42: r.wall(s, u, 'cardboard_box_01', reach=3.)
                elif q < .52: r.wall(s, u, 'trashbag', reach=3.)
                elif q < .62: r.wall(s, u, 'fire_alarm', y=1.5, reach=1.)
                elif q < .74: r.wall(s, u, 'power_box_01', y=1.25, reach=1.)
                elif q < .84: r.wall(s, u, 'modular_electric_cables__cable_switch', y=1.2, reach=1.)
                else: r.wall(s, u, 'metal_trash_can__metal_trash_can_rust', reach=3.)
                x, z = (u, .2) if long else (.2, u); q2 = h01(n, 'fx', k)
                if q2 < .22: r.fx('drip', x, r.h - .05, z); r.puddle(x, z, 1., .7)
                elif q2 < .30: r.fx('leak', *((x, r.h - .25, r.hz - .3, PI) if long else (r.hx - .3, r.h - .25, z, -PI / 2)))
                elif q2 < .37: r.fx('dust', x, r.h - .05, z)
                elif q2 < .43: r.fx('arc', *((x, r.h - .15, -r.hz + .2, 0) if long else (-r.hx + .2, r.h - .15, z, PI / 2)))
                elif q2 < .6: r.papers(x, z, 3, .5)
            for k in range(max(1, int(L / 11))): u = -L + 9 + k * 21; u < L - 2 and r.spot('lean', *((u, r.hz - .3, PI) if long else (r.hx - .3, u, -PI / 2)), reach=.8)
        r.done()
    r = Room(d, 'deep.spine'); r.text('s', 14., 1.62, 'IF THE LIGHTS GO OUT FOLLOW THE CABLE', .10, '#6d1f18', .3); r.done(); r = Room(d, 'deep.lowspine'); r.text('n', 9., 1.6, 'IT IS NOT A MACHINE. IT IS A HABIT.', .10, '#6d1f18', .3); r.done(); r = Room(d, 'deep.ringnorth'); r.text('s', -8., 1.62, 'RETURN THE CHILDRENS BOOKS', .10); r.done()
def trunk(d):
    """cables from everywhere, one way: along the corridors, down the lift shaft, through the turbines, over the black water to the core"""
    def run(pts, n=5, r=.045, gap=.075, side=(0, 1), light=0., across=2):
        for a, b in zip(pts, pts[1:]):
            m = max(1, math.ceil(math.dist(a, b) / 6)); up = abs(a[1] - b[1]) > max(abs(a[0] - b[0]), abs(a[2] - b[2])); ex = (gap, 0, 0) if up and across == 0 else (0, 0, gap) if up or abs(a[0] - b[0]) > abs(a[2] - b[2]) else (gap, 0, 0)
            for k in range(m):
                p, q = [[a[i] + (b[i] - a[i]) * f for i in range(3)] for f in (k / m, (k + 1) / m)]; c = [(p[i] + q[i]) / 2 for i in range(3)]; v = next((v for v in d.V if v.room and v.has(*c, .05)), None)
                if v is None: continue
                H = d.hut(v.of)
                for j in range(n): o = [ex[i] * (j - (n - 1) / 2) for i in range(3)]; sag = -.02 * (j % 2); H.rod('pipe', 'rubber', H.look(('#0d0f10', '#15181a', '#0d0f10', '#6b231c', '#101a22')[j % 5], ['in', 'dry', 'foot', 'fine'] if up else ['in', 'dry', 'foot'], .08, .25), [p[i] + o[i] + (sag if i == 1 else 0) for i in range(3)], [q[i] + o[i] + (sag if i == 1 else 0) for i in range(3)], r * (1 + .3 * (j % 3 == 1)), on=[])
                H.add('box', 'steel', H.look('#3a4042', ['in', 'dry', 'foot', 'fine'], .3, .5), c, [n * gap * (1 if ex[0] else 0) + .04, .03 if not up else .04, n * gap * (1 if ex[2] else 0) + .04] if not up else ([.08, .04, n * gap + .06] if across else [n * gap + .02, .04, .05]), on=[]); H.add('box', 'electronics', H.look('#53d8ff', ['in', 'dry', 'foot', 'led', 'fine'], 0, .05), [c[0], c[1] - .065, c[2]] if not up else [c[0] + .06, c[1], c[2]], (.045, .012, .045) if not up else (.012, .05, .03), on=[])
    A, B, C = 291.5 + 2.36, 284.5 + 2.36, 272.5 + 2.36; sx, sz = -136.86, 400.6; ex_, ez = -138.2, 402.965   # through the wall over the lift door, then down the shaft in the 7 cm between platform and wall: in the doorway they barred the way to the lift
    run([(-80., A, 391.45), (-129.6, A, 391.45), (-129.6, A, sz), (-131., A, sz), (sx, A, sz)]); run([(-78.4, A, 366.), (-78.4, A, 391.45), (-80., A, 391.45)], 3); run([(-130.2, A, 363.6), (-130.2, A, 391.)], 3); run([(-129.4, A, 413.4), (-129.4, A, sz)], 2)
    run([(-80., B, 391.45), (-129.6, B, 391.45), (-129.6, B, sz), (-131., B, sz), (sx, B, sz)]); run([(-78.4, B, 411.), (-78.4, B, 391.45), (-80., B, 391.45)], 3); run([(-129.5, B, 411.), (-129.5, B, sz)], 3)
    run([(ex_, A + 1, ez), (ex_, C, ez)], 9, .03, across=0); [d.hut('d3-lift').add('box', 'steel', d.hut('d3-lift').look('#3a4042', ['in', 'dry', 'foot'], .3, .5), (-136.93, y, sz), (.14, .24, .62), on=[]) for y in (A, B, C)]; run([(sx, C, sz), (-128.2, C, sz), (-128.2, C, 401.6), (-128.2, C, 408.4), (-128.2, C + .9, 408.4), (-128.2, C + .9, 424.6), (-116.2, C + .9, 424.6), (-116.2, C, 424.6), (-111.7, C, 424.6)], 7)
    H = d.hut('d3-hall'); a, b = (-111.7, C, 424.6), (-88.9, 272.5 + 6.2, 439.3)                                   # the leap over the water
    for j in range(7):
        P = [];
        for k in range(9): f = k / 8; sag = -4 * f * (1 - f) * (1. + .18 * j) * (.55 if j % 2 else .8); P.append((a[0] + (b[0] - a[0]) * f + .07 * j * (1 - f), a[1] + (b[1] - a[1]) * f + sag * .9 + 1.6 * f * (1 - f) * 2, a[2] + (b[2] - a[2]) * f + .07 * j * f))
        for p, q in zip(P, P[1:]): H.rod('pipe', 'rubber', H.look(('#0d0f10', '#15181a', '#0d0f10', '#6b231c')[j % 4], ['in', 'dry', 'foot'], .08, .25), p, q, .05, on=[])
        for k in (2, 4, 6): H.add('box', 'electronics', H.look('#53d8ff', ['in', 'dry', 'foot', 'led', 'fine'], 0, .05), P[k], (.09, .05, .09), on=[]) if j % 3 == 0 else None
# ================================================================ what walls and floors wear (tag skin:<name>, tools/cook_farm.py)
WEAR = {  # room: floor, lower wall, upper wall; '' = as it was
    'deep.lock': ('tread', 'tilewhite', ''), 'deep.dorm1': ('concfloor', 'concgreen', 'concraw'), 'deep.dorm2': ('concwet', 'concgreen', 'concbroken'), 'deep.canteen': ('tilefloor', 'concgreen', 'concraw'), 'deep.kitchen': ('tilefloor', 'tilewhite', ''), 'deep.maproom': ('tilered', '', 'concraw'), 'deep.archive': ('concfloor', 'concraw', 'concraw'), 'deep.generator': ('concfloor', 'concbroken', 'concraw'), 'deep.sickbay': ('tilefloor', 'tilewhite', ''), 'deep.washroom': ('tilefloor', 'tilewhite', 'tilewhite'), 'deep.radio': ('tilered', '', 'concraw'), 'deep.cistern': ('concwet', 'concwet', 'concwet'),
    'deep.coldplant': ('concfloor', 'concraw', 'concraw'), 'deep.assembly': ('concfloor', 'concraw', 'concraw'), 'deep.nursery': ('concwet', 'concbroken', 'concbroken'), 'deep.pumps': ('concwet', 'concraw', 'concraw'), 'deep.gallery': ('concfloor', '', 'concraw'), 'deep.turbine': ('concwet', 'concraw', 'concraw'), 'deep.vault': ('concfloor', 'concraw', 'concraw'), 'deep.pit': ('concfloor', 'concraw', 'concraw'), 'deep.coldpit': ('concwet', 'concraw', 'concraw'),
    'deep.ringwest': ('concfloor', 'concgreen', ''), 'deep.ringnorth': ('concfloor', 'concgreen', ''), 'deep.spine': ('concfloor', 'concgreen', ''), 'deep.ringeast': ('concfloor', 'concgreen', ''), 'deep.ringsouth': ('concfloor', 'concgreen', ''), 'deep.lowwest': ('concfloor', 'concraw', 'concraw'), 'deep.lowspine': ('concfloor', 'concraw', 'concraw'), 'deep.loweast': ('concfloor', 'concraw', 'concraw'), 'deep.cellarfoot': ('dirt', 'rubble', 'rawrock')}
def wear(d):
    for H in d.H.values():
        ox, oy, oz = H.at; rooms = [(d.by[n], w) for n, w in WEAR.items() if n in d.by and d.by[n].of == H.id]; new = {}
        if not rooms: continue
        for p in H.P:
            if p[0] != 'plate' or p[1] != 'concrete' or min(p[6:9]) < .15 or p[3] is None: continue
            tags = H.b['looks'][p[2]][1]
            if 'bed' not in tags: continue
            ax = min(range(3), key=lambda k: p[6 + k]); at = [p[3] + ox, p[4] + oy, p[5] + oz]
            for v, w in rooms:
                lo, hi = (v.x0, v.y0, v.z0), (v.x1, v.top, v.z1); e = .14
                if not all(lo[k] - (e if k == ax else -.01) < at[k] < hi[k] + (e if k == ax else -.01) for k in range(3)) or lo[ax] < at[ax] < hi[ax]: continue
                s = w[0] if ax == 1 and at[1] < v.y0 else '' if ax == 1 else w[1] if at[1] < v.y0 + 1.75 and p[4] + oy + p[7] / 2 < v.y0 + 2. else w[2]
                if s: k = (p[2], s); new[k] = new.get(k) or H.look(H.b['looks'][p[2]][0], [*[t for t in tags if t[:5] != 'skin:'], 'skin:' + s], *H.b['looks'][p[2]][2:4]); p[2] = new[k]
                break
def dress(d):
    LOST.clear(); COUNT.update(props=0, spots=0)
    from farm_deep_low import low
    for f in (lock, dorms, mess, command, power, care, works, below, ice, rocks, halls, signs, trunk, low, wear): f(d)
    import farm_deep_more; farm_deep_more.finish(d, Room)
    miss = sorted({n for _, n in LOST if n not in SIZES and n != 'made'}); print(f"halls: {COUNT['props']} scanned things, {COUNT['spots']} places, {sum(n in SIZES for _, n in LOST)} found no room, sizes not known yet: {len(miss)} {' '.join(miss)[:300]}")
