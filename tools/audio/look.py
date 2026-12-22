# Pictures of sounds, because nobody here can listen: waveform and log-frequency spectrogram per sound, on one sheet.
#   python look.py out.png [cols=5] name-or-file ...      names may use * and refer to built sounds, or raw:key for a recording
import sys, fnmatch; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
from PIL import Image, ImageDraw
MAP = np.array([[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]], float)
def wavread(f): a = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ar', str(SR), '-ac', '1', '-f', 'f32le', '-'], capture_output=True).stdout; return np.frombuffer(a, '<f4').astype(float)
def cell(name, x, w=300, h=170, secs=None, rng=70):
    im = Image.new('RGB', (w, h), (14, 14, 16)); d = ImageDraw.Draw(im); 
    if len(x) < 300: d.text((4, 2), name + ' EMPTY', fill=(255, 90, 90)); return im
    T = len(x) / SR; wh, sh = 28, h - 28 - 14; m = x[:len(x) // w * w].reshape(w, -1) if len(x) >= w else np.zeros((w, 1)); pk = np.abs(x).max() + 1e-9
    for i in range(w): a, b = m[i].min() / pk, m[i].max() / pk; d.line([(i, 14 + wh / 2 - b * wh / 2), (i, 14 + wh / 2 - a * wh / 2)], fill=(120, 170, 200))
    n = 1024 if T < 3 else 2048; hop = max(16, len(x) // w); y = np.pad(x, (n // 2, n + w * hop)); fr = np.stack([y[i * hop:i * hop + n] for i in range(w)]) * np.hanning(n); X = np.abs(np.fft.rfft(fr)); f = np.fft.rfftfreq(n, 1 / SR); fy = np.geomspace(16000, 40, sh); idx = np.clip(np.searchsorted(f, fy), 1, len(f) - 1); Z = db(X[:, idx]).T; Z += (np.log2(fy) - 10)[:, None] * 3; Z = np.clip((Z - Z.max() + rng) / rng, 0, 1) * 7; lo = np.floor(Z).astype(int).clip(0, 6); c = MAP[lo] + (MAP[lo + 1] - MAP[lo]) * (Z - lo)[..., None]; im.paste(Image.fromarray(c.astype(np.uint8)), (0, 14 + wh))
    for g in (100, 1000, 5000): yy = 14 + wh + np.argmin(np.abs(fy - g)); d.line([(0, yy), (5, yy)], fill=(255, 255, 255))
    d.text((3, 1), f'{name[:26]} {T:.2f}s {fast(x):.0f}dB c{cent(x):.0f}', fill=(230, 230, 225)); return im
def sheet(items, out, cols=5, w=300, h=170):
    rows = -(-len(items) // cols); S_ = Image.new('RGB', (cols * (w + 4), rows * (h + 4)), (60, 60, 60))
    for i, (n, x) in enumerate(items): S_.paste(cell(n, x, w, h), (i % cols * (w + 4), i // cols * (h + 4)))
    S_.save(out)
if __name__ == '__main__':
    out, cols, it = sys.argv[1], 5, []
    for a in sys.argv[2:]:
        if a.startswith('cols='): cols = int(a[5:]); continue
        if a.startswith('raw:'):
            for k in sorted(FILES):
                if fnmatch.fnmatch(k, a[4:]): it.append((k, wavread(FILES[k])[:SR * 12]))
        elif '/' in a: it.append((a.rsplit('/', 1)[1], wavread(a)))
        else:
            for f in sorted(os.listdir(OUT)):
                if f.endswith('.wav') and fnmatch.fnmatch(f[:-4], a): it.append((f[:-4], wavread(OUT + f)))
    sheet(it, out, cols); print(len(it), out)
