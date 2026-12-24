"""Second step: nails, levels of detail, one layout, and the pictures of the skin.   python3 tools/hands/skin.py SOURCES WORK [SIZE]
Colour: the photograph of LibHand, its own shadows evened out, the nails new. Relief: the photograph's fine marks, the wrinkles of Vitruvian's skin (CC0) laid over by the same links, veins and nails. Needs pip: xatlas, OpenEXR (only here, never in the game or its cook)."""
import sys, numpy as np
from pathlib import Path
H = Path(__file__).resolve().parents[1]; sys.path[:0] = [str(H), str(H / 'hands')]
from shape import *
from PIL import Image
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from scipy.spatial import cKDTree
# nail of thumb .. little finger: where its fold and its edge lie from the last joint, metres; width; the way it looks (part across the finger)
NAIL = [(.0150, .0272, .0140, -.35, -.94), (.0160, .0268, .0112, .92, -.36), (.0098, .0196, .0112, .99, -.12), (.0170, .0278, .0108, 1., -.02), (.0106, .0188, .0088, .95, -.30)]
def nail_frames(z):
    r = []; palm = frame(z['old'])[:, 1]
    for f in range(5): C = z['bind'][F + 3 * f + 2]; d = unit(z['tips'][f] - C); q = -unit(palm - d * (palm @ d)); a, b, w, u, v = NAIL[f]; n = unit(q * u + np.cross(d, q) * v); r.append((C, d, n, np.cross(d, n), a, b, w))
    return r
def nail_place(P, fr, lab):                                                            # across and along the nail: x -1..1 between its folds, y 0 at the fold .. 1 at the edge; and how high above the middle line
    C, d, n, s, a, b, w = fr; q = P - C; x = (q @ s) / (w / 2); t = q @ d; y = (t - a) / (b - a); return x, y - .10 * x * x * np.where(y < .5, -1, 1) * 1., q @ n
def closest(P, V, T, near=6, chunk=200000):                                           # nearest point of a surface: triangle and its three shares
    c = cKDTree(V[T].mean(1)); out = np.empty(len(P), np.int64); bar = np.empty((len(P), 3), np.float32); far_ = np.empty(len(P), np.float32); A = V[T]
    for o in range(0, len(P), chunk):
        p = P[o:o + chunk]; _, k = c.query(p, k=near, workers=2); a, b, c_ = A[k, 0], A[k, 1], A[k, 2]; e0, e1, v = b - a, c_ - a, p[:, None] - a; d00, d01, d11, d20, d21 = (e0 * e0).sum(2), (e0 * e1).sum(2), (e1 * e1).sum(2), (v * e0).sum(2), (v * e1).sum(2); q = np.maximum(d00 * d11 - d01 * d01, 1e-20); w1 = (d11 * d20 - d01 * d21) / q; w2 = (d00 * d21 - d01 * d20) / q; w = np.clip(np.stack([1 - w1 - w2, w1, w2], 2), 0, 1); w /= w.sum(2, keepdims=True); g = ((A[k] * w[..., None]).sum(2) - p[:, None]); d = (g * g).sum(2); i = d.argmin(1); r = np.arange(len(p)); out[o:o + chunk] = k[r, i]; bar[o:o + chunk] = w[r, i]; far_[o:o + chunk] = np.sqrt(d[r, i])
    return out, bar, far_
def raster(uv, T, n):                                                                  # which triangle covers which dot of the picture
    tri = np.full((n, n), -1, np.int32); bar = np.zeros((n, n, 3), np.float32); u = uv * n
    for k, t in enumerate(T):
        a, b, c = u[t]; x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, n - 1); q = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(q) < 1e-12: continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5); l1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / q; l2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / q; m = (l1 > -.03) & (l2 > -.03) & (l1 + l2 < 1.03); yy, xx = Y[m].astype(int), X[m].astype(int); tri[yy, xx] = k; bar[yy, xx] = np.stack([1 - l1[m] - l2[m], l1[m], l2[m]], 1)
    return tri, bar
def levels(V, N, T, wants, lock=None):
    import cooklib as cl, ctypes; r = []; L, P_, Z, Fl = cl.L, cl.P, cl.Z, cl.F
    for w, seams in wants: idx = np.ascontiguousarray(T.ravel(), np.uint32); pos = np.ascontiguousarray(V, np.float32); at = np.ascontiguousarray(N, np.float32); k = np.full(3, .35, np.float32); o = np.empty(len(idx), np.uint32); e = Fl(0); c = L().mesh_simplify(P_(o), P_(idx), Z(len(idx)), P_(pos), Z(len(pos)), P_(at), P_(k), Z(3), P_(lock) if lock is not None else None, Z(w * 3), Fl(.5), 32 if seams else 0, 0, ctypes.byref(e)); r.append(o[:c].reshape(-1, 3).astype(np.int64))
    return r
