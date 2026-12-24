"""Guns, arsenal and kit: ../assets/models/guns-*.glb, ars-*.glb, kit.glb, gear_kit.glb -> model/gun/<id>, model/kit/<id>; their surfaces tex/gun/..., the shared fine grain tex/detail/<kind>.
Gun space: -z to the muzzle, +y up, +x right, origin in the web of the firing hand. Points: muzzle, sight, front, eject, mag, butt, rail, barrel, grip.r, grip.l, palm.r (middle of the handle) and the old names."""
import json, re, lf
import numpy as np
from PIL import Image
from pathlib import Path
from cooklib import *
from guns.used import used, worn, rough as roughed
# kind: tile in metres, relief, how far roughness follows the grain, how far colour follows; bare colour, metal, roughness   (order = number in the files)
KINDS_ = [('steel', .060, .15, .16, .10), ('park', .040, .19, .09, .16), ('anod', .034, .15, .10, .12), ('poly', .026, .36, .12, .16), ('wood', .190, .55, .30, .85), ('rubber', .034, .60, .16, .24), ('web', .036, .95, .10, .60), ('tape', .050, .85, .14, .45), ('leather', .070, .85, .34, .55), ('check', .024, .95, .25, .55), ('stipple', .040, .85, .20, .35), ('cast', .060, .30, .13, .18), ('hull', .028, .90, .20, .25), ('plain', .060, .15, .16, .10)]
def details(out, A):
    im = np.asarray(Image.open(A / 'models/guns-detail.webp').convert('RGB')); S = 512
    for i, k in enumerate(KINDS_): a = im[i * S:(i + 1) * S, :S]; b = im[i * S:(i + 1) * S, S:]; g = [np.clip((x.astype(np.float32) - x.mean()) * f + 127.5, 0, 255) for x, f in ((a[..., 0], k[2]), (a[..., 1], k[2]), (b[..., 0], min(1, k[3] * 2.2)), (a[..., 2], min(1, k[4] * 1.8)))]; texture(out, 'detail/' + k[0], np.dstack(g).astype('u1'), 'plain')      # normal in rg, roughness b, height (colour) a
def coat(c, k, metal):
    """the paint box of the first version's shader, once for all: linear colour, metal"""
    c = np.asarray(c, float) ** 2
    if k == 0 and metal > .9 and c[2] > c[0] * 1.06: c = c[::-1] * [.98, .94, .88]
    mx, mn = c.max(), c.min(); st = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); c = c * (1 - .55 * st(.5, .9, (mx - mn) / max(mx, 1e-3)) * st(.10, .35, mx) * (1 - metal)); c = c + ((mx + mn) * .5 - c) * .18 * (1 - metal)
    co = k in (1, 2, 3, 10, 11)
    if co: c = c * .46; c = c + (c @ [.3, .59, .11] - c) * .22; metal = max(metal, .5 if k != 3 else 0.)
    return np.maximum(c, .006), metal, co
