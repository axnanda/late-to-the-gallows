"""The people of the farm out of the Microsoft Rocketbox avatars (MIT), as tools/cook_folk.py wants them:   python3 tools/export/folk.py REPO/Assets/Avatars data/folk [name ...]
Needs a reader of FBX files on the path (python module fbx.parse_fbx, from Blender's importer; not kept here). Run once; the result, data/folk/folk.xz, is kept.
Kept of each avatar: points, picture places, triangles by material, normals, the weights on our 57 bones and on 23 bones of the face (see FACE), and for the face how those bones stand in each of 34 expressions: worked out from the avatar's own 175 face shapes, so that a face moves as its maker drew it."""
import sys, glob, json, lzma, collections, numpy as np
from pathlib import Path
from fbx import parse_fbx
B57 = {'Pelvis': 0, 'Spine': 1, 'Spine1': 2, 'Spine2': 3, 'Neck': 4, 'Head': 5, 'L Clavicle': 6, 'L UpperArm': 7, 'L Forearm': 8, 'L Hand': 9, 'R Clavicle': 10, 'R UpperArm': 11, 'R Forearm': 12, 'R Hand': 13, 'L Thigh': 14, 'L Calf': 15, 'L Foot': 16, 'L Toe0': 17, 'R Thigh': 18, 'R Calf': 19, 'R Foot': 20, 'R Toe0': 21, 'MJaw': 22, 'LEye': 23, 'REye': 24, 'LEyeBlinkTop': 25, 'REyeBlinkTop': 26}
for s, o in (('L', 27), ('R', 42)):
    for f in range(5):
        for k, x in enumerate(('', '1', '2')): B57[f'{s} Finger{f}{x}'] = o + f * 3 + k
FACE = ['MBottomLip', 'LMouthBottom', 'RMouthBottom', 'MTongue', 'LMasseter', 'RMasseter', 'MUpperLip', 'LUpperlip', 'RUpperlip', 'LCaninus', 'RCaninus', 'LMouthCorner', 'RMouthCorner', 'LCheek', 'RCheek', 'LEyeBlinkBottom', 'REyeBlinkBottom', 'LInnerEyebrow', 'RInnerEyebrow', 'MMiddleEyebrow', 'LOuterEyebrow', 'ROuterEyebrow', 'MNose']
for i, n in enumerate(FACE): B57[n] = 57 + i
B57['Bip01'] = 0; JAWED = {57, 58, 59, 60}                                                        # these hang on the jaw, all other bones of the face on the head
LR = lambda n, *k: {f'AK_{a:02d}_{n}{s}': 1. for a, s in zip(k, ('Left', 'Right'))}
SHAPES = collections.OrderedDict(blinkL={'AK_09_EyeBlinkLeft': 1.}, blinkR={'AK_10_EyeBlinkRight': 1.}, wide=LR('EyeWide', 21, 22), squint=LR('EyeSquint', 19, 20), browIn={'AK_03_BrowInnerUp': 1.}, browOut=LR('BrowOuterUp', 4, 5), browDown=LR('BrowDown', 1, 2), cheek=LR('CheekSquint', 7, 8), sneer=LR('NoseSneer', 50, 51), jaw={'AK_25_JawOpen': 1.}, close={'AK_27_MouthClose': 1.},
    funnel={'AK_32_MouthFunnel': 1.}, pucker={'AK_38_MouthPucker': 1.}, smileL={'AK_44_MouthSmileLeft': 1.}, smileR={'AK_45_MouthSmileRight': 1.}, frown=LR('MouthFrown', 30, 31), stretch=LR('MouthStretch', 46, 47), press=LR('MouthPress', 36, 37), lower=LR('MouthLowerDown', 34, 35), upper=LR('MouthUpperUp', 48, 49), rollLow={'AK_40_MouthRollLower': 1.}, rollUp={'AK_41_MouthRollUpper': 1.}, shrug={'AK_42_MouthShrugLower': 1., 'AK_43_MouthShrugUpper': .5}, dimple=LR('MouthDimple', 28, 29), puff={'AK_06_CheekPuff': 1.}, lidDown=LR('EyeLookDown', 11, 12), lidUp=LR('EyeLookUp', 17, 18), side={'AK_33_MouthLeft': 1.}, jawFwd={'AK_23_JawForward': 1.}, brow1={'AU_02_L_OuterBrowRaiser': 1.}, sil={'AA_VI_00_Sil': 1.}, aa={'AA_VI_10_aa': 1.}, oh={'AA_VI_13_O': 1.}, ee={'AA_VI_12_I': 1.})
