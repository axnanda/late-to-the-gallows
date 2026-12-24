#!/usr/bin/env python3
"""How much a picture shimmers while the camera turns:  tools/shimmer.py A.png B.png [A B ...]      A and B: two pictures in a row, turned by a whole number of pixels
   B is laid over A (the shift is looked for, up to 12 pixels), the middle half is compared, the brightness as the eye sees it (0..255). Prints: the shift, what differs on average, the share of pixels that differ by more than 12."""
import sys
import numpy as np
from PIL import Image
def grey(p): a = np.asarray(Image.open(p).convert('RGB'), np.float32); return a @ np.array([.2126, .7152, .0722], np.float32)
names = sys.argv[1:]
for p, q in zip(names[::2], names[1::2]):
    a, b = grey(p), grey(q); h, w = a.shape; y0, y1, x0, x1 = h // 5, h * 7 // 10, w // 4, w * 3 // 4; m = a[y0:y1, x0:x1]
    best = min((float(np.abs(m - b[y0 + j:y1 + j, x0 + i:x1 + i]).mean()), i, j) for i in range(-12, 13) for j in range(-1, 2)); d = np.abs(m - b[y0 + best[2]:y1 + best[2], x0 + best[1]:x1 + best[1]])
    fine = np.abs(m[:, 1:] - m[:, :-1]).mean()                              # how much detail there is: a blurred picture never shimmers
    print(f'{q}: shift {best[1]},{best[2]}  differs {best[0]:.2f}  over 12: {100 * (d > 12).mean():.2f} %  detail {fine:.2f}  differs/detail {best[0] / max(fine, 1e-3):.3f}')
