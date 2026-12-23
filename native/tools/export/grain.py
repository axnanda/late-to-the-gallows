#!/usr/bin/env python3
"""Fine grain for close up, from scans of 4096 dots (Poly Haven, CC0):  python3 -I tools/export/grain.py FOLDER_OF_SCANS data/grain
Each picture: normal in red and green (y up), roughness in blue, lightness in alpha, all round a half, so it can be laid over any other picture of the same matter; only what is finer than a quarter of its side; repeats without a seam. grain.json: metres per side."""
import json, os, sys
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None; S = 512
# name: scan, metres of the scan, metres of the window, strength of the bends
PLAN = {'oldwood': ('rough_wood', .5, .16, 1.), 'tin': ('rusty_metal_sheet', 2., .30, .8), 'rock': ('rock_face_03', 2.7, .40, .9), 'concrete': ('concrete_floor_02', 2., .30, 1.), 'bark': ('bark_brown_02', 1., .20, .9), 'oldpaint': ('wood_peeling_paint_weathered', .762, .16, 1.), 'rust': ('rusty_metal_05', 1.25, .20, .9), 'asphalt': ('asphalt_02', 3., .45, 1.), 'mud': ('brown_mud_03', 1.3, .25, .9), 'gravel': ('rocky_trail', 2., .40, .9)}
def field(a):
    """one channel, larger than wanted: takes the slow part away, makes it repeat, S x S round 0"""
    n = a.shape[0]; m = n // 5; f = np.fft.fft2(a - a.mean()); k = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]) * n; a = np.fft.ifft2(f * (1 - np.exp(-(k / 5.) ** 2))).real; N = n - m; w = np.linspace(0, 1, m)[:, None]; w = w * w * (3 - 2 * w); q = np.sqrt(w * w + (1 - w) ** 2)
    a = np.concatenate([(a[:m] * w + a[N:] * (1 - w)) / q, a[m:N]], 0); a = np.concatenate([(a[:, :m] * w.T + a[:, N:] * (1 - w.T)) / q.T, a[:, m:N]], 1); return a
def make(src, dst, name, i, size, win, strong):
    side = int(4096 * win / size * 1.25); im = Image.open(f'{src}/{i}_n.jpg').convert('RGB'); W = im.width; side = min(int(side * W / 4096), W); best = None; lum = np.asarray(Image.open(f'{src}/{i}_d.jpg').convert('L').resize((W, W)), np.float32)
    for y in range(0, W - side + 1, max(1, (W - side) // 5)):                                       # the calmest window: no single knot, bolt or hole that one would see again and again
        for x in range(0, W - side + 1, max(1, (W - side) // 5)):
            q = lum[y:y + side, x:x + side][::8, ::8]; b = np.abs(np.array([t.mean() for h in np.array_split(q, 4) for t in np.array_split(h, 4, 1)]) - q.mean()).max() + abs(q.std() - 18) * .3
            if best is None or b < best[0]: best = (b, x, y)
    _, x, y = best; box = (x, y, x + side, y + side); out = []; n = np.asarray(im.crop(box), np.float32) / 127.5 - 1; r = np.asarray(Image.open(f'{src}/{i}_r.jpg').convert('L').resize((W, W)).crop(box), np.float32); c = lum[y:y + side, x:x + side]
    for a, amp in ((n[..., 0], strong * 100), (n[..., 1], strong * 100), (r / max(r.mean(), 1), 110), (c / max(c.mean(), 1), 110)): a = field(a); a = np.asarray(Image.fromarray(a.astype(np.float32)).resize((S, S), Image.LANCZOS)); a = a - a.mean(); a = a * min(1., .34 / max(a.std(), 1e-6)); out.append(np.clip(a * amp + 127.5, 0, 255))
    if name == 'oldpaint': q = [np.rot90(x) for x in out]; out = [255 - q[1], q[0], q[2], q[3]]        # its boards lie across: turned, so all wood runs along v
    Image.fromarray(np.dstack(out).astype('u1'), 'RGBA').save(f'{dst}/{name}.webp', quality=88, method=5, exact=True); print(name, i, 'dots per metre', round(S / win), 'std', [round(float(q.std())) for q in out], os.path.getsize(f'{dst}/{name}.webp') >> 10, 'KB')
if __name__ == '__main__':
    src, dst = sys.argv[1:3]; os.makedirs(dst, exist_ok=True); done = {}
    for k, v in PLAN.items():
        if os.path.exists(f'{src}/{v[0]}_n.jpg'): make(src, dst, k, *v); done[k] = v[2]
    json.dump(done, open(f'{dst}/grain.json', 'w'))
