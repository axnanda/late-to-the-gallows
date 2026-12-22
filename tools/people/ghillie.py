"""Draws the ghillie suit's sheet: four frayed jute strips (thread by thread) and four leaf sprays.
Usage: python -I ghillie.py <folder with rendered leaf cells *_col.npy (linear rgba)> <out.webp> cell cell cell cell"""
import sys, numpy as np, cv2
from PIL import Image
D, OUT, CELLS = sys.argv[1], sys.argv[2], sys.argv[3:7]; rng = np.random.default_rng(5); out = np.zeros((1024, 1024, 4), np.float32)
TONES = np.array([[.23, .17, .10], [.16, .13, .075], [.10, .10, .055], [.30, .24, .14], [.075, .07, .04], [.13, .14, .07]], np.float32)
def strip(k):
    S = 3; W, H = 256 * S, 512 * S; col = np.zeros((H, W, 3), np.float32); a = np.zeros((H, W), np.float32); base = TONES[[0, 2, 1, 5][k]]; n = 34
    for i in range(n * 2):
        layer = i < n; u = rng.uniform(.16, .84); y1 = H * rng.uniform(.55, 1.02) if rng.random() < .75 else H * rng.uniform(.3, .7); t = np.linspace(0, 1, 60); walk = np.cumsum(rng.normal(0, 1, 60)); walk -= walk[0]
        x = W * (.5 + (u - .5) * (1 + .5 * t ** 2 * rng.uniform(.2, 1.6))) + walk * S * 1.5 * t + np.sin(t * rng.uniform(4, 12) + rng.uniform(0, 6)) * S * 4 * t; y = t * y1; p = np.stack([x, y], 1); w = rng.uniform(2.4, 6.5) * S * (1 if layer else .7)
        c = base * rng.uniform(.55, 1.45) + (TONES[rng.integers(6)] - base) * rng.uniform(0, .5); c = c * (.5 if layer else 1)
        for off, sh, ww in ((0, .55, 1.), (-.22, 1.05, .55), (-.32, 1.5, .22)):
            q = np.round((p + [off * w, 0]) * 16).astype(np.int32); cv2.polylines(col, [q], False, (c * sh).tolist(), max(1, int(w * ww)), cv2.LINE_AA, 4)
        cv2.polylines(a, [np.round(p * 16).astype(np.int32)], False, 1., max(1, int(w)), cv2.LINE_AA, 4)
        for j in range(0, 59, 1):    # the twist of the yarn
            if j % 2: q = p[j]; cv2.line(col, (int(q[0] - w / 2), int(q[1])), (int(q[0] + w / 2), int(q[1] + w)), (c * .5).tolist(), S // 2 + 1, cv2.LINE_AA)
    r = np.dstack([col, a]); r[..., :3] *= (.8 + .4 * cv2.GaussianBlur(rng.random((H, W)).astype(np.float32), (0, 0), 3 * S)[..., None]); r[..., :3] *= r[..., 3:]; r = cv2.resize(r, (256, 512), interpolation=cv2.INTER_AREA); r[..., :3] /= np.maximum(r[..., 3:], .02); return r
for k in range(4): out[:512, k * 256:k * 256 + 256] = strip(k)
for k, c in enumerate(CELLS):
    m = np.load(f'{D}/{c}_col.npy').astype(np.float32); al = m[..., 3]; ys, xs = np.where(al > .3); m = m[ys.min():ys.max() + 1, xs.min():xs.max() + 1].copy(); m[..., :3] *= m[..., 3:]; m = cv2.resize(m, (252, 508), interpolation=cv2.INTER_AREA); m[..., :3] /= np.maximum(m[..., 3:], .02); L = m[..., :3].mean(-1, keepdims=True); m[..., :3] = (L + (m[..., :3] - L) * .6) * .62 * np.array([1.05, 1, .85]); out[514:1022, k * 256 + 2:k * 256 + 254] = m
a = out[..., 3]; miss = (a < .35).astype(np.uint8); idx = cv2.distanceTransformWithLabels(miss, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)[1]; yy, xx = np.where(miss == 0); lut = np.zeros((idx.max() + 1, 2), int); lut[idx[yy, xx]] = np.c_[yy, xx]; s = lut[idx]; rgb = out[s[..., 0], s[..., 1], :3]
srgb = np.where(rgb <= .0031308, rgb * 12.92, 1.055 * np.clip(rgb, 1e-8, None) ** (1 / 2.4) - .055); im = np.dstack([np.clip(srgb, 0, 1), np.clip(a, 0, 1)]); im = Image.fromarray((im * 255 + .5).astype(np.uint8)); im.save(OUT, quality=84, method=6, exact=True); im.save(OUT.replace('.webp', '.png')) if len(sys.argv) > 7 else None
