"""Effects: three picture books (data/fx/*.webp, made by tools/fx/fluid.cpp and tools/fx/books.py) and the marks on surfaces, painted here."""
import numpy as np, os
from pathlib import Path
from PIL import Image
from scipy.ndimage import gaussian_filter as gf, map_coordinates as mc
import cooklib
N = 256; yy, xx = np.mgrid[0:N, 0:N]; U = (xx + .5) / N * 2 - 1; V = 1 - (yy + .5) / N * 2; R = np.hypot(U, V); A = np.arctan2(V, U)
def noise(r, s, sy=None):
    a = gf(r.standard_normal((N, N)), (sy or s, s), mode='wrap'); return a / (a.std() + 1e-9)
def fbm(r, s, o=4): return sum(noise(r, max(.5, s / 2 ** i)) * .5 ** i for i in range(o)) / 1.4
def ring(r, k=5): t = np.linspace(-np.pi, np.pi, 720, endpoint=False); f = sum(r.normal() / (1 + .5 * i) * np.sin(t * i + r.uniform(0, 6.28)) for i in range(1, k + 1)); return np.interp(A, t, f)   # wobble round the middle
def st(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def out(col, a, h=0, rough=.9, bump=1): return np.broadcast_to(np.asarray(col, float), (N, N, 3)), np.clip(a, 0, 1), np.broadcast_to(np.asarray(h, float), (N, N)), np.broadcast_to(np.asarray(rough, float), (N, N)), bump
def mixc(a, b, t): return np.asarray(a) * (1 - t[..., None]) + np.asarray(b) * t[..., None]
def rays(r, n, inner, outer, width):   # torn edges, cracks: thin wedges outwards
    m = np.zeros((N, N))
    for _ in range(n):
        an = r.uniform(-np.pi, np.pi); l = r.uniform(inner * 1.2, outer); d = np.abs(((A - an + .12 * np.sin(R * 14 + an * 9) + np.pi) % (2 * np.pi)) - np.pi) * R; m = np.maximum(m, st(width * (1 - np.clip(R / l, 0, 1)) + .004, 0, d) * (R < l))
    return m
def wood(r):
    h0 = .15 + .02 * ring(r); hole = st(h0 + .02, h0 - .02, R); fib = noise(r, 1.2, 26); reach = h0 + (.10 + .13 * np.abs(np.sin(A)) ** 3) * (1 + .5 * fib) + .30 * np.abs(np.sin(A)) ** 14 * r.uniform(.3, 1); torn = st(reach + .03, reach - .03, R); c = mixc((.70, .55, .37), (.60, .44, .28), np.clip(.5 + .3 * fib, 0, 1)); c = mixc(c, (.13, .09, .06), st(h0 + .07, h0, R) * .7); c = mixc(c, (.015, .012, .01), hole); return out(c, np.maximum(torn * .95, hole), -hole * 9 + torn * (1.2 + .8 * fib) * (1 - hole), .9)
def metal(r):
    h0 = .17 + .015 * ring(r); hole = st(h0 + .015, h0 - .015, R); lip = np.exp(-((R - h0 - .07) / .05) ** 2); bare = st(h0 + .22 + .05 * ring(r, 9), h0 + .10, R); soot = st(.75, .15, R) * .35 * (.8 + .2 * fbm(r, 14)); c = mixc((.20, .19, .18), (.62, .62, .62), bare); c = mixc(c, (.01, .01, .01), hole); return out(c, np.maximum(np.maximum(bare, hole), soot), lip * 4 - hole * 10, .35 + .4 * (1 - bare))
def glass(r):
    h0 = .10 + .012 * ring(r); hole = st(h0 + .01, h0 - .01, R); cr = rays(r, 13, .2, 1., .014); c2 = np.zeros((N, N))
    for q in (.22, .36, .56): c2 = np.maximum(c2, np.exp(-((R - q * (1 + .06 * ring(r, 7))) / .008) ** 2) * (noise(r, 9) > -.1))
    frost = st(.3, .1, R) * (.6 + .3 * noise(r, 1.5)); m = np.maximum(np.maximum(cr, c2 * .8), frost); return out(mixc((.80, .84, .85), (.02, .02, .02), hole), np.maximum(m * .85, hole), m * 3, .3)
def earth(r):
    h0 = .34 + .05 * ring(r, 7); f = fbm(r, 9); hole = st(h0 + .08, h0 - .12, R + .03 * f); throw = st(.95, .3, R + .13 * f + .06 * ring(r, 11)); c = mixc((.20, .145, .10), (.085, .06, .042), hole); c = c * (1 + .16 * f[..., None]); return out(c, np.maximum(hole, throw * (.35 + .4 * (noise(r, 2.5) > .2))), -hole * 10 + np.exp(-((R - h0 - .1) / .1) ** 2) * 4 + f, .97)
def stone(r):
    f = fbm(r, 7); h0 = .30 + .05 * ring(r, 8); hole = st(h0 + .04, h0 - .04, R + .03 * f); deep = st(.14, .05, R); dust = st(.95, .25, R + .1 * f) * .45; c = mixc((.66, .65, .62), (.50, .48, .45), hole * .7); c = mixc(c, (.16, .15, .14), deep); cr = rays(r, 5, .3, .8, .010); c = mixc(c, (.12, .11, .10), cr * .8); return out(c * (1 + .08 * f[..., None]), np.maximum(np.maximum(hole, dust), cr), -hole * 8 - deep * 5 + f * hole * 1.5 - cr * 3, .95)
def blood(r):
    f = fbm(r, 10); w = .035 * ring(r, 9); m = st(.30 + w, .22 + w, R + .03 * f) if r.random() < .6 else np.zeros((N, N)); k = r.integers(26, 60); dirn = r.uniform(-np.pi, np.pi)
    for _ in range(k):
        an = dirn + r.normal() * .9; d = r.uniform(.1, .92); s = r.uniform(.012, .07) * (1.15 - d); x, y = d * np.cos(an), d * np.sin(an); du, dv = U - x, V - y; al = du * np.cos(an) + dv * np.sin(an); ac = -du * np.sin(an) + dv * np.cos(an); m = np.maximum(m, st(1.25, .8, np.hypot(al / (1 + 2.2 * d), ac) / s))
    c = mixc((.22, .012, .010), (.10, .006, .005), st(.4, 1, m) * (.6 + .3 * f)); return out(c, m * .96, m * 2.5, .22 + .25 * (f > .5))
def soot(r):
    f = fbm(r, 26, 5); an = A * 2.5 * 6 / np.pi; ray = .5 + .5 * np.interp(A, np.linspace(-np.pi, np.pi, 256), gf(r.standard_normal(256), 2.2, mode='wrap') * .75); m = st(1.0, .08, R / (.62 + .38 * ray) + .10 * f); crater = st(.24, .05, R + .02 * f); c = mixc((.050, .043, .037), (.10, .075, .052), crater); return out(c * (1 + .2 * noise(r, 2)[..., None]), np.clip(m * 1.05, 0, .96), -crater * 9 + 2.2 * noise(r, 3) * m, .97)
def scratch(r):
    m = np.zeros((N, N))
    for _ in range(r.integers(3, 8)): o = r.uniform(-.25, .25); b = r.uniform(-.25, .25); l0, l1 = sorted(r.uniform(-.95, .95, 2)); d = np.abs(V - o - b * U * .4 - .04 * np.sin(U * 3 + o * 9)); m = np.maximum(m, st(.018, .004, d) * st(l0, l0 + .1, U) * st(l1, l1 - .2, U) * (.6 + .4 * (noise(r, 3) > -.5)))
    return out((.55, .54, .52), m * .9, -m * 3, .45)
def mud(r):
    f = fbm(r, 8); w = .035 * ring(r, 8); m = st(.38 + w, .28 + w, R + .06 * f)
    for _ in range(46): an = r.uniform(-np.pi, np.pi); d = r.uniform(.2, .95); s = r.uniform(.012, .06) * (1.2 - d); m = np.maximum(m, st(1.2, .75, np.hypot(U - d * np.cos(an), V - d * np.sin(an)) / s))
    return out(np.asarray((.145, .11, .078)) * (1 + .14 * f[..., None]), m * .95, m * 4 + f * m, .55)
def crack(r): cr = rays(r, 9, .1, 1., .020); f = np.maximum(cr, rays(r, 12, .1, .6, .010)); return out((.05, .045, .04), f * .9, -f * 5, .9)
PAINT = [wood, metal, glass, earth, stone, blood, soot, scratch, mud, crack]
def marks():
    C = np.zeros((2048, 2048, 4), np.float32); B = np.zeros((2048, 2048, 4), np.float32); C[..., :3] = .3; B[...] = (.5, .5, .9, 0)
    for m, f in enumerate(PAINT):
        for v in range(4):
            t = m * 4 + v; r = np.random.default_rng(1000 + t); c, a, h, ro, _ = f(r); edge = st(1, .86, np.maximum(np.abs(U), np.abs(V))); a = a * edge; gy, gx = np.gradient(gf(h, .8)); nx, ny = -gx * .5, gy * .5; l = np.sqrt(nx * nx + ny * ny + 1); y, x = t // 8 * N, t % 8 * N; s = np.s_[y:y + N, x:x + N]; C[s] = np.dstack([np.clip(c, 0, 1), a]); B[s] = np.dstack([nx / l * .5 + .5, ny / l * .5 + .5, np.clip(ro, .05, 1), np.clip(a * 1.6, 0, 1)])
    return C, B
def cook(o, assets, data):
    d = Path(data) / 'fx'; books = [np.asarray(Image.open(d / f'{b}_{s}.webp').convert('RGBA')) for b in ('puff', 'ball', 'flame', 'earth') for s in 'ab']; cooklib.texture(o, 'fx_books', books, 'plain'); C, B = marks(); cooklib.texture(o, 'fx_marks', C, 'color'); cooklib.texture(o, 'fx_marks_n', B, 'plain'); return 'fx'
if __name__ == '__main__': C, B = marks(); Image.fromarray((np.concatenate([C[:1280, :, :3] * C[:1280, :, 3:] + .35 * (1 - C[:1280, :, 3:]), B[:1280, :, :3]], 1) * 255).astype('u1')).resize((1600, 500), Image.LANCZOS).save(os.environ.get('OUT', 'marks.png'))
