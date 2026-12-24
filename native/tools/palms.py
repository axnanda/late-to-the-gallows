"""The player's own hands and gloves, from data/people/palms.npz and models/you/palm-*.jpg (made by tools/hands). Used by cook_people.py; if one of the two is missing the hands of the scanned clothes stay."""
import numpy as np
from pathlib import Path
KINDS = ('bare', 'wool', 'leather', 'tac', 'thin'); F, WR = 42, 13; _D = {}
TONES = {'': [1., 1., 1.], '.mid': [.76, .70, .66], '.dark': [.30, .24, .21]}
def ready(assets, data): return (Path(data) / 'people/palms.npz').exists() and all((Path(assets) / f'models/you/palm-{k}_{c}.jpg').exists() for k in KINDS for c in 'cns')
def store(data):
    if not _D: _D.update(np.load(Path(data) / 'people/palms.npz'))
    return _D
def bind(old, data):                                                                              # the fingers of all he wears stand where those of the new hand do
    b = np.array(old, float).reshape(-1, 3); f = store(data)['bind']; b[42:57] = f; b[27:42] = f * [-1, 1, 1]; return b
def shape(data, k, side):
    d = store(data); P = d[f'{k}.P'] / 1e5 + d['origin']; N = d[f'{k}.N'] / 127.; i = d[f'{k}.si'].astype(int); m = np.concatenate([[WR], np.arange(F, F + 15), [WR - 1]])[i]; L = [d[f'{k}.l{q}'].astype(np.int64) for q in range(3)]
    if not side: P, N = P * [-1, 1, 1], N * [-1, 1, 1]; m = np.where(m >= F, m - 15, m - 4); L = [q[:, ::-1] for q in L]
    return dict(pos=P, nor=N, uv=d[f'{k}.uv'] / 65535., si=m, sw=d[f'{k}.sw'], lods=L, own=i, P=d[f'{k}.P'] / 1e5)
def looking_out(data, k, A):                                                                      # what of the skin a glove leaves to be seen, and a little under its edge
    d = store(data); f = d['bind'] - d['origin']; along = f[6] / np.linalg.norm(f[6]); al = A['P'] @ along; edge = dict(wool=-.072, leather=-.062, tac=-.052, thin=-.050)[k]; out = al < edge + .010
    if k == 'wool':
        cut = [-.006, -.0035, -.0045, -.0045, -.003]; w = np.zeros((len(al), 17)); np.put_along_axis(w, A['own'], A['sw'] / 255., 1); own = w[:, 1:16].reshape(-1, 5, 3).sum(2)
        for q in range(5): a, b = f[3 * q], f[3 * q + 1]; ln = np.linalg.norm(b - a); out |= (own.argmax(1) == q) & (own.max(1) > .5) & (((A['P'] - a) @ ((b - a) / ln)) > ln + cut[q] - .009)
    return out
def piece(P, out, data, pid):                                                                     # P: the module cook_people
    k = pid[6:]; H, _ = P.shapes(data); d = store(data); B = bind(H['rig']['bind'], data); r = []
    for tone, dye in TONES.items():
        if tone and k not in ('bare', 'wool'): continue                                                # no skin to be seen: one for all
        S = P.Shape(B); sm, ss_, sf = P.stuff(7, float(d['bare.metres'])); skin = S.mat(name='skin', color='people/palm-bare', normal='people/palm-bare_n', surf='people/palm-bare_s', tint=[*dye, 1], flags=P.SKIN | P.DETAIL, detail=sm, detailScale=ss_, spec=.36, bump=1.)
        if k != 'bare': sm, ss_, sf = P.stuff(dict(wool=6, leather=3, tac=2, thin=6)[k], float(d[f'{k}.metres'])); glove = S.mat(name=pid, color=f'people/palm-{k}', normal=f'people/palm-{k}_n', surf=f'people/palm-{k}_s', flags=P.CLOTH | P.DETAIL, detail=sm, detailScale=ss_, spec=dict(wool=.9, leather=.02, tac=.3, thin=.45)[k], bump=1.)
        for side in (0, 1):
            A = shape(data, 'bare', side); o = S.add(A, A['uv']); keep = np.ones(len(A['pos']), bool) if k == 'bare' else looking_out(data, k, A)
            for l, t in enumerate(A['lods']):
                t = t[keep[t].any(1)] + o
                if len(t): S.put(l, t, np.full(len(t), skin))
            if k != 'bare':
                A = shape(data, k, side); o = S.add(A, A['uv'])
                for l, t in enumerate(A['lods']): S.put(l, t + o, np.full(len(t), glove))
        r.append(S.write(Path(out) / f'model/people/{pid}{tone}.lfm', H['rig'], [0, .0012, .006]))
    return f'{pid}: {r}'
