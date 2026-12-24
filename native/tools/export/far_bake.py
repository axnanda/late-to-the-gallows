"""Pictures of trees far away from the meshes and leaves of the game: python3 tools/export/far_bake.py ASSETS WORK   (own work; drawn by tools/export/far_bake.cpp)
-> data/forest/far.webp (4096 x 4096, colour + share covered), data/forest/far-n.webp (2048 x 2048: normal x y in the view, share of leaf). Places of the pictures and outlines stay those of forest-far3.json. Run it again when a sheet of leaves changes."""
import json, lzma, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
HERE = Path(__file__).resolve().parent; sys.path.insert(0, str(HERE.parent)); import cook_forest
A, W = Path(sys.argv[1]), Path(sys.argv[2]); SRC = HERE.parent.parent / 'data/forest'; W.mkdir(parents=True, exist_ok=True)
KEEP = dict(hemlock=1, spruce=1, pine=1, birch=.34, maple=.30, beech=.58, oak=.74, aspen=.5, ash=0, yellowbirch=.36, larch=.8, apple=.3, snag=1)
if __name__ == '__main__':
    leaf, leafn = cook_forest.sheets(A / 'tex', SRC); (W / 'mesh.bin').write_bytes(lzma.decompress((SRC / 'mesh.bin.xz').read_bytes())); bark = np.asarray(Image.open(A / 'tex/forest-bark2.webp').convert('RGBA')); bw = bark.shape[1]
    leaf.tofile(W / 'leaf.raw'); leafn[..., :3].tofile(W / 'leafn.raw'); bark[:bw * 8].tofile(W / 'bark.raw'); far = json.loads((A / 'models/forest-far3.json').read_text()); H = far['tile'][0][3]
    OF = dict(fir='spruce', ybirch='yellowbirch', poleA='maple', poleB='maple', poleC='beech', tamarack='larch', stub='snag'); kind = lambda n: OF.get(n) or OF.get(n.rstrip('ABC')) or (n if n in KEEP else n.rstrip('ABC'))
    (W / 'jobs.txt').write_text(f'{H} {bw} {bw} 6\n' + ''.join(f'{i} {t[0]} {t[1]} {t[2]} {v[0]} {v[1]} {v[2]} {v[3]} {KEEP[kind(n)]}\n' for i, (n, t, v) in enumerate(zip(far['names'], far['tile'], far['var']))))
    print([(n, kind(n)) for n in far['names']]); subprocess.run(['g++', '-O2', '-std=c++20', '-o', str(W / 'far_bake'), str(HERE / 'far_bake.cpp')], check=True); subprocess.run([str(W / 'far_bake'), str(W)], check=True)
    c = np.fromfile(W / 'color.raw', np.uint8).reshape(H, 4096, 4).copy(); n = np.fromfile(W / 'normal.raw', np.uint8).reshape(H, 4096, 3).astype(np.float32); a = c[..., 3].astype(np.float32) / 255
    def spread(rgb):                                                    # carried out into the holes, so that no rim shows in the smaller steps
        o = rgb.astype(np.float32); done = a > .02
        for r in (1.5, 4, 12): g = gaussian_filter(a, r); f = np.dstack([gaussian_filter(o[..., i] * a, r) for i in range(3)]) / np.maximum(g, 1e-6)[..., None]; m = ~done & (g > 1e-4); o[m] = f[m]; done |= m
        return np.clip(o + .5, 0, 255).astype(np.uint8)
    col = np.dstack([spread(c[..., :3]), (255 * (1 - (1 - a) ** 1.4) + .5).astype(np.uint8)])   # the picture on the screen is cut at .45: a little more than what is covered, or thin crowns vanish; Image.fromarray(col, 'RGBA').save(SRC / 'far.webp', quality=86, alpha_quality=88, method=4, exact=True)
    Image.fromarray(spread(n)).resize((2048, H // 2), Image.BOX).save(SRC / 'far-n.webp', quality=86, method=4)
    g = Image.new('RGBA', (4096, H), (150, 160, 170, 255)); g.alpha_composite(Image.fromarray(col, 'RGBA')); g.convert('RGB').resize((2048, H // 2), Image.LANCZOS).save(W / 'sheet.jpg', quality=88)
