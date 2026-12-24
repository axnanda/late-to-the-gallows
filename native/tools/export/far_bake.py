"""Pictures of trees far away from the meshes and leaves of the game: python3 tools/export/far_bake.py ASSETS WORK   (own work; drawn by tools/export/far_bake.cpp)
-> data/forest/far.webp (4096 x 4096, colour + share covered), data/forest/far-n.webp (2048 x 2048: normal x y in the view, share of leaf). Places of the pictures and outlines stay those of forest-far3.json. Run it again when a sheet of leaves changes."""
import json, lzma, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent)); import cook_forest
A, W = Path(sys.argv[1]), Path(sys.argv[2]); SRC = HERE.parent.parent / 'data/forest'; W.mkdir(parents=True, exist_ok=True)
KEEP = dict(hemlock=1, spruce=1, pine=1, birch=.40, maple=.40, beech=.66, oak=.80, aspen=.62, ash=0, yellowbirch=.44, larch=.85, apple=.45, snag=1)   # share of leaves drawn; what a single tree has lost beyond that the shader takes out, so it stands beside the picture (farTile.w)
def fit(b):                                                             # half width, middle, half heights at two angles: as large as the crowns now are
    import crowns as C
    h = np.frombuffer(b, '<u4', 4); K = np.frombuffer(b, C.KIND, h[1], 16); V = np.frombuffer(b, C.CORNER, h[2], 16 + h[1] * 68); I = np.frombuffer(b, '<u4', h[3], 16 + h[1] * 68 + h[2] * 20); out = []
    for k in range(29):
        P = np.concatenate([V['p'][np.unique(I[a:a + n])] for a, n in K['lod'][k][0].reshape(2, 2)]).astype(np.float64) * C.SCALE; cy = K['H'][k] / 2; q = P - [0, cy, 0]; w, hh = 0, []
        for el in (.087, .66):
            top = 0
            for d in range(8): az = d / 8 * 2 * np.pi; R = np.array([np.cos(az), 0, -np.sin(az)]); F = np.array([np.sin(az) * np.cos(el), np.sin(el), np.cos(az) * np.cos(el)]); w = max(w, abs(q @ R).max()); top = max(top, abs(q @ np.cross(F, R)).max())
            hh.append(float(top * 1.015))
        out.append([float(w * 1.02), float(cy), *hh])
    return out
def outline(a):                                                         # an outline of eight corners round all pictures of a kind, in the order of EDGE in shaders/forest_far.hlsli
    y, x = np.nonzero(a); H, W = a.shape; X, Y = (x + .5) / W * 2 - 1, 1 - (y + .5) / H * 2; m = .02; e = [min(1, v + m) for v in (-Y.min(initial=0), X.max(initial=0), Y.max(initial=0), -X.min(initial=0))]; o = [0] * 8; o[1], o[3], o[5], o[7] = e
    for i, (sx, sy, mx, my) in {0: (-1, -1, e[3], e[0]), 2: (1, -1, e[1], e[0]), 4: (1, 1, e[1], e[2]), 6: (-1, 1, e[3], e[2])}.items():
        in_ = (X * sx >= 0) & (Y * sy >= 0); u, v = X[in_] * sx, Y[in_] * sy; s = .35
        while s < 1 and not (((v <= my + (s - my) * u / s + 1e-6) | (u > s)) & ((u <= mx + (s - mx) * v / s + 1e-6) | (v > s))).all(): s += .01
        o[i] = min(1, s + m)
    return o
if __name__ == '__main__':
    leaf, leafn = cook_forest.sheets(A / 'tex', SRC); MESH = lzma.decompress(Path(sys.argv[3] if len(sys.argv) > 3 else SRC / 'mesh.bin.xz').read_bytes()); (W / 'mesh.bin').write_bytes(MESH); bark = np.asarray(Image.open(A / 'tex/forest-bark2.webp').convert('RGBA')); bw = bark.shape[1]
    leaf.tofile(W / 'leaf.raw'); leafn[..., :3].tofile(W / 'leafn.raw'); bark[:bw * 8].tofile(W / 'bark.raw'); far = json.loads((A / 'models/forest-far3.json').read_text()); H = 4096; far['var'] = fit(MESH); LOD = sys.argv[4] if len(sys.argv) > 4 else '0'      # a level other than 0: only the sheet to compare, nothing is written to data/
    OF = dict(fir='spruce', ybirch='yellowbirch', poleA='maple', poleB='maple', poleC='beech', tamarack='larch', stub='snag'); kind = lambda n: OF.get(n) or OF.get(n.rstrip('ABC')) or (n if n in KEEP else n.rstrip('ABC'))
    (W / 'jobs.txt').write_text(f'{H} {bw} {bw} 6\n' + ''.join(f'{i} {t[0]} {t[1]} {t[2]} {v[0]} {v[1]} {v[2]} {v[3]} {KEEP[kind(n)]}\n' for i, (n, t, v) in enumerate(zip(far['names'], far['tile'], far['var']))))
    print([(n, kind(n)) for n in far['names']]); subprocess.run(['g++', '-O2', '-std=c++20', '-o', str(W / 'far_bake'), str(HERE / 'far_bake.cpp')], check=True); subprocess.run([str(W / 'far_bake'), str(W), LOD], check=True)
    c = np.fromfile(W / 'color.raw', np.uint8).reshape(H, 4096, 4).copy(); n = np.fromfile(W / 'normal.raw', np.uint8).reshape(H, 4096, 3).astype(np.float32); a = c[..., 3].astype(np.float32) / 255
    def spread(rgb):                                                    # carried out into the holes, so that no rim shows in the smaller steps
        o = rgb.astype(np.float32); done = a > .02
        for r in (1.5, 4, 12): g = gaussian_filter(a, r); f = np.dstack([gaussian_filter(o[..., i] * a, r) for i in range(3)]) / np.maximum(g, 1e-6)[..., None]; m = ~done & (g > 1e-4); o[m] = f[m]; done |= m
        return np.clip(o + .5, 0, 255).astype(np.uint8)
    col = np.dstack([spread(c[..., :3]), (255 * (1 - (1 - a) ** 1.4) + .5).astype(np.uint8)])   # the picture on the screen is cut at .45: a little more than what is covered, or thin crowns vanish
    if LOD == '0':
        Image.fromarray(col, 'RGBA').save(W / 'far.webp', quality=86, alpha_quality=88, method=4, exact=True)
        Image.fromarray(spread(n)).resize((2048, H // 2), Image.BOX).save(W / 'far-n.webp', quality=86, method=4)
        for i, (n_, t) in enumerate(zip(far['names'], far['tile'])):
            cells = []; tx, tw, ty = int(t[0]), int(t[1]), int(t[2])
            for q in range(16): X = tx + q * tw; cells.append(col[(ty + X // 32) * 256:(ty + X // 32 + 1) * 256, X % 32 * 128:X % 32 * 128 + tw * 128, 3] > 30)
            far['shape'][i] = outline(np.logical_or.reduce(cells)); t[3] = KEEP[kind(n_)]
        (W / 'far.json').write_text(json.dumps({k_: [[round(float(x), 4) for x in r] for r in far[k_]] for k_ in ('var', 'tile', 'shape')} | {'names': far['names']}))
    g = Image.new('RGBA', (4096, H), (150, 160, 170, 255)); g.alpha_composite(Image.fromarray(col, 'RGBA')); g.convert('RGB').resize((2048, H // 2), Image.LANCZOS).save(W / 'sheet.jpg', quality=88)
