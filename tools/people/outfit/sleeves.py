# sleeves.py DIR name...: the folds that stand out like wings at shoulder, armpit and elbow are laid down on the arm, the pouch under the arm on the body. DIR/name.{json,pos,nor,si,sw,l0..2} (raw arrays of a piece) -> .pos2 .nor2;  PIC=out.jpg draws before and after
import sys, os, json, numpy as np; from scipy.ndimage import gaussian_filter1d, gaussian_filter
T, *names = sys.argv[1:]; ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); J = {m: np.array(p, float) for m, p in ((-1, [[-.21, 1.428, .025], [-.416, 1.23, .019], [-.588, 1.046, -.081]]), (1, [[.21, 1.428, .025], [.416, 1.23, .019], [.588, 1.046, -.081]]))}; NT, NA = 44, 20
def smooth(V, F, N0, ch):
    key = np.round(V * 4e3).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros((inv.max() + 1, 3)); [np.add.at(N, inv[F[:, k]], fn) for k in range(3)]; N = N[inv]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12; N *= np.where((N * N0).sum(1) < -.2, -1, 1)[:, None]; o = N0 * (1 - ch[:, None]) + N * ch[:, None]; return o / (np.linalg.norm(o, axis=1, keepdims=True) + 1e-12)
def lay(k):
    H = json.load(open(f'{T}/{k}.json')); V = np.fromfile(f'{T}/{k}.pos', np.int16).reshape(-1, 4)[:, :3] * H['scale'] / 32767 + [0, 1, 0]; N = np.fromfile(f'{T}/{k}.nor', np.int8).reshape(-1, 4)[:, :3] / 127.; si = np.fromfile(f'{T}/{k}.si', np.uint8).reshape(-1, 4); sw = np.fromfile(f'{T}/{k}.sw', np.uint8).reshape(-1, 4) / 255.; F = np.fromfile(f'{T}/{k}.l0', np.uint32).reshape(-1, 3); O = V.copy(); moved = np.zeros(len(V)); W = np.zeros((len(V), 57)); [np.add.at(W, (np.arange(len(V)), si[:, j]), sw[:, j]) for j in range(4)]
    for m, P in J.items():
        a, b, c = P; L1, L2 = np.linalg.norm(b - a), np.linalg.norm(c - b); u1, u2 = (b - a) / L1, (c - b) / L2; bones = [7, 8] if m < 0 else [11, 12]; w = (np.isin(si, bones) * sw).sum(1); s = np.where((V[:, 0] * m > .165) & ((V[:, 1] > 1.22) | (w > .3)))[0]; X = V[s]
        # place along the bent arm, with a round corner at the elbow
        t = (X - a) @ u1; t2 = (X - b) @ u2; mid = np.array([0, 0, 0.]); e = ss(-.05, .05, ((X - b) @ (u1 + u2) / np.linalg.norm(u1 + u2))); C = (a + u1 * t[:, None]) * (1 - e)[:, None] + (b + u2 * t2[:, None]) * e[:, None]; s_ = t * (1 - e) + (L1 + t2) * e; u = u1 * (1 - e)[:, None] + u2 * e[:, None]; u /= np.linalg.norm(u, axis=1, keepdims=True); D = X - C; D -= (D * u).sum(1, keepdims=True) * u; r = np.linalg.norm(D, axis=1); d = D / (r[:, None] + 1e-9)
        up = np.array([-m * u1[1] * -1, 0, 0]); up = np.cross(u, [0, 0, 1.]) * -m; up /= np.linalg.norm(up, axis=1, keepdims=True); up *= np.sign(up[:, 1:2] + 1e-9); sd = np.cross(u, up); th = np.arctan2((d * sd).sum(1), (d * up).sum(1)); L = L1 + L2; ti = np.clip((s_ + .06) / (L + .08) * NT, 0, NT - 1.001); ai = (th / (2 * np.pi) + 1) % 1 * NA
        G = np.full((NT, NA), np.nan); it, ia = ti.astype(int), ai.astype(int) % NA
        for i in range(NT):
            for j in range(NA):
                q = (it == i) & (ia == j)
                if q.sum() > 1: G[i, j] = np.percentile(r[q], 78)
        ok = ~np.isnan(G); g0 = np.where(ok, G, 0); f = lambda g, x, y: gaussian_filter(g, (x, y), mode=('nearest', 'wrap')); E = f(g0, 4.2, 1.6) / (f(ok.astype(float), 4.2, 1.6) + 1e-6); E = np.maximum(E, .060 - .012 * ss(.25, .5, np.arange(NT) / NT * (L + .08) - .06)[:, None]); i0, j0 = ti - .5, ai - .5; ia0, ja0 = np.floor(i0).astype(int), np.floor(j0).astype(int); x, y = i0 - ia0, j0 - ja0; at = lambda i, j: E[np.clip(i, 0, NT - 1), j % NA]; R = (at(ia0, ja0) * (1 - y) + at(ia0, ja0 + 1) * y) * (1 - x) + (at(ia0 + 1, ja0) * (1 - y) + at(ia0 + 1, ja0 + 1) * y) * x
        de = r - R; de = np.where(de > .002, .002 + .0035 * np.tanh((de - .002) / .02), np.where(de < -.012, -.012 + (de + .012) * .35, de)); down = (1 - np.cos(th)) / 2; start = -.035 + .10 * down; k0 = ss(start, start + .075, s_) * (1 - ss(L - .075, L - .045, s_)) * ss(.180, .245, np.abs(X[:, 0])) * (1 - ss(.13, .19, r) * ss(.2, .6, down)) * np.where(w[s] > .3, 1, ss(1.22, 1.30, X[:, 1])); nr = r + (R + de - r) * k0; 
        # cloth lying on cloth moves with it: one smooth map of weights for all layers
        B = np.zeros((NT, NA, 57)); n_ = np.zeros((NT, NA)); np.add.at(B, (it, ia), W[s]); np.add.at(n_, (it, ia), 1); fw = lambda g: gaussian_filter(g, (3.2, 1.3, 0), mode=('nearest', 'wrap', 'nearest')); B = fw(B) / (f(n_, 3.2, 1.3)[..., None] + 1e-4); at3 = lambda i, j: B[np.clip(i, 0, NT - 1), j % NA]; x3, y3 = x[:, None], y[:, None]; Wn = (at3(ia0, ja0) * (1 - y3) + at3(ia0, ja0 + 1) * y3) * (1 - x3) + (at3(ia0 + 1, ja0) * (1 - y3) + at3(ia0 + 1, ja0 + 1) * y3) * x3; kw = (k0 * .92)[:, None]; W[s] = W[s] * (1 - kw) + Wn / (Wn.sum(1, keepdims=True) + 1e-9) * kw
        O[s] = C + (X - C) + d * (nr - r)[:, None]; moved[s] = np.clip(np.abs(nr - r) / .004, 0, 1) * 1.; print(' ', k, 'arm', m, 'points', len(s), 'moved mm p50/95/max', np.percentile(np.abs(nr - r) * 1e3, (50, 95, 100)).round(1))
    # the pouch of cloth under the arm: with the arm lifted it hung there like a pocket. It goes back to the side of the body.
    wa = W[:, [7, 8, 9, 11, 12, 13]].sum(1); ax = np.abs(O[:, 0]); y = O[:, 1]; tr = (wa < .1) & (ax < .24); ys = np.arange(1.06, 1.46, .02); X0 = np.percentile(ax[tr & (y > 1.02) & (y < 1.10)], 97); mid = [O[tr & (ax < .12) & (np.abs(y - v) < .02), 2] for v in ys]; zf = gaussian_filter1d([np.percentile(z, 3) for z in mid], 1.5); zb = gaussian_filter1d([np.percentile(z, 97) for z in mid], 1.5)
    zc, hz = np.interp(y, ys, (zf + zb) / 2), np.interp(y, ys, (zb - zf) / 2) + .004; Rx = X0 + np.interp(y, [1.08, 1.20, 1.30, 1.38, 1.44], [0, .003, .012, .035, .08]); ro = ((ax / Rx) ** 2.4 + (np.abs(O[:, 2] - zc) / hz) ** 2.4) ** (1 / 2.4); kk = ss(.12, .165, ax) * (1 - ss(.30, .70, wa)) * ss(1.08, 1.13, y) * (1 - ss(1.38, 1.44, y)) * (ro > 1); f_ = 1 + ((1 + .16 * (ro - 1)) / np.maximum(ro, 1e-6) - 1) * kk; was = O.copy(); O[:, 0] *= f_; O[:, 2] = zc + (O[:, 2] - zc) * f_; dm = np.linalg.norm(O - was, axis=1); moved = np.maximum(moved, np.clip(dm / .004, 0, 1)); print('   pouch', int((dm > .003).sum()), 'most mm', (dm.max() * 1e3).round(1), 'half width', X0.round(3))
    ch = moved.copy()
    for _ in range(4): z = np.maximum.reduce([ch[F[:, 0]], ch[F[:, 1]], ch[F[:, 2]]]) * .8; [np.maximum.at(ch, F[:, j], z) for j in range(3)]
    N2 = smooth(O, F, N, np.clip(ch, 0, 1)); q = np.fromfile(f'{T}/{k}.pos', np.int16).reshape(-1, 4); q[:, :3] = np.clip(np.round((O - [0, 1, 0]) / H['scale'] * 32767), -32767, 32767); q.tofile(f'{T}/{k}.pos2'); z = np.fromfile(f'{T}/{k}.nor', np.int8).reshape(-1, 4); z[:, :3] = np.round(N2 * 127); z.tofile(f'{T}/{k}.nor2'); i4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, i4, 1); w4 /= w4.sum(1, keepdims=True); q4 = np.floor(w4 * 255).astype(int); q4[:, 0] += 255 - q4.sum(1); np.where(q4 > 0, i4, 0).astype(np.uint8).tofile(f'{T}/{k}.si2'); q4.astype(np.uint8).tofile(f'{T}/{k}.sw2'); np.save(f'{T}/{k}.W.npy', W.astype(np.float32)); return V, O, F
