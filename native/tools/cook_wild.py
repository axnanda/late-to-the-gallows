"""The animals: a doe from the first version's rings (mission/deer.js) with a painted coat, a crow, a barred owl, a hen, each bird perched and the first two flying. All made here, nothing from elsewhere."""
import numpy as np
import cooklib as K
rng = np.random.default_rng(7)
def srgb(h): c = np.array([h >> 16 & 255, h >> 8 & 255, h & 255]) / 255.; return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def enc(c): c = np.clip(c, 0, 1); return np.where(c <= .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
mix = lambda a, b, k: a + (b - a) * np.clip(np.asarray(k), 0, 1)[..., None]; unit = lambda v: v / max(1e-9, float(np.linalg.norm(v)))
class Beast:
    """tubes of rings and flat plates, one atlas of size x size; every net gets a tile"""
    def __init__(s, name, bones, size=1024, rough=.92): s.name = name; s.bones = bones; s.names = list(bones); s.id = {n: i for i, n in enumerate(bones)}; s.size = size; s.art = np.zeros((size, size, 3)); s.hgt = np.full((size, size), .5); s.at = [0, 0, 0]; s.nets = []; s.rough = rough
    def tile(s, w, h):
        x, y, row = s.at
        if x + w > s.size: x, y, row = 0, y + row, 0
        assert y + h <= s.size, s.name + ': atlas full'; s.at = [x + w, y, max(row, h)]; return x, y
    def coat(s, x, y, w, h, paint, grain, long):
        """hair or feathers: strands along v, clumps, darker roots"""
        u, v = np.meshgrid((np.arange(w) + .5) / w, (np.arange(h) + .5) / h); c = paint(1 - np.abs(2 * u - 1), v); from_ = rng.random((h, w)); k = max(3, int(long)); f = np.apply_along_axis(lambda q: np.convolve(q, np.ones(k) / k, 'same'), 0, from_); f = (f - f.mean()) / max(f.std(), 1e-6); big = rng.random((h // 24 + 2, w // 10 + 2)); from scipy.ndimage import zoom; big = zoom(big, (h / big.shape[0], w / big.shape[1]), order=3)[:h, :w]; big = (big - .5) * 1.2
        s.art[y:y + h, x:x + w] = c * np.clip(1 + grain * f[..., None] + .18 * big[..., None], .3, 1.9); s.hgt[y:y + h, x:x + w] = np.clip(.5 + .16 * f + .1 * big, 0, 1)
    def tube(s, path, seg, paint, tile, up=(0, 1, -.3), grain=.16, long=14, caps=True):
        w, h = tile; x, y = s.tile(w, h); s.coat(x, y, w, h, paint, grain, long); pos, uv, jo, we = [], [], [], []; up = np.array(up, float); n = len(path); d = np.array([p[:3] for p in path], float); run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(d, axis=0), axis=1))]); run /= run[-1]
        for i, p in enumerate(path):
            t = unit(d[min(n - 1, i + 1)] - d[max(0, i - 1)]); a = unit(np.array([1., 0, 0]) - t * t[0]) if abs(t[0]) < .95 else unit(np.cross(up, t)); b = unit(np.cross(a, t)); b = -b if b @ up < 0 else b
            for j in range(seg + 1): q = j / seg * 2 * np.pi; pos.append(d[i] + a * np.sin(q) * p[3] + b * np.cos(q) * p[4]); uv.append([(x + 1 + (w - 2) * j / seg) / s.size, (y + 1 + (h - 2) * i / (n - 1)) / s.size]); k = p[7] if len(p) > 7 else 0; jo.append([s.id[p[5]], s.id[p[6] if len(p) > 6 and p[6] else p[5]], 0, 0]); we.append([1 - k, k, 0, 0])
        ix = []; R = seg + 1
        for i in range(n - 1):
            for j in range(seg): a = i * R + j; b = a + R; ix += [a, b, a + 1, a + 1, b, b + 1]
        s.close(pos, uv, jo, we, ix, d)
    def close(s, pos, uv, jo, we, ix, axis, flat=False):
        pos = np.array(pos, np.float32); ix = np.array(ix).reshape(-1, 3); nr = K.normals_of(pos, ix); key = {}
        for i, p in enumerate(np.round(pos, 4).tolist()): key.setdefault(tuple(p), []).append(i)
        for l in key.values():
            if len(l) > 1 and not flat: q = unit(nr[l].sum(0)); nr[l] = q
        if not flat:
            mid = axis[np.argmin(np.linalg.norm(pos[:, None] - axis[None], axis=2), axis=1)]
            if ((pos - mid) * nr).sum() < 0: ix = ix[:, ::-1]; nr = -nr
        s.nets.append((pos, nr, np.array(uv, np.float32), ix.ravel(), np.array(jo), np.array(we, float)))
    def plate(s, rows, paint, tile, bone, grain=.1, long=30):
        """a wing or a tail: rows of points from the root outwards [(point, bone, bone2, k), ...]; seen from both sides"""
        w, h = tile; x, y = s.tile(w, h); s.coat(x, y, w, h, paint, grain, long); pos, uv, jo, we = [], [], [], []; n = len(rows); m = len(rows[0])
        for i, r in enumerate(rows):
            for j, q in enumerate(r): b = q[1] if len(q) > 1 else bone; b2 = q[2] if len(q) > 2 else b; k = q[3] if len(q) > 3 else 0; pos.append(q[0]); uv.append([(x + 1 + (w - 2) * j / (m - 1)) / s.size, (y + 1 + (h - 2) * i / (n - 1)) / s.size]); jo.append([s.id[b], s.id[b2], 0, 0]); we.append([1 - k, k, 0, 0])
        ix = []
        for i in range(n - 1):
            for j in range(m - 1): a = i * m + j; b = a + m; ix += [a, b, a + 1, a + 1, b, b + 1]
        s.close(pos, uv, jo, we, ix, None, True)
    def write(s, out, share=(1, .45, .18), art=None):
        m = K.Model('wild/' + s.name); art = art or s.name
        if art == s.name:
            K.texture(out, 'wild/' + s.name, enc(s.art), 'color'); g = s.hgt; dx = np.roll(g, -1, 1) - np.roll(g, 1, 1); dy = np.roll(g, -1, 0) - np.roll(g, 1, 0); n = np.stack([-dx * 1.6, dy * 1.6, np.ones_like(g)], 2); n /= np.linalg.norm(n, axis=2, keepdims=True); K.texture(out, 'wild/' + s.name + '.n', n * .5 + .5, 'normal')
        mat = K.material(s.name, color='wild/' + art, normal='wild/' + art + '.n', rough=s.rough, spec=.35, flags=K.TWOSIDED)
        for p, n, u, i, j, w in s.nets: m.add(p, n, u, i, mat, joints=j, weights=w)
        m.occlusion(reach=.35, rays=64)
        for i, (n, (parent, *at)) in enumerate(s.bones.items()):
            q = s.bones[parent][1:] if parent else (0, 0, 0); m.bones.append(dict(name=n, parent=s.id[parent] if parent else -1, rest=[*(round(a - b, 5) for a, b in zip(at, q)), 0, 0, 0, 1], toBone=[1, 0, 0, -at[0], 0, 1, 0, -at[1], 0, 0, 1, -at[2]]))
        r = m.write(out, share); print(r['name'], r['triangles']); return r
