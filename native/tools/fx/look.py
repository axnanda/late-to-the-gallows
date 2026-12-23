"""Shows a picture book of fluid.cpp: python3 look.py in.raw S out.png [flame]"""
import sys, numpy as np; from PIL import Image
S = int(sys.argv[2]); a = np.fromfile(sys.argv[1], 'u1').reshape(64, S, S, 8).astype(float) / 255; pick = [0, 3, 7, 12, 18, 26, 36, 50]; rows = []
sun = (a[..., 0:1] * .5 + a[..., 1:2] * .5); amb = a[..., [0, 1, 2, 4, 5, 6]].mean(-1, keepdims=True); al = a[..., 3:4]; hot = a[..., 7:8] ** 2 * 2
bg = np.array([.18, .19, .17]); c = (sun * np.array([1.6, 1.45, 1.2]) + amb * np.array([.3, .36, .45])) * (float(sys.argv[4]) if len(sys.argv) > 4 else .5) * al + bg * (1 - al) + hot * np.array([4.5, 1.5, .35]) * 2; c = (c * (1 + c / 9)) / (1 + c); c = np.clip(c, 0, 1) ** (1 / 2.2)
g = np.concatenate([np.concatenate([c[i] for i in pick[:4]], 1), np.concatenate([c[i] for i in pick[4:]], 1)], 0); Image.fromarray((g * 255).astype('u1')).save(sys.argv[3])