def own(m, model, piece, d, M, sky=None):
    """meshes with colour and kind per corner: one material for every kind and (nearly) every colour"""
    C, Mk = d['_C'].astype(float), d['_M'].astype(float); C = C / (255 if C.max() > 1.5 else 1); Mk = Mk / (255 if Mk.max() > 1.5 else 1); f = d['idx'].reshape(-1, 3); fc = C[f].mean(1); fm = Mk[f[:, 0]]; kind = np.clip(np.round(fm[:, 0] * 16), 0, 13).astype(int); pos = d['pos']; area = np.linalg.norm(np.cross(pos[f[:, 1]] - pos[f[:, 0]], pos[f[:, 2]] - pos[f[:, 0]]), axis=1) + 1e-12
    key = np.concatenate([kind[:, None] * 100, np.round(fc[:, :3] * 14), np.round(fm[:, 1:3] * 8)], 1).astype(int); u, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); w = np.bincount(inv, area); order = np.argsort(-w); keep = []; to = {}
    for g in order:                                                                                 # small groups join the nearest big one of their kind
        near_ = [(np.abs(u[g] - u[q]).sum(), q) for q in keep if u[q][0] == u[g][0]]; best = min(near_, default=(99, -1)); small = w[g] < w.sum() * .01 or len(keep) >= 9
        if best[0] <= 3 or (small and best[1] >= 0): to[g] = best[1]
        else: keep.append(g); to[g] = g
    grp = np.array([to[g] for g in range(len(u))])[inv]; occ = C[:, 3] if sky is None else sky[0]; wear = np.zeros(len(pos)) if sky is None else sky[1]
    for g in keep:
        s = grp == g; k = int(u[g][0] // 100); a = area[s] / area[s].sum(); rgb = (fc[s, :3] * a[:, None]).sum(0); rough = float((fm[s, 1] * a).sum()); metal = float((fm[s, 2] * a).sum()); c, mt, co = coat(rgb, k, metal); K = KINDS_[k]; c = np.asarray(c, float); fl = .02 + .08 * mt; c = np.clip(fl + c * (1 - fl), 0, 1)
        mat = material(f'{K[0]}', tint=(*c, 1), rough=np.clip(rough - .07 * co, .13, 1), metal=mt, detail='detail/' + K[0], detailScale=2 / K[1], bump=1., flags=DETAIL | (CLOTH if k in (6, 7) else 0), spec=.5 if k not in (6, 7, 8) else .3)
        ff = f[s]; q, back = np.unique(ff, return_inverse=True); model.add(pos[q], d['nrm'][q], d['uv'][q], back.reshape(-1), mat, piece, col=np.stack([occ[q], 1 - .55 * wear[q], np.ones(len(q)), np.ones(len(q))], 1))
SPECIAL = {'x_lens': dict(tint=(.012, .010, .018, .55), rough=.04, metal=0, spec=1., flags=GLASS), 'x_dot': dict(tint=(.02, .022, .03, .25), rough=.03, metal=0, spec=1., flags=GLASS), 'x_screen': dict(tint=(.004, .005, .006, 1), rough=.12, metal=0, spec=.6), 'x_deck': dict(tint=(.004, .005, .006, 1), rough=.12), 'x_dial': dict(tint=(.35, .34, .30, 1), rough=.5), 'x_ledg': dict(tint=(.05, .6, .1, 1), rough=.3, flags=GLOW, glowPower=3.), 'x_led': dict(tint=(.7, .05, .02, 1), rough=.3, flags=GLOW, glowPower=3.), 'x_paper': dict(tint=(.6, .57, .48, 1), rough=.9), 'x_jar': dict(tint=(.5, .55, .5, .2), rough=.05, spec=.8, flags=GLASS), 'x_visor': dict(tint=(.02, .02, .025, .5), rough=.05, spec=.9, flags=GLASS)}
def special(n):
    for k in sorted(SPECIAL, key=len, reverse=True):
        if n.startswith(k): return material(k, **SPECIAL[k])
PAINTED = {'bolt': (4096, 2048), 'pistol': (2048, 2048), **{k: (2048, 1024) for k in ('oneshot', 'auto12', 'belt', 'torch', 'felling', 'sledge', 'wreck', 'pump', 'lever', 'pipe', 'burner', 'jamgun', 'xbow', 'six', 'fifty', 'chainsaw', 'gl', 'sling', 'at20', 'dshot')}}   # by the hand of a painter, in full size (tools/guns/fine_found.py): colour, the other two; the fine grain that the small pictures of the others need would only lie over it like sand
def textured(out, g, name, mt, pre='gun/', most=2048, nets=()):
    """a material with pictures of its own: the glb's colour, normal and occlusion-roughness-metal. Named by what is on them, so what several guns share is there once. 2,600 dots to a metre are enough at 30 cm"""
    p = mt.get('pbrMetallicRoughness', {}); kw = {}; nor = None; mpu = mt.get('extras', {}).get('mpu', .6)
    old = None
    if nets and name not in PAINTED and mpu > .1 and all(k in p for k in ('baseColorTexture', 'metallicRoughnessTexture')) and 'normalTexture' in mt:    # what came flat and new gets its years
        arm_ = load(g.picture(p['metallicRoughnessTexture']['index'])); nn = load(g.picture(mt['normalTexture']['index'])); q = nn.shape[1]; nn = np.asarray(Image.fromarray(nn).resize((q, q), Image.BICUBIC)) if nn.shape[0] == nn.shape[1] else None
        if nn is not None: old = used(nets, nn, name not in ('auto12', 'fifty'), mpu, int(hashlib.sha1(nn.tobytes()).hexdigest()[:6], 16))
    fit = lambda x, s_: np.asarray(Image.fromarray(x.astype(np.float32)).resize((s_[1], s_[0]), Image.BILINEAR))
    def put(tex, kind, half=0, **k):
        im = g.picture(tex['index']); a = load(im)
        if old is not None and kind == 'normal': a = old[3]
        if old is not None and kind == 'color' and a.shape[0] < old[0].shape[0]: a = np.asarray(Image.fromarray(a).resize(old[0].shape[::-1], Image.BICUBIC))
        if old is not None and kind == 'surf': a = a.copy(); o_ = [fit(x, a.shape) for x in old[:3]]; m_ = a[..., 2] / 255. * p.get('metallicFactor', 1.); f_ = p.get('roughnessFactor', 1.); a[..., 1] = np.clip(roughed(a[..., 1] / 255. * f_, m_, *o_) / max(f_, .05), 0, 1) * 255 + .5; a[..., 0] = a[..., 0] * (1 - .35 * o_[1])
        n = pre + 'p' + hashlib.sha1((old[0].tobytes() if old is not None and kind == 'color' else b'') + a.tobytes()).hexdigest()[:10]; fine_ = PAINTED.get(name) if pre == 'gun/' and mpu > .3 else None; s = min(fine_[kind != 'color'] if fine_ else most if kind == 'color' else 1024, power2(max(a.shape[:2]))) >> half
        if 'mpu' in mt.get('extras', {}) and not fine_: s = min(s, max(256, 1 << int(np.ceil(np.log2(mpu * 2300)))) >> half)
        w, h = (s, max(4, s * power2(a.shape[0]) // power2(a.shape[1]))) if a.shape[1] >= a.shape[0] else (max(4, s * power2(a.shape[1]) // power2(a.shape[0])), s)
        if kind == 'surf': a = a.copy(); a[..., 3] = 255
        if kind == 'color':                                                                          # nothing real is as black as these pictures: polymer and black oxide give back 2 to 4 of 100, worn steel far more; a dark metal in these pictures is anodised or blued: 4 to 7 of 100, else a sight in the sun is pale grey
            me = load(g.picture(p['metallicRoughnessTexture']['index']))[..., 2] / 255. if 'metallicRoughnessTexture' in p else np.zeros(a.shape[:2]); me = np.asarray(Image.fromarray((me * 255).astype('u1')).resize((a.shape[1], a.shape[0]), Image.BILINEAR)) / 255. * p.get('metallicFactor', 1.); l = a[..., :3] / 255.; l = np.where(l <= .04045, l / 12.92, ((l + .055) / 1.055) ** 2.4); dark = np.clip((.34 - l.max(2)) / .22, 0, 1); l = l * (1 - .55 * me * dark)[..., None]; fl = (.018 + (.075 - .045 * dark) * me)[..., None]; l = fl + l * (1 - fl); l = l if old is None else worn(l, me, *(fit(x, me.shape) for x in old[:3])); a = a.copy(); a[..., :3] = np.clip(np.where(l <= .0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - .055), 0, 1) * 255 + .5
        return texture(out, n + '_' + kind[0], a, kind, size=(w, h), **k), a
    if 'normalTexture' in mt: kw['normal'], nor = put(mt['normalTexture'], 'normal')
    if 'baseColorTexture' in p: kw['color'], _ = put(p['baseColorTexture'], 'color')
    metal = p.get('metallicFactor', 1.); rough = p.get('roughnessFactor', 1.); grey = metal
    if 'metallicRoughnessTexture' in p: kw['surf'], o = put(p['metallicRoughnessTexture'], 'surf', 0, normals=nor); grey = float(o[..., 2].mean()) / 255
    if pre == 'gun/' and name in PAINTED and mpu > .3: return material(f'{pre}{name}{g.materials.index(mt)}', tint=(*p.get('baseColorFactor', (1, 1, 1, 1))[:3], 1), rough=rough, metal=metal, bump=1., **kw)
    d, scale, bump = ('steel', 38., 0) if grey > .5 else ('poly', 66., 0)   # finer than it was: the dots of real blasted steel and polymer are tenths of a millimetre; three times as large they made leather of it
    return material(f'{pre}{name}{g.materials.index(mt)}', tint=(*p.get('baseColorFactor', (1, 1, 1, 1))[:3], 1), rough=rough, metal=metal, detail='detail/' + d, detailScale=mpu * scale, bump=1., flags=DETAIL, **kw)
POINTS = {'grip': 'grip.r', 'fore': 'grip.l', 'mag_s': 'mag', 'charge_s': 'charge'}
def model(out, g, name, nodes, target, inv=None, lods=(1, .45, .16, .05)):
    m = Model(target); m.piece('body'); inv = np.eye(4) if inv is None else inv; mats = {}; have = set(); byI = {o.i: o for o in g.nodes}; whole = not any(o.mesh is not None and o.name.split(':')[-1] == 'body' for o in nodes)   # a net that is called like the gun is the gun, but only where there is no 'body': the bolt of 'bolt', the lever of 'lever' and the pump of 'pump' are parts that move
    def home(o):                                                                                     # the piece a net belongs to: itself, or what it is fixed to
        while o is not None:
            b = o.name.split(':')[-1]
            if o.mesh is not None and not (b.startswith(('body', 'x_', 'found', 'gun')) or b.endswith('_o') or (b == name and whole)): return o
            if o.parent < 0 or byI[o.parent] not in nodes: return None
            o = byI[o.parent]
        return None
    def nets_(k):
        r = []
        for o in nodes:
            if o.mesh is not None:
                for d in g.prims(o):
                    if d['matId'] == k and 'uv' in d: q, n_ = transform(inv @ o.world, d['pos'], d.get('nrm', normals_of(d['pos'], d['idx']))); r.append((q, n_, np.asarray(d['uv'], float), np.asarray(d['idx']).astype(int)))
        return r
    for o in nodes:
        if o.mesh is None: continue
        h = home(o); W = inv @ o.world; pc = 0
        if h is not None:
            up = home(byI[h.parent]) if h.parent >= 0 and byI[h.parent] in nodes else None; pc = m.piece(h.name.split(':')[-1], inv @ h.world, 0 if up is None else up.name.split(':')[-1]); L_ = np.linalg.inv(h.world) @ o.world
        else: L_ = W
        for d in g.prims(o):
            d['pos'], d['nrm'] = transform(L_, d['pos'], d.get('nrm', normals_of(d['pos'], d['idx']))); mt = d['mat'] or {}; sp = special(o.name.split(':')[-1]); sky = None
            if sp is None and BYMAT.get(mt.get('name')): sp = material(BYMAT[mt['name']], **SPECIAL[BYMAT[mt['name']]])
            if sp is not None: m.add(d['pos'], d['nrm'], d.get('uv'), d['idx'], sp, pc, keep=len(d['idx']) < 600); continue
            tx = (mt.get('pbrMetallicRoughness') or {}).get('baseColorTexture')
            if '_C' in d and '_M' in d and not (mt.get('name', '').startswith('found')):
                if tx and 'uv1' in d: im = np.asarray(g.picture(tx['index']).convert('RGB')).astype(float) / 255; hh, ww = im.shape[:2]; uv = d['uv1'] % 1; px = im[np.clip((uv[:, 1] * hh).astype(int), 0, hh - 1), np.clip((uv[:, 0] * ww).astype(int), 0, ww - 1)]; sky = (.1 + .9 * px[:, 0], px[:, 2])
                own(None, m, pc, d, mt, sky); continue
            k = d['matId']
            if k is None: mm = material('plain', tint=(.2, .2, .2, 1), rough=.6)
            else: mm = mats.get(k) or mats.setdefault(k, textured(out, g, name, mt, target.split('/')[0] + '/', 1024 if target.startswith('kit/') or name not in FINE else 2048, nets_(k) if target.startswith('gun/') else ()))
            m.add(d['pos'], d['nrm'], d.get('uv'), d['idx'], mm, pc)
    for o in nodes:
        if o.mesh is not None: continue
        n = o.name.split(':')[-1]; W = inv @ o.world; h = home(o); on = m.names.get(h.name.split(':')[-1], -1) if h is not None else -1; m.point(n, W, on); have.add(n)
        if n in POINTS and POINTS[n] not in have: m.point(POINTS[n], W, on); have.add(POINTS[n])
    P_ = {p['name']: p for p in m.points}
    if 'grip' in P_:
        a = np.array(P_['grip']['at'][:3]); m.point('palm.r', trs(a + [0, -.055, .02]))
    for n in ('grip.r', 'muzzle', 'sight'):
        if target.startswith('gun/') and n not in P_: m.point(n, trs((0, 0, 0) if n == 'grip.r' else (0, .04, -.3 if n == 'muzzle' else 0)))
    size = np.concatenate([n['pos'] for n in m.nets]); m.occlusion(reach=float(np.clip(np.linalg.norm(size.max(0) - size.min(0)) * .12, .015, .15)), rays=40, power=.8); return m.write(out, lods)
FINE = {'m4', 'bolt', 'pistol', 'dmr', 'pump', 'lever', 'revolver', 'hush', 'belt'}                                # held a hand's width from the eye all evening: pictures of 2048; all others 1024
BYMAT = {'deckscreen': 'x_deck', 'lens': 'x_lens', 'led': 'x_led', 'map': 'x_paper', 'jar': 'x_jar', 'visorlens': 'x_visor'}
OLD_ = ['map', 'binos', 'mud', 'flare', 'flare1', 'radio_scrap', 'visor', 'drone', 'deck', 'jammer', 'ghillie', 'suit', 'ammo20']
def jobs(A): return ['details', *sorted(p.name for p in (A / 'models').glob('guns-*.glb') if 'lite' not in p.name), *sorted(p.name for p in (A / 'models').glob('ars-*.glb')), 'kit.glb', 'gear_kit.glb']
def one(job, out, assets, data):
    A = Path(assets); r = []
    if job == 'details': details(out, A); return r
    g = glb(A / 'models' / job)
    if job.startswith(('guns-', 'ars-')): i = job.split('-', 1)[1][:-4]; r.append(model(out, g, i, g.nodes, 'gun/' + i)); must = {b for a, b in re.findall(r'\{"(\w+)", "(\w+)", \{', Path(__file__).with_name('..').joinpath('src/guns/parts.cpp').read_text().split('works')[1]) if a == i} & {o.name.split(':')[-1] for o in g.nodes if o.mesh is not None}; got = {p_['name'] for p_ in json.loads(lf.read_model(Path(out) / f'model/gun/{i}.lfm').get('PIEC', '[]'))}; assert must <= got, f'{i}: {must - got} should move (src/guns/parts.cpp) but is lost in the body'
    elif job == 'kit.glb':
        by = {}
        for o in g.nodes:
            if o.parent < 0: n = o.extras.get('name') or o.name; o.name = n; by.setdefault(n.replace('.', ':').split(':')[0], []).append(o)
        def deep(o): return [o] + [x for c in o.children for x in deep(g.nodes[c])]
        for k, os_ in by.items():
            ns = [x for o in os_ for x in deep(o)]
            for o in os_: b = o.name.replace('.', ':').split(':'); o.name = b[1] if len(b) > 1 else 'body'
            if any(o.mesh is not None for o in ns): r.append(model(out, g, k, ns, 'kit/' + k))
    else:
        for k in OLD_:
            o = next((x for x in g.nodes if x.name == k), None)
            if o is None: continue
            def deep(o): return [o] + [x for c in o.children for x in deep(g.nodes[c])]
            ns = deep(o); inv = np.eye(4); inv[:3, 3] = -o.world[:3, 3]; o.name = 'body'; r.append(model(out, g, k, ns, 'kit/' + k, inv))
    return r
