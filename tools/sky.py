# Turns a Poly Haven HDR sky into the game's sky: a tone-curved JPEG with the sun in the middle column, plus its horizon colours.
# Usage: python tools/sky.py <8k .hdr>
import sys, json, numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from PIL import Image
def read_hdr(p):                                                                      # Radiance RGBE, run-length coded
    b = open(p, 'rb').read(); i = b.index(b'\n\n') + 2; j = b.index(b'\n', i); _, h, _, w = b[i:j].split(); h, w = int(h), int(w); B = memoryview(b)[j + 1:]; o = np.zeros((h, w, 4), np.uint8); p = 0
    for y in range(h):
        p += 4
        for c in range(4):
            x = 0; row = o[y, :, c]
            while x < w:
                n = B[p]; p += 1
                if n > 128: row[x:x + n - 128] = B[p]; p += 1; x += n - 128
                else: row[x:x + n] = np.frombuffer(B[p:p + n], np.uint8); p += n; x += n
    return o[..., :3].astype(np.float32) * np.exp2(o[..., 3:].astype(np.float32) - 136)
a = read_hdr(sys.argv[1]); H, W = a.shape[:2]; lum = lambda c: c @ np.array([.2126, .7152, .0722], np.float32)
k = np.unravel_index(np.argmax(lum(a[:H // 2])), (H // 2, W)); el = 90 - 180 * (k[0] + .5) / H; a = np.roll(a, W // 2 - k[1], axis=1); print('sun elevation', el)
LOW = 4.; a = a[:int(H * (90 + LOW) / 180)]; h = a.shape[0]; e = np.radians(90 - 180 * (np.arange(h) + .5) / H)[:, None]; az = (np.arange(W) + .5) / W * 2 * np.pi - np.pi
cs = np.sin(e) * np.sin(np.radians(el)) + np.cos(e) * np.cos(np.radians(el)) * np.cos(az)[None]                 # cosine of the angle to the sun
up = e[:, 0] > 0; w = (np.cos(e[:, 0]) * np.sin(e[:, 0]) * up)[:, None, None]; irr = lambda c: (c * w).sum((0, 1)) * np.pi / H * 2 * np.pi / W / np.pi
clip = 14 * np.median(lum(a[up])); a = a / np.maximum(1, lum(a) / clip)[..., None]; a /= lum(irr(a))             # scale: a white card under this sky reads 1
warm = np.exp(-np.maximum(np.degrees(e), 0) / 11) * (.35 + .65 * np.clip(cs, 0, 1)); g = np.array([1.05, 1., .93])[None, None] * (1 - warm[..., None]) + np.array([1.2, 1., .74])[None, None] * warm[..., None]
a = (a * g).astype(np.float32); print('irradiance', irr(a), 'max', a.max(), 'median', np.median(lum(a[up])))
v = np.sqrt(a / (a + 1.2)); im = Image.fromarray((np.clip(v + np.random.default_rng(1).uniform(-.5, .5, v.shape) / 255, 0, 1) * 255 + .5).astype('u1'))
im.save('assets/sky/sky.jpg', quality=95, subsampling=0, optimize=True, progressive=True)
im.resize((4096, h // 2), Image.LANCZOS).save('assets/sky/sky_4k.jpg', quality=94, subsampling=0, optimize=True, progressive=True)
band = (e[:, 0] > np.radians(.6)) & (e[:, 0] < np.radians(7)); hz = gaussian_filter1d(np.minimum(a[band], 5).mean(0), W / 60, axis=0, mode='wrap')[W // 128::W // 64]
json.dump({'low': LOW, 'sunElevation': round(float(el), 3), 'irradiance': [round(float(x), 3) for x in irr(a)], 'horizon': np.round(hz, 3).tolist()}, open('assets/sky/sky.json', 'w')); print(hz[::8], h)