def read(path):
    r, _ = parse_fbx.parse(path); top = {e.id: e for e in r.elems}; ob = top[b'Objects']; name = {e.props[0]: e.props[1].split(b'\0')[0].decode() for e in ob.elems}; up = collections.defaultdict(list)
    for c in top[b'Connections'].elems:
        if c.props[0] == b'OO': up[c.props[2]].append(c.props[1])
    G = [e for e in ob.elems if e.id == b'Geometry' and e.props[2] == b'Mesh'][0]; s = {e.id: e for e in G.elems}; V = np.array(s[b'Vertices'].props[0], float).reshape(-1, 3); I = np.array(s[b'PolygonVertexIndex'].props[0]); end = np.flatnonzero(I < 0); I = np.where(I < 0, ~I, I); st = np.r_[0, end[:-1] + 1]
    u = {e.id: e for e in s[b'LayerElementUV'].elems}; U = np.array(u[b'UV'].props[0]).reshape(-1, 2); UI = np.array(u[b'UVIndex'].props[0]); ln = {e.id: e for e in s[b'LayerElementNormal'].elems}; N = np.array(ln[b'Normals'].props[0]).reshape(-1, 3); N = N[np.array(ln[b'NormalsIndex'].props[0])] if b'NormalsIndex' in ln else N
    m = np.array({e.id: e for e in s[b'LayerElementMaterial'].elems}[b'Materials'].props[0]); m = np.full(len(st), m[0]) if len(m) != len(st) else m; mats = [e.props[1].split(b'\0')[0].decode() for e in ob.elems if e.id == b'Material']; W = np.zeros((len(V), 80)); bone = np.zeros((80, 3)); shapes = {}; M = None
    for e in ob.elems:
        if e.id == b'Deformer' and e.props[2] == b'Cluster':
            q = {x.id: x.props[0] for x in e.elems}; b = B57[[name[a] for a in up[e.props[0]]][0].replace('Bip01 ', '')]
            if b'Indexes' in q and len(q[b'Indexes']): np.add.at(W[:, b], np.array(q[b'Indexes']), np.array(q[b'Weights']))
            M = np.array(q[b'Transform']).reshape(4, 4) @ np.array(q[b'TransformLink']).reshape(4, 4) if M is None else M   # the net has a place of its own in the file
            if name[[a for a in up[e.props[0]]][0]] != 'Bip01': bone[b] = np.array(q[b'TransformLink']).reshape(4, 4)[3, :3]
        if e.id == b'Geometry' and e.props[2] == b'Shape': q = {x.id: x.props[0] for x in e.elems}; D = np.zeros_like(V); D[np.array(q[b'Indexes'])] = np.array(q[b'Vertices'], float).reshape(-1, 3); shapes[name[e.props[0]].split('.')[-1]] = D
    V = V @ M[:3, :3] + M[3, :3]; N = N @ M[:3, :3]; N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9); shapes = {a: d @ M[:3, :3] for a, d in shapes.items()}; k = np.array([-.01, .01, -.01]); tri = []                                                       # their way of standing -> ours: turned round, metres
    for a, b, mm in zip(st, end, m): tri += [(a, j, j + 1, mm) for j in range(a + 1, b)]
    tri = np.array(tri); return dict(V=V * k, N=N * [-1, 1, -1], I=I, U=U[UI], tri=tri[:, :3], mat=tri[:, 3], mats=mats, W=W, bone=bone * k, shapes={a: d * k for a, d in shapes.items()})
def shape(g, d):                                                                                 # some are not in every avatar by the very same name
    o = np.zeros_like(g['V'])
    for n, k in d.items():
        f = [x for x in g['shapes'] if x == n] or [x for x in g['shapes'] if x.lower().split('_')[:2] == n.lower().split('_')[:2]]
        if f: o += g['shapes'][f[0]] * k
    return o