def pictures(P, out, assets, k):
    n = lambda c: f'{assets}/models/you/palm-{k}_{c}.jpg'; w = 2048 if k == 'bare' else 1024; nm = P.cl.load(n('n')); P.cl.texture(out, f'people/palm-{k}', n('c'), 'color', size=w if k in ('bare', 'wool') else 512); P.cl.texture(out, f'people/palm-{k}_n', nm, 'normal', flip=True, size=w if k != 'thin' else 512); s = P.cl.load(n('s')).copy(); thin = s[..., 2].copy(); s[..., 3] = thin if k == 'bare' else 0; s[..., 2] = 0; P.cl.texture(out, f'people/palm-{k}_s', s, 'surf', size=1024 if k == 'bare' else 512, normals=nm); return 'palm ' + k
# ---- sleeves before his own eyes: the scan has no folds of its own. Fine triangles from the cuff to above the elbow, and cloth pushed together where it lies on the wrist and in the bend
CLOTH = dict(wool=(.036, .0060, 1.1), flannel=(.033, .0050, 1.2), canvas=(.036, .0062, 1.5), shell=(.032, .0050, 1.6), cold=(.050, .0085, 1.1))   # from fold to fold, how high, how sharp
def _finer(A, t, near, most):                                                                     # every edge that is too long is cut in the middle: neighbours decide alike, so no gap opens
    P = A['pos']; e = np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(3, -1).T; m = (P[u[:, 0]] + P[u[:, 1]]) / 2; cut = (np.linalg.norm(P[u[:, 0]] - P[u[:, 1]], axis=1) > most) & near(m); n = len(P); at = np.full(len(u), -1); at[cut] = n + np.arange(cut.sum()); a, b = u[cut].T; mid = lambda v: (v[a].astype(float) + v[b]) / 2
    bones = np.zeros((len(a), 57)); r = np.arange(len(a))
    for q in range(4): np.add.at(bones, (r, A['si'][a, q].astype(int)), A['sw'][a, q] / 2.); np.add.at(bones, (r, A['si'][b, q].astype(int)), A['sw'][b, q] / 2.)
    i = np.argsort(-bones, 1)[:, :4]; w = np.take_along_axis(bones, i, 1); w = np.floor(w / np.maximum(w.sum(1, keepdims=True), 1e-9) * 255); w[:, 0] += 255 - w.sum(1); nn = mid(A['nor']); nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9)
    B = dict(pos=np.concatenate([P, m[cut]]), nor=np.concatenate([A['nor'], nn]), uv=np.concatenate([A['uv'], mid(A['uv'])]), si=np.concatenate([A['si'], i]).astype(np.uint8), sw=np.concatenate([A['sw'], w]).astype(np.uint8), part=np.concatenate([A['part'], A['part'][a]])); M = at[inv]; out = []
    for x, y in zip(t.tolist(), M.tolist()):
        (a, b, c), (d, e_, f) = x, y; k = (d >= 0) + (e_ >= 0) + (f >= 0)
        if k == 0: out.append((a, b, c)); continue
        if k == 3: out += [(a, d, f), (d, b, e_), (f, e_, c), (d, e_, f)]; continue
        while (d < 0) if k == 1 else (f >= 0): a, b, c, d, e_, f = b, c, a, e_, f, d                      # turned until the cut ones stand first
        out += [(a, d, c), (d, b, c)] if k == 1 else [(d, b, e_), (a, d, e_), (a, e_, c)]
    return B, np.array(out)
