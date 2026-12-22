# Builds the game's ground from public elevation data (USGS 3DEP through the AWS terrain tiles).
# Usage: python tools/terrain.py <folder holding H15.npz and H12.npy>
import sys, json, heapq, numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
src = sys.argv[1]; z = np.load(src + '/H15.npz'); H, mpp = z['H'], float(z['mpp'])
N, CELL = 1025, 2.0; HALF = (N - 1) * CELL / 2; CX, CY = 640, 1400          # map centre, in z15 pixels
xs = np.arange(N) * CELL - HALF; X, Z = np.meshgrid(xs, xs)                  # x east, z south
h = map_coordinates(gaussian_filter(H, .8), [CY + Z / mpp, CX + X / mpp], order=3)
rng = np.random.default_rng(7)
def noise(s, seed):
    a = np.random.default_rng(seed).normal(size=(N, N)); a = gaussian_filter(a, s, mode='wrap'); return a / a.std()
slope = np.hypot(*np.gradient(h, CELL))
h += noise(9, 1) * .55 + noise(3.5, 2) * .16 * (1 + 2 * np.clip(slope, 0, 1)) + noise(1.4, 3) * .04
top = (np.hypot(X - 20, Z + 330) < 150); i = np.argmax(np.where(top, h, -1e9)); ti = np.unravel_index(i, h.shape)
start = (float(xs[ti[1]]), float(xs[ti[0]])); print('hilltop', start, h[ti])
site = (float(sys.argv[2]), float(sys.argv[3])) if len(sys.argv) > 3 else (-80., 400.)
# step toward the edge until the enemy site can be seen
for t in np.arange(0, .3, .01):
    q = (start[0] + t * (site[0] - start[0]), start[1] + t * (site[1] - start[1])); f = np.linspace(0, 1, 300); at = lambda x, z_: map_coordinates(gaussian_filter(h, 2), [(np.atleast_1d(z_) + HALF) / CELL, (np.atleast_1d(x) + HALF) / CELL], order=1)
    G = at(q[0] + f * (site[0] - q[0]), q[1] + f * (site[1] - q[1])); R = G[0] + 1.7 + (G[-1] + 2 - G[0] - 1.7) * f
    if (R - G)[20:-10].min() > 3.5: break
start = (round(q[0], 1), round(q[1], 1)); print('lookout', start, G[0])
# road: cheapest path that avoids steep grades, on an 8 m grid
S = 4; g = gaussian_filter(h, 3)[::S, ::S]; n = g.shape[0]; c = CELL * S
P = lambda p: (int(round((p[1] + HALF) / c)), int(round((p[0] + HALF) / c)))
def path(a, b, maxg=.135):
    a, b = P(a), P(b); D = {a: 0}; prev = {}; q = [(0, a)]
    mv = [(i, j) for i in range(-3, 4) for j in range(-3, 4) if (i or j) and np.gcd(abs(i), abs(j)) == 1]
    while q:
        d, u = heapq.heappop(q)
        if u == b: break
        if d > D[u]: continue
        for i, j in mv:
            v = (u[0] + i, u[1] + j)
            if not (6 <= v[0] < n - 6 and 6 <= v[1] < n - 6): continue
            L = np.hypot(i, j) * c; gr = abs(g[v] - g[u]) / L; w = L * (1 + (gr / .08) ** 2 + (60 * (gr - maxg) if gr > maxg else 0))
            if u in prev:
                p = prev[u]; k = ((u[0] - p[0]) * i + (u[1] - p[1]) * j) / (np.hypot(u[0] - p[0], u[1] - p[1]) * np.hypot(i, j)); w += 26 * (1 - k)
            if d + w < D.get(v, 1e18): D[v] = d + w; prev[v] = u; heapq.heappush(q, (d + w, v))
    o = [b]
    while o[-1] != a: o.append(prev[o[-1]])
    return np.array([(j * c - HALF, i * c - HALF) for i, j in o[::-1]])
def smooth(p, step=4):
    for _ in range(4): p = np.vstack([p[:1], np.repeat(p[1:-1], 1, 0) * .5 + (p[:-2] + p[2:]) * .25, p[-1:]])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]; t = np.linspace(0, s[-1], int(s[-1] / step) + 1)
    p = np.c_[np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])]
    for a in range(2): p[:, a] = gaussian_filter(p[:, a], 2.2, mode='nearest')
    return p
r1 = smooth(path(start, site)); west = smooth(path(site, (-HALF + 60, 520.))); roads = [r1, west]
hs = lambda p, a=h: map_coordinates(a, [(p[:, 1] + HALF) / CELL, (p[:, 0] + HALF) / CELL], order=1)
rx, rz, ry = [], [], []
for p in roads:
    y = gaussian_filter(hs(p, gaussian_filter(h, 2)), 5, mode='nearest'); d = np.hypot(*np.diff(p, axis=0).T); print('road', len(p), 'pts', round(d.sum()), 'm  drop', round(y[0] - y[-1]), 'm  steepest', round(float(np.abs(np.diff(y) / d).max() * 100), 1), '%')
    t = np.linspace(0, len(p) - 1, len(p) * 6); rx += list(np.interp(t, range(len(p)), p[:, 0])); rz += list(np.interp(t, range(len(p)), p[:, 1])); ry += list(np.interp(t, range(len(p)), y))