def vitruvian(S, z):                                                                   # the other hand, its links turned and stretched into ours. Gives points, triangles, uv
    import blend; b = blend.B(S / 'vitruvian/blend/char.blend'); best = max(b.all(b'ME\0\0'), key=lambda x: b.get(x[1], 'Mesh', 'totvert')); o = best[1]; nl, npo = b.get(o, 'Mesh', 'totloop'), b.get(o, 'Mesh', 'totpoly'); R = {}
    c = b.get(o, 'Mesh', 'ldata'); l = b.at[b.get(c, 'CustomData', 'layers')][0]; sz = b.byname['CustomDataLayer'][1]
    for i in range(b.get(c, 'CustomData', 'totlayer')): R[b.get(l + i * sz, 'CustomDataLayer', 'name')] = b.at.get(b.get(l + i * sz, 'CustomDataLayer', 'data'))
    off = np.frombuffer(b.b, '<i4', npo + 1, b.at[b.get(o, 'Mesh', 'poly_offset_indices')][0]); cv = np.frombuffer(b.b, '<i4', nl, R['.corner_vert'][0]); uv = np.frombuffer(b.b, '<f4', nl * 2, R['VitruvianUV.UDIM'][0]).reshape(-1, 2).astype(float); P = np.load(S / 'vitruvian/repo/morphs/L1/Default.npy'); P = np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1)
    def table(f):
        q = np.load(S / 'vitruvian/repo' / f); n = [x.decode() for x in q['names'].tobytes().split(b'\0')]; e = np.cumsum(q['cnt'].astype(int)); return {n[i]: (q['idx'][e[i] - q['cnt'][i]:e[i]], q['weights'][e[i] - q['cnt'][i]:e[i]]) for i in range(len(e))}
    jt, wt = table('joints/Mixamo.npz'), table('weights/mixamo.npz'); Jp = lambda n: (P[jt[n][0]] * jt[n][1][:, None]).sum(0) / jt[n][1].sum(); side = 'Right'; pre = f'mixamorig:{side}'; fing = ('Thumb', 'Index', 'Middle', 'Ring', 'Pinky'); hd = lambda n: Jp(f'joint_{pre}{n}_head') if f'joint_{pre}{n}_head' in jt else None
    j = np.array([[hd(f'Hand{f}{k}') if hd(f'Hand{f}{k}') is not None else Jp(f'joint_{pre}Hand{f}{k - 1}_tail') for k in (1, 2, 3)] for f in fing]); tp = np.array([Jp(f'joint_{pre}Hand{f}3_tail') for f in fing]); w0 = Jp(f'joint_{pre}ForeArm_tail'); el = Jp(f'joint_{pre}Arm_tail')
    P[:, 0] *= -1; j[..., 0] *= -1; tp[:, 0] *= -1; w0[0] *= -1; el[0] *= -1; mirrored = True                                # its right arm hangs on the other side: brought to ours by mirroring, so that thumb is on thumb
    B = np.zeros((57, 3)); B[WR] = w0; B[F:F + 15] = j.reshape(-1, 3); fa, fb = frame(B), frame(z['bind']); nb = z['bind']; tips = z['tips']; nf = nail_frames(z)
    W = np.zeros((len(P), 17)); [W.__setitem__((wt[f'{pre}Hand{f}{k}'][0], a * 3 + k), wt[f'{pre}Hand{f}{k}'][1]) for a, f in enumerate(fing) for k in (1, 2, 3)]; W[wt[pre + 'Hand'][0], 0] = wt[pre + 'Hand'][1]; W[wt[pre + 'ForeArm'][0], 16] = wt[pre + 'ForeArm'][1]; s = W.sum(1); keep = (s > .5) & (P[:, 0] > 0); W /= np.maximum(s, 1e-9)[:, None]
    scale = np.linalg.norm(nb[F + 6] - nb[WR]) / np.linalg.norm(j[2, 0] - w0); Y = np.zeros_like(P); one = lambda d, r: np.stack([d, unit(r - d * (r @ d)), np.cross(d, unit(r - d * (r @ d)))], 1)
    for i in range(17):
        if i == 0: A = fb @ fa.T * scale; a0, b0 = w0, nb[WR]
        elif i == 16: A = one(unit(nb[EL] - nb[WR]), fb[:, 1]) @ one(unit(el - w0), fa[:, 1]).T * scale; a0, b0 = w0, nb[WR]
        else:
            f, k = divmod(i - 1, 3); a0, b0 = j[f, k], nb[F + 3 * f + k]; a1 = j[f, k + 1] if k < 2 else tp[f]; b1 = nb[F + 3 * f + k + 1] if k < 2 else tips[f]; ra, rb = (fa[:, 1], fb[:, 1]) if f else (j[1, 0] - j[0, 1], nb[F + 3] - nb[F + 1]); A = one(unit(b1 - b0), rb) @ np.diag([np.linalg.norm(b1 - b0) / np.linalg.norm(a1 - a0), scale, scale]) @ one(unit(a1 - a0), ra).T
        Y += W[:, i:i + 1] * ((P - a0) @ A.T + b0)
    q = np.array([(off[i], off[i] + k, off[i] + k + 1) for i in range(npo) for k in range(1, off[i + 1] - off[i] - 1)]); q = q[keep[cv[q]].all(1)]; return Y, cv[q], uv[q]
