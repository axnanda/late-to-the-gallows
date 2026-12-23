# pack.py [what...]: head-<id>.bin, hair-<style>.bin (strand planes), hair.bin (painted layers) for the game.   env WORK, OUT = assets/models/people-heads
import sys; sys.path.insert(0, sys.path[0]); from common import *; import subprocess, io
OUT = os.environ['OUT']; os.makedirs(OUT, exist_ok=True); NM = ROOT + '/npm/node_modules'; HERE = os.path.dirname(os.path.abspath(__file__)); T = H + '/tmp'; os.makedirs(T, exist_ok=True)
ss = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1)); rd = lambda f: Image.open(f'{H}/tx/{f}.png').convert('RGB'); pad = lambda b: b + b'\0' * (-len(b) % 4)
def avif(im, q, full=False): b = io.BytesIO(); im.save(b, 'AVIF', quality=q, subsampling='4:4:4' if full else '4:2:0', speed=8); return b.getvalue()
def piece(name, V, N, U, Wt, part, lods, pics, extra={}):
    w = Wt.astype(float); i4 = np.argsort(-w, 1)[:, :4]; w4 = np.take_along_axis(w, i4, 1); w4 /= w4.sum(1, keepdims=True); q = np.floor(w4 * 255).astype(int); q[:, 0] += 255 - q.sum(1); i4 = np.where(q > 0, i4, 0); SC = 1.3; f = f'{T}/{name}.x'; nv = len(V)
    P = np.clip(np.round((V[:, [0, 2, 1]] * [1, 1, -1] - [0, 1, 0]) / SC * 32767), -32767, 32767).astype(np.int16); NN = np.round(N[:, [0, 2, 1]] * [1, 1, -1] * 127).astype(np.int8)
    np.c_[P, np.zeros(nv, np.int16)].astype(np.int16).tofile(f + 'p'); np.c_[NN, np.zeros(nv, np.int8)].astype(np.int8).tofile(f + 'n'); np.round(np.clip(U, 0, 1) * 65535).astype(np.uint16).tofile(f + 'u'); i4.astype(np.uint8).tofile(f + 'i'); q.astype(np.uint8).tofile(f + 'w'); part.astype(np.uint8).tofile(f + 't'); np.concatenate([l.ravel() for l in lods]).astype(np.uint32).tofile(f + 'x')
    r = subprocess.run(['node', HERE + '/../outfit/enc.mjs', NM, f, str(nv), *[str(l.size) for l in lods]], capture_output=True, text=True); assert r.returncode == 0, r.stderr; X = json.loads(r.stdout); blob = pad(open(f + 'z', 'rb').read()); X.update(scale=SC, size=[S, S], **extra)
    for k, b in pics.items(): X[k] = [len(blob), len(b)]; blob = pad(blob + b)
    h = json.dumps(X, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(f'{OUT}/{name}.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); print(name, nv, [len(l) for l in lods], 'mesh', X['color'][0] // 1024 if 'color' in X else 0, 'pictures', [len(b) // 1024 for b in pics.values()], 'KB', os.path.getsize(f'{OUT}/{name}.bin') // 1024, flush=True); [os.remove(f + k) for k in 'pnuiwtxz']
def boxes(uv, tri, V):  # lashes: four planes, two at each eye
    l = comps(tri, len(V)); return l
def lashes(d, k):
    """eyelashes: planes at the eyes -> points, normals, places in the strip, weights, faces; and the strip's alpha"""
    B = load(WHO[k][0]); op = [i for i, m in enumerate(B['mats']) if 'opacity' in m]; strip = np.zeros((128, S), np.float32)
    if not op or not WHO[k][2]: return None, strip
    s = np.where(B['m'] == op[0])[0]; F = B['f'][s]; UV = B['uv'][s]; l = comps(F, len(B['v'])); im = tex(WHO[k][0], 'opacity_color', True)[..., 3]; o = []; n = 0; V = B['v'] + d['mv']
    for c in np.unique(l):
        q = l == c; P = V[F[q]].reshape(-1, 3)
        if q.sum() > 60 or P[:, 1].min() < .08 or abs(P[:, 2].mean() - 1.686) > .02 or n > 3: continue
        u = UV[q].reshape(-1, 2) % 1.; lo, hi = u.min(0), u.max(0); a, b = (lo * im.shape[0]).astype(int), np.ceil(hi * im.shape[0]).astype(int); cut = im[a[1]:b[1], a[0]:b[0]]; x0 = int((.26 + .18 * n) * S); wd, ht = int(.17 * S), 58; turn = cut.shape[0] > cut.shape[1]; cut = cut.T if turn else cut; strip[4:4 + ht, x0:x0 + wd] = cv2.resize(cut, (wd, ht), interpolation=cv2.INTER_AREA); t = (u - lo) / (hi - lo); t = t[:, ::-1] if turn else t
        o.append((P, np.stack([(x0 + t[:, 0] * wd) / S, (S - 128 + 4 + t[:, 1] * ht) / S], 1), B['w'][F[q]].reshape(-1, 57))); n += 1
    if not o: return None, strip
    P, U, Wt = (np.concatenate(z) for z in zip(*o)); key = np.round(np.c_[P * 1e5, U * 1e5]).astype(np.int64); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P = P[i]; N = P - np.array([0, .06, 1.686]); N[:, 0] *= .3; N /= np.linalg.norm(N, axis=1, keepdims=True); return (P, N, U[i], Wt[i], inv.ravel().reshape(-1, 3)), strip
def head(k):
    d = np.load(f'{H}/net/{dict(wes="cole", luis="nick").get(k, k)}.npz'); V, N, U, Wt, F = d['v'], d['n'], d['uv'], d['w'], d['f']; n = len(V)  # wes and luis: their own shapes wear a cap and a cloth; the men share one net, so their skins go on two others
    from scipy.spatial import cKDTree; inn = d['inner'].astype(bool); lip = V[~inn]; dist = cKDTree(lip).query(V[inn])[0]; V = V.copy(); kk = np.clip(dist / .008, 0, 1); zl = V[inn][dist < 2e-4][:, 2].mean(); V[inn, 1] -= .026 * kk; V[inn, 2] += (zl - V[inn, 2]) * .55 * kk; V[inn, 0] *= 1 - .3 * kk  # the inside of the mouth stays behind the lips
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector; fs = F[~inn[F].any(1)]; fs = fs[(V[fs][:, :, 1].min(1) > .02) & (V[fs][:, :, 2].max(1) < 1.68)]; bv = BVHTree.FromPolygons([tuple(x) for x in V], fs.tolist()); fi_ = F[inn[F].all(1)]; free = np.zeros(len(V), bool); free[np.where(inn)[0][dist > 2e-4]] = True; back = Vector((0, -1, 0)); poke = 0
    def out(p): h = bv.ray_cast(Vector(p) + Vector((0, .0028, 0)), back, .014); return h[3] + .0005 if h[0] is not None and h[1].y > .15 else 0  # skin close behind it: it is in front of the face
    for _ in range(4):
        mv_ = np.zeros(len(V))
        for i in np.where(free)[0]: mv_[i] = out(V[i])
        for t in fi_: q = out(V[t].mean(0)); mv_[t] = np.maximum(mv_[t], q)
        mv_[~free] = 0; V[:, 1] -= mv_; poke += int((mv_ > 0).sum())
    print(k, 'poking', poke, end=' ')  # and never comes through them
    part = np.c_[np.where(d['inner'], 110, 255), np.zeros(n), np.full(n, 7), np.clip(d['thin'] * 255, 0, 255)]; f = f'{T}/{k}'
    # a crease that folded over itself on the skin of the mouth is ironed out
    pid = np.unique(np.round(V * 5e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); fs = F[~inn[F].any(1)]; fs = fs[(np.abs(V[fs].mean(1) - [0, .115, 1.612]) < [.045, .05, .025]).all(1)]
    for _ in range(12):
        P_ = V[fs]; fn = np.cross(P_[:, 1] - P_[:, 0], P_[:, 2] - P_[:, 0]); ar = np.linalg.norm(fn, axis=1) + 1e-15; bad = ((fn / ar[:, None] * N[fs].mean(1)).sum(1) < .25) & (ar > 4e-7)
        if not bad.any(): break
        m = pid.max() + 1; S_, C_ = np.zeros((m, 3)), np.zeros(m); [(np.add.at(S_, pid[fs[:, a]], V[fs[:, b]]), np.add.at(C_, pid[fs[:, a]], 1)) for a in range(3) for b in range(3) if a != b]; hit = np.isin(pid, pid[fs[bad]]) & ~inn; V[hit] += ((S_ / np.maximum(C_, 1)[:, None])[pid[hit]] - V[hit]) * .5
    print('creases left', int(bad.sum()), end=' ')
    V.astype(np.float32).tofile(f + '.sp'); np.c_[N, U * 3].astype(np.float32).tofile(f + '.sa'); F.astype(np.uint32).tofile(f + '.s0'); lk = np.zeros(n, np.uint8); lk[inn] = 1; edge = d['v'][inn][dist < 2e-4]; lk[cKDTree(edge).query(V)[0] < .010] = 1; lk.tofile(f + '.sl');  # lips stay as they are
    r = subprocess.run(['node', HERE + '/simplify.mjs', NM, f, str(n), '6500', '620'], capture_output=True, text=True); assert r.returncode == 0, r.stderr; print(r.stdout.replace('\n', ' '), end=''); l0, l2 = (np.fromfile(f + e, np.uint32).reshape(-1, 3) for e in ('.s1', '.s2')); l1 = d['f1']
    z_ = V[:, 2]; rr = np.hypot(V[:, 0], V[:, 1] - .004); up = lambda a, b: np.clip((z_ - a) / b, 0, 1) ** 2; lim = (.060 + .06 * up(1.535, .06)) if WHO[k][2] else (.064 + .08 * up(1.535, .06)); lim = np.where((V[:, 1] < -.02) & bool(WHO[k][2]), np.minimum(lim, .066 + .05 * np.clip((z_ - 1.595) / .05, 0, 1)), lim); low = (z_ < 1.64) & (rr > lim) & ((V[:, 1] < -.02) | (z_ < 1.60)) & (np.abs(V[:, 0]) < .075); V[low, :2] = [0, .004] + (V[low, :2] - [0, .004]) * (lim[low] / rr[low])[:, None]  # shoulders and the root of an old plait are not wanted
    # the collar of the shirt was made on cole's neck: under its edge nobody's neck is wider than his
    if k not in ('cole', 'wes'):
        q = np.load(f'{H}/net/cole.npz'); hisn = BVHTree.FromPolygons([tuple(x) for x in q['v']], q['f1'].tolist())
        for i in np.where((V[:, 2] < 1.575) & (np.abs(V[:, 0]) < .20))[0]:
            z0 = V[i, 2]; e = V[i, :2] - [0, .010]; ed = 1.548 - .030 * e[1] / np.hypot(*e) - .006; zr = max(z0, ed); c = Vector((0, .008 - .25 * (zr - 1.55), zr)); e = V[i, :2] - np.array(c[:2]); r_ = np.hypot(*e); h = hisn.ray_cast(c, Vector((e[0] / r_, e[1] / r_, 0)), .12); m_ = 1 - np.clip((z0 - (1.548 - .030 * e[1] / r_)) / .012, 0, 1)
            if h[0] is not None and r_ > h[3] - .001 and m_ > 0: V[i, :2] -= e / r_ * (r_ - h[3] + .001) * m_
    # the neck goes on under the shirt: a skirt at the lower edge
    def skirt(l):
        nonlocal V, N, U, Wt, part, n
        ed = np.r_[l[:, [0, 1]], l[:, [1, 2]], l[:, [2, 0]]]; pid = np.unique(np.round(V * 2e4).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); a, b = pid[ed[:, 0]], pid[ed[:, 1]]; key = a.astype(np.int64) * len(V) + b; rev = b.astype(np.int64) * len(V) + a; bo = ed[~np.isin(key, rev)]; bo = bo[(V[bo][:, :, 2].max(1) < 1.635) & (part[bo[:, 0], 0] > 200) & ~((np.abs(V[bo[:, 0], 0]) < .04) & (V[bo[:, 0], 1] > .06) & (V[bo[:, 0], 2] > 1.58))]
        if not len(bo): return l
        u = np.unique(bo); at = np.full(len(V), -1); at[u] = np.arange(len(u)) + len(V); c = np.array([0, .005, 0]); P = V[u].copy(); P[:, :2] = c[:2] + (P[:, :2] - c[:2]) * .92; P[:, 2] -= .055; f2 = np.r_[np.c_[bo[:, 0], at[bo[:, 0]], bo[:, 1]], np.c_[bo[:, 1], at[bo[:, 0]], at[bo[:, 1]]]]; V = np.r_[V, P]; N = np.r_[N, N[u]]; U = np.r_[U, np.c_[U[u, 0], np.minimum(U[u, 1] + .01, .87)]]; Wt = np.r_[Wt, Wt[u]]; part = np.r_[part, part[u]]; n = len(V); return np.r_[l, f2]
    l0, l1, l2 = skirt(l0), skirt(l1), skirt(l2)
    ne = len(d['ev']); e = d['ef'] + n; V, N, U, Wt = np.r_[V, d['ev']], np.r_[N, d['en']], np.r_[U, d['euv']], np.r_[Wt, d['ew']]; part = np.r_[part, np.tile([0, 255, 255, 0], (ne, 1))]; L, strip = lashes(d, k); l0, l1, l2 = np.r_[l0, e], np.r_[l1, e], np.r_[l2, e]
    if L: m = len(V); V, N, U, Wt = np.r_[V, L[0]], np.r_[N, L[1]], np.r_[U, L[2]], np.r_[Wt, L[3]]; part = np.r_[part, np.tile([0, 200, 255, 0], (len(L[0]), 1))]; l0 = np.r_[l0, L[4] + m]; l1 = np.r_[l1, L[4] + m]
    c = clean(np.asarray(rd(k + '_bare')).copy(), k); mouth = (cell_mouth(k) * .55).astype(np.uint8); q = S - 128; c[q:] = 0; c[int(.878 * S):int(.998 * S), int(.13 * S):int(.25 * S)] = mouth; c[q:, int(.255 * S):] = (strip[:, int(.255 * S):, None] * 255); lin = (c / 255.) ** 2.2; y, x = np.mgrid[0:S, 0:S] / S; ch = (np.abs(np.abs(x - .5) - .15) < .05) & (np.abs(y - .50) < .05) | (np.abs(x - .5) < .1) & (np.abs(y - .75) < .03); tone = np.median(lin[ch], 0)
    old = f'{OUT}/head-{k}.bin'; pics = None
    if os.environ.get('KEEP') and os.path.exists(old): b = open(old, 'rb').read(); n0 = struct.unpack('<I', b[:4])[0]; h0 = json.loads(b[4:4 + n0]); pics = {q: b[4 + n0 + h0[q][0]:][:h0[q][1]] for q in ('color', 'normal')}  # KEEP=1: only the shape is new
    piece('head-' + k, V, N, U, Wt, part, [l0, l1, l2], pics or dict(color=avif(Image.fromarray(c), 63), normal=avif(rd(k + '_nr'), 58)), dict(tone=np.round(tone, 4).tolist(), age=WHO[k][1], woman=WHO[k][2]))
def clean(c, k):
    """shirt and shadow at the lower end of the neck become skin; wes: the blotches on brow and cheeks go"""
    s = cv2.resize(c, (256, 256), interpolation=cv2.INTER_AREA); lab = cv2.cvtColor(s, cv2.COLOR_RGB2LAB).astype(float); yy, xx = np.mgrid[0:256, 0:256] / 256.; ref = np.median(lab[(yy > .655) & (yy < .71) & (np.abs(xx - .5) < .25)], 0); d = np.hypot(lab[..., 0] - ref[0], (np.hypot(lab[..., 1] - ref[1], lab[..., 2] - ref[2])) * 2)
    bad = ((yy > .715) & ((d > 34) | (yy > .80))) | ((yy > .70) & (np.abs(xx - .5) > .40)); bad = cv2.dilate(bad.astype(np.uint8), np.ones((9, 9))) * (yy > .69); fill = cv2.inpaint(s, bad.astype(np.uint8), 5, cv2.INPAINT_TELEA); fill = cv2.GaussianBlur(fill, (0, 0), 5); fill = cv2.resize(fill, (S, S), interpolation=cv2.INTER_CUBIC).astype(float); m = cv2.GaussianBlur(cv2.resize(bad.astype(np.float32), (S, S)), (0, 0), 7)[..., None]
    grain = np.roll(c.astype(float) - cv2.GaussianBlur(c.astype(float), (0, 0), 9), int(.13 * S), 0); g0 = np.abs(grain).max(2) < 26; o = c * (1 - m) + (fill + grain * g0[..., None] * .7) * m
    L = cv2.cvtColor((np.clip(o, 0, 255) / 255).astype(np.float32), cv2.COLOR_RGB2LAB); low = cv2.GaussianBlur(L, (0, 0), 14); y0 = np.mgrid[0:S, 0:S][0] / S; ra = np.median(L[..., 1][int(.40 * S):int(.50 * S), int(.30 * S):int(.70 * S)]); rb = np.median(L[..., 2][int(.40 * S):int(.50 * S), int(.30 * S):int(.70 * S)]); near = ss(.56, .60, y0) * (1 - ss(.74, .80, y0))
    L[..., 1] += np.clip(ra - 3 - low[..., 1], 0, 14) * near * .85; L[..., 2] += np.clip(rb - 4 - low[..., 2], 0, 14) * near * .8; o = cv2.cvtColor(L, cv2.COLOR_LAB2RGB) * 255.  # the green of a shaved beard
    if k == 'luis':  # where the cloth sat on his brow
        y, x = np.mgrid[0:S, 0:S] / S; f = o.astype(np.float32); w = (ss(.10, .15, y) * (1 - ss(.255, .285, y)) * (1 - ss(.22, .28, np.abs(x - .5))))[..., None]; gr = np.random.default_rng(3).normal(0, 3.2, (S, S)); o = f * (1 - w) + (cv2.GaussianBlur(f, (0, 0), 24) + cv2.GaussianBlur(gr.astype(np.float32), (0, 0), .8)[..., None] * 1.6) * w
    if k == 'wes':
        y, x = np.mgrid[0:S, 0:S] / S; ax = np.abs(x - .5); area = ss(.02, .05, np.hypot((ax - .105) / 1.9, y - .335)) * ss(.03, .06, np.hypot((ax - .10), (y - .385) * 1.3)) * ss(.055, .085, np.hypot(ax, (y - .47) * .55)) * ss(.10, .13, np.hypot(ax, y - .58)) * (y < .62) * (ax < .33) * ss(.15, .19, y); f = o.astype(np.float32); w = area.astype(np.float32); wide = cv2.GaussianBlur(f * w[..., None], (0, 0), 70) / (cv2.GaussianBlur(w, (0, 0), 70)[..., None] + 1e-4); mid = cv2.GaussianBlur(f, (0, 0), 7); o = f + (wide - mid) * cv2.GaussianBlur(w, (0, 0), 6)[..., None] * .85
    return np.clip(o, 0, 255).astype(np.uint8)
def cell_mouth(k):
    im = tex(WHO[k][0], 'head_color'); n = im.shape[0]; return (cv2.resize(im[int(.58 * n):, :int(.24 * n)], (int(.25 * S) - int(.13 * S), int(.998 * S) - int(.878 * S)), interpolation=cv2.INTER_AREA) * 255).astype(np.uint8)
def planes(style, src):
    n = {**{k: v[0] for k, v in WHO.items()}, **DONORS}[src]; B = load(n); wo = '_F' in n or n[0] == 'F' or 'Female' in n; mv = np.array([0, .0661, .0734]) * wo; op = [i for i, m in enumerate(B['mats']) if 'opacity' in m][0]; s = np.where(B['m'] == op)[0]; F = B['f'][s]; UV = B['uv'][s]; l = comps(F, len(B['v'])); V = B['v'] + mv; keep = np.zeros(len(F), bool)
    for c in np.unique(l):
        q = l == c; P = V[F[q]].reshape(-1, 3); lash = P[:, 1].min() > .08 and abs(P[:, 2].mean() - 1.686) < .02 and q.sum() < 60; keep[q] = not lash and P[:, 2].max() > (1.60 if style in ('tail', 'pinned') else 1.64)
    # the hair of a man whose skull was larger comes down onto the one skull all share
    import bpy; from mathutils.bvhtree import BVHTree; from mathutils import Vector; hd = [i for i, m in enumerate(B['mats']) if 'head' in m][0]; own = BVHTree.FromPolygons([Vector(p) for p in V], B['f'][B['m'] == hd].tolist()); q0 = np.load(f'{H}/net/cole.npz'); one = BVHTree.FromPolygons([Vector(p) for p in q0['v']], q0['f1'].tolist()); C0 = np.array([0, .0, 1.70])
    def r(t, d): h = t.ray_cast(Vector(C0 + d * .05), Vector(d), .3); return None if h[0] is None else np.linalg.norm(np.array(h[0]) - C0)
    used0 = np.unique(F[keep]); V = V.copy(); de = np.zeros(len(used0))
    for j, i in enumerate(used0): d = V[i] - C0; d = d / np.linalg.norm(d); a, b = r(own, d), r(one, d); de[j] = np.clip(a - b, -.004, .022) if a and b and d[2] > -.35 else np.nan
    ok = ~np.isnan(de); print(f'  {style}: down by', np.percentile(de[ok] * 1e3, (5, 50, 95)).round(1), 'mm'); from scipy.spatial import cKDTree; dd, ii = cKDTree(V[used0][ok]).query(V[used0], k=min(10, ok.sum())); g = np.exp(-dd / .012); de = (g * de[ok][ii]).sum(1) / g.sum(1); u = V[used0] - C0; V[used0] -= u / np.linalg.norm(u, axis=1, keepdims=True) * (de - .002)[:, None] * np.clip((V[used0][:, 2:3] - 1.56) / .06, 0, 1)
    F, UV = F[keep], UV[keep]; key = np.round(np.c_[V[F].reshape(-1, 3) * 1e5, UV.reshape(-1, 2) * 1e5]).astype(np.int64); _, i, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); P = V[F].reshape(-1, 3)[i]; U = UV.reshape(-1, 2)[i]; Wt = B['w'][F].reshape(-1, 57)[i]; f = inv.ravel().reshape(-1, 3)
    # light sees a round head of hair, not single boards: normals point away from the skull, half their own
    fn = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); nn = np.zeros_like(P); out = P - np.array([0, .01, 1.70]); low = P[:, 2] < 1.64; out[low, 2] = 0; out /= np.linalg.norm(out, axis=1, keepdims=True); fo = out[f].mean(1); fn *= np.where((fn * fo).sum(1) < 0, -1, 1)[:, None]; [np.add.at(nn, f[:, a], fn) for a in range(3)]; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); N = nn * .4 + out * .6; N /= np.linalg.norm(N, axis=1, keepdims=True)
    im = tex(n, 'opacity_color', True); im = cv2.resize(im, (S, S), interpolation=cv2.INTER_AREA); a = im[..., 3]; g = im[..., :3] @ np.array([.3, .59, .11], np.float32); w = (g * a).sum() / a.sum(); g = np.clip(g / max(w, .01), .15, 1.95); g = g * (a > .02) + (a <= .02); pic = Image.fromarray((np.stack([g / 2, a, np.zeros_like(a)], -1) * 255 + .5).astype(np.uint8)); used = np.zeros((S, S), np.uint8); cv2.fillPoly(used, list(np.round((U[f] % 1.) * S).astype(np.int32)), 255)
    piece('hair-' + style, P, N, np.clip(U, 0, 1), Wt, np.tile([0, 200, 255, 0], (len(P), 1)), [f, f, f], dict(color=avif(pic, 55, True)), {})
