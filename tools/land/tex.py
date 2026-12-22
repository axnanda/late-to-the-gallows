#!/usr/bin/env python3
"""tex.py <dl dir> <out dir>: the eight surfaces as two strips of 1024 px squares (assets/tex/land-stone.webp colour + cavity, land-stone-n.webp normal).
Sources (all CC0, Poly Haven): rock_moss_set_01/02, mossy_rock, rock_boulder_dry, rock_08, moss_01, excavated_soil_wall, bark_brown_02. The granite grain is made here.
0 boulder atlas A | 1 boulder atlas B | 2 granite grain (0.8 m) | 3 granite with map lichen (1.6 m) | 4 feather moss (0.45 m) | 5 granite with pale crusts (2 m) | 6 soil with small stones (1 m) | 7 root and driftwood bark (0.8 m)"""
import os
import sys, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as G, map_coordinates
S, O = sys.argv[1].rstrip('/') + '/', sys.argv[2].rstrip('/') + '/'; N = 1024; rng = np.random.default_rng(7)
def pic(p, n=N, lin=True):
    a = np.asarray(Image.open(S + p).convert('RGB').resize((n, n), Image.LANCZOS)).astype(np.float32) / 255; return a ** 2.2 if lin else a
def g(a, s): return G(a, s, mode='wrap')
def fbm(seed, base, oct=5, gain=.55):
    r = np.random.default_rng(seed); o = np.zeros((N, N), np.float32); amp = 1
    for k in range(oct):
        c = base * 2 ** k
        if c > N: break
        a = r.random((c, c)).astype(np.float32); y, x = np.mgrid[0:N, 0:N] / N * c; o += amp * (map_coordinates(a, [y, x], order=3, mode='grid-wrap') - .5); amp *= gain
    return (o - o.mean()) / o.std()
def normal(h, k): # h in pixels
    x = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * k; y = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * .5 * k; n = np.dstack([-x, -y, np.ones_like(h)]); return n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5
def grade(a, mean, sat):
    l = a @ np.array([.2126, .7152, .0722], np.float32); m = a.reshape(-1, 3).mean(0); b = a / m; bl = l / l.mean(); b = bl[..., None] + (b - bl[..., None]) * sat; return np.clip(b * np.array(mean, np.float32), 0, 1)
def cavity(a, s=12): l = a.mean(2) if a.ndim == 3 else a; d = l - g(l, s); return np.clip(.62 + d / (d.std() * 5), 0, 1)
col, nor = [], []
def put(c, n, h): col.append(np.dstack([np.clip(c, 0, 1) ** (1 / 2.2), np.clip(h, 0, 1)])); nor.append(n)
for name, mean, sat in (('rock_moss_set_02', (.205, .198, .176), .75), ('rock_moss_set_01', (.195, .186, .160), .55)):
    a = pic(f'{name}/textures/{name}_diff_1k.jpg'); put(grade(a, mean, sat), pic(f'{name}/textures/{name}_nor_gl_1k.jpg', lin=False), cavity(a))
# granite: feldspar, quartz and black mica, 3 to 7 mm across, weathered to a dull skin
def cells(n, seed, stretch=None):
    r = np.random.default_rng(seed); p = r.random((n, 2)) * N; q = np.vstack([p + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)]); keep = ((q > -60) & (q < N + 60)).all(1); idx = np.where(keep)[0] % n
    y, x = np.mgrid[0:N, 0:N]; w = np.stack([(x + fbm(seed + 1, 64, 4) * 1.6) % N, (y + fbm(seed + 2, 64, 4) * 1.6) % N], -1).reshape(-1, 2); d, k = cKDTree(q[keep]).query(w, k=2); return idx[k[:, 0]].reshape(N, N), (d[:, 1] - d[:, 0]).reshape(N, N)