res = {k: lay(k) for k in names}
if os.environ.get('PIC'):
    from PIL import Image, ImageDraw; I = Image.new('RGB', (1700, 560 * len(names)), (40, 40, 46)); D = ImageDraw.Draw(I)
    for n, k in enumerate(names):
        V, O, F = res[k]
        si, sw = (np.fromfile(f'{T}/{k}.{e}', np.uint8).reshape(-1, 4) for e in ('si', 'sw')); W0 = np.zeros((len(V), 57)); [np.add.at(W0, (np.arange(len(V)), si[:, j]), sw[:, j] / 255.) for j in range(4)]; W1 = np.load(f'{T}/{k}.W.npy')
        def low(X, W):  # arms down
            o = X.copy()
            for m, P in J.items(): b = [7, 8, 9] if m < 0 else [11, 12, 13]; a = m * .62; R = np.array([[np.cos(a), np.sin(a), 0], [-np.sin(a), np.cos(a), 0], [0, 0, 1]]); o += (((X - P[0]) @ R.T + P[0]) - X) * W[:, b].sum(1, keepdims=True)
            return o
        for h, X in enumerate((low(V, W0), low(O, W1))):
            P = X[F]; fn = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
            for i in np.argsort(-P.mean(1)[:, 2]):
                if fn[i, 2] < 0: g = int(50 + 190 * max(0, fn[i] @ np.array([.5, .5, -.7]))); D.polygon([(h * 850 + 425 - p[0] * 680, n * 560 + 60 - (p[1] - 1.60) * 680) for p in P[i]], fill=(g, g, g))
    I.save(os.environ['PIC'])
