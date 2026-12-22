# Twelve small tiling surfaces for all vehicles, worked out from noise: red/green = slope, blue = height (used as tone, wear and rust pattern). -> assets/models/vehicles/detail.webp, 512 x 6144
import os, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
N = 512; R = np.random.default_rng(31); HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.normpath(HERE + '/../../assets/models/vehicles/detail.webp')
fx = np.fft.fftfreq(N) * N; FX, FY = np.meshgrid(fx, fx); F = np.hypot(FX, FY); yy, xx = np.mgrid[0:N, 0:N] / N
norm = lambda a: (a - a.mean()) / (a.std() + 1e-9); to01 = lambda a, k=2.2: np.clip(.5 + norm(a) / (2 * k), 0, 1); ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(lo, hi, p=1., ax=1., ay=1.): f = np.hypot(FX * ax, FY * ay); w = np.where((f >= lo) & (f <= hi), 1 / np.maximum(f, 1) ** p, 0); return norm(np.real(np.fft.ifft2(np.fft.fft2(R.standard_normal((N, N))) * w)))
def cells(n, jitter=1, aspect=1):  # distances to the nearest and second nearest seed, wrapped
    p = R.random((n, 2)); q = np.stack([xx.ravel(), yy.ravel()], 1); d, i = cKDTree(p, boxsize=1).query(q, 2); return d[:, 0].reshape(N, N) * n ** .5, d[:, 1].reshape(N, N) * n ** .5, i[:, 0].reshape(N, N)
def scratches(n, l=(.03, .25), dirs=None, w=1.):
    a = np.zeros((N, N))
    for _ in range(n):
        x, y = R.random(2); L = R.uniform(*l); t = R.uniform(0, 6.28) if dirs is None else R.normal(*dirs); k = int(L * N * 1.5); s = np.linspace(0, 1, max(k, 2)); b = R.normal(0, .02); px = ((x + np.cos(t) * L * s + b * s * (1 - s)) * N).astype(int) % N; py = ((y + np.sin(t) * L * s) * N).astype(int) % N; a[py, px] = np.maximum(a[py, px], R.uniform(.3, 1) * np.abs(np.sin(s * np.pi)) ** .4)
    return blur(a, w)
def blur(a, s): return np.real(np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * F / N * s) ** 2)))
def pack(h, tone, k): dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; l = np.sqrt(dx * dx + dy * dy + 1); return np.stack([.5 - dx / l * .5, .5 + dy / l * .5, np.clip(tone, 0, 1)], 2)   # image rows run down, v runs up
L = []
sc = scratches(90) + .6 * scratches(60, (.2, .7), (0, .08)); L.append(pack(noise(24, 60, .3) * .12 + noise(3, 9, 1) * .5 - sc * .7, to01(noise(1, 14, 1.2) + .5 * noise(14, 120, .8)) * .8 + .2 * (1 - np.clip(sc, 0, 1)), .35))                                 # paint
d1, d2, _ = cells(5200); g = ss(0, .55, d2 - d1); L.append(pack(g + .15 * noise(60, 200, .3), to01(noise(1, 30, 1)), 1.1))                                                                                                                                             # grain
d1, d2, _ = cells(1500); e1, e2, _ = cells(90); g = ss(0, .5, d2 - d1) * .8 + .2 * noise(3, 14, 1); cr = ss(.05, .0, e2 - e1 + .03 * noise(6, 40, .5)); L.append(pack(g - cr * 1.5, to01(noise(1, 10, 1.2)) * (1 - .8 * cr), 1.0))                                          # vinyl
k = 48; w = np.abs(np.sin(xx * k * np.pi)) ** .6; v = np.abs(np.sin(yy * k * np.pi)) ** .6; ch = (np.floor(xx * k) + np.floor(yy * k)) % 2; g = np.where(ch > 0, w * .6 + .4 * v, v * .6 + .4 * w) + .25 * noise(60, 250, .2); L.append(pack(g, to01(norm(g) * .5 + noise(1, 8, 1) + .6 * noise(30, 200, .2)), .8))   # cloth
g = noise(30, 220, .1) + .6 * noise(8, 40, .5); L.append(pack(g, to01(g + noise(1, 6, 1)), .55))                                                                                                                                                                           # carpet
g = noise(40, 220, .3) * .25 + noise(6, 30, .8) * .2; L.append(pack(g, to01(noise(1, 20, 1) + .4 * noise(40, 200, .3)), .5))                                                                                                                                              # rubber
g = noise(8, 250, .4, .06, 1.) * .5 - 1.2 * scratches(160, (.03, .3), (0, .15)) - .8 * scratches(60); L.append(pack(g, to01(g + noise(1, 9, 1) * 1.2), .35))                                                                                                              # steel
b = noise(2, 200, 1.05); d1, d2, _ = cells(420); pit = ss(.45, .1, d1) * (R.random(420)[cells(420)[2]] > 2); g = b * .8 + .4 * noise(30, 220, .5) - pit; L.append(pack(g, to01(b + .35 * noise(30, 200, .3)), .5))                                                              # rust
g = noise(30, 160, .4) + .5 * noise(6, 30, .8); L.append(pack(g, to01(noise(1, 60, .9)), .45))                                                                                                                                                                            # cast
d1, d2, _ = cells(60); cr = ss(.07, 0, d2 - d1 + .05 * noise(8, 60, .6)); g = noise(2, 120, 1.1) - .9 * cr * ss(-.2, .8, noise(1, 3, 1)); L.append(pack(g + .3 * noise(60, 220, .3), to01(noise(2, 120, .9)), .9))                                                                # mud
ring = np.sin((yy + .035 * noise(1, 5, 1.5, .35, 1.)) * 2 * np.pi * 14) ; g = ring * .35 + noise(20, 250, .3, .05, 1.) * .6; L.append(pack(g, to01(ring * .8 + noise(10, 250, .4, .05, 1.) + .5 * noise(1, 4, 1)), .3))                                                         # wood
u, w = (xx * 40) % 1 - .5, (yy * 40) % 1 - .5; hole = ss(.17, .11, np.hypot(u, w)); g = -2.2 * hole + .2 * noise(40, 220, .3); L.append(pack(g, to01(noise(1, 9, 1.1)) * (1 - .85 * hole), .5))                                                                            # foam
S = (np.concatenate(L, 0) * 255 + .5).astype('u1'); Image.fromarray(S).save(OUT, quality=76, method=6); print(OUT, os.path.getsize(OUT) // 1024, 'KB')
import sys
if len(sys.argv) > 1: im = Image.fromarray(np.concatenate([np.concatenate([S[i * N:(i + 1) * N][:300, :300] for i in range(j, j + 6)], 1) for j in (0, 6)], 0)); im.save(sys.argv[1], quality=85)