def exr(p):
    import OpenEXR; c = OpenEXR.File(str(p)).channels(); a = np.asarray(next(iter(c.values())).pixels, np.float32); return a if a.ndim == 2 else a[..., 0]
def bil(im, uv, wrap=False): h, w = im.shape[:2]; c = [np.clip(uv[:, 1] * h - .5, 0, h - 1), np.clip(uv[:, 0] * w - .5, 0, w - 1)]; return np.stack([map_coordinates(im[..., k], c, order=1) for k in range(im.shape[2])], 1) if im.ndim == 3 else map_coordinates(im, c, order=1)
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055); lum = lambda a: a @ [.25, .62, .13]
_V = []
def lumps(P, size, seed):                                                       # smooth noise in space, -1..1: a sum of waves
    if len(P) < 200000: r = np.random.default_rng(seed); k = unit(r.normal(size=(24, 3))) * r.uniform(.6, 1.5, (24, 1)) * 2 * np.pi / size; return np.sin((P @ k.T) + r.uniform(0, 6.28, 24)).sum(1) / 4.9
    if not _V:                                                                         # for millions of dots: one block of such noise that goes on over its edges, turned another way each time
        m = 128; f = np.fft.fftfreq(m) * m; q = np.sqrt(f[:, None, None] ** 2 + f[None, :, None] ** 2 + f[None, None, :] ** 2) / 20.; g = np.fft.ifftn(np.fft.fftn(np.random.default_rng(9).normal(size=(m, m, m))) * (q > .6) * (q < 1.5) / np.maximum(q, .3)).real; _V.append((g / g.std() * .7).astype(np.float32))
    r = np.random.default_rng(seed); R = np.linalg.qr(r.normal(size=(3, 3)))[0]; return map_coordinates(_V[0], ((P @ R.T) * (128 / 20. / size) + r.uniform(0, 128, 3)).T.astype(np.float32), order=1, mode='grid-wrap')
