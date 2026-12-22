"""Step 5. Compresses the atlases and draws the shared detail tile (cloth weave normal in red/green, mud height in blue).
Usage: python -I encode.py <atlas dir> <assets/models dir>"""
import sys, os, numpy as np, cv2
from PIL import Image
T, O = sys.argv[1:3]; N = 512; rng = np.random.default_rng(3)
def tilenoise(beta, lo, hi):
    f = np.fft.fftfreq(N) * N; r = np.hypot(*np.meshgrid(f, f)); a = np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** beta, 0); x = np.fft.ifft2(np.fft.fft2(rng.normal(size=(N, N))) * a).real; return x / x.std()
y, x = np.mgrid[0:N, 0:N].astype(np.float32); p = 8.0                               # twill: 64 threads each way, over two and under two
warp = np.sqrt(np.clip(1 - ((x % p) / p * 2 - 1) ** 2, 0, 1)); weft = np.sqrt(np.clip(1 - ((y % p) / p * 2 - 1) ** 2, 0, 1)); over = ((x // p + y // p) % 4 < 2)
s = .5 + .5 * np.cos(((y / p + x // p) % 4) / 4 * 2 * np.pi); h = np.where(over, warp * (.75 + .25 * s), weft * .8) + tilenoise(.3, 20, 250) * .1 + tilenoise(1, 4, 60) * .12
h = cv2.GaussianBlur(np.tile(h, (3, 3)), (0, 0), .9)[N:2 * N, N:2 * N]
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .8; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .8; l = np.sqrt(dx * dx + dy * dy + 1)
n = tilenoise(1.5, 1, 256); cr = 1 - np.abs(tilenoise(1.7, 3, 256)) / 1.1; mud = np.clip(.5 + n * .17 + (np.clip(cr, 0, 1) - .5) * .16 + tilenoise(.5, 60, 250) * .035, 0, 1)
img = np.dstack([-dx / l * .5 + .5, dy / l * .5 + .5, mud]); Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{O}/people-detail.jpg', quality=95, subsampling=0)
for f in sorted(os.listdir(T)):
    if f.endswith('_c.png'): Image.open(f'{T}/{f}').save(f'{O}/people-{f[:-4]}.webp', quality=88, method=6)
    if f.endswith('_n.png'): Image.open(f'{T}/{f}').save(f'{O}/people-{f[:-4]}.jpg', quality=82, subsampling=0, optimize=True)
print(sum(os.path.getsize(f'{O}/{f}') for f in os.listdir(O) if f.startswith('people')) / 1e6, 'MB')
