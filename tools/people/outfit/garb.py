"""Garment blanks: structured quad grids laid on the body, with the seams where a tailor puts them."""
from lib import *
from mathutils.bvhtree import BVHTree
def shell(off, voxel=.008, sm=20, name=None):
    f = f'{W}/shell_{int(off*1e4)}.npz'
    if os.path.exists(f): d = np.load(f); return d['v'], d['f']
    px = load('proxy'); P, T = px['v'], px['f']; q = mesh('sh', P, T); n = lap(vnormals(P, T), T, 10); n /= np.linalg.norm(n, axis=1, keepdims=True); put(q, P + n * off); remesh(q, voxel, sm); V, F = verts(q), tris(q); bpy.data.objects.remove(q); np.savez(f, v=V, f=F); return V, F
class Grid:
    def __init__(s): s.V = []; s.F = []; s.tag = {}
    def add(s, p): s.V.append(np.array(p, float)); return len(s.V) - 1
def project(V, tree, idx, amt=1.):
    for i in idx: c, n, j, d = tree.find_nearest(V[i]); V[i] = V[i] * (1 - amt) + np.array(c) * amt
def relax(V, F, tree, cons, it, free=None, lam=.6):
    n = len(V); A = adj(F, n); D = sp.diags(1 / np.asarray(A.sum(1)).ravel()) @ A; bd = {}
    for idx, co, no in cons:
        for i, a in enumerate(idx): bd[a] = (idx[i - 1], idx[(i + 1) % len(idx)], np.array(co, float), np.array(no, float) / np.linalg.norm(no))
    allv = np.array([i for i in range(n) if free is None or not free[i]])
    for k in range(it):
        Y = V + lam * (D @ V - V)
        for a, (p, q, co, no) in bd.items(): Y[a] = V[a] * .5 + (V[p] + V[q]) * .25
        project(Y, tree, allv)
        for a, (p, q, co, no) in bd.items(): Y[a] -= no * ((Y[a] - co) @ no)
        V = Y
    return V
