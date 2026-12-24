#!/usr/bin/env python3
"""Once, when a new scan comes in:  python3 tools/export/cloth.py RAW OUT      RAW: <name>_Diffuse_2k.jpg _nor_gl_2k.jpg _Rough_2k.jpg _Displacement_2k.jpg of Poly Haven (CC0)
Makes the two small pictures that tools/cook_people.py wants under assets/models/you: cloth-<kind>_n.jpg = normal (y up; blue: height), cloth-<kind>_c.jpg = red: how light each thread is against its surroundings, green: roughness, blue: height."""
import sys, numpy as np
from pathlib import Path
from PIL import Image, ImageFile
from scipy.ndimage import gaussian_filter
Image.MAX_IMAGE_PIXELS = None; ImageFile.MAXBLOCK = 1 << 25
KIND = dict(canvas='rough_linen', wool='poly_wool_herringbone', knit='knitted_fleece', nap='caban', cordura='hessian_380', leather='brown_leather', shell='stretch_poplin', fleece='polar_fleece', denim='denim_fabric_04')
SIZE = dict(canvas=2048, wool=2048, knit=2048, leather=2048, denim=2048)
def main(raw, out):
    out.mkdir(parents=True, exist_ok=True)
    for kind, n in KIND.items():
        if len(sys.argv) > 3 and kind not in sys.argv[3:]: continue
        s = SIZE.get(kind, 1024); get = lambda m, c: np.asarray(Image.open(raw / f'{n}_{m}_2k.jpg').convert(c).resize((s, s), Image.LANCZOS), np.float32) / 255
        d, N, r, h = get('Diffuse', 'RGB'), get('nor_gl', 'RGB'), get('Rough', 'L'), get('Displacement', 'L')
        l = (d ** 2.2 * [.25, .62, .13]).sum(-1); l = l / np.maximum(gaussian_filter(l, s / 12, mode='wrap'), 1e-4); h = h - gaussian_filter(h, s / 24, mode='wrap'); r = r - gaussian_filter(r, s / 8, mode='wrap')
        n3 = lambda a, k: np.clip(.5 + k * a / max(np.percentile(np.abs(a), 98), 1e-6), 0, 1)
        w = [Image.fromarray((np.dstack(x) * 255 + .5).astype(np.uint8)) for x in ((np.clip(l * .5, 0, 1), n3(r, .4), n3(h, .45)), (N[..., 0], N[..., 1], n3(h, .45)))]
        for im, t in zip(w, 'cn'): f = out / f'cloth-{kind}_{t}.jpg'; im.save(f, quality=88, subsampling=0); print(f.name, s, f.stat().st_size, 'light', l.std().round(3), 'bend', np.abs(N[..., :2] - .5).std().round(3))
main(Path(sys.argv[1]), Path(sys.argv[2]))