def _soft(N, w, n): s = np.zeros((n, 3)); np.add.at(s, w, N); return (s / np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-12))[w]
def _faces(P, t, w, n): f = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); N = np.zeros((len(P), 3)); [np.add.at(N, t[:, i], f) for i in range(3)]; return _soft(N, w, n)
def _waves(P, size, seed): r = np.random.default_rng(seed); k = r.normal(size=(20, 3)); k /= np.linalg.norm(k, axis=1, keepdims=True); return np.sin(P @ (k * r.uniform(.6, 1.5, (20, 1)) * 2 * np.pi / size).T + r.uniform(0, 6.28, 20)).sum(1) / 4.5
def sleeves(A, t, bind, kind):
    lam, high, sharp = CLOTH[kind]; b = np.asarray(bind).reshape(-1, 3); ss = lambda a, b_, x: (lambda q: q * q * (3 - 2 * q))(np.clip((x - a) / (b_ - a), 0, 1)); near = lambda r, k: lambda P: np.minimum(np.linalg.norm(P - (b[13] * k + b[12] * (1 - k)), axis=1), np.linalg.norm(P - (b[9] * k + b[8] * (1 - k)), axis=1)) < r
    for q in range(3): A, t = _finer(A, t, near(.24, .5), lam * .5)
    for q in range(2): A, t = _finer(A, t, near(.115, .9), max(.0075, lam * .24))
    P, N = A['pos'].astype(float), A['nor'] / np.maximum(np.linalg.norm(A['nor'], axis=1, keepdims=True), 1e-9); _, w = np.unique(np.round(P / 5e-5).astype(np.int64), axis=0, return_inverse=True); w = w.reshape(-1); n = w.max() + 1; h = np.zeros(len(P)); before = _faces(P, t, w, n); dirs = _soft(N, w, n)
    for el, wr, up, seed in ((b[12], b[13], b[11], 1), (b[8], b[9], b[7], 2)):
        L = np.linalg.norm(el - wr); d = (el - wr) / L; q = P - wr; s = q @ d; mine = (np.linalg.norm(q - np.outer(np.clip(s, -.05, L + .1), d), axis=1) < .13) & (np.sign(P[:, 0]) == np.sign(wr[0])); a1 = np.cross(d, [0, 0, 1.]); a1 /= np.linalg.norm(a1); a2 = np.cross(d, a1); ph = np.arctan2(q @ a2, q @ a1); e = _waves(P, .05, seed * 7); f = _waves(P, .021, seed * 11); ridge = lambda x: (.5 + .5 * np.cos(2 * np.pi * x)) ** sharp - .35
        cuff = s.min() if not mine.any() else s[mine].min(); x = s - cuff                                  # x: from the edge of the cuff towards the elbow
        rings = ridge((x + .016 * np.sin(ph + 1.3 * seed) + .010 * np.sin(2 * ph + 2) + .007 * e) / lam) * ss(.020, .038, x) * ss(.17, .055, x) * np.clip(.70 + .55 * e, .1, 1.25)      # cloth pushed up behind the cuff
        long_ = ridge((ph * .046 + s * .42 + .012 * e) / (lam * 1.9)) * ss(.06, .12, x) * ss(L + .10, L, s) * np.clip(.35 + .5 * _waves(P, .09, seed * 5), 0, 1) * .95                      # long ones that wind round the forearm
        inner = np.clip((N @ (((wr - el) + (up - el)) / np.linalg.norm((wr - el) + (up - el)) if np.linalg.norm((wr - el) + (up - el)) > .02 else np.array([0, 0, -1.]))) * .6 + .55, 0, 1); bend = ridge((s - L + .010 * np.sin(ph * 2) + .005 * f) / (lam * .85)) * np.exp(-((s - L) / .055) ** 2) * inner * 1.15
        seam = -.55 * np.exp(-((x - .019) / .0022) ** 2); hem = .35 * ss(.019, .012, x)                          # the hem of the cuff and its stitching
        h = np.where(mine, (rings + long_ + bend) * high + (seam + hem) * .0016 + .00035 * f, h)
    s_ = np.zeros(n); c_ = np.zeros(n); np.add.at(s_, w, h); np.add.at(c_, w, 1); h = (s_ / c_)[w]; Q = P + dirs * h[:, None]; after = _faces(Q, t, w, n); M = N + (after - before) * .9; A = dict(A, pos=Q, nor=M / np.maximum(np.linalg.norm(M, axis=1, keepdims=True), 1e-9)); return A, t