def deer(out):
    B = dict(root=(None, 0, .78, .1), chest=('root', 0, .80, -.32), neck=('chest', 0, .90, -.60), neck2=('neck', 0, 1.10, -.76), head=('neck2', 0, 1.30, -.86), tail=('root', 0, .84, .70))
    for s, x in (('L', -1), ('R', 1)): B.update({'f' + s: ('chest', x * .10, .66, -.42), 'g' + s: ('f' + s, x * .10, .385, -.40), 'h' + s: ('g' + s, x * .10, .10, -.41), 'b' + s: ('root', x * .10, .72, .50), 'c' + s: ('b' + s, x * .11, .50, .40), 'd' + s: ('c' + s, x * .10, .385, .63), 'e' + s: ('d' + s, x * .10, .09, .56)})
    b = Beast('deer', B); back, side, belly, white, dark, leg = map(srgb, (0x54483a, 0x6f5d47, 0xa99d88, 0xd9d2c4, 0x231d18, 0x77634a)); on = lambda c, u: np.broadcast_to(c, u.shape + (3,)).copy()
    def body(u, v):
        i = v; o = mix(on(back, u), side, (u - .12) * 2.2); o = mix(o, belly, (u - .74) * 6 * (v < .62)); o = mix(o, white, (v < .05) * (u > .45) * .9); o = mix(o, white, (v > .62) * (v < .74) * (u > .84) * .7); o = mix(o, white, (v > .80) * (v < .92) * (u > .8) * .75); o = mix(o, dark, (v > .945) * 1.); return mix(o, white, (v > .915) * (v < .945) * .5)
    b.tube([[0, .84, .735, .02, .03, 'root'], [0, .82, .70, .085, .10, 'root'], [0, .795, .60, .135, .165, 'root'], [0, .790, .45, .152, .190, 'root'], [0, .790, .25, .142, .172, 'root', 'chest', .15], [0, .772, .05, .154, .196, 'root', 'chest', .5], [0, .765, -.17, .160, .215, 'chest'], [0, .780, -.36, .147, .225, 'chest'], [0, .820, -.52, .116, .200, 'chest', 'neck', .25], [0, .905, -.63, .082, .150, 'neck'], [0, 1.01, -.71, .066, .112, 'neck', 'neck2', .3], [0, 1.12, -.775, .056, .088, 'neck2'], [0, 1.22, -.82, .050, .076, 'neck2', 'head', .3], [0, 1.31, -.862, .054, .076, 'head'], [0, 1.325, -.92, .061, .080, 'head'], [0, 1.305, -.985, .053, .072, 'head'], [0, 1.272, -1.045, .040, .054, 'head'], [0, 1.244, -1.10, .033, .042, 'head'], [0, 1.230, -1.132, .028, .034, 'head'], [0, 1.224, -1.146, .008, .010, 'head']], 22, body, (512, 512))
    def legs(u, v): o = mix(on(back, u), side, .5 + v * 2); o = mix(o, leg, v * 1.8 - .2); o = mix(o, white, (u > .7) * (v > .2) * (v < .55) * .3); return mix(o, dark, (v > .955) * 1.)
    for s, x in (('L', -1), ('R', 1)):
        b.tube([[x * .070, .90, -.36, .030, .040, 'chest'], [x * .088, .80, -.385, .056, .100, 'chest', 'f' + s, .4], [x * .098, .69, -.41, .056, .092, 'f' + s], [x * .103, .58, -.425, .044, .066, 'f' + s], [x * .102, .47, -.415, .032, .042, 'f' + s, 'g' + s, .2], [x * .100, .40, -.402, .029, .034, 'f' + s, 'g' + s, .6], [x * .100, .36, -.402, .026, .029, 'g' + s], [x * .100, .24, -.406, .0175, .021, 'g' + s], [x * .100, .13, -.408, .0175, .021, 'g' + s, 'h' + s, .4], [x * .100, .09, -.412, .022, .026, 'h' + s], [x * .100, .05, -.432, .021, .027, 'h' + s], [x * .100, .035, -.445, .026, .034, 'h' + s], [x * .100, 0, -.455, .029, .040, 'h' + s]], 12, legs, (128, 448), (0, .3, -1))
        b.tube([[x * .055, .92, .50, .040, .070, 'root'], [x * .078, .85, .505, .066, .125, 'root', 'b' + s, .3], [x * .092, .75, .50, .070, .142, 'b' + s], [x * .104, .64, .475, .062, .120, 'b' + s], [x * .108, .54, .465, .048, .088, 'b' + s, 'c' + s, .5], [x * .108, .46, .53, .034, .055, 'c' + s], [x * .102, .40, .60, .026, .040, 'c' + s, 'd' + s, .5], [x * .100, .365, .618, .024, .034, 'd' + s], [x * .100, .24, .592, .0185, .024, 'd' + s], [x * .100, .12, .566, .0185, .023, 'd' + s, 'e' + s, .4], [x * .100, .08, .556, .023, .027, 'e' + s], [x * .100, .045, .538, .022, .028, 'e' + s], [x * .100, .030, .528, .027, .034, 'e' + s], [x * .100, 0, .516, .030, .041, 'e' + s]], 12, legs, (128, 448), (0, .3, -1))
        b.tube([[x * .042, 1.375, -.872, .012, .010, 'head'], [x * .075, 1.415, -.862, .026, .010, 'head'], [x * .110, 1.452, -.852, .032, .009, 'head'], [x * .145, 1.488, -.845, .021, .007, 'head'], [x * .165, 1.508, -.842, .003, .003, 'head']], 10, lambda u, v: mix(mix(on(side, u), belly, (u > .5) * 1.), dark, (v > .8) * .6), (96, 128))
        b.tube([[x * .0500, 1.345, -.955, .004, .004, 'head'], [x * .0545, 1.345, -.965, .008, .013, 'head'], [x * .0500, 1.343, -.977, .004, .004, 'head']], 8, lambda u, v: on(np.array([.006, .005, .004]), u), (32, 32), grain=0)
    b.tube([[0, .85, .700, .034, .026, 'tail'], [0, .80, .765, .046, .022, 'tail'], [0, .71, .800, .044, .018, 'tail'], [0, .62, .812, .026, .012, 'tail'], [0, .57, .812, .004, .004, 'tail']], 12, lambda u, v: mix(on(back, u), white, (u > .55) * 1.), (128, 160), (0, .3, 1)); b.write(out)