def layout(src, work):
    size = 2048; S, O = Path(src), Path(work); z = dict(np.load(O / 'shape.npz')); V, T, X, lab = z['V'], z['T'], z['X'], z['lab']; nf = nail_frames(z); ns = int(z['nskin']); wr = z['bind'][WR]; d_arm = z['d']
    # the join of the forearm is drawn smooth
    a_ = (V - wr) @ d_arm; ring_at = a_[int(z['src'][0, 0])]; g = np.exp(-((a_ - ring_at) / .006) ** 2)[:, None]; V = V + (spread(V, T, 25) - V) * g * (lab == 0)[:, None]
    # ---- nails: a plate, bent across and nearly straight along, that ends a little before the tip; its folds stand round it
    for f in range(5):
        C, d, n, s, a, b, w = nf[f]; m = np.isin(lab, (3 + 3 * f, 2 + 3 * f)); x, y, h = nail_place(V, nf[f], lab); q = m & (abs(x) < .9) & (y > .05) & (y < .85) & (h > 0); B_ = np.stack([np.ones(q.sum()), y[q], x[q] ** 2], 1); k = np.linalg.lstsq(B_, h[q], rcond=None)[0]; k[1] = np.clip(k[1], -.0026, -.0004); k[2] = np.clip(k[2], -.0024, -.0013); want = k[0] + .0003 + k[1] * y + k[2] * x * x; inn = ss(1.10, .92, abs(x)) * ss(-.06, .06, y) * ss(1.06, .98, y) * m * (h > 0); V = V + n * ((want - h) * inn)[:, None]; rim = np.exp(-((np.maximum(abs(x), abs(2 * np.minimum(y, .8) - 1.05)) - 1.16) / .12) ** 2) * m * (h > 0) * (y < .92); V = V + n * (.00035 * rim)[:, None]
    N = normals(V, T); np.savez(O / 'high.npz', V=V, T=T, N=N)
    # ---- levels and layout
    import xatlas; L0 = levels(V, N, T, [(13000, False)])[0]; u = np.unique(L0); new = np.full(len(V), -1); new[u] = np.arange(len(u)); P0, N0, t0 = V[u], N[u], new[L0]; A = xatlas.Atlas(); A.add_mesh(P0.astype(np.float32), t0.astype(np.uint32), N0.astype(np.float32)); co, po = xatlas.ChartOptions(), xatlas.PackOptions(); co.max_iterations = 2; co.max_cost = 24.; co.normal_deviation_weight = .4; co.normal_seam_weight = .1; po.padding = 6; po.bilinear = True; po.create_image = False; area = np.linalg.norm(np.cross(P0[t0[:, 1]] - P0[t0[:, 0]], P0[t0[:, 2]] - P0[t0[:, 0]]), axis=1).sum() / 2; po.texels_per_unit = float(np.sqrt(2048 ** 2 * .74 / area)); po.resolution = 2048; A.generate(co, po)
    while A.atlas_count > 1: po.texels_per_unit *= .975; A = xatlas.Atlas(); A.add_mesh(P0.astype(np.float32), t0.astype(np.uint32), N0.astype(np.float32)); A.generate(co, po)   # all on one sheet, or two lie over each other
    print('layout', A.width, A.height); vm, t1, uv = A[0]; vm = vm.astype(int); t1 = t1.astype(np.int64); P1, N1 = P0[vm], N0[vm]; X1 = X[u][vm]; print('level 0:', len(t1), 'triangles,', len(P1), 'points,', A.chart_count, 'pieces, filled', round(A.utilization, 2))
    e = np.linalg.norm(np.cross(P1[t1[:, 1]] - P1[t1[:, 0]], P1[t1[:, 2]] - P1[t1[:, 0]]), axis=1).sum(); f_ = uv[t1]; e2 = abs((f_[:, 1, 0] - f_[:, 0, 0]) * (f_[:, 2, 1] - f_[:, 0, 1]) - (f_[:, 2, 0] - f_[:, 0, 0]) * (f_[:, 1, 1] - f_[:, 0, 1])).sum(); dot = float(np.sqrt(e / e2)) / size; print('one dot of the picture:', round(dot * 1000, 3), 'mm')
    more = levels(P1, N1, t1, [(5200, True), (1500, True)]); print('levels', [len(x) for x in more])
    np.savez(O / 'lay.npz', P1=P1, N1=N1, uv=uv, X1=X1, t1=t1, l1=more[0], l2=more[1], dot=dot * size)
