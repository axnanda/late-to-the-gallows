# Measures scenes rendered by dev/ui-audio.html (16 bit stereo, 44.1 kHz): per event the loudest 0.4 s (LUFS), the fastest 0.1 s, the peak, the tail; and a spectrogram strip per scene.
#   python measure.py dir scene [scene...]
import sys, os, json, glob; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *; from PIL import Image
from look import MAP
PLAN = {'shots': (1, 4, 'bolt m4 at20 pistol hush pump bolt@60 bolt@200 bolt@400 bolt@900 m4@100 smart@150 smart@500'), 'burst': (1, 3, 'm4x12 taking-fire'), 'walk': (0, 5, 'leaves-walk leaves-run leaves-creep road needles wood guard@10 guard@25'), 'matter': (.5, .8, ' '.join(f'{m}-{j}J' for m in ('wood', 'metal', 'sheet', 'glass', 'stone') for j in (.3, 10, 300)) + ' - breakwood40 - - breakglass6 - creak.95 - - creakmetal - - - treecrack'), 'matter2': (21, 0, ''), 'wind': (0, 5, 'calm calm gust gust calm calm calm calm rain rain barn barn'), 'van': (0, 4, 'start idle pull pull pull skid brake/crash passing passing passing'), 'bots': (0, 6, 'idle warden ridden lost drone drone2'), 'voices': (.5, 4, 'WARDEN moss moss@10 talk robot shout@36 ask lock lost')}
def kwt(x): return np.stack([kw(x[:, i]) for i in range(2)], -1)
d = sys.argv[1]
for n in sys.argv[2:]:
    f = glob.glob(f'{d}/{n}.*')[0]; x = np.frombuffer(open(f, 'rb').read(), np.int16).reshape(-1, 2) / 32768; T = len(x) / SR; k = kwt(x); E = (k ** 2).sum(1); c = np.concatenate([[0], np.cumsum(E)]); lv = lambda a, b: -.691 + 10 * np.log10(max(1e-12, (c[int(b * SR)] - c[int(a * SR)]) / max(1, int(b * SR) - int(a * SR))))
    def mx(a, b, w): b = min(b, T - .01); ts = np.arange(a, max(a + .01, b - w), .02); return max((lv(t, min(T, t + w)), t) for t in ts)
    print(f'== {n} {T:.0f} s  whole {lv(0, T):.1f} LUFS-ish  peak {db(np.abs(x).max()):.1f} dB  flat tops {(np.abs(x) > .999).sum()}'); t0, st, names = PLAN.get(n, (0, 5, ' '.join(f't{i * 5}' for i in range(int(T / 5)))))
    for i, nm in enumerate(names.split()):
        a = t0 + i * st; b = min(T, a + st)
        if b - a < .3 or nm == '-': continue
        m, tm = mx(a, b, min(.4, b - a - .05)); q, _ = mx(a, b, .1); s = x[int(a * SR):int(b * SR)]; print(f'  {nm:14s} loudest .4s {m:6.1f}  .1s {q:6.1f}  peak {db(np.abs(s).max()):6.1f}  at +{tm - a:.2f}  end {lv(max(a, b - .5), b):6.1f}  centre {cent(s):5.0f} Hz  L-R {10 * np.log10((s[:, 0] ** 2).mean() / max(1e-12, (s[:, 1] ** 2).mean())):+.1f}')
    m = x.mean(1); N = 2048; w = 1500; hop = max(1, len(m) // w); y = np.pad(m, (N // 2, N + hop)); fr = np.stack([y[i * hop:i * hop + N] for i in range(w)]) * np.hanning(N); X = db(np.abs(np.fft.rfft(fr))); fy = np.geomspace(40, 16000, 260); g = X[:, np.clip((fy / SR * N).astype(int), 0, N // 2)].T[::-1]; g = np.clip((g + 60) / 95, 0, 1); im = MAP[(g * (len(MAP) - 1)).astype(int)] + (MAP[np.minimum(len(MAP) - 1, (g * (len(MAP) - 1)).astype(int) + 1)] - MAP[(g * (len(MAP) - 1)).astype(int)]) * ((g * (len(MAP) - 1)) % 1)[..., None]; Image.fromarray(im.astype(np.uint8)).save(f'{d}/{n}.png')