m = np.full((N, N), True); val = np.zeros((N, N)); ii = np.clip(np.round((np.array(rz) + HALF) / CELL).astype(int), 0, N - 1); jj = np.clip(np.round((np.array(rx) + HALF) / CELL).astype(int), 0, N - 1)
m[ii, jj] = False; val[ii, jj] = ry; dist, (a, b) = distance_transform_edt(m, sampling=CELL, return_indices=True); rh = gaussian_filter(val[a, b], 1.5)
k = np.clip((dist - 3.2) / 9, 0, 1); k = k * k * (3 - 2 * k); h = rh * (1 - k) + h * k
h -= .35 * np.exp(-((dist - 5.4) / 1.3) ** 2)                                # drainage ditch
def pad(h, x, z, r0, r1):                                                      # flatten a clearing
    d = np.hypot(X - x, Z - z); y = np.median(h[d < r0]); k = np.clip((d - r0) / (r1 - r0), 0, 1); k = k * k * (3 - 2 * k); return (y + (h - y) * .22) * (1 - k) + h * k
h = pad(h, *start, 9, 26); h = pad(h, *site, 55, 110)
# clearings: 1 = open grass. Hilltop view, enemy farm, two hayfields.
open_ = np.zeros((N, N))
for x, z_, a_, b_ in [(start[0], start[1] + 18, 46, 40), (site[0], site[1], 96, 82), (site[0] - 190, site[1] + 40, 90, 60), (site[0] + 170, site[1] + 90, 75, 58)]:
    d = np.hypot((X - x) / a_, (Z - z_) / b_) + noise(12, int(abs(x)) + 3) * .07; open_ = np.maximum(open_, np.clip((1.08 - d) / .16, 0, 1))
# hilltop lookout: thin the trees along the view to the site
v = np.array(site) - start; L = np.hypot(*v); v /= L; al = (X - start[0]) * v[0] + (Z - start[1]) * v[1]; ac = np.abs((X - start[0]) * -v[1] + (Z - start[1]) * v[0])
open_ = np.maximum(open_, np.clip((34 + al * .16 - ac) / 14, 0, 1) * (al > 0) * (al < 270))
lift = hs(np.array([start]), h)[0] + 1.7; ray = lift + (hs(np.array([site]), h)[0] - lift) * np.clip(al / L, 0, 1) - 2.6      # shave the lip of the hill
w = np.clip((26 + al * .16 - ac) / 16, 0, 1) * np.clip((al - 7) / 10, 0, 1) * (al < 400) * (dist > 6); w = w * w * (3 - 2 * w); h = h - np.clip(h - ray, 0, None) * w
lo, hi = float(h.min()), float(h.max()); np.round((h - lo) / (hi - lo) * 65535).astype('<u2').tofile('assets/terrain/height.bin')
np.dstack([np.clip(dist * 8, 0, 255), open_ * 255]).astype('u1').tofile('assets/terrain/mask.bin')
F = np.load(src + '/H12.npy'); M12 = mpp * 8; cx, cy = (9818 + CX / 256) / 8 - 1225, (11940 + CY / 256) / 8 - 1490; B = 257; BH = 14000.
bx = np.linspace(-BH, BH, B); BX, BZ = np.meshgrid(bx, bx); far = map_coordinates(F, [cy * 256 + BZ / M12, cx * 256 + BX / M12], order=1, mode='nearest')
flo, fhi = float(far.min()), float(far.max()); np.round((far - flo) / (fhi - flo) * 65535).astype('<u2').tofile('assets/terrain/far.bin')
json.dump({'n': N, 'cell': CELL, 'half': HALF, 'min': lo, 'max': hi, 'far': {'n': B, 'half': BH, 'min': flo, 'max': fhi}, 'start': start, 'site': site, 'roads': [np.round(p, 2).tolist() for p in roads]}, open('assets/terrain/terrain.json', 'w'))
np.save(src + '/final.npy', h); sh = np.clip(.62 - (np.gradient(h)[1] + np.gradient(h)[0]) * .16, 0, 1); im = np.stack([sh * 170, sh * 185, sh * 130], -1); im[open_ > .5] *= [1.25, 1.2, .8]; im[dist < 4] = [235, 215, 170]
from PIL import Image; Image.fromarray(im.clip(0, 255).astype('u1')).save(src + '/final.png')
ey = hs(np.array([start]), h)[0] + 1.7; dvec = L; ts = np.linspace(0, 1, 400); line = np.c_[start[0] + ts * (site[0] - start[0]), start[1] + ts * (site[1] - start[1])]; g_ = hs(line, h); ray = ey + (hs(np.array([site]), h)[0] + 2 - ey) * ts; print('distance to site', round(L), 'm; ground blocks the view:', bool((g_[8:-8] > ray[8:-8]).any()), 'min clearance', round(float((ray - g_)[8:-8].min()), 1), 'size', lo, hi)
