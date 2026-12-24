"""The painter of the smithy: lays the skins of a Forge into one picture and paints them point by point: what it is made of, how the years and the hands went over it. Colour (linear inside), roughness, metal, and a height that becomes the normals."""
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.spatial import cKDTree
from pathlib import Path
from forge import step, unit
# ---- noise in space
def _h(i, j, k, s): n = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffffff).astype(np.float32) / 16777215.
def noise(p, f, s=0):
    q = p * np.asarray(f, np.float32) + 1000.; i = np.floor(q).astype(np.int64); t = (q - i).astype(np.float32); t = t * t * (3 - 2 * t); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + _h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c, s) * (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
    return r
def fbm(p, f, n=4, s=0, k=.5): r = 0; a = 1.; t = 0.; f = np.broadcast_to(np.asarray(f, float), (3,)); return sum(noise(p, f * 2 ** i, s + i * 7) * k ** i for i in range(n)) / sum(k ** i for i in range(n))
def cells(p, f, s=0):
    """distance to the nearest of loose points, 0..1, and that point's own number"""
    q = p * f + 1000.; i = np.floor(q).astype(np.int64); best = np.full(len(p), 9., np.float32); own = np.zeros(len(p), np.float32)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1): j = i + [a, b, c]; o = np.stack([_h(j[:, 0], j[:, 1], j[:, 2], s + k) for k in range(3)], 1); d = np.linalg.norm(j + o - q, axis=1); z = d < best; best[z] = d[z]; own[z] = _h(j[:, 0], j[:, 1], j[:, 2], s + 9)[z]
    return best, own
def scratches(p, s, n=140, r=(.02, .16), wide=.00035):
    """long thin lines over the outside, each a plane through the thing, seen only for a stretch"""
    g = np.random.default_rng(s); lo, hi = p.min(0), p.max(0); out = np.zeros(len(p), np.float32)
    for _ in range(n):
        c = p[g.integers(len(p))]; m = unit(g.normal(size=3) * [.5, 1.2, .7]); l = g.uniform(*r) * .5; w = wide * g.uniform(.25, 1.1); d = p - c; near_ = (np.abs(d @ m) < w * 2) & ((d * d).sum(1) < l * l)
        if near_.any(): e = d[near_]; out[near_] = np.maximum(out[near_], np.clip(1.6 - np.abs(e @ m) / w, 0, 1) * np.clip(2 - 2 * np.linalg.norm(e, axis=1) / l, 0, 1) * g.uniform(.25, 1.))
    return out
