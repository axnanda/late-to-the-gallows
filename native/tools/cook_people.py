"""People: 21 dressed bodies with heads, the player's pieces and faces, and how they walk.
Sources: data/people (from the first version by tools/export/people.mjs + people_pack.py) and ../assets/models (cloth pictures, walking clips). One shared skeleton of 57 bones; every bone's rest has no rotation, so bone pose = place + turn against the standing pose."""
import json, lzma, hashlib, io, struct, numpy as np
from pathlib import Path
from PIL import Image, ImageDraw
import lf, cooklib as cl
INPUTS = ['assets/models/people*', 'assets/models/you/*']
CUT, TWO, SKIN, HAIR, CLOTH, DETAIL = 1, 2, 8, 16, 32, 512
_S = None
def shapes(data):
    global _S
    if _S is None:
        b = lzma.decompress((Path(data) / 'people/people.xz').read_bytes()); n = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + n]); _S = (H, memoryview(b)[4 + n:])
    return _S
def get(data, name):
    H, b = shapes(data); j = dict(H['things'][name]); A = {k: np.frombuffer(b, t, c, o) for k, (o, c, t) in j.pop('arrays').items()}; r = dict(pos=A['pos'].reshape(3, -1).T / 16000., nor=A['nor'].reshape(3, -1).T / 127., uv=A['uv'].reshape(2, -1).T / 65535., si=A['si'].reshape(4, -1).T, sw=A['sw'].reshape(4, -1).T, part=A['part'].reshape(4, -1).T); r['lods'] = [np.cumsum(A[f'lod{i}'].astype(np.int64)) for i in range(9) if f'lod{i}' in A]; return j, r
def pics(path):                                                                                   # colour and normal picture out of a piece's own file
    b = Path(path).read_bytes(); n = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + n]); return H, [np.asarray(Image.open(io.BytesIO(b[4 + n + o:4 + n + o + l])).convert('RGB'), np.float32) / 255 for o, l in (H['color'], H['normal'])]
