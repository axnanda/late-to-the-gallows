"""The wood: sheets of leaves, bark, ground things and far pictures; meshes and places come from data/forest/*.xz (made once by tools/export/forest.mjs from the first version of the game)."""
import json, lzma, sys
from pathlib import Path
import numpy as np
HERE = Path(__file__).resolve().parent
def rgba(p): from PIL import Image; return np.asarray(Image.open(p).convert('RGBA')).copy()
def bleed(a): # colour of the leaves carried out into the holes, so that no pale rim shows in the smaller mips
    a = a.astype(np.float32); c, w = a[..., :3] * (a[..., 3:] > 100), (a[..., 3:] > 100).astype(np.float32); L = [(c, w)]
    while min(L[-1][0].shape[:2]) > 4: c, w = (x[:x.shape[0] // 2 * 2, :x.shape[1] // 2 * 2].reshape(x.shape[0] // 2, 2, x.shape[1] // 2, 2, -1).sum((1, 3)) for x in L[-1]); L.append((c, w))
    f = L[-1][0] / np.maximum(L[-1][1], 1e-3)
    for c, w in L[-2::-1]: u = np.repeat(np.repeat(f, 2, 0), 2, 1)[:c.shape[0], :c.shape[1]]; f = np.where(w > 0, c / np.maximum(w, 1e-3), u)
    a[..., :3] = np.where(a[..., 3:] > 100, a[..., :3], f); return np.clip(a, 0, 255).astype(np.uint8)
def sheets(tex, src):                                                       # the sheet of leaves and its normals as the game has them, colour carried out into the holes (also for tools/export/far_bake.py)
    leaf = bleed(rgba(tex / 'forest-leaves3.webp'))
    from PIL import Image
    pine = lambda n: np.asarray(Image.open(src / n)).copy()                                                # boughs of white pine, needle by needle (tools/export/pine_spray.py), over the two that were cut out of a scan
    leafn = rgba(tex / 'forest-leaves3-n.webp'); leaf[1024:2048, 512:1536] = bleed(pine('pine.webp')); leafn[512:1024, 256:768, :3] = pine('pine-n.webp')[..., :3]
    hem, hemn = bleed(pine('hemlock.webp')), pine('hemlock-n.webp')[..., :3]; leaf[0:1024, 1536:2048], leaf[1024:2048, 0:512] = hem[:, :512], hem[:, 512:]; leafn[0:512, 768:1024, :3], leafn[512:1024, 0:256, :3] = hemn[:, :256], hemn[:, 256:]      # hemlock: tools/export/hemlock_spray.py
    lv, lvn = pine('leaves.webp'), pine('leaves-n.webp')[..., :3]                                               # maple, birch, oak, beech with leaves of their true size: tools/export/leaf_sprays.py
    for i in range(7): y, x = 4 + i // 4, i % 4; leaf[y * 512:y * 512 + 512, x * 512:x * 512 + 512] = bleed(lv[:, i * 512:i * 512 + 512]); leafn[y * 256:y * 256 + 256, x * 256:x * 256 + 256, :3] = lvn[:, i * 256:i * 256 + 256]
    return leaf, leafn
def cook(out, assets, data=None):
    sys.path.insert(0, str(HERE)); import cooklib as K; from PIL import Image
    out, tex = Path(out), Path(assets) / 'tex'; src = Path(data or HERE.parent / 'data') / 'forest'; (out / 'data').mkdir(parents=True, exist_ok=True)
    for n in ('place', 'floor', 'mesh'): (out / 'data' / f'forest-{n}.bin').write_bytes(lzma.decompress((src / f'{n}.bin.xz').read_bytes()))
    far_ = json.loads((Path(assets) / 'models/forest-far3.json').read_text()); (out / 'data' / 'forest-far.bin').write_bytes(b''.join(np.asarray(far_[k], '<f4').tobytes() for k in ('var', 'tile', 'shape')))
    leaf, leafn = sheets(tex, src); ground = bleed(rgba(tex / 'forest-ground3.webp'))
    far, farn = rgba(src / 'far.webp'), rgba(src / 'far-n.webp')                                             # trees far away, drawn from the same meshes and leaves: tools/export/far_bake.py
    K.texture(out, 'forest-leaf', leaf, 'color', cut=.45); K.texture(out, 'forest-leaf-n', leafn, 'normal'); K.texture(out, 'forest-ground', ground, 'color', cut=.45)
    K.texture(out, 'forest-far', bleed(far), 'color', cut=.45); K.texture(out, 'forest-far-n', farn, 'plain')     # r g normal in the view it was drawn from, b light goes through
    strip = lambda n, k: [n[i * n.shape[1]:(i + 1) * n.shape[1]] for i in range(k)]
    K.texture(out, 'forest-bark', strip(rgba(tex / 'forest-bark2.webp'), 8), 'color'); K.texture(out, 'forest-bark-n', strip(rgba(tex / 'forest-bark2-n.webp'), 8), 'normal')
def cook_forest(out, assets, data=None): cook(out, assets, data)
if __name__ == '__main__': cook(*sys.argv[1:4])
