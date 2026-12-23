"""Heads: shared things. WORK = folder with hero/heads (raw meshes from extract.mjs) and AV = the Rocketbox folder Assets/Avatars."""
import os, sys, glob, json, struct, numpy as np, cv2; cv2.setNumThreads(1)
from PIL import Image
ROOT = os.environ['WORK']; H = ROOT + '/hero/heads'; AV = os.environ.get('AV', ROOT + '/dl2/people/rocketbox/repo/Assets/Avatars'); S = 1024
# id: (avatar, age, woman, what grows in his face) ; ids are first names we gave them
WHO = dict(wes=('Delivery_Male_01', 40, 0, 'full'), dale=('Male_Adult_05', 61, 0, 'grey'), orrin=('Male_Adult_03', 65, 0, ''), gil=('Male_Adult_13', 50, 0, ''), thib=('Medical_Male_03', 47, 0, 'moustache'), harlan=('Business_Male_07', 66, 0, ''), cole=('Business_Male_04', 45, 0, ''), marcus=('Male_Adult_12', 35, 0, ''), micah=('Male_Adult_11', 19, 0, ''),
    erik=('Male_Adult_16', 25, 0, ''), jun=('Business_Male_02', 30, 0, ''), nick=('Police_Male_07', 35, 0, 'stubble'), luis=('Wood_Male_01', 35, 0, 'goatee'), ruth=('Female_Adult_02', 52, 1, ''), reese=('Female_Adult_09', 34, 1, ''), joy=('Female_Adult_11', 29, 1, ''), dana=('Business_Female_01', 35, 1, ''), kay=('Female_Adult_13', 24, 1, ''))
DONORS = dict(swept='Male_Adult_01', wavy='Male_Adult_02', curly='Male_Adult_06', spiky='Male_Adult_08', tail='Male_Adult_09', locs='Sports_Male_03', long='Female_Adult_01')
RB = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'L_Clavicle', 'L_UpperArm', 'L_Forearm', 'L_Hand', 'R_Clavicle', 'R_UpperArm', 'R_Forearm', 'R_Hand', 'L_Thigh', 'L_Calf', 'L_Foot', 'L_Toe0', 'R_Thigh', 'R_Calf', 'R_Foot', 'R_Toe0', 'MJaw', 'LEye', 'REye', 'LEyeBlinkTop', 'REyeBlinkTop']
JAW = ['MBottomLip', 'MTongue', 'LMouthBottom', 'RMouthBottom']; BI = {n: i for i, n in enumerate(RB)}
def load(name):
    """mesh in Blender axes (x his right, y ahead, z up, metres): welded points v, triangles f, picture places uv (t,3,2; y down), material index m (names mats), weights w"""
    b = open(f'{H}/raw/{name}.raw', 'rb').read(); n = struct.unpack('<I', b[:4])[0]; h = json.loads(b[4:4 + n]); o = 4 + n; T = dict(Float32Array=np.float32, Uint16Array=np.uint16, Uint8Array=np.uint8)
    a = {k: np.frombuffer(b, T[t], c, o + s).copy() for k, (t, s, c) in h['arrays'].items()}; P = a['pos'].reshape(-1, 3) / 100; P = np.stack([-P[:, 0], P[:, 2], P[:, 1]], 1).astype(np.float64)
    _, idx, inv = np.unique(np.round(P * 2e4).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); V = P[idx]; F = inv.reshape(-1, 3)
    mp = np.array([BI.get(q['name'].replace('Bip01_', ''), 22 if q['name'].replace('Bip01_', '') in JAW else 5) for q in h['bones']]); Wt = np.zeros((len(V), 57)); si = a['si'].reshape(-1, 4); sw = a['sw'].reshape(-1, 4)
    for k in range(4): np.add.at(Wt, (inv, mp[si[:, k]]), sw[:, k])
    Wt /= np.maximum(Wt.sum(1, keepdims=True), 1e-9); uv = a['uv'].reshape(-1, 3, 2).astype(np.float64).copy(); uv[..., 1] = 1 - uv[..., 1]
    return dict(v=V, f=F, uv=uv, m=a['mat'].reshape(-1, 3)[:, 0], mats=[x if isinstance(x, str) else x['name'] for x in h['materials']], w=Wt)
def tex(name, kind, alpha=False):
    f = glob.glob(f'{AV}/*/{name}/Textures/*_{kind}.tga'); return np.asarray(Image.open(f[0]).convert('RGBA' if alpha else 'RGB')).astype(np.float32) / 255 if f else None
def comps(F, n):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    e = np.r_[F[:, [0, 1]], F[:, [1, 2]]]; return cc(coo_matrix((np.ones(len(e)), e.T), shape=(n, n)), directed=False)[1][F[:, 0]]
# ---- the picture of a head: x and y stretched so that the face gets most of the room (both ways about 70 % of the picture for eyes, nose and mouth)
def _ramp(edges, dens):
    x = np.linspace(0, 1, 4097); d = np.interp(x, edges, dens); c = np.r_[0, np.cumsum((d[1:] + d[:-1]) / 2)]; return x, c / c[-1]
BOT = .875                                                         # below this line: eye and mouth
_X = _ramp([0, .20, .30, .70, .80, 1], [1, 1, 2.6, 2.6, 1, 1]); _Y = _ramp([0, .13, .20, .46, .56, 1], [1, 1, 2.1, 2.1, 1.1, .9]); YMAX = .74
def warp(uv):  # source picture (2048, y down) -> cell 0..1
    return np.stack([np.interp(uv[..., 0], *_X), np.interp(uv[..., 1] / YMAX, *_Y) * BOT], -1)
def unwarp(q): return np.stack([np.interp(q[..., 0], _X[1], _X[0]), np.interp(q[..., 1] / BOT, _Y[1], _Y[0]) * YMAX], -1)
def cell(im, size=S, sup=2):
    """source head picture -> the main part of the cell (size x size, the strip below stays 0)"""
    n = size * sup; y, x = np.mgrid[0:n, 0:n]; q = np.stack([(x + .5) / n, (y + .5) / n], -1); s = unwarp(q) * im.shape[0] - .5; o = cv2.remap(im, s[..., 0].astype(np.float32), s[..., 1].astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    if o.ndim == 2: o = o[..., None]
    o[q[..., 1] > BOT] = 0; o = cv2.resize(o, (size, size), interpolation=cv2.INTER_AREA); return o if o.ndim == 3 else o[..., None]
save = lambda f, a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8).squeeze()).save(f)
