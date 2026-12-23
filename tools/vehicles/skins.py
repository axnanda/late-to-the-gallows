# Where every car rusts, stains, peels and keeps its dirt: one picture per car, worked out from its own sheet metal (gaps, arches, sills, gutters, screws), not painted.
# red = how soon it rusts, green = rust that ran down with the rain, blue = lacquer that lifts, alpha = dirt (.5 nothing special, less = washed by rain, more = thrown up or dried in).
# Reads VEH_TMP/<car>.glb (as kit.py writes them) -> assets/models/vehicles/skin_<car>.webp (1024 x 1024) and src/vehicles/skins.js. Run: python skins.py [van suv ...]
import json, os, struct, sys, numpy as np
from PIL import Image
from scipy import ndimage as nd
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(HERE + '/../..'); TMP = os.environ.get('VEH_TMP', '/tmp'); N = 1024
ORDER = ['van', 'pickup', 'suv', 'tractor', 'atv', 'trailer']
# arch: (z, height, radius) of every wheel opening. pts: places where water gets in (view, u, v, size in m, strength); view L R T F B with (z, y) (z, y) (z, x) (x, y) (x, y)
CARS = json.load(open(HERE + '/skins.json'))
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); add = lambda a, b: 1 - (1 - a) * (1 - np.clip(b, 0, 1))
def lattice(p, seed):  # smooth noise in space, 0..1
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * (3 - 2 * f); r = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1]); j = i + o; h = (j[..., 0] * 73856093 ^ j[..., 1] * 19349663 ^ j[..., 2] * 83492791 ^ seed * 2654435761) & 0xffffffff; h = (h ^ h >> 13) * 1274126177 & 0xffffffff; h = (h ^ h >> 16) & 0xffffff; w = np.prod(np.where(o, f, 1 - f), -1); r = r + w * h / 0xffffff
    return r
def noise(P, f, seed, n=3):
    a = 0; k = 0; w = 1.
    for i in range(n): a = a + w * lattice(P * f, seed + i * 17); k += w; w *= .5; f = np.asarray(f) * 2.03
    return a / k
patch = lambda P, f, seed, part=.33, soft=.10: ss(.5 + (.5 - part) * .42 - soft, .5 + (.5 - part) * .42 + soft, noise(P, f, seed))   # about `part` of the length is hit
def load(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); B = b[28 + n:]; names = [x['name'][5:] for x in j['nodes'] if x['name'].startswith('bone:')]
    def acc(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5121: 'u1', 5125: '<u4', 5123: '<u2'}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; return np.frombuffer(B, t, a['count'] * k, v.get('byteOffset', 0)).reshape(a['count'], k)
    m = next(m for m in j['meshes'] if m['name'] == 'lod0:car')['primitives'][0]; A = m['attributes']; return names, acc(A['POSITION']).astype(float), acc(A['NORMAL']).astype(float), acc(A['COLOR_0']) / 255., acc(A['JOINTS_0']).astype(int), acc(m['indices']).reshape(-1, 3).astype(int)
