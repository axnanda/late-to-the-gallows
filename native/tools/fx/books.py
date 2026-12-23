"""Raw picture books of fluid.cpp -> data/fx/NAME_a.webp, NAME_b.webp (8 x 8 pictures):  python3 books.py puff in.raw 256 OUTFOLDER"""
import sys, numpy as np; from PIL import Image
n, f, S, o = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4]; a = np.fromfile(f, 'u1').reshape(8, 8, S, S, 8).transpose(0, 2, 1, 3, 4).reshape(8 * S, 8 * S, 8)
for k, s in enumerate('ab'): Image.fromarray(a[..., k * 4:k * 4 + 4], 'RGBA').save(f'{o}/{n}_{s}.webp', quality=88, alpha_quality=95, method=4, exact=True)