if __name__ == '__main__':
    what = sys.argv[1:] or ['heads', 'planes', 'layers']
    PL = dict(crew='dale', straight='jun', swept='swept', wavy='wavy', curly='curly', tail='ruth', pinned='reese', knot='joy', short='kay')
    for k in WHO:
        if 'heads' in what or k in what: head(k)
    for s, k in PL.items():
        if 'planes' in what or 'hair-' + s in what: planes(s, k)
    if 'eyes' in what:  # only the irises are new
        B = open(f'{OUT}/hair.bin', 'rb').read(); n0 = struct.unpack('<I', B[:4])[0]; X = json.loads(B[4:4 + n0]); b = b''
        for k, (o, l) in X.items(): q = B[4 + n0 + o:][:l] if k != 'eyes' else avif(rd('eyes'), 72, True); X[k] = [len(b), len(q)]; b = pad(b + q)
        h = json.dumps(X, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(f'{OUT}/hair.bin', 'wb').write(struct.pack('<I', len(h)) + h + b)
    if 'layers' in what:
        b = b''; X = {}
        for f in ['L_' + k for k in ('nick', 'dale', 'marcus', 'gil', 'thib', 'orrin', 'harlan', 'jun', 'micah', 'swept', 'curly', 'ruth', 'reese', 'joy', 'dana', 'kay')] + ['L_B_' + k for k in ('full', 'grey', 'moustache', 'stubble', 'goatee')]: im = rd(f); q = avif(im.resize((768, 768), Image.LANCZOS) if '_B_' not in f else im.crop((128, 384, 896, 896)), 45, True); X[f[2:]] = [len(b), len(q)]; b = pad(b + q)
        q = open(f'{H}/tx/eyes.png', 'rb').read(); q = avif(Image.open(io.BytesIO(q)).convert('RGB'), 72, True); X['eyes'] = [len(b), len(q)]; b = pad(b + q); h = json.dumps(X, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4); open(f'{OUT}/hair.bin', 'wb').write(struct.pack('<I', len(h)) + h + b); print('hair.bin', len(b) // 1024, 'KB', {k: v[1] // 1024 for k, v in X.items()})
