#!/usr/bin/env python3
# How different do two pictures LOOK?   tools/differ.py A.png B.png [--map=OUT.png] [--most=0.05] [--ppd=40]       tools/differ.py FOLDER_A FOLDER_B [...]: pictures of the same name
#   One number from 0 (nobody sees a difference) to 1. Written after the paper "FLIP: A Difference Evaluator for Alternating Images" (Andersson and others, 2020): what the eye cannot resolve at this distance is
#   blurred away first, then colours are compared as they are seen, and edges and points that came or went count more. Noise of a still scene gives about .02 to .05; a thing that is missing shows in the map and in "worst place".
#   --ppd  points of the picture per degree of sight: 40 is a small test picture shown over the whole television from 3 m.   Exit code 1 if a pair is over --most.   --self tests the measure itself.
import sys, os
import numpy as np
from PIL import Image

RGB = np.array([[.4123908, .3575843, .1804808], [.2126390, .7151687, .0721923], [.0193308, .1191948, .9505322]]); WHITE = RGB.sum(1)
def linear(x): return np.where(x <= .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def to_opponent(rgb): x = rgb @ RGB.T / WHITE; return np.stack([116 * x[..., 1] - 16, 500 * (x[..., 0] - x[..., 1]), 200 * (x[..., 1] - x[..., 2])], -1)
def from_opponent(o): y = (o[..., 0] + 16) / 116; return np.clip(np.stack([o[..., 1] / 500 + y, y, y - o[..., 2] / 200], -1) * WHITE @ np.linalg.inv(RGB).T, 0, 1)
def to_lab(rgb):
    x = rgb @ RGB.T / WHITE; d = 6 / 29; f = np.where(x > d ** 3, np.cbrt(x), x / (3 * d * d) + 4 / 29); L = 116 * f[..., 1] - 16; return np.stack([L, .01 * L * 500 * (f[..., 0] - f[..., 1]), .01 * L * 200 * (f[..., 1] - f[..., 2])], -1)   # colours count less in the dark
def hyab(a, b): d = a - b; return np.abs(d[..., 0]) + np.hypot(d[..., 1], d[..., 2])
def along(x, k, axis): r = len(k) // 2; p = np.pad(x, [(r, r) if i == axis else (0, 0) for i in range(2)], mode='edge'); return np.apply_along_axis(lambda v: np.convolve(v, k[::-1], 'valid'), axis, p)
def both(x, kx, ky): return along(along(x, kx, 1), ky, 0)

def eye(o, ppd):   # the eye's sharpness for light and dark, red and green, blue and yellow
    out = np.empty_like(o); r = max(1, int(np.ceil(3 * np.sqrt(.04 / (2 * np.pi ** 2)) * ppd))); x = np.arange(-r, r + 1) / ppd; g = lambda b: np.exp(-np.pi ** 2 * x * x / b)
    for i, terms in enumerate([[(1, .0047)], [(1, .0053)], [(34.1, .04), (13.5, .025)]]):
        s = sum(a * np.pi / b * g(b).sum() ** 2 for a, b in terms); out[..., i] = sum(a * np.pi / b * both(o[..., i], g(b), g(b)) for a, b in terms) / s
    return out
def features(y, ppd):   # edges and points
    s = .5 * .082 * ppd; r = max(1, int(np.ceil(3 * s))); x = np.arange(-r, r + 1); g = np.exp(-x * x / (2 * s * s)); g1 = -x * g; g2 = (x * x / (s * s) - 1) * g
    def norm(k): k = k.astype(float).copy(); k[k > 0] /= max(k[k > 0].sum(), 1e-9); k[k < 0] /= max(-k[k < 0].sum(), 1e-9); return k
    g = g / g.sum(); return [np.hypot(both(y, norm(k), g), both(y, g, norm(k))) for k in (g1, g2)]
def differ(a, b, ppd=40):
    a, b = (to_opponent(linear(np.asarray(p, dtype=np.float64)[..., :3] / 255)) for p in (a, b)); la, lb = (to_lab(from_opponent(eye(p, ppd))) for p in (a, b)); most = hyab(*(to_lab(np.array([c], float)) for c in ([0, 1, 0], [0, 0, 1])))[0] ** .7; d = hyab(la, lb) ** .7; k = .4 * most
    colour = np.where(d < k, .95 / k * d, .95 + (d - k) / (most - k) * .05); fa, fb = (features((p[..., 0] + 16) / 116, ppd) for p in (a, b)); f = np.maximum(np.abs(fa[0] - fb[0]), np.abs(fa[1] - fb[1])) / np.sqrt(2)
    return np.clip(colour, 0, 1) ** (1 - np.clip(f, 0, 1) ** .5)
def warm(e): e = np.clip(e, 0, 1); return (np.clip(np.stack([e * 3, e * 3 - 1, e * 3 - 2], -1), 0, 1) * 255).astype(np.uint8)
def self_test():
    r = np.random.default_rng(1); y, x = np.mgrid[0:90, 0:160]; a = (np.stack([x / 160, y / 90, .5 + 0 * x], -1) * 180 + 30); mean = lambda b: differ(a, np.clip(b, 0, 255)).mean(); fine = mean(a + r.normal(0, 3, a.shape)); hole = a.copy(); hole[30:60, 60:90] = 0; shift = np.roll(a + 40 * ((x // 8) % 2)[..., None], 4, 1)
    e = differ(a, hole); at = np.unravel_index(e.argmax(), e.shape); black = differ(0 * a, 0 * a + 255); ok = [mean(a) == 0, fine < .06, mean(a + r.normal(0, 25, a.shape)) > fine * 2, 28 <= at[0] <= 61 and 58 <= at[1] <= 91, e[:20].max() < .01, mean(shift) > .1, black.min() > .85, abs(differ(a, hole).mean() - differ(hole, a).mean()) < 1e-9]
    print('differ: ' + ('sees what it should' if all(ok) else f'THE MEASURE IS WRONG {ok}')); return 0 if all(ok) else 1

def main():
    opt = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in sys.argv[1:] if a.startswith('--')); pics = [a for a in sys.argv[1:] if not a.startswith('--')]
    if 'self' in opt: sys.exit(self_test())
    if len(pics) != 2: print(__doc__ or 'tools/differ.py A.png B.png [--map=OUT.png] [--most=0.05]'); sys.exit(2)
    pairs = [(os.path.join(pics[0], f), os.path.join(pics[1], f)) for f in sorted(os.listdir(pics[0])) if f.endswith('.png')] if os.path.isdir(pics[0]) else [tuple(pics)]; bad = 0; most = float(opt.get('most', 1))
    for p, q in pairs:
        if not os.path.exists(q): print(f'GONE  {os.path.basename(p)}'); bad = 1; continue
        a, b = Image.open(p).convert('RGB'), Image.open(q).convert('RGB')
        if a.size != b.size: print(f'SIZE  {os.path.basename(p)}: {a.size} and {b.size}'); bad = 1; continue
        e = differ(a, b, float(opt.get('ppd', 40))); n = 16; h, w = (s // n * n for s in e.shape); t = e[:h, :w].reshape(h // n, n, w // n, n).mean((1, 3)); at = np.unravel_index(t.argmax(), t.shape); m = e.mean(); bad |= m > most
        print(f'{"FAR " if m > most else "ok  "}  {m:.4f}  worst place {t.max():.3f} at {at[1] * n + n // 2},{at[0] * n + n // 2}  {os.path.basename(p)}')
        if 'map' in opt: Image.fromarray(warm(e)).save(opt['map'] if len(pairs) == 1 else os.path.join(opt['map'], os.path.basename(p)))
    sys.exit(int(bad))

if __name__ == '__main__': main()
