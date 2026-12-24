"""What years of hands do to a gun, for the pictures of the found models, which came flat and new: bare metal on the edges that stick out, dust and old oil in the corners, places polished by palms, hard edges that catch the light like a real broken edge instead of a knife's.
used(prims, nor, relief, mpu, seed) -> wear 0..1, dirt 0..1, polish 0..1, normal picture; all of the size of nor. relief: read edges out of the normal picture too (not where its patches lie side by side without a gap: each seam would be a scratch). prims: [(pos, nrm, uv, idx)] in metres."""
import numpy as np
from PIL import Image, ImageDraw
def noise(n, cell, rng):
    """soft noise of n x n, one hill every 'cell' dots, about -1..1"""
    k = max(3, int(np.ceil(n / max(cell, 1))) + 3); a = Image.fromarray(rng.normal(0, 1, (k, k)).astype(np.float32)); w = int(k * max(cell, 1)); return np.asarray(a.resize((w, w), Image.BICUBIC))[:n, :n]
def blur(a, r): return np.asarray(Image.fromarray(a.astype(np.float32)).resize((max(1, a.shape[1] // r), max(1, a.shape[0] // r)), Image.BOX).resize((a.shape[1], a.shape[0]), Image.BICUBIC)) if r > 1 else a
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def used(prims, nor, relief, mpu, seed):
    n = nor.shape[0]; h, w = nor.shape[:2]; rng = np.random.default_rng(seed); dot = mpu / n; N = nor[..., :3].astype(np.float32) / 127.5 - 1
    inside = Image.new('L', (w, h)); dr = ImageDraw.Draw(inside); rim = Image.new('L', (w, h)); dw = ImageDraw.Draw(rim); bx, by = Image.new('F', (w, h)), Image.new('F', (w, h)); dx, dy = ImageDraw.Draw(bx), ImageDraw.Draw(by)
    for pos, nrm, uv, idx in prims:
        f = idx.reshape(-1, 3); uv = uv - np.floor(uv[f].mean(1).min(0)) * 0; P = pos[f]; fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); ln = np.linalg.norm(fn, axis=1); ok = ln > 1e-12; f, P, fn = f[ok], P[ok], fn[ok] / ln[ok][:, None]; U = uv[f]; U = U - np.floor(U.mean(1))[:, None]; px = U * [w, h]
        for t in px: dr.polygon([tuple(q) for q in t], fill=255)
        _, weld = np.unique(np.round(pos / 1e-4).astype(int), axis=0, return_inverse=True); weld = weld.ravel(); wf = weld[f]; e = np.concatenate([np.stack([wf[:, a], wf[:, b]], 1) for a, b in ((0, 1), (1, 2), (2, 0))]); face = np.tile(np.arange(len(f)), 3); cor = np.repeat([[0, 1], [1, 2], [2, 0]], len(f), 0); s = np.sort(e, 1); key = s[:, 0].astype(np.int64) * (weld.max() + 1) + s[:, 1]; o = np.argsort(key, kind='stable'); k = key[o]; same = np.flatnonzero((k[1:] == k[:-1]))
        i, j = o[same], o[same + 1]; A, B = face[i], face[j]; ca = P.mean(1); d = (fn[A] * fn[B]).sum(1); convex = ((ca[B] - ca[A]) * fn[A]).sum(1) < -1e-6; L = np.linalg.norm(pos[f[A, cor[i, 0]]] - pos[f[A, cor[i, 1]]], axis=1); good = convex & (d < .87) & (d > -.6) & (L > .0012); i, j, A, B = i[good], j[good], A[good], B[good]
        for me, other, c in ((A, B, cor[i]), (B, A, cor[j])):
            for q in range(len(me)):
                t = px[me[q]]; a, b = t[c[q][0]], t[c[q][1]]; m = t.mean(0); u = b - a; l = np.hypot(*u)
                if l < .7: continue
                inw = np.array([-u[1], u[0]]) / l; inw = inw if ((m - a) * inw).sum() > 0 else -inw; na = nrm[f[me[q], c[q][0]]] + nrm[f[me[q], c[q][1]]]; na = na / max(np.linalg.norm(na), 1e-9); nb = fn[other[q]]; bend = nb - na * (nb @ na); hard = max(0., 1 - (na @ fn[me[q]]) < .02)   # a net that is smoothed over the edge has its light already
                for k2, v in ((max(1.2, .0011 / dot), 90), (max(.9, .0006 / dot), 200)): dw.polygon([tuple(a - inw * 1.5), tuple(b - inw * 1.5), tuple(b + inw * k2), tuple(a + inw * k2)], fill=v)
                if hard: r = max(1.2, .0008 / dot); g = -inw * .55 * min(1, float(np.linalg.norm(bend))); quad = [tuple(a - inw), tuple(b - inw), tuple(b + inw * r), tuple(a + inw * r)]; dx.polygon(quad, fill=float(g[0])); dy.polygon(quad, fill=float(-g[1]))
    mask = np.asarray(inside).astype(np.float32) / 255; core = np.clip(blur(mask, 4) * 3 - 2, 0, 1); rim = blur(np.asarray(rim).astype(np.float32) / 255, 2)
    div = lambda M: np.gradient(M[..., 0], axis=1) - np.gradient(M[..., 1], axis=0); c1 = div(N); S = np.dstack([blur(N[..., 0], 4), blur(N[..., 1], 4)]); c2 = div(S) * 2.5; out = np.clip(np.maximum(c1, c2) * 1.6 - .10, 0, 1) * core; into = np.clip(np.maximum(-c1, -c2) * 1.8 - .06, 0, 1) * core; out, into = (out, into) if relief else (out * 0, into * 0)
    big, mid, fine_ = noise(n, .045 / dot, rng)[:h, :w], noise(n, .007 / dot, rng)[:h, :w], noise(n, .0011 / dot, rng)[:h, :w]
    edge = np.maximum(rim, out * .9); wear = step(.36, .84, edge * (1 + .30 * big + .26 * mid + .22 * fine_)) * np.clip(.00050 / dot, .28, 1);   # a picture with coarse dots would make chrome strips of thin edges
    dirt = np.clip(blur(into, 2) * 1.3 + .10 * step(.4, 1.6, big + .5 * mid), 0, 1) * (1 - wear); polish = step(-.1, 1.3, big * .8 + .35 * mid + .9 * blur(edge, 16))
    b = np.dstack([np.asarray(bx), np.asarray(by)]); M = N[..., :2] + b * .8; z = np.sqrt(np.clip(1 - (M ** 2).sum(2), .06, 1)); M = np.dstack([M, z]); M /= np.linalg.norm(M, axis=2, keepdims=True); nn = nor.copy(); nn[..., :3] = np.clip(M * 127.5 + 127.5 + .5, 0, 255).astype('u1'); return wear, dirt, polish, nn
def worn(l, me, wear, dirt, polish):
    """linear colour l, metal me -> the same after years: bare steel where it sticks out, polymer only paler and smoother, brown dust in the corners"""
    v = l.max(2); sat = (v - l.min(2)) / np.maximum(v, 1e-3); wood = np.clip((sat - .45) / .2, 0, 1) * (1 - me); hardm = np.clip(me * 1.6, 0, 1); bare = np.array([.28, .275, .265], np.float32) * (.8 + .2 * polish[..., None]); pale = l * 1.7 + .018; a = (wear * (.72 * hardm + .55 * (1 - hardm)) * (1 - .6 * wood))[..., None]; l = l * (1 - a) + (bare * hardm[..., None] + pale * (1 - hardm[..., None])) * a; g = (dirt * .55)[..., None]; l = l * (1 - g) + np.array([.052, .042, .031], np.float32) * g; return l * (1 + .16 * (polish - .5))[..., None]
def rough(r, me, wear, dirt, polish): r = r * (1 + .10 - .30 * polish); r = r * (1 - wear) + np.minimum(r, .40 + .12 * (1 - me)) * wear; return np.clip(r * (1 - .6 * dirt) + .82 * .6 * dirt, .14, 1)