def bird(out, name, L, c, fly=False, barred=False, comb=False, art=None):
    """L: length from bill to tail in m; c: colours back, breast, bill, leg, wing"""
    back, breast, bill, leg, wing = map(srgb, c); f = L; up = .0 if fly else .55 * f * (.7 if barred else .55); owl = barred; y0 = .02 if fly else (.10 if owl else .22) * f + .16 * f; tilt = .0 if fly else (1.15 if owl else .45); ct, st = np.cos(tilt), np.sin(tilt); on = lambda q, u: np.broadcast_to(q, u.shape + (3,)).copy()
    at = lambda z, y=0.: (y0 + (-z * st + y * ct) * f, (z * ct + y * st) * f)                              # z: along the body, - = ahead
    hy, hz = at(-.30, .06); B = dict(root=(None, 0, y0, 0), head=('root', 0, hy, hz), tail=('root', 0, *at(.22)), legL=('root', -.05 * f, y0 - .08 * f, .02 * f), legR=('root', .05 * f, y0 - .08 * f, .02 * f), wingL=('root', -.09 * f, *at(-.08, .05)), tipL=('wingL', -.42 * f, *at(-.10, .05)), wingR=('root', .09 * f, *at(-.08, .05)), tipR=('wingR', .42 * f, *at(-.10, .05)))
    b = Beast(name, B, 512, .8 if not owl else .95); bars = lambda v, n, k: (np.sin(v * n) > .1) * k
    def body(u, v): o = mix(on(back, u), breast, (u - .45) * 5); return mix(o, back * .5, bars(v, 70, .55) * (1 if owl else 0))
    q = lambda z, w, h, bone, two=None, k=0, y=0.: [0, *at(z, y), w * f, h * f, bone, two, k]
    b.tube([q(.36, .012, .012, 'root'), q(.28, .05, .045, 'root'), q(.16, .095, .09, 'root'), q(.0, .125, .125, 'root'), q(-.14, .118, .12, 'root', None, 0, .01), q(-.23, .085, .09, 'root', 'head', .5, .04), q(-.31, .092 if owl else .066, .10 if owl else .072, 'head', None, 0, .07), q(-.38, .075 if owl else .048, .085 if owl else .052, 'head', None, 0, .08), q(-.42, .012, .014, 'head', None, 0, .075)], 14, body, (256, 256), grain=.1, long=9)
    beak = .045 if owl else .13; hy, hz = at(-.41, .07); d = np.array([0, -.5 if owl else -.18, -1.]); d /= np.linalg.norm(d); b.tube([[0, hy, hz, .022 * f, .03 * f, 'head'], [0, *(np.array([hy, hz]) + d[1:] * beak * .55 * f), .015 * f, .022 * f, 'head'], [0, *(np.array([hy, hz]) + d[1:] * beak * f), .002, .002, 'head']], 8, lambda u, v: on(bill, u), (32, 32), grain=.03)
    for x in (-1, 1):
        ey, ez = at(-.375, .10); e = (.03 if owl else .045) * f; r = (.022 if owl else .012) * f; b.tube([[x * (e - r * .5), ey, ez + (-.045 * f if owl else 0), r * .6, r * .6, 'head'], [x * (e + r * .2), ey, ez + (-.05 * f if owl else 0), r, r, 'head'], [x * (e + r), ey, ez + (-.05 * f if owl else 0), .001, .001, 'head']], 8, lambda u, v: on(np.array([.004, .004, .004]), u), (16, 16), grain=0)
        n = 'L' if x < 0 else 'R'
        if not fly: b.tube([[x * .05 * f, y0 - .07 * f, .02 * f, .028 * f, .03 * f, 'leg' + n], [x * .055 * f, max(.02, y0 - .15 * f), .02 * f, .012 * f, .012 * f, 'leg' + n], [x * .055 * f, .012, .0, .009 * f, .009 * f, 'leg' + n], [x * .055 * f, .004, -.09 * f, .012 * f, .006 * f, 'leg' + n]], 6, lambda u, v: on(leg, u), (16, 32), grain=.05)
        paintW = lambda u, v: mix(mix(on(wing, u), back, .3), breast, bars(v, 60, .6) * (1 if owl else 0))
        if fly:
            rows = []
            for i, (s, front, rear) in enumerate([(.0, -.17, .12), (.16, -.20, .16), (.34, -.20, .15), (.52, -.16, .15), (.70, -.08, .16), (.82, .0, .16)]): bone = ('wing' + n, 'tip' + n, min(1., max(0, (s - .26) / .16))); rows.append([((x * (.09 + s) * f, y0 + (.05 + .03 * np.sin(np.pi * k)) * f - .02 * f * k, (front + (rear - front) * k) * f), *bone) for k in np.linspace(0, 1, 6)])
            b.plate(rows, lambda u, v: mix(on(wing, u), breast, bars(v, 40, .5) * (1 if owl else 0)), (128, 200), 'root')
        else: b.tube([[x * .095 * f, *at(-.17, .06), .02 * f, .05 * f, 'root'], [x * .122 * f, *at(-.04, .04), .02 * f, .085 * f, 'root'], [x * .11 * f, *at(.14, .03), .018 * f, .07 * f, 'root'], [x * .05 * f, *at(.34, .02), .012 * f, .035 * f, 'root'], [x * .03 * f, *at(.42, .015), .003, .006, 'root']], 8, paintW, (96, 160), grain=.1, long=20)
    wide = .16 if fly else .07; tail = [[((s * (.03 + (wide - .03) * k) * f, at(.26 + .28 * k, .01)[0] + (.09 * f * k if comb else 0) - abs(s) * .012 * f, at(.26 + .28 * k, .01)[1]), 'tail') for s in np.linspace(-1, 1, 5)] for k in np.linspace(0, 1, 4)]; b.plate(tail, lambda u, v: mix(on(wing, u), breast, bars(v, 30, .5) * (1 if owl else 0)), (96, 128), 'tail')
    if comb: hy, hz = at(-.36, .13); red = lambda u, v: on(srgb(0x8e1f18), u); b.tube([[0, hy, hz + .05 * f, .004, .01 * f, 'head'], [0, hy + .03 * f, hz, .006, .035 * f, 'head'], [0, hy, hz - .05 * f, .004, .01 * f, 'head']], 6, red, (16, 16), grain=.05); hy, hz = at(-.40, .0); b.tube([[0, hy, hz, .008, .012 * f, 'head'], [0, hy - .05 * f, hz, .012 * f, .02 * f, 'head'], [0, hy - .07 * f, hz, .002, .003, 'head']], 6, red, (16, 16), (0, 0, 1), grain=.05)
    b.write(out, (1, .4))
def jobs(assets): return ['deer', 'crow', 'crow_fly', 'owl', 'owl_fly', 'hen']
def one(name, out, assets, data):
    if name == 'deer': return deer(out)
    crow = (0x17181c, 0x141518, 0x101012, 0x141414, 0x15161a); owl = (0x6d5f50, 0xb8ac98, 0xa89a50, 0x8a7f6c, 0x64574a); hen = (0x5f2d17, 0x7a3f20, 0xa88b50, 0xb09448, 0x542612)
    bird(out, name, *{'crow': (.46, crow), 'crow_fly': (.46, crow, True), 'owl': (.50, owl, False, True), 'owl_fly': (.50, owl, True, True), 'hen': (.44, hen, False, False, True)}[name])