n1 = 26000; i1, e1 = cells(n1, 11); kind = rng.random(n1); t = rng.random(n1)
pal = np.where(kind[:, None] < .50, np.array([.44, .425, .39]) * (.75 + .45 * t[:, None]), np.where(kind[:, None] < .84, np.array([.25, .25, .245]) * (.7 + .5 * t[:, None]), np.array([.055, .052, .048]) * (.7 + .8 * t[:, None])))
gr = pal[i1]; n2 = 2600; i2, e2 = cells(n2, 21); big = rng.random(n2) < .16; m = np.clip(big[i2] * np.clip((e2 - 5) / 3, 0, 1), 0, 1)[..., None]; gr = gr * (1 - m) + np.array([.50, .475, .43]) * (.85 + .3 * rng.random(n2)[i2])[..., None] * m
mica = (kind[i1] >= .84).astype(np.float32); rust = np.clip(g(mica, 5) * 2.4 - .35, 0, 1) * np.clip(fbm(31, 6) * .5 + .3, 0, 1); gr = gr * (1 - rust[..., None] * np.array([.1, .32, .55]))
film = np.clip(.5 + .28 * fbm(32, 5) + .2 * fbm(33, 40, 4), 0, 1)[..., None]; w = pic('rock_08/Diffuse.jpg'); w = grade(w, (.21, .205, .185), .4); base = gr * (.72 + .28 * film); base = base * (1 - .42 * film) + w * .42 * film
pit = np.clip(fbm(34, 90, 3) - 1.1, 0, 1.5); h = g(-mica * .9 + (kind[i1] < .5) * .5, .8) * 1.1 - pit * 1.6 + g(fbm(35, 24, 5), .7) * 1.0
base *= (1 - .35 * np.clip(pit, 0, 1))[..., None]; put((base * .92 - .2) * .82 + .2, normal(h, .75), np.clip(.6 + h * .16, 0, 1))
def tile(name, mean, sat): a = pic(name + '/Diffuse.jpg'); d = pic(name + '/Displacement.jpg', lin=False)[..., 0] if __import__('os').path.exists(S + name + '/Displacement.jpg') else pic(name + '/Displacement.png', lin=False)[..., 0]; d = (d - d.mean()) / d.std(); put(grade(a, mean, sat), pic(name + '/nor_gl.jpg', lin=False), np.clip(.55 + .16 * d, 0, 1))
tile('mossy_rock', (.215, .212, .165), .72)
# moss: 9,000 scanned sprigs laid into each other, seen from above
A = Image.open(S + 'moss_01/textures/moss_01_diff_1k.jpg').convert('RGB'); a = np.asarray(A).astype(np.float32) / 255; al = np.asarray(Image.fromarray((np.clip(a.max(2) * 6 - .25, 0, 1) * 255).astype(np.uint8))).astype(np.float32) / 255
from scipy.ndimage import label, find_objects
lb, k = label(G(al, 2) > .15); obs = [o for o in find_objects(lb) if 40 < o[0].stop - o[0].start < 260 and o[1].stop - o[1].start > 40]; spr = [(a[o] ** 2.2, al[o]) for o in obs]; print('sprigs', len(spr), [x[1].shape for x in spr])
C = np.zeros((N, N, 3), np.float32); Z = np.full((N, N), -9., np.float32); C[:] = (.018, .016, .008); hum = fbm(51, 7, 3) * .55
for q in range(15000):
    c, m = spr[rng.integers(len(spr))]; hh, ww = m.shape; s = rng.uniform(.26, .46); L = int(max(hh, ww) * s) + 2; an = rng.uniform(0, 6.283); y, x = np.mgrid[-L:L + 1, -L:L + 1].astype(np.float32); u = (x * np.cos(an) + y * np.sin(an)) / s + ww / 2; v = (-x * np.sin(an) + y * np.cos(an)) / s + hh / 2; ok = (u > 0) & (u < ww - 1) & (v > 0) & (v < hh - 1)
    ui, vi = u[ok].astype(int), v[ok].astype(int); mm = m[vi, ui] > .5; cx, cy = rng.integers(N), rng.integers(N); px, py = (x[ok][mm].astype(int) + cx) % N, (y[ok][mm].astype(int) + cy) % N; tip = 1 - v[ok][mm] / hh; z = q / 15000 * 1.6 + tip * .9 + hum[cy, cx] - ((x[ok][mm] ** 2 + y[ok][mm] ** 2) / L ** 2) * .2
    f = z > Z[py, px]; py, px = py[f], px[f]; Z[py, px] = z[f]; C[py, px] = c[vi[mm][f], ui[mm][f]] * (.55 + .75 * tip[f])[:, None] * rng.uniform(.75, 1.25)
z = (Z - Z.mean()) / Z.std(); occ = np.clip(.65 + (z - g(z, 6)) * .35, .12, 1); C = C * occ[..., None]; C = grade(C, (.060, .072, .020), .85); C *= (1 + .16 * fbm(52, 5, 4))[..., None]; put(C, normal(g(z, 1.0) * 4 + g(z, 5) * 14, .45), np.clip(.55 + .2 * z, 0, 1))
tile('rock_boulder_dry', (.265, .258, .235), .5)
tile('excavated_soil_wall', (.085, .058, .034), .8)
# little stones and fine roots in the soil
a = col[-1]; f = np.clip(fbm(61, 40, 4) - .9, 0, 1)[..., None]; a[..., :3] = (a[..., :3] ** 2.2 * (1 - f) + np.array([.16, .145, .12]) * f) ** (1 / 2.2); a[..., :3] *= (1 + .10 * fbm(62, 60, 4))[..., None]; h = fbm(61, 40, 4) * .8 + fbm(62, 60, 4) * .7; nor[-1] = normal(g(h, .8) * 2.2, .8); col[-1] = np.clip(a, 0, 1)
tile('bark_brown_02', (.115, .092, .068), .6)
c = np.vstack(col); n = np.vstack(nor); print('means', [(x[..., :3] ** 2.2).mean((0, 1)).round(3).tolist() for x in col])
Image.fromarray((c * 255 + .5).astype(np.uint8), 'RGBA').save(O + 'land-stone.webp', quality=86, method=6, alpha_quality=80, exact=True); Image.fromarray((np.clip(n, 0, 1) * 255 + .5).astype(np.uint8), 'RGB').save(O + 'land-stone-n.webp', quality=86, method=6)
Image.fromarray((np.hstack(col)[..., :3] * 255).astype(np.uint8)).resize((4096, 512)).save(os.environ.get('NH', '.') + '/land/strip.jpg', quality=90)
