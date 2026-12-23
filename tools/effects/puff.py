# puff.py N out   A ball of hot, sooty gas that tears itself apart, simulated once for smoke and for fire. The picture follows its middle, so the puff can be turned and moved freely.
# Sheet A: light from the right, from above, from the eye; how much it covers. Sheet B: light from the left, below, behind; how hot what one sees is (1 = the hottest place of the frame).
import sys, numpy as np, time
from scipy.ndimage import map_coordinates, zoom, gaussian_filter
from scipy.fft import rfftn, irfftn
from PIL import Image
N = int(sys.argv[1]); out = sys.argv[2]; FR = 64; SUB = 2; f32 = np.float32; rng = np.random.default_rng(11); S = N / 72; t0 = time.time(); WK = 2
X, Y, Z = [a.astype(f32) for a in np.meshgrid(*[np.arange(N)] * 3, indexing='ij')]; k = (2 * np.pi * np.fft.fftfreq(N)).astype(f32); kz = (2 * np.pi * np.fft.rfftfreq(N)).astype(f32); KX, KY, KZ = k[:, None, None], k[None, :, None], kz[None, None, :]; K2 = KX**2 + KY**2 + KZ**2; K2[0, 0, 0] = 1
def project(u, v, w): U, V, W = [rfftn(q, workers=WK) for q in (u, v, w)]; d = (KX * U + KY * V + KZ * W) / K2; return [irfftn(q, s=(N,) * 3, workers=WK).astype(f32) for q in (U - KX * d, V - KY * d, W - KZ * d)]
def adv1(q, u, v, w, dt): return map_coordinates(q, [X - u * dt, Y - v * dt, Z - w * dt], order=1, mode='grid-wrap').astype(f32)
def adv(q, u, v, w, dt):
    a = adv1(q, u, v, w, dt); b = adv1(a, u, v, w, -dt); c = a + .5 * (q - b); lo = a.copy(); hi = a.copy()
    for x in range(3):
        for s in (-1, 1): r = np.roll(a, s, x); np.minimum(lo, r, out=lo); np.maximum(hi, r, out=hi)
    return np.clip(c, lo, hi)
def noise(sc): n = max(2, int(N / sc)); return zoom(rng.random((n,) * 3).astype(f32), N / n, order=1, mode='grid-wrap')[:N, :N, :N]
def confine(u, v, w, eps):
    g = lambda q, a: (np.roll(q, -1, a) - np.roll(q, 1, a)) * .5; ox, oy, oz = g(w, 1) - g(v, 2), g(u, 2) - g(w, 0), g(v, 0) - g(u, 1); m = np.sqrt(ox**2 + oy**2 + oz**2); n = [g(m, a) for a in range(3)]; l = np.sqrt(sum(q * q for q in n)) + 1e-4; n = [q / l for q in n]; u += eps * (n[1] * oz - n[2] * oy); v += eps * (n[2] * ox - n[0] * oz); w += eps * (n[0] * oy - n[1] * ox)
c = N / 2; nn = noise(11 * S) * .5 + noise(5.5 * S) * .32 + noise(2.6 * S) * .18; rr = np.sqrt((X - c)**2 + (Y - c)**2 + (Z - c)**2) / (13.5 * S); D = np.clip(2.6 - 2 * rr + (nn - .5) * 4.2, 0, 1).astype(f32); T = np.clip(D * (1.5 - .75 * rr + (np.roll(nn, N // 3, 0) - .5) * 1.6), 0, 1).astype(f32)
u, v, w = [(gaussian_filter(rng.standard_normal((N,) * 3).astype(f32), 5 * S, mode='wrap')) for _ in range(3)]; q = np.sqrt((u**2).mean()) + 1e-9; u, v, w = [a / q * .55 * S for a in (u, v, w)]; out_ = np.clip(1.2 - rr * .5, 0, 1) * D
for a, A_ in ((u, X), (v, Y), (w, Z)): a += (A_ - c) / (13.5 * S) * out_ * .5 * S
u, v, w = project(u, v, w); dt = .6; frames = []
edge = lambda A_: np.clip((1 - np.abs(A_ / (N - 1) * 2 - 1)) * 6, 0, 1); E_ = edge(X) * edge(Y) * edge(Z)
for f in range(FR):
    for _ in range(SUB if f else 0):
        v += (T * .20 + D * .015) * S * dt; mv = (v * D).sum() / D.sum(); v -= mv; mx, mz = (u * D).sum() / D.sum(), (w * D).sum() / D.sum(); u -= mx; w -= mz
        confine(u, v, w, .30); u, v, w = project(u, v, w); a, b, e = u, v, w; u, v, w = [adv1(q, a, b, e, dt) for q in (u, v, w)]; D, T = [adv(q, a, b, e, dt) for q in (D, T)]; T *= 1 - .012 * dt; T -= .030 * T**4 * dt; T = np.maximum(T, 0); D *= .9972; u *= .990; v *= .988; w *= .990
    # keep the middle of the smoke in the middle of the picture
    m = D.sum(); ph = [np.angle((D * np.exp(2j * np.pi * A_ / N)).sum()) / (2 * np.pi) * N for A_ in (X, Y, Z)]; sh = [int(round(c - p)) % N for p in ph]
    if any(s % N for s in sh): u, v, w, T, D = [np.roll(q, sh, (0, 1, 2)) for q in (u, v, w, T, D)]
    d = D * E_ * .17 / S
    def tr(ax, rev):
        q = np.cumsum(np.flip(d, ax) if rev else d, axis=ax); q = np.flip(q, ax) if rev else q; return np.exp(-q * .60) * .80 + np.exp(-q * .15) * .20
    view = np.exp(-(np.cumsum(np.flip(d, 2), axis=2)[:, :, ::-1] - d)); al = 1 - np.exp(-d.sum(2)); wgt = d * view; tot = wgt.sum(2) + 1e-5
    L = [(wgt * tr(ax, rev)).sum(2) / tot for ax, rev in ((0, True), (1, True), (2, True), (0, False), (1, False), (2, False))]; heat = (wgt * T).sum(2) / tot; hm = np.percentile(heat[al > .15], 99.5) if (al > .15).any() else 1; heat = np.clip(heat / max(hm, 1e-4), 0, 1)
    frames.append([q[:, ::-1].T for q in (*L, al, heat)]); print(f, round(time.time() - t0), 'cover', round(float((al > .1).mean()), 3), 'edge', round(float(max(al[0].max(), al[-1].max(), al[:, 0].max(), al[:, -1].max())), 3), 'hot', round(float(hm), 3), flush=True)
np.save(out + '/puff_frames.npy', np.array(frames, f32))
for W, tag in ((128, ''), (256, '_big')):
    C = 8; A = np.zeros((W * (FR // C), W * C, 4), f32); B = A.copy()
    for i in range(FR):
        q = [np.clip(zoom(p, W / p.shape[0], order=3), 0, 1) for p in frames[i]]; y0, x0 = i // C * W, i % C * W; s = np.s_[y0:y0 + W, x0:x0 + W]; A[s] = np.stack([q[0], q[1], q[2], q[6]], -1); B[s] = np.stack([q[3], q[4], q[5], q[7]], -1)
    for n_, p in (('a', A), ('b', B)): Image.fromarray((np.clip(p, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{out}/smoke_{n_}{tag}.png')
print('done', round(time.time() - t0))