def face(g, v):                                                                                   # v: points of the head. Weights on the face's bones and their stand in every expression (place 3, turn 3, against the head; those of the jaw against the jaw)
    V = g['V'][v]; b = g['bone']; T = np.stack([shape(g, d)[v] for d in SHAPES.values()]); W = g['W'][v].copy(); use = [22, 25, 26] + list(range(57, 80)); moved = np.linalg.norm(T, axis=2).max(0) > 1e-5; free = moved & (W[:, 4] < .5)
    W0 = W.copy(); jaw = b[22]; best = None
    for turn in range(7):
        P = []                                                                                    # for each expression all bones at once: least squares in place and turn
        A = np.concatenate([np.concatenate([np.broadcast_to(np.eye(3), (len(V), 3, 3)), np.stack([np.cross(np.eye(3)[a][None], V - b[u]) for a in range(3)], 2)], 2) * W[:, u][:, None, None] for u in use], 2).reshape(-1, 6 * len(use))   # what a push or a turn of each bone does to each point
        reg = np.diag(np.tile([2e-2] * 3 + [2e-5] * 3, len(use)))
        M = np.linalg.inv(A.T @ A + reg) @ A.T; P = np.stack([(M @ t.reshape(-1)).reshape(-1, 6) for t in T])   # shapes, bones, 6
        err = np.linalg.norm((A @ P.reshape(len(T), -1).T).T.reshape(T.shape) - T, axis=2)[:, moved]; best = (err.mean() * 1000, np.percentile(err, 99) * 1000)
        if turn == 6: break
        D = np.stack([P[:, i, :3][:, None] + np.cross(P[:, i, 3:][:, None], (V - b[u])[None]) for i, u in enumerate(use)], 2); D = np.concatenate([D, np.zeros_like(D[:, :, :1])], 2); near = np.linalg.norm(V[:, None] - b[use][None], axis=2); near = np.c_[near, np.zeros(len(V))]; near[:, 0] = .02   # last: the head itself, which stands still
        from scipy.optimize import nnls
        for i in np.flatnonzero(free):
            c = np.argsort(near[i])[:9]; c = np.unique(np.r_[c, 0, len(use)]); K = D[:, i][:, c].transpose(0, 2, 1).reshape(-1, len(c)); w0 = np.r_[W[i, use], W[i, 5]][c]; K2 = np.vstack([K, np.eye(len(c)) * 1.2e-3, np.full((1, len(c)), 5.)]); y = np.r_[T[:, i].reshape(-1), w0 * 1.2e-3, 5.]; w, _ = nnls(K2, y); q = np.argsort(-w)[4:]; w[q] = 0; w /= max(w.sum(), 1e-9); W[i] = 0; W[i, [(use + [5])[x] for x in c]] = w
    return W, P, best
def one(n):
    g = read(glob.glob(f'{sys.argv[1]}/*/{n}/Export/{n}_facial.fbx')[0]); kinds = [m.split('_', 1)[-1].lower() for m in g['mats']]; hm = [i for i, k in enumerate(kinds) if 'head' in k]; v = np.unique(g['I'][g['tri'][np.isin(g['mat'], hm)]]); W = g['W'].copy(); W[v], P, e = face(g, v)
    key = np.round(np.c_[g['V'][g['I']] * 1e5, g['U'] * 65536, g['mat'].repeat(1)[np.zeros(len(g['I']), int)] * 0]).astype(np.int64); cm = np.zeros(len(g['I']), int); cm[g['tri'].ravel()] = g['mat'].repeat(3); key[:, -1] = cm; _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); vi = g['I'][first]; w = W[vi]; q = np.argsort(-w, 1)[:, :4]; w = np.take_along_axis(w, q, 1); w /= np.maximum(w.sum(1, keepdims=True), 1e-9); T = inv[g['tri']]
    n_ = np.zeros((len(first), 3)); np.add.at(n_, inv, g['N']); n_ /= np.maximum(np.linalg.norm(n_, axis=1, keepdims=True), 1e-9)
    r = dict(kinds=kinds, bone=[round(float(x), 5) for x in g['bone'].ravel()], pos=(np.round(g['V'][vi].T * 16000).astype('<i2')), nor=(np.round(n_.T * 127).astype('i1')), uv=(np.c_[g['U'][first][:, 0], 1 - g['U'][first][:, 1]].T.astype('<f2')), si=(q.T.astype('u1')), sw=(np.round(w.T * 255).astype('u1')), tri=(np.diff(T.ravel(), prepend=0).astype('<i2')), mat=(g['mat'].astype('u1')), pose=(P.astype('<f4')))
    hv = g['V'][v]; print(f'{n:22s} {kinds} points {len(first)} tris {len(T)} head y {hv[:,1].min():.3f}..{hv[:,1].max():.3f} face error mean {e[0]:.2f} mm, worst hundredth {e[1]:.2f} mm', flush=True); return n, r
if __name__ == '__main__':
    R, O = sys.argv[1], Path(sys.argv[2]); O.mkdir(parents=True, exist_ok=True); H = {'face': FACE, 'shapes': list(SHAPES), 'jawed': sorted(JAWED), 'avatars': {}}; blob = []; end = 0
    def put(a):
        global end; a = np.ascontiguousarray(a); r = [end, a.dtype.str, list(a.shape)]; blob.append(a.tobytes()); end += len(blob[-1]); return r
    import multiprocessing as mp
    with mp.Pool(2) as pool:
        for n, r in pool.imap(one, sys.argv[3:]): H['avatars'][n] = {k: put(v) if isinstance(v, np.ndarray) else v for k, v in r.items()}
    head = json.dumps(H, separators=(',', ':')).encode(); x = lzma.compress(len(head).to_bytes(4, 'little') + head + b''.join(blob), preset=6); (O / 'folk.xz').write_bytes(x); print(len(x) / 1e6, 'MB')