def same(P, n): p = P / n; return p if p.exists() else P / n.replace('you.', '').replace('orrin2', 'orrin')   # who is in the game twice has one picture
lum = lambda a: (a[..., :3] * [.25, .62, .13]).sum(-1, keepdims=True)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
lin = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
rgba = lambda c, a=None: (np.concatenate([np.clip(c, 0, 1), np.ones(c.shape[:2] + (1,)) if a is None else a], -1) * 255 + .5).astype(np.uint8)
def surface(out, name, rough, metal=0., thin=0., size=None, occ=1.): s = np.stack(np.broadcast_arrays(occ, rough, metal, thin), -1); cl.texture(out, name, (np.clip(s, 0, 1) * 255 + .5).astype(np.uint8), 'surf', size=size)
def noise(h, w, r, seed): g = np.random.default_rng(seed).random((max(2, h // r), max(2, w // r))); return np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
# ---- pictures
PICS = Path(__file__).resolve().parent.parent / 'data/people'; FAR = ('wade', 'tully', 'carla', 'erik', 'cole', 'jun', 'luis', 'dana', 'fitch', 'beck', 'harlan', 'micah', 'thib', 'ruth', 'orrin')   # mostly seen from some metres
WOVEN = {}
SKINNY = np.array([.50, .335, .245]); BODY = np.array([.60, .40, .30])                            # the skin in the pictures of pieces and of whole bodies stands at these; the tone of each man is a tint on it
def fair(c):                                                                                      # skin is never as orange as those scans: red : green at most 1.75, green : blue at most 1.75 (light skin in daylight 1.45 to 1.75)
    c = np.asarray(c, float).copy(); a, b = c[..., 0] / np.maximum(c[..., 1], 1e-6), c[..., 1] / np.maximum(c[..., 2], 1e-6); c[..., 1] *= np.maximum(1, a / 1.75) ** .85; c[..., 2] *= np.maximum(1, a / 1.75) ** .85 * np.maximum(1, b / 1.75) ** .8; return c
def skin_mask(A, h, w, lod=0):                                                                    # where the picture is skin: painted from the triangles
    p = A['part']; t = A['lods'][lod].reshape(-1, 3); im = Image.new('L', (w, h)); d = ImageDraw.Draw(im); uv = A['uv'] * [w, h]
    for x in t[(p[t, 0] > 127).sum(1) > 1]: d.polygon([tuple(q) for q in uv[x]], fill=255, outline=255)
    return np.asarray(im) > 0
def evened(L, m, goal):                                                                           # the skin part of a picture brought to the given middle colour, its own marks and shadows stay
    if not m.any(): return L
    from scipy.ndimage import gaussian_filter; k = gaussian_filter(m.astype(np.float32), 1.5)[..., None]; q = np.where(m, 1., 0.)[..., None]; k = np.maximum(k, q); return L * (1 - k) + np.minimum(L / np.median(L[m], 0) * goal, 1) * k
def lash_picture(out, data): c = np.asarray(Image.open(Path(data) / 'people/joy.face_c.webp').convert('RGBA')); c = c[c.shape[0] * 7 // 8:].copy(); c[..., :3] = [30, 24, 20]; c[:, :c.shape[1] // 4, 3] = 0; cl.texture(out, 'people/lash', c, 'color', cut=.35)
def lash_uv(A): uv = A['uv'].copy(); y = A['part'][:, 1]; m = (y > 190) & (y < 219) & (y != 205) & (y != 215); uv[m, 1] = (uv[m, 1] - .875) * 8; return uv
def cloth_pictures(out, assets, data, pid):
    H, (c, n) = pics(f'{assets}/models/you/{pid}.bin'); h, w = c.shape[:2]; bare = pid.startswith('hands-bare'); L = lin(c); mask = skin_mask(get(data, 'you.' + pid)[1], h, w); own = L
    if not bare: L = (lum(L) + (L - lum(L)) * .64) * [.72, .72, .73]                               # real work clothes are darker and greyer than their pictures
    wear = noise(h, w, max(w // 40, 2), 5) * .6 + noise(h, w, max(w // 160, 2), 6) * .4; L = L * (.86 + .28 * wear[..., None]); r = n[..., 2]
    if not bare: L = np.where(mask[..., None], evened(own, mask, SKINNY), L)
    if bare: L = L / np.median(L[mask], 0) * SKINNY * (.93 + .14 * noise(h, w, max(w // 260, 1), 8)[..., None] * [1.0, 1.05, 1.05]); r = np.clip(r * (.9 + .25 * np.asarray(Image.fromarray((noise(h, w, max(w // 300, 1), 9) * 255).astype(np.uint8)).resize((r.shape[1], r.shape[0])), np.float32) / 255), .34, .8)
    big = lambda a: (min(a.shape[1], 1024), min(a.shape[0], 1024)); cl.texture(out, f'people/{pid}', rgba(srgb(L)), 'color', size=big(c)); cl.texture(out, f'people/{pid}_n', rgba(np.dstack([n[..., :2], np.ones_like(n[..., 0])])), 'normal', flip=True, size=big(n) if pid.split('-')[0] in ('top', 'hands') else tuple(max(4, x // 2) for x in big(n)))   # what is finer comes from the weave
    metal = 0. if bare else ss(.42, .30, n[..., 2]) * .75; surface(out, f'people/{pid}_s', r, metal, .3 if bare else 0., size=(max(4, n.shape[1] // 2), max(4, n.shape[0] // 2)))
def body_pictures(out, assets, data, look):
    c = np.asarray(Image.open(f'{assets}/models/people-{look}_c.webp').convert('RGB'), np.float32) / 255; n = np.asarray(Image.open(f'{assets}/models/people-{look}_n.jpg').convert('RGB'), np.float32) / 255; who = next(k for k, j in shapes(data)[0]['things'].items() if k.endswith('.body') and j['kind'] == look); A = get(data, who)[1]; L = lin(c); L = evened(L, skin_mask(A, *c.shape[:2], 3), BODY); cl.texture(out, f'people/{look}', rgba(srgb(L)), 'color', size=1024 if look == 'officer' else 2048); cl.texture(out, f'people/{look}_n', rgba(np.dstack([n[..., :2], np.ones_like(n[..., 0])])), 'normal', size=1024); surface(out, f'people/{look}_s', n[..., 2], ss(.42, .30, n[..., 2]) * .75, .3, size=1024)
def weave_pictures(out, assets):                                                                  # nine small weaves: normal in rg, roughness b, colour a. 6 flannel 7 skin
    im = np.asarray(Image.open(f'{assets}/models/you/weave.avif').convert('RGB'), np.float32) / 255; s = im.shape[1]
    for i in range(im.shape[0] // s):
        t = im[i * s:(i + 1) * s]; cl.texture(out, f'people/weave{i}', (np.clip(np.dstack([t[..., 0], 1 - t[..., 1], np.full(t.shape[:2], .5), t[..., 2]]), 0, 1) * 255 + .5).astype(np.uint8), 'plain')
def face_pictures(out, data, name, A, planes):
    P = Path(data) / 'people'; c = np.asarray(Image.open(same(P, f'{name}.face_c.webp')).convert('RGBA'), np.float32) / 255; n = np.asarray(Image.open(same(P, f'{name}.face_n.webp')).convert('RGB'), np.float32) / 255; h, w = c.shape[:2]; L = lin(c[..., :3]); yy, xx = np.mgrid[0:h, 0:w] / h
    face = yy < .875; pore = noise(h, w, 2, 11) * .6 + noise(h, w, 1, 12) * .4; blot = noise(h, w, 34, 13) * .6 + noise(h, w, 90, 14) * .4                       # pores and blotches: skin is never one colour
    k = np.where(face, 1., 0.)[..., None]; q = (L[..., 0] > 1.25 * L[..., 1]) & (L[..., 1] > L[..., 2]) & (L[..., 0] > .08) & face; mid = np.median(L[q], 0); L = L * (1 + k * (fair(mid) / mid - 1)); L = L * (1 + k * ((pore[..., None] - .5) * .16 + (blot[..., None] - .5) * [.10, .20, .22])); cl.texture(out, f'people/{name}_face', rgba(srgb(L)), 'color')
    N = np.dstack([n[..., :2], np.ones((h, w))]); gy, gx = np.gradient(pore); N[..., 0] = np.where(face, N[..., 0] - gx * .22, N[..., 0]); N[..., 1] = np.where(face, N[..., 1] - gy * .22, N[..., 1]); cl.texture(out, f'people/{name}_face_n', rgba(N), 'normal', flip=True, size=512 if name in FAR else 1024)
    thin = np.zeros((128, 128)); p = A['part']; q = (p[:, 1] == 0) & (p[:, 3] > 0); np.maximum.at(thin, (np.clip((A['uv'][q, 1] * 128).astype(int), 0, 127), np.clip((A['uv'][q, 0] * 128).astype(int), 0, 127)), p[q, 3] / 255.); 
    from scipy.ndimage import gaussian_filter, maximum_filter; thin = np.asarray(Image.fromarray((np.clip(gaussian_filter(maximum_filter(thin, 5), 2), 0, 1) * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR), np.float32) / 255
    r = n[..., 2] * (1.04 - .16 * blot) + (pore - .5) * .12; r = np.where(face, np.clip(r, .30, .95), .55); surface(out, f'people/{name}_face_s', r, 0., .25 + .75 * thin, size=512)
    if ((p[:, 1] > 45) & (p[:, 1] < 190)).any() or planes:                                        # hair that stands on the skin: strands that end at different heights
        st = np.random.default_rng(3).random((h, w)); st = gaussian_filter(st, (4, .55)); st = (st - st.min()) / np.ptp(st); st = np.clip((st - .5) * 2.4 + .5, 0, 1); up = c[..., 3]; a = np.clip(up * (.45 + 1.1 * st), 0, 1); hair = L * (.72 + .56 * st[..., None]); cl.texture(out, f'people/{name}_shell', rgba(srgb(hair), a[..., None]), 'color', cut=.4, size=512 if name in FAR else 1024)
    if planes: q = np.asarray(Image.open(same(P, f'{name}.hair_c.webp')).convert('RGBA')); cl.texture(out, f'people/{name}_hair', q, 'color', cut=.36)
# ---- shapes: collects triangles by material into levels
class Shape:
    def __init__(self, bones): self.v = []; self.n = 0; self.mats = []; self.at = {}; self.tris = []; self.bones = bones
    def mat(self, **m):
        d = dict(name='', color='', normal='', surf='', glow='', detail='', tint=[1, 1, 1, 1], rough=1., metal=0., spec=.5, flags=0, detailScale=0., bump=1., glowPower=0., uvScale=1., cut=.5, wrap=0.); d.update(m); d['tint'] = [float(x) for x in d['tint']]; k = json.dumps(d); self.at.setdefault(k, len(self.at))
        if self.at[k] == len(self.mats): self.mats.append(d)
        return self.at[k]
    def add(self, A, uv, col=None): o = self.n; self.v.append((A['pos'], A['nor'], uv, A['si'], A['sw'], np.ones((len(uv), 4)) if col is None else col)); self.n += len(uv); return o
    def put(self, lod, idx, mat):                                                                 # mat: per triangle
        for m in np.unique(mat): self.tris.append((lod, int(m), idx.reshape(-1, 3)[mat == m]))
    def write(self, path, rig, errors, points=()):
        P, N, U, B, W, C = (np.concatenate(x) for x in zip(*self.v)); idx, parts, lods = [], [], []; at = 0; all_ = np.concatenate([t[2] for t in self.tris]); used = np.unique(all_); new = np.full(self.n, -1); new[used] = np.arange(len(used)); T = lf.tangents(P, norm(N), U, all_)
        for l in range(max(t[0] for t in self.tris) + 1):
            first = len(parts)
            for m in range(len(self.mats)):
                t = [x[2] for x in self.tris if x[0] == l and x[1] == m]
                if t: t = np.concatenate(t); parts.append((at, t.size, m)); idx.append(new[t].ravel()); at += t.size
            lods.append((first, len(parts) - first, float(errors[l])))
        b = np.asarray(self.bones).reshape(-1, 3); par = rig['parents']; bones = [dict(name=nm, parent=par[i], rest=[*map(float, b[i] - (b[par[i]] if par[i] >= 0 else 0)), 0, 0, 0, 1], toBone=[1, 0, 0, -float(b[i][0]), 0, 1, 0, -float(b[i][1]), 0, 0, 1, -float(b[i][2])]) for i, nm in enumerate(rig['bones'])]
        path.parent.mkdir(parents=True, exist_ok=True); lf.write_model(path, lf.vertices(P[used], norm(N[used]), U[used], T[used], C[used]), np.concatenate(idx), parts, self.mats, lods, (B[used], W[used] / 255.), bones, points); return len(used), [sum(p[1] for p in parts[a:a + n]) // 3 for a, n, _ in lods]
norm = lambda n: n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
CELLW = dict(top=2048, hands=2048, legs=1024, pack=1024, vest=1024, feet=512, face=1024, head=512, more=512)
def piece_materials(S, pid, cell, A, tone, idx):                                                  # by weave, one weave tile is 13.5 cm
    p = A['part']; z = p[:, 2].astype(int); skin = p[:, 0] > 127; key = np.where(skin, 100, z); t = idx.reshape(-1, 3); k = np.sort(key[t], 1)[:, 1]; m = np.zeros(len(t), int); two = TWO if pid.split('-')[0] in ('top', 'legs', 'hood', 'under', 'pack', 'vest', 'head') else 0
    for q in np.unique(k):
        w = p[key == q, 3].mean() if (key == q).any() else 72.; sc = CELLW[cell] / max(w * 5100. / 255 * 255 / 255, 20.) / .135; skinny = q == 100; bare = pid == 'hands-bare'
        m[k == q] = S.mat(name=f'{pid}{"-skin" if skinny else ""}', color=f'people/{pid}', normal=f'people/{pid}_n', surf=f'people/{pid}_s', tint=[*(tone if skinny else [1, 1, 1]), 1], flags=(SKIN | DETAIL) if skinny else CLOTH | DETAIL | two, detail=f'people/weave{7 if skinny else min(q, 8)}', detailScale=float(CELLW[cell] / max(w / 255 * 5100, 20.) / .135), spec=.36 if skinny else .3, bump=1.)
    return m
FULL = dict(ruth=.011, reese=.010, joy=.006)
def fuller(A, data, name, pic):                                                                   # hair that is tied back lies thicker than a shaved skull: the outer shells go further out, not at the hairline
    k = FULL.get(name.replace('you.', '').replace('.hat', ''), 0) * (.3 if '.hat' in name else 1)
    if not k: return A
    from scipy.ndimage import gaussian_filter; c = np.asarray(Image.open(same(Path(data) / 'people', f'{pic}.face_c.webp')).convert('RGBA'), np.float32)[..., 3] / 255; h, w = c.shape; a = ss(.45, .97, gaussian_filter(c, h / 48.)); y = A['part'][:, 1].astype(int); m = (y > 40) & (y < 190); g = a[np.clip((A['uv'][:, 1] * h).astype(int), 0, h - 1), np.clip((A['uv'][:, 0] * w).astype(int), 0, w - 1)]; B = dict(A); B['pos'] = A['pos'] + A['nor'] * (m * g * k * (y - 30) / 150.)[:, None]; return B
def head_parts(S, data, name, pic, lodMap, planes):
    j, A = get(data, name + '.head'); p = A['part']; y = p[:, 1].astype(int); A = fuller(A, data, name, pic); o = S.add(A, lash_uv(A)); T = f'people/{pic}_face'; kinds = {}
    def mat(k):
        if k == 0: return S.mat(name='face', color=T, normal=T + '_n', surf=T + '_s', flags=SKIN | DETAIL, detail='people/weave7', detailScale=3.3, spec=.36, bump=1.)
        if k > 229: return S.mat(name='eye', color=T, rough=.07, spec=.5, tint=[.9, .9, .9, 1])
        if k in (205, 215): return S.mat(name='glasses' if k == 205 else 'glass-dark', tint=[.016, .016, .016, 1] if k == 205 else [.006, .006, .006, 1], rough=.34 if k == 205 else .05)
        if k >= 219: return S.mat(name='strands', color=f'people/{pic}_hair', rough=.52, spec=.3, flags=HAIR | CUT | TWO, cut=.36)
        if k > 190: return S.mat(name='lashes', color='people/lash', rough=.8, spec=.2, flags=HAIR | CUT | TWO, cut=.35)
        f = (k - 40) / 140.; f = min(max(round(f * 5) / 5, .2), 1.); return S.mat(name=f'hair{int(f * 5)}', color=f'people/{pic}_shell', rough=.58, spec=.3, flags=HAIR | CUT | TWO, cut=float(min(.95, .06 + .72 * f)), tint=[*([.62 + .5 * f] * 3), 1])
    for lod, src in lodMap.items():
        t = A['lods'][src].reshape(-1, 3); k = y[t].max(1); m = np.array([kinds.setdefault(int(q), mat(int(q))) for q in np.unique(k)])[np.searchsorted(np.unique(k), k)]; S.put(lod, t + o, m)
    return j
def person(out, assets, data, name):
    H, _ = shapes(data); j, A = get(data, name + '.body'); jh, Ah = get(data, name + '.head'); S = Shape(j['bones']); look = j['kind']; dressed = bool(j.get('got'))
    if not dressed:
        o = S.add(A, A['uv']); p = A['part']; tone = fair(j['tone']) / BODY; T = f'people/{look}'
        skin = S.mat(name='skin', color=T, normal=T + '_n', surf=T + '_s', tint=[*np.minimum(tone * .87, 1), 1], flags=SKIN | DETAIL, detail='people/weave7', detailScale=26., spec=.36); cloth = S.mat(name='cloth', color=T, normal=T + '_n', surf=T + '_s', tint=[.74, .74, .74, 1], flags=CLOTH | DETAIL | TWO, detail='people/weave3', detailScale=22., spec=.3); hard = S.mat(name='gear', color=T, normal=T + '_n', surf=T + '_s', tint=[.74, .74, .74, 1], flags=CLOTH, spec=.4)
        for lod, src in {0: 3, 1: 4, 2: 2}.items(): t = A['lods'][src].reshape(-1, 3); m = np.where((p[t, 0] > 127).sum(1) > 1, skin, np.where((p[t, 2] <= 1).sum(1) > 1, cloth, hard)); S.put(lod, t + o, m)
        head_parts(S, data, name, face_of(name), {0: 0, 1: 1}, jh['planes'])
    else:
        tone = np.minimum(fair(j['tone']) / SKINNY, 1); uv = np.zeros_like(A['uv']); own = np.full(len(uv), -1); G = j['got']
        for q, (cell, pid, o, n) in enumerate(G): _, src = get(data, 'you.' + pid); uv[o:o + n] = src['uv']; own[o:o + n] = q
        S.add(A, uv); see = {0: 0, 1: 1, 2: 2}
        for lod, src in see.items():
            t = A['lods'][src].reshape(-1, 3)
            for q, (cell, pid, o, n) in enumerate(G):
                u = t[own[t[:, 0]] == q]
                if len(u): sub = {k: (v[o:o + n] if k != 'lods' else v) for k, v in A.items()}; S.put(lod, u, piece_materials(S, pid, cell, sub, tone, u - o))
        head_parts(S, data, name, face_of(name), {0: 0, 1: 1, 2: 2}, jh['planes'])
    v, t = S.write(Path(out) / f'model/people/{name}.lfm', H['rig'], [0, .0035, .013]); return f'{name}: {v} points, triangles {t}, {len(S.mats)} materials'
def face_of(n): q = n.replace('you.', '').replace('orrin2', 'orrin'); return n if q == n or (PICS / f'{n}.face_c.webp').exists() else q   # who is there twice has one set of pictures
def piece(out, data, pid):
    H, _ = shapes(data); j, A = get(data, 'you.' + pid); bind = np.asarray(H['rig']['bind']); S = Shape(bind); A2 = A; o = S.add(A, A['uv'])
    for lod in range(min(3, len(A['lods']))): t = A['lods'][lod]; S.put(lod, t.reshape(-1, 3), piece_materials(S, pid, j['cell'], A, [.95, .9, .87], t))
    r = [S.write(Path(out) / f'model/people/{pid}.lfm', H['rig'], [0, .003, .012])]
    if pid in ('hands-bare', 'hands-wool'):                                                       # the fingers of darker faces
        for nm, k in (('mid', [.76, .70, .66]), ('dark', [.30, .24, .21])):
            S = Shape(bind); o = S.add(A, A['uv'])
            for lod in range(min(3, len(A['lods']))): t = A['lods'][lod]; S.put(lod, t.reshape(-1, 3), piece_materials(S, pid, j['cell'], A, np.array([.95, .9, .87]) * k, t))
            r.append(S.write(Path(out) / f'model/people/{pid}.{nm}.lfm', H['rig'], [0, .003, .012]))
    if j['cell'] == 'top':                                                                        # first person: sleeves are drawn with the hands, the rest with the world; no collar, no back
        si, sw, p = A['si'], A['sw'] / 255., A['pos']; arm = np.isin(si, [7, 8, 9, 11, 12, 13, *range(27, 57)]); a = (arm * sw).sum(1); t = A['lods'][0].reshape(-1, 3); isarm = a[t].mean(1) > .5; gone = ((A['part'][:, 1] == 100) | (p[:, 1] > 1.485) & (abs(p[:, 0]) < .135))[t].any(1) | ((p[:, 2] > .055) & (abs(p[:, 0]) < .19))[t].all(1)
        for nm, k in (('arms', isarm), ('trunk', ~isarm & ~gone)): S = Shape(bind); S.add(A, A['uv']); S.put(0, t[k], piece_materials(S, pid, 'top', A, [.95, .9, .87], t[k])); r.append(S.write(Path(out) / f'model/people/{pid}.{nm}.lfm', H['rig'], [0]))
    return f'{pid}: {r}'
def face(out, data, name): H, _ = shapes(data); S = Shape(np.asarray(H['rig']['bind'])); j, A = get(data, name + '.head'); pic = face_of(j['picture']); head_parts(S, data, name, pic, {0: 0, 1: 1, 2: 2}, j['planes']); return f'{name}: {S.write(Path(out) / f"model/people/{name}.lfm", H["rig"], [0, .003, .012])}'
def moves(out, assets):                                                                           # data/people-moves: text line per clip, then 22 quaternions (int16) a frame and the hip's place (float)
    b = Path(f'{assets}/models/people.bin').read_bytes(); n = int.from_bytes(b[:4], 'little'); H = json.loads(b[4:4 + n]); base = 4 + n + H['clipBase']; t = f"{len(H['clips'])} {H['hip']}\n"; d = b''
    for k, c in H['clips'].items(): con = [x if x else '1' * c['frames'] for x in c['con']]; con = [''.join(map(str, x)) if isinstance(x, list) else x for x in con]; t += f"{k} {c['frames']} {int(c['loop'])} {c['dist']} {c['speed']} {len(d)} {con[0] or '-'} {con[1] or '-'}\n"; d += b[base + c['q']:base + c['q'] + c['frames'] * 176] + b[base + c['p']:base + c['p'] + c['frames'] * 12]
    p = Path(out) / 'data'; p.mkdir(parents=True, exist_ok=True); e = t.encode(); (p / 'people-moves').write_bytes(struct.pack('<I', len(e)) + e + b'\0' * (-(len(e) + 4) % 4) + d)
def cast(out, data):
    H, _ = shapes(data); J = {k[:-5]: v for k, v in H['things'].items() if k.endswith('.body')}; mid = np.asarray(H['rig']['bind']); leg = lambda b: np.linalg.norm(b[14] - b[15]) + np.linalg.norm(b[15] - b[16]); t = ''
    kind = lambda n, j: 'officer' if j['kind'] == 'officer' else 'guard' if j['kind'].startswith('guard') else 'farmer' if n in ('ruth', 'orrin2') else 'rider'
    for n, j in J.items(): g = j['gait']; b = np.asarray(j['bones']).reshape(-1, 3); s = j['shape']; t += f"{n} {kind(n, j)} {j['height']} {leg(b) / leg(mid):.4f} {1 + .22 * s['weight'] + .15 * s.get('belly', 0):.3f} {1 + .15 * s['weight'] + .1 * s['muscle']:.3f} {s['age']} " + ' '.join(str(g.get(k, 0)) for k in ('stride', 'sway', 'bounce', 'toe', 'wide', 'slump', 'arms', 'chin', 'limp')) + '\n'
    (Path(out) / 'data').mkdir(parents=True, exist_ok=True); (Path(out) / 'data/people-cast').write_text(t)
def jobs(assets):
    H, _ = shapes(Path(__file__).resolve().parent.parent / 'data'); T = H['things']; r = ['moves', 'cast', 'weave', 'lash', 'look guard', 'look guard2', 'look officer']; faces = {}
    for k, j in T.items():
        if k.endswith('.body'): r.append('person ' + k[:-5])
        if k.endswith('.head'): r += ['face ' + k[:-5]] if k.startswith('you.') else []; q = face_of(j.get('picture') or k[:-5]); faces[q] = k if q not in faces or '.hat' in faces[q] else faces[q]
        if j.get('piece'): r += ['piece ' + j['piece'], 'cloth ' + j['piece']]
    return r + [f'paint {p} {k}' for p, k in faces.items()]
def one(name, out, assets, data):
    w, *a = name.split()
    if w == 'moves': return moves(out, assets)
    if w == 'cast': return cast(out, data)
    if w == 'lash': return lash_picture(out, data)
    if w == 'weave': return weave_pictures(out, assets)
    if w == 'look': return body_pictures(out, assets, data, a[0])
    if w == 'person': return person(out, assets, data, a[0])
    if w == 'piece': return piece(out, data, a[0])
    if w == 'cloth': return cloth_pictures(out, assets, data, a[0])
    if w == 'face': return face(out, data, a[0])
    j, A = get(data, a[1]); return face_pictures(out, data, a[0], A, j['planes'])