def main(src, work, size=2048):
    if not (Path(work) / 'lay.npz').exists(): layout(src, work)
    def kept(name, f):                                                                 # what only depends on the layout is worked out once: a run that is cut short goes on from there
        q = O / f'kept-{name}-{size}.npz'
        if q.exists() and q.stat().st_mtime > (O / 'lay.npz').stat().st_mtime: z = np.load(q); return [z[f'a{i}'] for i in range(len(z.files))]
        v = f(); t = q.with_suffix('.new.npz'); np.savez(t, **{f'a{i}': (x.astype(np.float32) if x.dtype == np.float64 else x.astype(np.int32) if x.dtype == np.int64 else x) for i, x in enumerate(v)}); t.replace(q); print('kept', name, flush=True); return v
    size = int(size); S, O = Path(src), Path(work); z = dict(np.load(O / 'shape.npz')); h_ = np.load(O / 'high.npz'); q = np.load(O / 'lay.npz'); P1, N1, uv, X1, t1, dot = (q[k] for k in ('P1', 'N1', 'uv', 'X1', 't1', 'dot')); more = [q['l1'], q['l2']]; dot = float(dot) / size; V, T, N, X, lab = h_['V'], h_['T'], h_['N'], z['X'], z['lab']; nf = nail_frames(z); ns = int(z['nskin']); wr = z['bind'][WR]; d_arm = z['d']; ring_at = ((z['V'] - wr) @ d_arm)[int(z['src'][0, 0])]
    # ---- every dot of the picture: where it lies on the hand
    tri, bar = kept('dots', lambda: raster(uv, t1, size)); on = tri >= 0; p = (P1[t1[tri[on]]] * bar[on][..., None]).sum(1); nn = unit((N1[t1[tri[on]]] * bar[on][..., None]).sum(1)); k, w = kept('own', lambda: closest(p, V, T)[:2]); k = k.astype(np.int64); at = (V[T[k]] * w[..., None]).sum(1); hn = unit((N[T[k]] * w[..., None]).sum(1)); lb = (X[T[k]] * w[..., None]).sum(1); print('dots', on.sum())
    # colour of the photograph; beyond its end the forearm is its own mirror picture
    tex = lin(np.asarray(Image.open(S / 'libhand/hand_model/blender/hand_texture.png').convert('RGB'), np.float32) / 255); UU, UT = z['UU'], z['UT']; ks, ws = k.copy(), w.copy(); ex = k >= ns; mir = at[ex] - np.outer(2 * np.maximum((at[ex] - wr) @ d_arm - ring_at + .002, 0), d_arm); ks[ex], ws[ex] = kept('arm', lambda: closest(mir, V, T[:ns])[:2]); photo = lambda i, b: bil(tex, (UU[UT[i]] * b[..., None]).sum(1)); c = photo(ks, ws)
    cv = np.zeros((len(V), 3)); cn = np.zeros(len(V)); pc = bil(tex, UU[UT].mean(1)); [(np.add.at(cv, T[:ns, i], pc), np.add.at(cn, T[:ns, i], 1)) for i in range(3)]; cv /= np.maximum(cn, 1)[:, None]; s_ = z['src']; cv[s_[:, 0].astype(int)] = cv[s_[:, 1].astype(int)]
    q = np.log(np.maximum(cv, .01)); q[len(V) - len(s_):] = 0; own = np.ones(len(V)); own[len(V) - len(s_):] = 0; low = spread(np.concatenate([q * own[:, None], own[:, None]], 1), T, 160); low = low[:, :3] / np.maximum(low[:, 3:], 1e-3); Ln = (low[T[ks]] * ws[..., None]).sum(1); mid = np.median(low[own > 0], 0); g = (Ln - mid) @ [.25, .62, .13]
    c = c * np.exp(-g * .78)[:, None] * np.exp(-(Ln - mid - g[:, None]) * .45)                                       # its shadows go, most of its blotches stay
    fine = np.log(np.maximum(lum(c), .02)); im = np.zeros((size, size), np.float32)
    def flood(v, i0=[None]):                                                                                        # over the seams: every dot outside takes its nearest one
        if i0[0] is None: i0[0] = distance_transform_edt(~on, return_distances=False, return_indices=True)
        o = np.zeros((size, size) + v.shape[1:], np.float32); o[on] = v; return o[i0[0][0], i0[0][1]]
    blur = lambda v, r: gaussian_filter(flood(v), r)[on]; mm = lambda x: x / (dot * 1000)
    # ---- relief in metres
    VV, VT, VU = vitruvian(S, z); kk, vw, far_ = kept('other', lambda: closest(at, VV, VT)); vu = (VU[kk] * vw[..., None]).sum(1); vu -= np.floor(vu.mean(0)); vu[:, 1] = 1 - vu[:, 1]; hs = exr(S / 'vitruvian/repo/textures/4K/Skin_Height.1003.exr'); hs = np.clip(hs - gaussian_filter(hs, 14), -.03, .03); hv = bil(hs, vu); hv = hv / hv.std(); palm_n = frame(z['bind'])[:, 1]; print('the other skin lies', round(float(np.median(far_) * 1000), 2), 'mm off')
    li = lb.argmax(1); bend = np.zeros(len(at)); joint = np.zeros(len(at)); red = np.zeros(len(at)); bn = z['bind']; tips = z['tips']; back = np.zeros(len(at))
    for f in range(5):
        for j in range(3):
            i = F + 3 * f + j; a0 = bn[i]; a1 = bn[i + 1] if j < 2 else tips[f]; dd = unit(a1 - a0); up = nf[f][2]; up = unit(up - dd * (up @ dd)); own_ = lb[:, 1 + 3 * f + j] + (lb[:, 3 * f + j] if j else lb[:, 0] * (np.linalg.norm(at - a0, axis=1) < .02)); t = (at - a0) @ dd; dorsal = ss(-.1, .7, hn @ up); r = (.0105, .0085, .0075)[j]; joint = np.maximum(joint, own_ * dorsal * np.exp(-(t / r) ** 2) * (1 if j or f else .3)); back = np.maximum(back, own_ * dorsal); red = np.maximum(red, own_ * dorsal * np.exp(-((t + .001) / (r * 1.25)) ** 2) * (.8 if j != 2 else .55)); red = np.maximum(red, own_ * (1 - dorsal) * (.55 if j == 2 else .15))
    dorsum = ss(.05, -.55, hn @ palm_n) * lb[:, 0]; back = np.maximum(back, dorsum); palmar = ss(.15, .7, hn @ palm_n) * lb[:, 0]
    pf = fine - blur(fine, mm(.9)); rel = np.clip(pf, -.5, .35) * .00022 * (1 - .4 * back); rel += np.clip(hv, -3.2, 2.4) * .000042 * (.55 + 1.15 * joint) * (1 - .75 * palmar) * ss(.02, .008, far_)
    # rings of folds over each joint: they lie there loose when the finger is straight and are what a knuckle is known by
    for f in range(5):
        for j in range(1, 3):
            i = F + 3 * f + j; a0 = bn[i]; dd = unit(unit(bn[i] - bn[i - 1]) + unit((bn[i + 1] if j < 2 else tips[f]) - bn[i])); up = nf[f][2]; up = unit(up - dd * (up @ dd)); sd = np.cross(dd, up); q = at - a0; t, x = q @ dd, q @ sd; own_ = np.clip(lb[:, 1 + 3 * f + j] + lb[:, 3 * f + j], 0, 1); dorsal = ss(.1, .75, hn @ up); half = .0052 if j == 1 else .0034; wob = lumps(at, .006, 40 + f * 3 + j) * .00055 + lumps(at, .0022, 90 + f * 3 + j) * .00022; bow = t * (1 + (x / .012) ** 2) + wob; pitch = .00165 if j == 1 else .00135; ridge = np.cos(bow * 2 * np.pi / pitch); fade = np.exp(-(t / half) ** 2) * dorsal * own_ * (.65 + .35 * lumps(at, .009, 7 + f)); rel += -.00019 * np.maximum(ridge, -.2) ** 1 * np.where(ridge > 0, ridge ** 3, ridge * .3) * fade
            pal = ss(.25, .8, -(hn @ up)) * own_; crease = sum(np.exp(-((t - o + wob * .6 + (x ** 2) * 12) / .00042) ** 2) * g_ for o, g_ in (((-.0006, 1.), (.0021, .7)) if j == 1 else ((0., 1.),))); rel += -.00030 * crease * pal; joint = np.maximum(joint, 0)
        a0 = bn[F + 3 * f]; b0 = bn[F + 3 * f + 1]
        if f: dd = unit(b0 - a0); up = nf[f][2]; up = unit(up - dd * (up @ dd)); q = at - a0; t, x = q @ dd, q @ np.cross(dd, up); ln = np.linalg.norm(b0 - a0); pal = ss(.25, .8, -(hn @ up)) * np.clip(lb[:, 1 + 3 * f] + lb[:, 0], 0, 1); rel += -.00026 * pal * sum(np.exp(-((t - ln * o + lumps(at, .008, 60 + f) * .0005) / .0004) ** 2) * g_ for o, g_ in ((.40, 1.), (.47, .7)))
    # veins on the back of the hand: a tree drawn in the hand's own directions (along, across), metres from the wrist
    fr = frame(bn); q = at - wr; al, ac = q @ fr[:, 0], q @ fr[:, 2]; mc = [((bn[F + 3 * f] - wr) @ fr[:, 0], (bn[F + 3 * f] - wr) @ fr[:, 2]) for f in range(1, 5)]; gap = [((mc[i][0] + mc[i + 1][0]) / 2 - .004, (mc[i][1] + mc[i + 1][1]) / 2) for i in range(3)]; hub = [(.040, (gap[0][1] + gap[1][1]) / 2 * .8), (.034, gap[2][1] * .8)]; ways = [[gap[0], (.062, gap[0][1] * .9), hub[0], (.018, hub[0][1] * .7), (-.03, hub[0][1] * .9), (-.09, hub[0][1] * 1.5)], [gap[1], (.066, gap[1][1] * 1.15), hub[0]], [gap[2], (.060, gap[2][1] * .95), hub[1], (.012, hub[1][1] * .9), (-.04, hub[1][1] * 1.1), (-.10, hub[1][1] * .8)], [(.066, gap[1][1] * 1.15), (.05, (gap[1][1] + gap[2][1]) / 2), hub[1]]]; vein = np.zeros(len(at)); wig = lumps(at, .017, 5) * .0016
    for way in ways:
        for (a0, b0), (a1, b1) in zip(way[:-1], way[1:]): L_ = np.hypot(a1 - a0, b1 - b0); t = np.clip(((al - a0) * (a1 - a0) + (ac + wig - b0) * (b1 - b0)) / L_ ** 2, 0, 1); vein = np.maximum(vein, np.exp(-((np.hypot(al - a0 - t * (a1 - a0), ac + wig - b0 - t * (b1 - b0))) / .0019) ** 2))
    vein *= ss(.0, -.5, hn @ palm_n) * np.clip(lb[:, 0] + lb[:, 16], 0, 1); rel += .00042 * vein
    # nails, dot by dot
    nail = np.zeros(len(at)); ny = np.zeros(len(at)); nx = np.zeros(len(at)); fold = np.zeros(len(at)); edge_ = np.zeros(len(at)); rough_n = np.zeros(len(at))
    for f in range(5):
        m = (lb[:, 3 + 3 * f] + lb[:, 2 + 3 * f] > .5); x, y, h = nail_place(at, nf[f], None); side = ss(.15, .45, hn @ nf[f][2]) * m; r = np.maximum(abs(x), np.where(y < .5, 1 - y / .5 * 1.0 + 0 * y, 0) ** 1 * 0); rx = abs(x) + np.clip(.42 - y, 0, 1) ** 2 * 2.6 * abs(x) + np.clip(y - .82, 0, 1) ** 2 * 5. * abs(x); a = ss(1.015, .965, rx) * ss(-.012, .02, y) * ss(1.045, 1.015, y) * side; nail = np.maximum(nail, a); ny = np.where(a > .01, y, ny); nx = np.where(a > .01, x, nx); out = np.maximum(rx - 1, np.maximum(-y * 1.1, 0)); fold = np.maximum(fold, np.exp(-((out - .05) / .09) ** 2) * side * (y < 1.02) * (1 - a)); edge_ = np.maximum(edge_, np.exp(-((y - 1.06) / .045) ** 2) * side * (abs(x) < 1.05))
    rel = rel * (1 - nail) + nail * (.00012 + .000010 * np.sin(nx * 34 + lumps(at, .004, 77) * 1.2)) - fold * .00020 - edge_ * .00024
    # ---- pictures
    G = flood(rel); G = gaussian_filter(G, .6); gy, gx = np.gradient(G); gx, gy = gx[on] / dot, gy[on] / dot
    import lf; tg = lf.tangents(P1, N1, uv, t1); tt = (tg[t1[tri[on]]] * bar[on][..., None]).sum(1); tn = unit(tt[:, :3] - nn * (tt[:, :3] * nn).sum(1, keepdims=True)); bi = np.cross(nn, tn) * np.sign(tt[:, 3:]); base = np.stack([(hn * tn).sum(1), (hn * bi).sum(1), (hn * nn).sum(1)], 1); base[:, 2] = np.maximum(base[:, 2], .3)
    # the picture runs down, our second direction up or down: found out by the layout itself
    a, b, c3 = uv[t1[:, 0]], uv[t1[:, 1]], uv[t1[:, 2]]; e1, e2 = P1[t1[:, 1]] - P1[t1[:, 0]], P1[t1[:, 2]] - P1[t1[:, 0]]; det = (b[:, 0] - a[:, 0]) * (c3[:, 1] - a[:, 1]) - (c3[:, 0] - a[:, 0]) * (b[:, 1] - a[:, 1]); dv = (-e1 * (c3[:, 0] - a[:, 0])[:, None] + e2 * (b[:, 0] - a[:, 0])[:, None]) / np.where(abs(det) < 1e-12, 1e-12, det)[:, None]; bi_t = np.cross(N1[t1[:, 0]], tg[t1[:, 0], :3]) * tg[t1[:, 0], 3:]; sg = np.sign((unit(dv) * bi_t).sum(1))[tri[on]]; print('second direction', sg.mean().round(2))
    nm = unit(np.stack([base[:, 0] / base[:, 2] - gx, base[:, 1] / base[:, 2] - gy * sg, np.ones(len(gx))], 1)); cav = np.clip((blur(rel, mm(.7)) - rel) / .00016, -1, 1)
    c = np.exp(np.log(np.maximum(c, 1e-3)) * .86 + .14 * np.log(np.maximum(c, 1e-3)).mean(1, keepdims=True) + .14 * (np.log(np.median(c, 0)) - np.log(np.median(c, 0)).mean())); c = c / np.median(c[(nail < .1)], 0) * np.array([.50, .335, .245]); g = c.mean(1, keepdims=True)
    spots = np.clip((lumps(at, .0021, 21) * lumps(at, .0029, 24) - .62) * 3.2, 0, 1) * np.clip(lumps(at, .021, 22) + .35, 0, 1) * back * .75; c = c * (1 + (np.clip(red, 0, 1) * (.75 + .45 * lumps(at, .008, 31)))[:, None] * [.05, -.17, -.17]) * (1 + (palmar * .8)[:, None] * [.05, -.07, -.06]); c = c * (1 - (vein * .26)[:, None] * [.62, .30, .10]); c = c * (1 - spots[:, None] * [.22, .33, .38]); c = c * (1 + lumps(at, .0035, 33)[:, None] * [.018, .035, .04] + lumps(at, .017, 34)[:, None] * [.02, .035, .035]); c = c * (1 - np.clip(cav, 0, 1)[:, None] * [.16, .27, .30] * (.6 + .5 * joint)[:, None])
    plate = np.array([.545, .335, .275]) * (1 + .05 * np.sin(nx * 26 + lumps(at, .006, 71) * 2))[:, None]; moon = ss(.30, .16, ny + nx * nx * .16); plate = plate * (1 - moon[:, None]) + np.array([.60, .45, .385]) * moon[:, None] * 1; tipw = ss(.875, .925, ny + .05 * nx * nx); plate = plate * (1 - tipw[:, None]) + np.array([.55, .49, .40]) * tipw[:, None]; under = np.exp(-((ny - .885 + .05 * nx * nx) / .02) ** 2) * (.5 + .5 * lumps(at, .003, 72)) ; plate = plate * (1 - .45 * np.clip(under, 0, 1))[:, None]; soil = np.clip(ss(.55, 1., abs(nx)) * (.3 + .4 * lumps(at, .004, 73)), 0, .5); plate = plate * (1 - soil[:, None] * [.35, .45, .5]); c = c * (1 - nail[:, None]) + plate * nail[:, None]; c = c * (1 - np.clip(fold * .38 + edge_ * .35, 0, .8)[:, None] * [.45, .62, .66]); c = np.clip(c, .004, .92)
    rgh = .50 - .05 * back + .05 * palmar - .07 * np.clip(pf, -.3, .3) + .05 * joint + .035 * lumps(at, .0028, 41) + .04 * lumps(at, .02, 42) + .10 * np.clip(cav, 0, 1); rgh = rgh * (1 - nail) + nail * (.27 + .05 * lumps(at, .003, 43) + .1 * tipw)
    link = 1 - lb[:, 0] - lb[:, 16]; tipness = sum(lb[:, 3 + 3 * f] for f in range(5)); thin = np.clip(.22 * lb[:, 0] + .10 * lb[:, 16] + .55 * link + .30 * tipness + .25 * nail, 0, 1); web = spread((np.isin(lab, [1, 4, 7, 10, 13])).astype(float)[:, None], T, 40)[:, 0]; thin = np.maximum(thin, .5 * (4 * web * (1 - web))[T[k]].mean(1)); occ = np.clip(1 - .55 * np.clip(cav, 0, 1) - .4 * fold - .35 * edge_, .25, 1)
    save = lambda n, v, q=93: Image.fromarray((np.clip(flood(v), 0, 1) * 255 + .5).astype(np.uint8)).save(O / n, quality=q, subsampling=0)
    save('palm_c.jpg', srgb(c)); save('palm_n.jpg', nm * .5 + .5, 95); save('palm_s.jpg', np.stack([occ, rgh, thin], 1))
    masks = np.stack([np.clip(back, 0, 1), np.clip(joint + fold + edge_ + .8 * np.clip(cav, 0, 1), 0, 1), nail], 1)
    np.savez(O / 'levels.npz', P=P1, N=N1, uv=uv, X=X1, l0=t1, l1=more[0], l2=more[1], dot=dot, bind=z['bind'], old=z['old'], turns=z['turns'], tips=z['tips']); np.savez(O / 'dots.npz', on=on, at=at.astype(np.float32), hn=hn.astype(np.float32), lb=lb.astype(np.float16), masks=masks.astype(np.float16), rel=rel.astype(np.float32))
if __name__ == '__main__': (layout if sys.argv[1] == 'lay' else main)(*sys.argv[2 if sys.argv[1] == 'lay' else 1:])