VIEW = [('L', 2, 1, 0, -1), ('R', 2, 1, 0, 1), ('T', 2, 0, 1, 1), ('F', 0, 1, 2, -1), ('B', 0, 1, 2, 1)]  # name, axis along u, axis along v, axis looked along, side
def draw(P, U, F, u, v, d, sg, box, s, w, h):  # z-buffer: position, unwrapped attributes
    Z = np.full((h, w), -1e9); I = np.full((h, w), -1); B1 = np.zeros((h, w)); B2 = np.zeros((h, w)); x = (P[:, u] - box[0]) * s; y = (P[:, v] - box[1]) * s; z = P[:, d] * sg
    for t, (a, b, c) in enumerate(F):
        x0, x1, x2, y0, y1, y2 = x[a], x[b], x[c], y[a], y[b], y[c]; k = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(k) < 1e-9: continue
        l, r, q, e = max(0, int(min(x0, x1, x2) - .5)), min(w - 1, int(max(x0, x1, x2) + .5)), max(0, int(min(y0, y1, y2) - .5)), min(h - 1, int(max(y0, y1, y2) + .5))
        if l > r or q > e: continue
        X, Y = np.meshgrid(np.arange(l, r + 1) + .5, np.arange(q, e + 1) + .5); p = ((X - x0) * (y2 - y0) - (x2 - x0) * (Y - y0)) / k; g = ((x1 - x0) * (Y - y0) - (X - x0) * (y1 - y0)) / k; ok = (p >= -.02) & (g >= -.02) & (p + g <= 1.02); zz = z[a] + (z[b] - z[a]) * p + (z[c] - z[a]) * g; sl = (slice(q, e + 1), slice(l, r + 1)); ok &= zz > Z[sl]
        Z[sl][ok] = zz[ok]; I[sl][ok] = t; B1[sl][ok] = p[ok]; B2[sl][ok] = g[ok]
    ok = I >= 0; f = F[np.maximum(I, 0)]; mix = lambda A: A[f[..., 0]] * (1 - B1 - B2)[..., None] + A[f[..., 1]] * B1[..., None] + A[f[..., 2]] * B2[..., None]; return ok, mix(P), mix(U), f[..., 0]