lin = lambda c: np.where(np.asarray(c, float) <= .04045, np.asarray(c, float) / 12.92, ((np.asarray(c, float) + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
FONT = next((str(p) for p in Path('/usr/share/fonts').rglob('*') if p.name in ('LiberationSansNarrow-Bold.ttf', 'DejaVuSansCondensed-Bold.ttf', 'LiberationSans-Bold.ttf', 'DejaVuSans-Bold.ttf')), None)
STEEL = np.array([.52, .50, .47])
def paint_kind(kind, a):
    """a: p, n, e (metres to an outer edge), c (metres to where it meets another body), h (hands, 0..1), g (the way of the grain), id (a number of the body), seed. Returns colour, rough, metal, height"""
    p, n, e, c, h, sd = a['p'], a['n'], a['e'], a['c'], a['h'], a['seed']; N = len(p); q = p + a['id'][:, None] * [1.7, .9, 2.3]; name, *arg = kind.split(':'); big = fbm(q, 22, 4, 1); mid = fbm(q, 130, 3, 2); fine = noise(q, 900, 3); hair = noise(q, 2600, 4); one = np.ones(N)
    # how far the coat is off: at edges first, unevenly, where hands and slings rub more; along long lines
    age = float(arg[-1]) if arg and arg[-1].replace('.', '').isdigit() else 1.; rub = (.00038 + .0016 * step(.52, .85, big) ** 1.5 + .0016 * h) * age; edge = step(rub * 1.25 + 1e-6, rub * .25, e + (mid - .5) * .0011 * age); lines = a['scr'] * step(.35, .7, fbm(q, 14, 2, 5)) * min(1.2, age); dirt = np.maximum(step(.0030, .0002, c) * (.55 + .45 * big), 0)
    if name in ('black', 'blue', 'park', 'grey', 'green', 'anod', 'yellow', 'red', 'orange', 'paint', 'tan'):
        if name == 'blue':                                                                             # polished and blued: deep, a little violet, goes brown and then white where it is touched
            base = np.array([.020, .022, .028]) * (.75 + .5 * big)[:, None]; brown = step(.45, .8, fbm(q, 40, 3, 11))[:, None] * .5; base = base * (1 - brown) + np.array([.050, .034, .024]) * brown; r = .29 + .12 * mid + .02 * fine; hgt = (fbm(q, (1100, 1100, 60) if a['g'][0, 2] > .5 else 500, 2, 12) - .5) * 1.5e-6; me = .92 * one; bare = np.maximum(edge * .9, lines * .7)
        elif name == 'park' or name == 'black' or name == 'grey':                                      # phosphate or oven paint: dull, fine-grained
            t = {'park': [.050, .051, .048], 'black': [.022, .0225, .024], 'grey': [.13, .13, .128]}[name]; base = np.array(t) * (.72 + .56 * big)[:, None] * (.95 + .10 * hair)[:, None]; r = .54 + .16 * mid - .16 * h; hgt = (hair - .5) * 3e-6 + (fine - .5) * 6e-6; me = (.62 if name == 'park' else .45) * one; bare = np.maximum(edge * .85, lines * .75)
        elif name == 'anod': base = np.array([.026, .027, .030]) * (.85 + .3 * big)[:, None]; r = .40 + .10 * mid; hgt = (hair - .5) * 5e-6; me = .8 * one; bare = np.maximum(edge * .8, lines * .7)
        else:                                                                                          # thick paint on steel: chips with a step at the rim, primer at their edge
            t = {'green': [.060, .072, .038], 'yellow': [.62, .36, .022], 'red': [.36, .028, .018], 'orange': [.58, .16, .02], 'tan': [.30, .235, .150], 'paint': [float(v) for v in arg[0].split(',')] if arg else [.3, .3, .3]}[name]; base = np.array(t) * (.82 + .36 * big)[:, None]; fade = step(.4, .9, n[:, 1])[:, None] * .22; base = base * (1 - fade) + (base.mean(1, keepdims=True) * .4 + base * .75) * fade; d1, _ = cells(q, 260, 21); chip = step(.46, .40, d1) * step(.60, .74, fbm(q, 60, 3, 23)) * step(.014, .002, e) * min(1., age); r = .42 + .18 * mid + .08 * fine; hgt = (noise(q, 700, 24) - .5) * 2.2e-5 + (hair - .5) * 4e-6; me = 0 * one; bare = np.clip(np.maximum(np.maximum(edge, chip), lines * .6), 0, 1); prim = step(.05, .45, bare) * step(.95, .55, bare); base = base * (1 - prim[:, None]) + np.array([.10, .045, .03]) * prim[:, None]
        bare = np.clip(bare, 0, 1); b = bare[:, None]; st = STEEL * (.66 + .30 * mid + .04 * hair)[:, None]; rust = step(.62, .80, fbm(q, 70, 4, 31)) * bare * (.6 if name != 'anod' else 0) * min(1.3, age); st = st * (1 - rust[:, None]) + np.array([.115, .045, .018]) * (.6 + .8 * fine)[:, None] * rust[:, None]
        col = base * (1 - b) + st * b; r = r * (1 - bare) + (.36 + .08 * fine + .35 * rust) * bare; me = me * (1 - bare) + (1 - .75 * rust) * bare; hgt = hgt - bare * 2.2e-5 * (1 if name not in ('blue', 'anod') else .25) + rust * (fine - .5) * 2e-5
    elif name in ('steel', 'bright'):                                                                  # bare, ground or drawn, with old rust in the pores
        dirn = (60, 2400, 2400) if abs(a['g'][0, 0]) > .5 else (2400, 2400, 60) if abs(a['g'][0, 2]) > .5 else (2400, 60, 2400); drawn = fbm(q, dirn, 2, 41); t = STEEL * (.80 if name == 'steel' else 1.05); stain = step(.50, .78, fbm(q, 35, 4, 42)) * (.65 if name == 'steel' else .15) * age; col = t * (.72 + .28 * mid + .10 * (drawn - .5))[:, None]; col = col * (1 - stain[:, None] * .75) + np.array([.085, .040, .020]) * stain[:, None] * .75; r = .32 + .20 * mid + .07 * drawn + .25 * stain - .10 * step(.002, .0003, e); me = 1 - .6 * stain; hgt = (drawn - .5) * 3e-6 - stain * fine * 1.5e-5 - lines * 1.2e-5
    elif name == 'forged':                                                                             # scale from the fire, dents, bright only where it works
        d1, _ = cells(q, 110, 51); col = np.array([.050, .049, .050]) * (.6 + .8 * big)[:, None]; r = .50 + .2 * mid; me = .7 * one; hgt = (big - .5) * 1.6e-4 + (d1 - .5) * 4e-5 + (fine - .5) * 2e-5; bare = np.clip(np.maximum(edge * 1.1, lines), 0, 1); rust = step(.52, .75, fbm(q, 45, 4, 52)); col = col * (1 - .6 * rust[:, None]) + np.array([.13, .055, .024]) * .6 * rust[:, None]; me = me * (1 - .7 * rust); col = col * (1 - bare[:, None]) + STEEL * (.6 + .4 * mid)[:, None] * bare[:, None]; r = r * (1 - bare) + .30 * bare; me = np.maximum(me, bare)
    elif name == 'brass': col = np.array([.60, .40, .155]) * (.62 + .45 * mid)[:, None]; t = step(.45, .8, big)[:, None] * .5; col = col * (1 - t) + np.array([.20, .11, .045]) * t; r = .26 + .22 * mid; me = one.copy(); hgt = (fine - .5) * 5e-6 - lines * 8e-6
    elif name in ('poly', 'stipple', 'rubber', 'olive', 'coyote'):                                     # moulded: grain of the mould, greyed and polished where it is held
        t = {'poly': [.030, .030, .031], 'stipple': [.028, .028, .029], 'rubber': [.020, .020, .020], 'olive': [.062, .068, .040], 'coyote': [.21, .155, .095]}[name]; col = np.array(t) * (.86 + .28 * big)[:, None]; r = (.60 if name != 'rubber' else .82) + .10 * mid; hgt = (hair - .5) * 1.6e-5 + (fine - .5) * 1.4e-5
        if name == 'stipple': d1, _ = cells(q, 620, 61); hgt = hgt + step(.55, .15, d1) * 2.0e-4; col = col * (.8 + .35 * step(.5, .2, d1))[:, None]
        me = 0 * one; rubd = np.clip(edge * .55 + h * .55 * step(.3, .7, mid), 0, 1); col = col * (1 + 1.1 * rubd[:, None] * edge[:, None]) + .010 * lines[:, None]; r = r - .22 * rubd; hgt = hgt * (1 - .6 * rubd) - lines * 2.0e-5
    elif name in ('walnut', 'ash', 'birch'):                                                           # wood: rings cut slantwise, pores along the grain, oil and dirt of hands
        g = a['g'][0]; al = p @ g; u = unit(np.cross(g, [0.31, .9, .2])); v = np.cross(g, u); W = np.stack([p @ u, p @ v, al], 1) + a['id'][:, None] * [.13, .21, .4]; wob = fbm(W, (16, 16, 2.6), 3, 71) - .5; ring = np.sqrt((W[:, 0] + .055 + .035 * wob) ** 2 + (W[:, 1] * .8 + .030 + .03 * wob) ** 2) * {'walnut': 260, 'ash': 330, 'birch': 210}[name] + 2.2 * fbm(W, (30, 30, 1.4), 2, 72); fr = ring - np.floor(ring); late = fr ** 3 * step(1., .94, fr); pore = step(.60, .82, noise(W, (2100, 2100, 85), 73)) * (.35 + .65 * step(.6, 0, fr)); fib = fbm(W, (1300, 1300, 26), 3, 74)
        lo, hi = {'walnut': ([.150, .072, .034], [.052, .023, .012]), 'ash': ([.33, .215, .118], [.19, .105, .050]), 'birch': ([.40, .25, .13], [.27, .15, .072])}[name]; t = np.clip(late * .75 + .55 * (fib - .5) + .25 * (big - .4), 0, 1)[:, None]; col = np.array(lo) * (1 - t) + np.array(hi) * t; col = col * (1 - .60 * pore[:, None]) * (.82 + .30 * big)[:, None]; grime = np.clip(h * .75 * step(.25, .7, mid) + .35 * step(.62, .85, fbm(q, 9, 3, 75)), 0, 1)[:, None]; col = col * (1 - .55 * grime) + np.array([.030, .017, .010]) * .45 * grime
        d1, _ = cells(q, 55, 76); dent = step(.22, .05, d1) * step(.55, .7, fbm(q, 20, 2, 77)); r = .46 + .16 * mid - .16 * h + .12 * pore; me = 0 * one; hgt = -pore * 3.2e-5 + (fib - .5) * 1.6e-5 - late * 1.2e-5 - dent * 2.2e-4 - lines * 5e-5; pale = np.clip(edge * .5 + lines * .5, 0, 1)[:, None]; col = col * (1 - pale) + col * 1.7 * pale
    elif name in ('cord', 'web', 'tape', 'leather'):
        t = {'cord': [.075, .078, .055], 'web': [.040, .042, .036], 'tape': [.030, .030, .030], 'leather': [.085, .042, .020]}[name]; uv = a['uv']; col = np.array(t) * (.75 + .5 * big)[:, None]; me = 0 * one
        if name == 'leather': d1, _ = cells(q, 700, 81); hgt = -step(.35, .75, d1) * 3e-5 + (mid - .5) * 1.2e-4; r = .55 + .15 * mid - .15 * h; col = col * (1 - .3 * h[:, None])
        else: k = {'cord': 1400., 'web': 1100., 'tape': 2600.}[name]; w = np.abs(np.sin(uv[:, 0] * k + (uv[:, 1] * k if name == 'cord' else 0))) * np.abs(np.sin(uv[:, 1] * k + np.pi / 2 * (np.sin(uv[:, 0] * k) > 0))); hgt = w * (1.6e-4 if name != 'tape' else 2.5e-5); r = .90 - .1 * w * h; col = col * (.55 + .6 * w)[:, None]
    elif name == 'dark': col = np.full((N, 3), .004); r = .9 * one; me = 0 * one; hgt = 0 * one
    else: raise ValueError(kind)
    k = dirt[:, None] * (.62 if name not in ('dark',) else 0); col = col * (1 - k) + np.array([.018, .015, .012]) * k; r = r * (1 - k[:, 0]) + .85 * k[:, 0]; me = me * (1 - .8 * k[:, 0]); return col, np.clip(r, .08, 1), np.clip(me, 0, 1), hgt
# ---- the picture
def layout(ch, size, pad):
    """every skin a rectangle, the largest first, on shelves; the scale that just fits"""
    wh = []
    for c in ch:
        w, h = c['UV'].max(0); c['turned'] = h > w; wh.append((max(w, h) * c['seen'], min(w, h) * c['seen']))
    wh = np.array(wh); order = np.lexsort((-wh[:, 0], -np.round(wh[:, 1], 4)))
    def put(sc):
        sky = [(0, 0, size)]; at = {}                                                                 # the skyline: x, y, width
        for i in order:
            w, h = int(np.ceil(wh[i, 0] * sc)) + 2 * pad, int(np.ceil(wh[i, 1] * sc)) + 2 * pad; best = None
            if w > size: return None
            for k in range(len(sky)):
                x = sky[k][0]
                if x + w > size: break
                y = 0; j = k; left = w
                while left > 0: y = max(y, sky[j][1]); left -= sky[j][2]; j += 1
                if y + h <= size and (best is None or (y + h, x) < best[:2]): best = (y + h, x, y)
            if best is None: return None
            _, x, y = best; at[i] = (x + pad, y + pad); new = []
            for a, b, c in sky:
                if a + c <= x or a >= x + w: new.append((a, b, c)); continue
                if a < x: new.append((a, b, x - a))
                if a + c > x + w: new.append((x + w, b, a + c - x - w))
            new.append((x, y + h, w)); new.sort(); sky = []
            for q in new:
                if sky and sky[-1][1] == q[1]: sky[-1] = (sky[-1][0], q[1], sky[-1][2] + q[2])
                else: sky.append(q)
        return at
    lo, hi = 50., 20000.
    for _ in range(18):
        m = (lo * hi) ** .5
        if put(m): lo = m
        else: hi = m
    return put(lo), lo
def raster(size, UV, F):
    """which triangle covers a dot, and where in it"""
    tri = np.full((size, size), -1, np.int32); ba = np.zeros((size, size, 2), np.float32)
    for grow in (.75, 0.):                                                                            # a little too large first, so that no dot at a rim stays empty
        for t, f in enumerate(F):
            a, b, c = UV[f]; d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
            if abs(d) < 1e-9: continue
            x0, y0 = np.maximum(np.floor(UV[f].min(0) - grow - .5).astype(int), 0); x1, y1 = np.minimum(np.ceil(UV[f].max(0) + grow + .5).astype(int), size - 1); X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); v = ((X - a[0]) * (c[1] - a[1]) - (Y - a[1]) * (c[0] - a[0])) / d; w = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / d; u = 1 - v - w; hgt = [abs(d) / max(np.linalg.norm(q), 1e-9) for q in (c - b, c - a, b - a)]; m = (u * hgt[0] > -grow - 1e-4) & (v * hgt[1] > -grow - 1e-4) & (w * hgt[2] > -grow - 1e-4)
            if grow: m &= tri[y0:y1 + 1, x0:x1 + 1] < 0
            s = tri[y0:y1 + 1, x0:x1 + 1]; s[m] = t; z = ba[y0:y1 + 1, x0:x1 + 1]; z[m] = np.stack([v[m], w[m]], 1)
    return tri, ba
def paint(F_, size=2048, seed=1, say=print):
    ch = F_.charts; pad = max(2, size // 512); at, sc = layout(ch, size, pad); V = []; Fa = []; k = 0
    for i, c in enumerate(ch):
        uv = c['UV'] * c['seen'] * sc; uv = uv if not c['turned'] else np.stack([c['UV'][:, 1].max() * c['seen'] * sc - uv[:, 1], uv[:, 0]], 1); c['at'] = uv + at[i]; V.append(c['at']); Fa.append(c['F'] + k); k += len(uv)
    UV = np.concatenate(V); F = np.concatenate(Fa); P = np.concatenate([c['P'] + F_.pieces[c['piece']] * 0 for c in ch]); N = np.concatenate([c['N'] for c in ch]); UM = np.concatenate([c['UV'] for c in ch]); which = np.concatenate([np.full(len(c['F']), i) for i, c in enumerate(ch)])
    tri, ba = raster(size, UV, F); on = tri >= 0; T = tri[on]; b = ba[on]; w = np.stack([1 - b.sum(1), b[:, 0], b[:, 1]], 1)[..., None]; p = (P[F[T]] * w).sum(1); n = unit((N[F[T]] * w).sum(1)); um = (UM[F[T]] * w).sum(1); C = which[T]; say(f'{len(F)} triangles, {len(ch)} skins, {sc:.0f} dots a metre, {on.mean():.0%} of the picture used')
    if F_.edges:
        dense = []
        for e, b_ in F_.edges:
            l = np.linalg.norm(np.diff(e, axis=0), axis=1); m = np.maximum(1, (l / .0004).astype(int)); r = np.repeat(np.arange(len(l)), m); f = (np.arange(m.sum()) - np.repeat(np.cumsum(m) - m, m)) / np.repeat(m, m); dense.append(e[r] + (e[r + 1] - e[r]) * f[:, None])
        ep = np.concatenate(dense); d, _ = cKDTree(ep).query(p, distance_upper_bound=.02, workers=2); e = np.where(np.isfinite(d), d, .02)
    else: e = np.full(len(p), .02)
    bod = np.array([c['body'] for c in ch])[C]; near_ = np.full(len(p), .01); g = np.random.default_rng(3); pick = g.permutation(len(p))[:min(len(p), 260000)]; tr = cKDTree(p[pick]); d, j = tr.query(p + n * .0004, k=6, distance_upper_bound=.004, workers=2); other = np.isfinite(d) & (bod[pick][np.minimum(j, len(pick) - 1)] != bod[:, None]); near_ = np.where(other, d, .01).min(1)
    h = np.zeros(len(p))
    for c, r, s in F_.hands: h = np.maximum(h, s * step(r, r * .35, np.linalg.norm(p - c, axis=1)))
    col = np.zeros((len(p), 3)); ro = np.ones(len(p)); me = np.zeros(len(p)); hg = np.zeros(len(p)); scr = scratches(p, seed + 5, wide=max(.00035, .9 / sc)); keys = [(c['kind'], tuple(np.round(c['grain'], 3))) for c in ch]
    for key in dict.fromkeys(keys):
        m = np.array([q == key for q in keys])[C]
        if m.any(): col[m], ro[m], me[m], hg[m] = paint_kind(key[0], dict(p=p[m].astype(np.float32), n=n[m], e=e[m], c=near_[m], h=h[m], g=np.array([key[1]]), id=bod[m].astype(np.float32), uv=um[m], seed=seed, scr=scr[m]))
    for text, a, rt, up, hi, dep, fil in F_.marks:                                                    # letters struck into the metal, some with paint in them
        f = ImageFont.truetype(FONT, 64); x0, y0, x1, y1 = f.getbbox(text); im = Image.new('L', (x1 - x0 + 8, y1 - y0 + 8)); ImageDraw.Draw(im).text((4 - x0, 4 - y0), text, 255, f); q = np.asarray(im) / 255.; s_ = hi / q.shape[0]; out = np.cross(rt, up); d = p - a; X = (d @ rt) / s_ + q.shape[1] / 2; Y = q.shape[0] / 2 - (d @ up) / s_; m = (np.abs(d @ out) < .004) & ((n @ out) > .7) & (X >= 0) & (Y >= 0) & (X < q.shape[1] - 1) & (Y < q.shape[0] - 1); k = q[Y[m].astype(int), X[m].astype(int)]; hg[m] += k * dep
        if fil is not None: keep = k * (.45 + .55 * (fbm(p[m], 300, 2, 91) > .42)); col[m] = col[m] * (1 - keep[:, None]) + np.array(fil) * keep[:, None]; me[m] *= 1 - keep; ro[m] = ro[m] * (1 - keep) + .6 * keep
        else: col[m] *= (1 - .45 * k)[:, None]
    for a, rt, up, wd, hi, lean, pit in F_.checks:
        out = np.cross(rt, up); d = p - a; X = d @ rt; Y = d @ up + X * lean; m = (n @ out) > .05; rim = np.maximum(np.maximum(np.abs(X) - wd / 2, np.abs(Y) - hi / 2), (np.abs(X) / (wd / 2) + np.abs(Y) / (hi / 2) - 1.62) * .010); q = m & (rim < .0012)
        u, v = (X[q] * .5 + Y[q] * .87) / pit * np.pi, (X[q] * .5 - Y[q] * .87) / pit * np.pi; cut = np.minimum(np.abs(np.sin(u)), np.abs(np.sin(v))); r = rim[q]; inn = r < -.0008; line_ = np.abs(r) < .0008; worn = 1 - .55 * step(.55, .8, fbm(p[q], 60, 3, 95)); g_ = np.where(inn, step(.45, .0, cut) * worn, np.where(line_, .9, 0)); hg[q] -= g_ * 2.6e-4; col[q] *= (1 - .55 * g_)[:, None]; ro[q] = np.clip(ro[q] + .12 * g_, 0, 1)
    H = np.zeros((size, size)); H[on] = hg; cid = np.full((size, size), -1); cid[on] = C; dens = np.zeros((size, size)); dens[on] = np.array([c['seen'] for c in ch])[C] * sc
    def slope(ax):
        a, b_ = np.roll(H, -1, ax), np.roll(H, 1, ax); A, B_ = np.roll(cid, -1, ax) == cid, np.roll(cid, 1, ax) == cid; return (np.where(A, a, H) - np.where(B_, b_, H)) / np.maximum(A.astype(int) + B_, 1) * dens
    sx, sy = slope(1), slope(0); nn = unit(np.stack([-sx, sy, np.ones_like(sx)], -1))                  # green looks up in the picture
    rgb = np.zeros((size, size, 3)); rgb[on] = srgb(np.clip(col, 0, 1)); orm = np.ones((size, size, 3)); orm[on] = np.stack([np.clip(.45 + .55 * step(0, .0032, near_), 0, 1), ro, me], 1); nm = nn * .5 + .5; nm[~on] = [.5, .5, 1]
    from scipy.ndimage import distance_transform_edt
    _, ix = distance_transform_edt(~on, return_indices=True); rgb, orm, nm = (x[ix[0], ix[1]] for x in (rgb, orm, nm)); u8 = lambda x: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('u1')); return UV / size, u8(rgb), u8(nm), u8(orm), sc