NT, NA, RB_ = 44, 3, 7
def top(B, off=.014, hem=.845, cuff=.012, rows=19, srows=22, it=160, neck=((0, -.078, 1.520), (0, .072, 1.468)), flare=0.):
    b = B['bones']; G = Grid(); sv, sf = shell(off); tree = BVHTree.FromPolygons([tuple(x) for x in sv], [tuple(int(i) for i in f) for f in sf]); Rt = rows + RB_; zp = 1.315; T = {}
    front = range(NA, NT // 2 - NA + 1); back = range(NT // 2 + NA, NT - NA + 1); LA = [NT // 2 - NA + i for i in range(2 * NA + 1)]
    for r in range(Rt + 1):
        for c in range(NT):
            cc = (c + NT // 4) % (NT // 2) - NT // 4   # columns from the nearest side seam
            if r > rows and abs(cc) < NA: continue
            th = 2 * np.pi * c / NT; X, Y = np.cos(th), np.sin(th)
            if r <= rows: z = hem + (zp - hem) * r / rows; p = (X * .185, Y * .135 + .0, z)
            else:
                u = (r - rows) / RB_; k = min(c - NA if c < NT // 2 else (NT - NA) - c, (NT // 2 - NA) - c if c < NT // 2 else c - (NT // 2 + NA)); side = 1 if (c < NT // 4 or c > 3 * NT // 4) else -1; fr = 1 if c < NT // 2 else -1; x = side * (.165 - .0145 * k); zt = 1.50 - .0 * k if k > 0 else 1.46; p = (x, fr * .12 * np.sqrt(max(0, 1 - u ** 3 * .98)), zp + (zt - zp) * u)
                if r == Rt and k <= 4 and c > NT // 2: T[r, c] = T[r, (NT - c)]; continue      # shoulder seam: back joins front
            T[r, c] = G.add(p)
    for r in range(Rt):
        for c in range(NT):
            d = (c + 1) % NT; q = [(r, c), (r, d), (r + 1, d), (r + 1, c)]
            if all(x in T for x in q): 
                f = [T[x] for x in q]; 
                if len(set(f)) == 4: G.F.append(f)
                elif len(set(f)) == 3: G.F.append(list(dict.fromkeys(f)))
    sl = {}
    for s in 'RL':
        m = 1 if s == 'R' else -1; base_c = 0 if s == 'R' else NT // 2; at = lambda i: (base_c + i) % NT
        lp = [T[rows, at(i)] for i in range(0, NA + 1)] + [T[r, at(NA)] for r in range(rows + 1, Rt + 1)] + [T[r, at(-NA)] for r in range(Rt - 1, rows, -1)] + [T[rows, at(-i)] for i in range(NA, 0, -1)]
        S, E, H = b[s + '_UpperArm'], b[s + '_Forearm'], b[s + '_Hand']; d = (H - E) / np.linalg.norm(H - E); end = H - d * cuff; L1 = np.linalg.norm(E - S); L2 = np.linalg.norm(end - E); n = len(lp); rings = [lp]; ax0 = (E - S) / L1
        for j in range(1, srows + 1):
            t = j / srows * (L1 + L2 - .02) + .02; p = S + ax0 * t if t < L1 else E + d * (t - L1); a = ax0 if t < L1 else d; e1 = np.array([0, 1., 0]); e1 -= a * (e1 @ a); e1 /= np.linalg.norm(e1); e2 = np.cross(a, e1); e2 *= np.sign(e2[2]); rad = .075 - .035 * j / srows; ring = []
            for i in range(n):
                # i = 0 is under the arm; going to the front (right arm: c rises toward +Y)
                an = 2 * np.pi * i / n; fy = np.sin(an) * m * (1 if s == 'R' else 1); ring.append(G.add(p - e2 * np.cos(an) * rad + e1 * fy * rad))
            rings.append(ring)
        for j in range(srows):
            for i in range(n): k = (i + 1) % n; G.F.append([rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]] if True else 0)
        sl[s] = rings; G.tag['cuff' + s] = (end, d)
    V = np.array(G.V); hemL = [T[0, c] for c in range(NT)]; nf = [T[Rt, c] for c in range(NA + 4, NT // 2 - NA - 4 + 1)]; nk = nf + [T[Rt, c] for c in range(NT // 2 + NA + 5, NT - NA - 4)]
    nb, nfr = map(Vector, neck); up = (nfr - nb).normalized(); no = Vector((1, 0, 0)).cross(up); no = no if no.z > 0 else -no
    cons = [(hemL, (0, 0, hem), (0, 0, 1)), (nk, nb, no)] + [(sl[s][-1], *G.tag['cuff' + s]) for s in 'RL']
    # neckline starts on its ellipse
    for i, a in enumerate(nk): 
        c = [k for k, v in T.items() if v == a][0][1]; th = 2 * np.pi * c / NT; V[a] = (np.cos(th) * .1, np.sin(th) * .1, 1.5)
    V = relax(V, G.F, tree, cons, it); w = V
    # orientation
    F = [f if len(f) == 3 else f for f in G.F]; Q = np.array([f if len(f) == 4 else f + [f[2]] for f in F]); n = np.cross(V[Q[:, 1]] - V[Q[:, 0]], V[Q[:, 2]] - V[Q[:, 0]]); c = V[Q].mean(1); 
    out = np.array([np.dot(n[i], np.array(tree.find_nearest(c[i])[1])) for i in range(len(F))]); F = [f if o > 0 else f[::-1] for f, o in zip(F, out)]
    return V, F, dict(T=T, sleeves=sl, neck=nk, hem=hemL, rows=rows, Rt=Rt)
def skirt(V, F, I, K=6, step=.027, flare=.012):
    """rows below the hem that hang free instead of lying on the body"""
    T, hem = I['T'], I['hem']; n = len(V); H = V[np.array(hem)]; c = H.mean(0); out = [V]; ids = [hem]; F = [list(f) for f in F]
    for k in range(1, K + 1): d = H - c; r = np.linalg.norm(d[:, :2], axis=1, keepdims=True); q = H.copy(); q[:, :2] += d[:, :2] / r * flare * k; q[:, 2] -= step * k; out.append(q); ids.append([n + (k - 1) * len(hem) + i for i in range(len(hem))])
    V = np.concatenate(out); T2 = {(r + K, c_): v for (r, c_), v in T.items()}; m = len(hem)
    for k in range(1, K + 1):
        for i in range(m): T2[K - k, i] = ids[k][i]
        for i in range(m): j = (i + 1) % m; F.append([ids[k][i], ids[k][j], ids[k - 1][j], ids[k - 1][i]])
    f = np.array(F[-1]); 
    return V, F, dict(I, T=T2, hem=ids[-1], rows=I['rows'] + K, Rt=I['Rt'] + K)
def wire(o, col=(.02, .02, .02), t=.0011):
    m = o.modifiers.new('w', 'WIREFRAME'); m.thickness = t; m.use_replace = False; m.material_offset = 1; o.data.materials.append(mat('w', col))
NH, NC = 40, 4   # hip columns, crotch edges
def pants(B, off=.009, waist=1.0, ankle=.13, rows=9, lrows=28, it=160, crotch=.80):
    b = B['bones']; G = Grid(); sv, sf = shell(off, .006, 14); tree = BVHTree.FromPolygons([tuple(x) for x in sv], [tuple(int(i) for i in f) for f in sf]); T = {}
    for r in range(rows + 1):
        for c in range(NH): th = 2 * np.pi * c / NH; T[r, c] = G.add((np.cos(th) * .18, np.sin(th) * .13, waist + (crotch - waist) * r / rows))
    for r in range(rows):
        for c in range(NH): d = (c + 1) % NH; G.F.append([T[r, c], T[r + 1, c], T[r + 1, d], T[r, d]])
    q = NH // 4; f0, b0 = T[rows, q], T[rows, 3 * q]; cr = [f0] + [G.add((0, .12 - .24 * i / NC, crotch - .012)) for i in range(1, NC)] + [b0]; legs = {}
    for s in 'RL':
        m = 1 if s == 'R' else -1
        lp = [T[rows, c % NH] for c in range(-q, q + 1)] + cr[1:-1] if s == 'R' else [T[rows, c] for c in range(q, 3 * q + 1)] + cr[1:-1][::-1]
        S, E, H = b[s + '_Thigh'], b[s + '_Calf'], b[s + '_Foot']; n = len(lp); rings = [lp]; end = np.array([H[0], H[1], ankle])
        for j in range(1, lrows + 1):
            z = crotch + (ankle - crotch) * j / lrows; t = (S[2] - z) / (S[2] - E[2]); p = S + (E - S) * t if t < 1 else E + (H - E) * (E[2] - z) / (E[2] - H[2]); rad = .085 - .02 * j / lrows; ring = []
            for i in range(n): a0 = (-np.pi / 2 + np.pi * i / (2 * q)) if i <= 2 * q else (np.pi / 2 + np.pi * (i - 2 * q) / NC); a0 += 0 if s == 'R' else np.pi; ring.append(G.add((p[0] + np.cos(a0) * rad, p[1] + np.sin(a0) * rad, z)))
            rings.append(ring)
        for j in range(lrows):
            for i in range(n): k = (i + 1) % n; G.F.append([rings[j][i], rings[j + 1][i], rings[j + 1][k], rings[j][k]])
        legs[s] = rings
    V = np.array(G.V); cons = [([T[0, c] for c in range(NH)], (0, 0, waist), (0, 0, 1))] + [(legs[s][-1], (0, 0, ankle), (0, 0, 1)) for s in 'RL']; V = relax(V, G.F, tree, cons, it)
    return V, G.F, dict(T=T, legs=legs, crotch=cr)