SMALL = {'tractor': (0, 0), 'atv': (.5, 0), 'trailer': (0, .5)}  # these three share one picture
def save(a, f): Image.fromarray(np.round(a).astype('u1'), 'RGBA').save(f, quality=80, alpha_quality=60, method=6, exact=True); print(os.path.basename(f), os.path.getsize(f), 'bytes')
from kit import MATS; SHELL = MATS['shell']['i']  # moulded plastic keeps dirt and stains too, but never rusts (the shader sees to that)
def make(car, look=None):
    q = CARS[car]; seed = q['seed']; names, P, Nn, C, J, F = load(TMP + '/' + car + '.glb'); paint = (J[F[:, 0], 1] < 2) | (J[F[:, 0], 1] == SHELL); F = F[paint]; V = P[F].reshape(-1, 3); lo, hi = V.min(0) - .03, V.max(0) + .03; L, H, W = hi[2] - lo[2], hi[1] - lo[1], hi[0] - lo[0]
    s = min(N / L, 340 / H); hs = int(H * s) + 1; rest = N - 2 * hs - 4; sf = min(511 / W, rest / (2 * H)); st = min(511 / L, rest / W); size = dict(L=(int(L * s), hs), R=(int(L * s), hs), T=(int(L * st), int(W * st)), F=(int(W * sf), int(H * sf)), B=(int(W * sf), int(H * sf))); at = dict(L=(0, 0), R=(0, hs + 2), T=(0, 2 * hs + 4), F=(513, 2 * hs + 4), B=(513, 2 * hs + 4 + rest // 2)); out = np.zeros((N, N, 4)); out[..., 3] = .5; tab = []
    K = lambda k, d=0: q.get(k, d); ybot = P[F].reshape(-1, 3)[:, 1].min()
    for name, u, v, d, sg in VIEW:
        w, h = size[name]; k = s if name in 'LR' else st if name == 'T' else sf; box = (lo[u], lo[v]); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); face = F[fn[:, d] * sg > 1e-12]; ok, X, A, f0 = draw(P, np.column_stack([C, Nn]), face, u, v, d, sg, box, k, w, h); px = 1 / k; ox, oy = at[name]; tab.append([k / N, k / N, (ox - box[0] * k) / N, (oy - box[1] * k) / N])
        if not ok.any(): continue
        # what is not sheet metal takes its values from the nearest that is
        ix = nd.distance_transform_edt(~ok, return_distances=False, return_indices=True); X = X[ix[0], ix[1]]; A = A[ix[0], ix[1]]; bone = J[f0, 0][ix[0], ix[1]]; edge = A[..., 1]; gap = (edge > .5) | ~ok; gap[:-1] |= bone[:-1] != bone[1:]; gap[:, :-1] |= bone[:, :-1] != bone[:, 1:]; g = nd.distance_transform_edt(~gap) * px; Y = X[..., 1]; z = X[..., 2]; low = ss(.95, .35, Y); r = np.zeros((h, w)); uu, vv = np.meshgrid((np.arange(w) + .5) * px + box[0], (np.arange(h) + .5) * px + box[1])
        side = name in 'LR'; up = name == 'T'
        r = add(r, np.exp(-g / .010) * patch(X, 2.3, seed, K('seams', .25)) * (.25 + .75 * low) * K('edge', .7))                                   # along the seams, more the lower they are
        for az, ay, ar in K('arch', []):                                                                                                        # round the wheels: the rear lower quarter first, where the grit lands
            if not side: continue
            e = np.hypot(Y - ay, z - az) - ar; ang = np.arctan2(Y - ay, z - az); tail = .35 + .65 * np.exp(-((ang - .35) / .75) ** 2); r = add(r, np.exp(-np.maximum(e, 0) / .040) * (e > -.03) * patch(X, 4.1, seed + 3, K('archpart', .45)) * tail * K('arches', .9)); r = add(r, np.exp(-np.maximum(e, 0) / .11) * (e > -.03) * patch(X, 9., seed + 4, .22) * tail * .7 * K('arches', .9))
        b = np.where(ok, vv, 1e9).min(0) if side else None                                                                                       # the sill and the feet of the doors
        if side: b = nd.minimum_filter1d(np.where(b > 1e8, ybot, b), 9); hh = vv - b[None]; r = add(r, np.exp(-np.maximum(hh, 0) / .050) * patch(X, 2.9, seed + 7, K('sillpart', .4)) * K('sill', .85)); foot = np.exp(-g / .035) * ss(.35, .02, hh); r = add(r, foot * patch(X, 5.3, seed + 9, .30) * K('feet', .8)); r = add(r, ss(.34, .05, hh) * ss(.70, .80, noise(X, 13., seed + 11)) * .8 * K('blister', .7))
        for y0, z0, z1, a in K('gutter', []):
            if side: r = add(r, np.exp(-np.abs(Y - y0) / .014) * ss(z0, z0 + .05, z) * ss(z1, z1 - .05, z) * patch(X, 3.3, seed + 13, .35) * a)
        rng = np.random.default_rng(seed * 100 + VIEW.index((name, u, v, d, sg)))
        if name == 'F' or up:                                                                                                                    # stones thrown up by the car ahead
            zf = K('lip', lo[2] + .2); near = ss(zf + .75, zf, z) if up else ss(1.35, .8, Y); n = int(K('chips', 120) * (1.5 if up else 1)); cx, cy = rng.integers(0, w, n), rng.integers(0, h, n); keep = rng.random(n) < near[cy, cx]
            for x, y in zip(cx[keep], cy[keep]): r[y, x] = max(r[y, x], rng.uniform(.5, 1)); (x + 1 < w and rng.random() < .3) and r.__setitem__((y, x + 1), .7)
        if up: r = add(r, np.exp(-np.abs(z - K('lip', -9)) / .018) * patch(X, 3.7, seed + 15, K('lippart', .3)) * K('lips', .8))
        for vn, pu, pv, size_, a in K('pts', []):
            if vn != name: continue
            e = np.hypot(uu - pu, vv - pv) + (noise(X, 40., seed + 19) - .5) * size_ * .9; r = add(r, ss(size_ * 1.3, size_ * .4, e) * a)
        # rust that ran down
        col = np.clip(lattice(np.stack([uu * 85, vv * .7, uu * 0 + seed], -1), 5) * 1.9 - .65, 0, 1); src = ss(.42, .75, r); gr = np.zeros((h, w))
        if not up:
            acc = np.zeros(w); fall = np.exp(-px / (.05 + .28 * lattice(np.stack([uu[0] * 60, uu[0] * 0, uu[0] * 0 + seed], -1), 6)))
            for y in range(h - 1, -1, -1): acc = np.maximum(acc * fall, src[y] * col[y]); gr[y] = acc
            gr = nd.gaussian_filter1d(gr, .8, axis=1)
        # lacquer that lifts: islands on what looks at the sky
        pe = np.zeros((h, w)); py = K('peel', 0)
        if py: sun = ss(.25, .85, A[..., 5]) if not side else ss(.35, .75, A[..., 5]) * .8 + ss(.12, .0, np.abs(vv - K('belt', 9)) ) * .4; pe = np.clip(noise(X, 1.7, seed + 23, 5) * 1.0 + (py - .5) * .62, 0, 1) * sun
        # dirt: rain washes streaks from the glass and the trims down, wheels throw it back and up, it dries in along the seams
        a = .5 + (lattice(np.stack([uu * 46, vv * 1.3, uu * 0 + seed], -1), 8) - .5) * .20 * (0 if up else 1) + (lattice(np.stack([uu * 17, vv * .9, uu * 0 + seed], -1), 9) - .5) * .20 + (noise(X, 1.5, seed + 29) - .5) * .30; a += np.exp(-g / .012) * .16
        for az, ay, ar in K('arch', []):
            if side: dz = z - az - ar * .75; fan = ss(-.05, .1, dz) * np.exp(-np.maximum(dz, 0) / .55) * ss(1.15 - dz * .2, .55, Y); a += fan * (.18 + .42 * ss(.52, .74, noise(X, 21., seed + 31)))
        a += low * (.05 + .22 * ss(.55, .75, noise(X, 27., seed + 37))) if not up else 0
        sl = (slice(oy, oy + h), slice(ox, ox + w)); out[sl] = np.clip(np.stack([r * K('rust', 1), gr * K('stain', 1), pe, a], -1), 0, 1)
        out[oy + h:oy + h + 2, ox:ox + w] = out[oy + h - 1, ox:ox + w]
        print('  %s %s %d x %d, %.1f mm to a pixel, rust potential over .5: %.2f %% of the sheet' % (car, name, w, h, px * 1000, 100 * (r * K('rust', 1) > .5)[ok].mean()))
    a = np.round(out * 255).astype('u1'); a[..., 3] = np.maximum(a[..., 3] // 6 * 6, 6); f = ROOT + '/assets/models/vehicles/skin_%s.webp' % car; save(a, f) if car not in SMALL else np.save(TMP + '/skin_%s.npy' % car, a[:N // 2 * 2, :N // 2 * 2].reshape(N // 2, 2, N // 2, 2, 4).mean((1, 3)))
    if look: Image.fromarray(np.concatenate([a[::-1, :, :3], np.repeat(a[::-1, :, 3:], 3, 2)], 1)).save(look)
    k, dx, dy = (.5, *SMALL[car]) if car in SMALL else (1, 0, 0); return [[round(float(x), 6) for x in (r[0] * k, r[1] * k, r[2] * k + dx, r[3] * k + dy)] for r in tab]
if __name__ == '__main__':
    p = ROOT + '/src/vehicles/skins.js'; old = {}
    if os.path.exists(p): t = open(p).read(); old = json.loads(t[t.index('VIEWS = ') + 8:t.rindex(';')])
    do = [a for a in sys.argv[1:] if a in CARS] or ORDER; look = next((a for a in sys.argv[1:] if a.endswith('.jpg')), None)
    for c in do: old[c] = make(c, look)
    if any(c in SMALL for c in do):
        a = np.zeros((N, N, 4)); a[..., 3] = 126
        for c, (x, y) in SMALL.items():
            if os.path.exists(TMP + '/skin_%s.npy' % c): a[int(y * N):int(y * N) + N // 2, int(x * N):int(x * N) + N // 2] = np.load(TMP + '/skin_%s.npy' % c)
        save(a, ROOT + '/assets/models/vehicles/skin_small.webp')
    files = [c for c in ORDER if c not in SMALL] + ['small']; open(p, 'w').write('// Written by tools/vehicles/skins.py: which part of a car\'s skin picture shows which side of it. [scale u, scale v, shift u, shift v] for left, right, top, front, back.\nexport const SKINS = ' + json.dumps(files) + ', SKIN_OF = ' + json.dumps({c: files.index('small' if c in SMALL else c) for c in ORDER}) + ';\nexport const VIEWS = {\n' + ',\n'.join('  "%s": %s' % (k, json.dumps(old[k])) for k in ORDER if k in old) + '\n};\n')
