# Unpacks sheets to plain RGBA bytes for bake.mjs: python raw.py <tex folder> <out folder> name...    e.g. forest-leaves3 forest-leaves3-n forest-bark2
import sys, numpy as np
from PIL import Image
A, O = sys.argv[1:3]
for n in sys.argv[3:]:
    im = Image.open(f'{A}/{n}.webp').convert('RGBA'); a = np.asarray(im.resize((512, 4096), Image.BOX) if 'bark' in n else im); a.tofile(f'{O}/{n}.raw'); print(n, a.shape)
    if n.endswith('-n'): open(f'{O}/{n}.txt', 'w').write(str(a.shape[1]))
