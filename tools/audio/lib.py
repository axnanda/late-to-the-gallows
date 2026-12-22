# Shared tools for building the game's sound: loading recordings, filters, physical models, loudness, saving.
# Recordings live outside the repo (AUDIO_RAW, fetched by fetch.py); results go to AUDIO_OUT as wav and are packed by pack.py.
import subprocess, os, json, wave, functools, sys, re
import numpy as np
from scipy import signal as S
SR = 44100
B = os.environ.get('AUDIO_WORK', os.environ.get('NH', '.') + '/audio/')
RAW, OUT = B + 'raw/', B + 'out/'
os.makedirs(OUT, exist_ok=True)
FILES = {}
for d in (RAW + 'old/', RAW):
    if os.path.isdir(d):
        for f in os.listdir(d):
            if os.path.isfile(d + f): FILES[os.path.splitext(f)[0]] = d + f
USED = set(); META = {}

@functools.lru_cache(maxsize=60)
def _load(k, ch):
    a = ['ffmpeg', '-v', 'error', '-i', FILES[k], '-ar', str(SR), '-ac', str(ch), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(a, capture_output=True).stdout, '<f4').astype(float)
    return x if ch == 1 else x.reshape(-1, ch)
def res(k):                                                    # a take that does not exist: use another take of the same thing
    if k in FILES: return k
    m = re.match(r'(.*?)_?(\d+)$', k); c = [q for q in sorted(FILES) if m and re.fullmatch(re.escape(m[1]) + r'_?\d*', q)]
    if not c: return next(q for q in sorted(FILES) if q.startswith(k))
    return c[int(m[2]) % len(c)]
def load(k, ch=1, t0=0, dur=None):
    k = res(k)
    USED.add(k); x = _load(k, ch); a = int(t0 * SR); return x[a:a + int(dur * SR)] if dur else x[a:]
def has(k): return k in FILES
def keys(pre): return sorted(k for k in FILES if k.startswith(pre))
def db(x): return 20 * np.log10(np.maximum(x, 1e-9))
def lin(d): return 10 ** (d / 20)

# ---- filters
def bp(x, lo=None, hi=None, o=2):
    ny = SR / 2
    if lo and hi: s = S.butter(o, [lo / ny, min(hi / ny, .99)], 'band', output='sos')
    elif lo: s = S.butter(o, lo / ny, 'high', output='sos')
    elif hi: s = S.butter(o, min(hi / ny, .99), output='sos')
    else: return x
    return S.sosfilt(s, x, axis=0)
def peak(x, f, gain, q=1.):                                   # one bell of an equaliser
    A = 10 ** (gain / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return S.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)
def shelf(x, f, gain, high=True):
    A = 10 ** (gain / 40); w = 2 * np.pi * f / SR; c = np.cos(w); al = np.sin(w) / 2 * np.sqrt(2); s = 2 * np.sqrt(A) * al; k = 1 if high else -1
    b = [A * ((A + 1) + k * (A - 1) * c + s), -2 * k * A * ((A - 1) + k * (A + 1) * c), A * ((A + 1) + k * (A - 1) * c - s)]
    a = [(A + 1) - k * (A - 1) * c + s, 2 * k * ((A - 1) - k * (A + 1) * c), (A + 1) - k * (A - 1) * c - s]
    return S.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)
def cbp(x, lo=None, hi=None, o=2):                             # the same shape applied around a circle, so loops stay loops
    n = len(x); f = np.fft.rfftfreq(n, 1 / SR); H = np.ones(len(f))
    if lo: H *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1e-3)) ** (2 * o))
    if hi: H *= 1 / np.sqrt(1 + (f / hi) ** (2 * o))
    return np.fft.irfft(np.fft.rfft(x, axis=0) * (H if x.ndim == 1 else H[:, None]), n, axis=0)
def ceq(x, pts):                                               # circular equaliser: [(hz, dB)...] joined on a log scale
    n = len(x); f = np.fft.rfftfreq(n, 1 / SR); lf = np.log2(np.maximum(f, 1)); H = lin(np.interp(lf, np.log2([p[0] for p in pts]), [p[1] for p in pts]))
    return np.fft.irfft(np.fft.rfft(x, axis=0) * (H if x.ndim == 1 else H[:, None]), n, axis=0)
def eq(x, pts):
    n = len(x); y = np.concatenate([x, np.zeros((SR // 4,) + x.shape[1:])]); return ceq(y, pts)[:n]

# ---- shaping
def fade(x, a=.002, b=.05):
    x = np.array(x, float); na, nb = int(a * SR), min(len(x), int(b * SR)); sh = (-1,) + (1,) * (x.ndim - 1)
    if na: x[:na] *= (.5 - .5 * np.cos(np.linspace(0, np.pi, na))).reshape(sh)
    if nb: x[-nb:] *= ((.5 + .5 * np.cos(np.linspace(0, np.pi, nb)))).reshape(sh)
    return x
def norm(x, p=-1.): return x / max(1e-9, np.abs(x).max()) * 10 ** (p / 20)
def sec(x, a, b): return x[int(a * SR):int(b * SR)]
def pitch(x, r):
    n = int(len(x) / r); i = np.arange(n) * r
    if r > 1: x = bp(x, None, SR / 2 / r * .95, 4)
    return np.interp(i, np.arange(len(x)), x) if x.ndim == 1 else np.stack([np.interp(i, np.arange(len(x)), x[:, c]) for c in range(x.shape[1])], -1)
def pad(x, n): return np.pad(x, (0, max(0, n - len(x))))[:n] if x.ndim == 1 else np.pad(x, ((0, max(0, n - len(x))), (0, 0)))[:n]
def mix(*a):                                                   # (sound, gain, start second) ...
    n = max(int(t * SR) + len(x) for x, g, t in a); y = np.zeros(n)
    for x, g, t in a: i = int(t * SR); y[i:i + len(x)] += x * g
    return y
def sat(x, d): return np.tanh(x * d) / np.tanh(d)
def noise(n, seed): return np.random.default_rng(seed).standard_normal(int(n))
def tt(T): return np.arange(int(T * SR)) / SR
def env(x, w=.01): k = max(1, int(w * SR)); return np.sqrt(np.maximum(0, S.fftconvolve(x ** 2 if x.ndim == 1 else (x ** 2).mean(1), np.ones(k) / k, 'same')))
def conv(x, h): return S.fftconvolve(x, h) if h.ndim == 1 else np.stack([S.fftconvolve(x if x.ndim == 1 else x[:, i], h[:, i]) for i in range(h.shape[1])], -1)
def onsets(x, thr=.12, gap=.12, win=.003):                     # seconds where something starts
    e = env(x, win); h = int(.002 * SR); e = e[::h]; f = np.percentile(e, 25); pk = e.max(); o = []
    for i in range(4, len(e)):
        if e[i] > thr * pk and e[i] > 3 * e[max(0, i - 8):i - 1].mean() and e[i] > 3 * f:
            if not o or i * h / SR - o[-1] > gap: o.append(i * h / SR)
    return o
def start(x, thr=.1):                                          # first sample over a share of the peak, a little early
    k = np.argmax(np.abs(x) > thr * np.abs(x).max()); return max(0, k - 40)
def take(k, t, dur, pre=.002, ch=1):                           # a cut from recording k starting at the hit near t
    x = load(k, ch); m = np.abs(x) if ch == 1 else np.abs(x).max(1); a = max(0, int((t - .08) * SR)); s = m[a:int((t + .12) * SR)]; i = a + np.argmax(s > .25 * s.max()); i = max(0, i - int(pre * SR)); return x[i:i + int(dur * SR)]
def expand(x, thr=-46, ratio=2., w=.02):                       # push the noise floor of a recording down
    e = db(env(x, w)); e0 = e.max(); g = np.where(e < e0 + thr, (e - (e0 + thr)) * (ratio - 1), 0); g = lin(np.maximum(g, -50)); return x * (g if x.ndim == 1 else g[:, None])
def denoise(x, a, b, amt=1.6, floor=.06):                      # spectral subtraction using the stretch a..b seconds as the noise print
    n = 2048; f, t, X = S.stft(x, SR, nperseg=n, noverlap=n * 3 // 4); _, _, N = S.stft(x[int(a * SR):int(b * SR)], SR, nperseg=n, noverlap=n * 3 // 4)
    p = np.sqrt((np.abs(N) ** 2).mean(1))[:, None]; m = np.abs(X); g = np.maximum(floor, 1 - amt * p / np.maximum(m, 1e-9)); g = S.medfilt2d(g, (1, 3)); _, y = S.istft(X * g, SR, nperseg=n, noverlap=n * 3 // 4); return pad(y, len(x))

# ---- loudness: K-weighted as in ITU-R BS.1770; fast = loudest tenth of a second, which is how short sounds are judged
def kw(x):
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585]; b2, a2 = [1, -2, 1], [1, -1.99004745483398, .99007225036621]
    return S.lfilter(b2, a2, S.lfilter(b1, a1, x, axis=0), axis=0)
def fast(x, w=.1):
    y = kw(x) ** 2; y = y if y.ndim == 1 else y.sum(1); k = int(w * SR); y = np.pad(y, (0, k)); return -0.691 + 10 * np.log10(max(1e-12, S.fftconvolve(y, np.ones(k) / k, 'full')[:len(y)].max()))
def lufs(x):
    y = kw(x) ** 2; y = y if y.ndim == 1 else y.sum(1); k, h = int(.4 * SR), int(.1 * SR); c = np.concatenate([[0], np.cumsum(y)])
    if len(y) < k: return -0.691 + 10 * np.log10(max(1e-12, y.mean()))
    p = np.array([(c[i + k] - c[i]) / k for i in range(0, len(y) - k + 1, h)]); l = -0.691 + 10 * np.log10(np.maximum(p, 1e-12)); p = p[l > -70]
    if not len(p): return -70.
    l = l[l > -70]; r = -0.691 + 10 * np.log10(p.mean()) - 10; p = p[l > r]; return -0.691 + 10 * np.log10(p.mean())
def cent(x): x = x if x.ndim == 1 else x.mean(1); X = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); return (X * f).sum() / X.sum()
BANDS = (31, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000)
def octaves(x): x = x if x.ndim == 1 else x.mean(1); X = np.abs(np.fft.rfft(x)) ** 2; f = np.fft.rfftfreq(len(x), 1 / SR); T = X.sum(); return [round(float(10 * np.log10(X[(f > c / 1.414) & (f <= c * 1.414)].sum() / T + 1e-9)), 1) for c in BANDS]

# ---- physical models
def modal(freqs, decays, gains, T, seed=0, hit=.0004):         # struck object: a set of ringing modes driven by a short contact
    t = tt(T); r = np.random.default_rng(seed); y = np.zeros(len(t))
    for f, d, g in zip(freqs, decays, gains):
        if f < SR * .45: y += g * np.sin(2 * np.pi * f * t + r.uniform(0, .6)) * np.exp(-t * d)
    n = max(2, int(hit * SR)); k = np.hanning(n * 2); return S.fftconvolve(y, k / k.sum())[:len(t)]
def plate(f0, T, decay=4., n=40, bright=.7, seed=0, damp=1.2, aspect=1.6, hit=.0003):   # thin plate, bending modes m2 + a n2, higher ones die sooner
    r = np.random.default_rng(seed); m = sorted((i * i + aspect * j * j) for i in range(1, 12) for j in range(1, 12))[:n]; f = np.array([f0 * k / m[0] for k in m]) * r.uniform(.985, 1.015, n)
    return modal(f, decay * (1 + damp * (f / f[0]) ** .5 * .35), r.uniform(.4, 1, n) * (f / f[0]) ** (bright - 1), T, seed, hit)
def bar(f0, T, decay=6., n=8, bright=.6, seed=0, damp=.8, hit=.0003):                   # free bar: 1, 2.76, 5.40, 8.93 ...
    r = np.random.default_rng(seed); b = np.array([1, 2.756, 5.404, 8.933, 13.34, 18.64, 24.8, 31.9])[:n]; f = f0 * b * r.uniform(.99, 1.01, len(b)); return modal(f, decay * (1 + damp * np.arange(len(b))), r.uniform(.5, 1, len(b)) * b ** (bright - 1), T, seed, hit)
def shell(f0, T, decay=5., n=14, seed=0, bright=.8, hit=.0003):                         # tube or tin
    r = np.random.default_rng(seed); k = np.arange(2, 2 + n); f = f0 * k * (k * k - 1) / np.sqrt(k * k + 1) / 2.683 * r.uniform(.98, 1.02, n); return modal(f, decay * (1 + .22 * np.arange(n)), r.uniform(.4, 1, n) * (f / f0) ** (bright - 1), T, seed, hit)
def thump(f0, f1, T, k):                                       # a push of air, not a note: a falling tone half hidden in low noise
    n = int(T * SR); t = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-t * k); y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 8.5 / T); z = bp(noise(n + 2000, int(f0 * 7 + f1)), f1 * .7, f0 * 1.5)[2000:] * np.exp(-t * 6.5 / T); z /= np.abs(z).max()
    return (y * .55 + z * .7) * (1 - np.exp(-t * 900)) * np.linspace(1, 0, n) ** .5
def burst(T, lo, hi, decay, seed, o=2, rise=.0004): n = int(T * SR); t = np.arange(n) / SR; z = bp(noise(n + 4000, seed), lo, hi, o)[4000:]; return norm(z * np.exp(-t * decay) * (1 - np.exp(-t / rise)), 0)
def grains(T, events, seed=0):                                 # events: (time, sound, gain)
    y = np.zeros(int(T * SR))
    for t, x, g in events:
        i = int(t * SR)
        if 0 <= i < len(y): m = min(len(x), len(y) - i); y[i:i + m] += x[:m] * g
    return y
def fracture(T, seed, rate=300, k=6., lo=500, hi=9000, size=(.0004, .004), pow_=2.2, end=0):   # many tiny breaks, thinning out: splitting wood, falling grit
    r = np.random.default_rng(seed); n = int(T * SR); y = np.zeros(n); t = 0
    while t < T:
        t += r.exponential(1 / (rate * np.exp(-t * k) + end + 1e-3)); 
        if t >= T: break
        d = r.uniform(*size); m = int(d * 6 * SR); g = r.random() ** pow_; f = np.exp(r.uniform(np.log(lo), np.log(hi))); q = np.arange(m) / SR; x = (np.sin(2 * np.pi * f * q + r.uniform(0, 6)) * .6 + r.standard_normal(m) * .5) * np.exp(-q / d); i = int(t * SR); m = min(m, n - i); y[i:i + m] += x[:m] * g
    return y
def stickslip(T, f0, f1, seed, jitter=.25, body=None, rough=.3):   # friction: a load of little releases exciting a body; creaks, hinges, ropes
    r = np.random.default_rng(seed); n = int(T * SR); y = np.zeros(n); t = 0.; w = 0.
    while t < T:
        u = t / T; w = .9 * w + .1 * r.normal(); f = np.exp(np.log(f0) * (1 - u) + np.log(f1) * u) * (1 + jitter * w * 3); i = int(t * SR)
        if i < n: y[i] += r.uniform(1 - rough, 1) * np.sin(np.pi * min(1, u * 5) / 2) * np.sin(np.pi * min(1, (1 - u) * 4) / 2)
        t += 1 / max(4, f) * (1 + r.normal() * jitter * .3)
    return S.fftconvolve(y, body)[:n] if body is not None else y

# ---- places
def ir_woods(T=1.4, seed=5, hi=3800):                          # close trees: dense, short, slightly coloured
    r = np.random.default_rng(seed); N = int(T * SR); y = np.zeros(N)
    for i in range(90): t = .012 + .9 * r.random() ** 2 * T * .6; y[int(t * SR)] += r.choice([-1, 1]) * np.exp(-t * 5.5) * r.uniform(.3, 1)
    d = r.standard_normal(N) * np.exp(-np.arange(N) / SR * 7) * .05; return bp(y + d, 150, hi)
def air(x, d):                                                 # what d metres of cool damp air and leaves do to a sound: high notes die first
    n = len(x); f = np.fft.rfftfreq(n * 2, 1 / SR); a = (f / 1000) ** 1.45 * .0062 * d + (f / 1000) ** .5 * .0035 * d; H = lin(-np.minimum(a, 90)); y = np.fft.irfft(np.fft.rfft(np.concatenate([x, np.zeros_like(x)]), axis=0) * (H if x.ndim == 1 else H[:, None]), n * 2, axis=0); return y[:n]

# ---- results
SAVED = {}
def save(name, x, loop=False, rate=None, q=None, stereo=None):  # loop: x must already join end to start
    x = np.asarray(x, float); x = x - (x.mean(0) if loop else 0)
    if not loop: x = x[:max(1, len(x) - 0)]
    lev = fast(x) if not loop else lufs(np.concatenate([x, x[:min(len(x), SR)]])); pk = np.abs(x).max(); g = lin(-1.) / max(pk, 1e-9); x = x * g; lev += db(g)
    if loop: w = int(.12 * SR); r = int(np.ceil(w / len(x))) + 1; x = np.concatenate([np.concatenate([x] * r)[-w:], x, np.concatenate([x] * r)[:w]])
    with wave.open(OUT + name + '.wav', 'wb') as f:
        f.setnchannels(1 if x.ndim == 1 else x.shape[1]); f.setsampwidth(2); f.setframerate(SR); d = np.random.default_rng(1).triangular(-1, 0, 1, x.shape) / 32767; f.writeframes(((x + d).clip(-1, 1) * 32767).astype('<i2').tobytes())
    META[name] = dict(loop=round((len(x) - 2 * int(.12 * SR)) / SR, 5) if loop else 0, lev=round(float(lev), 1), rate=rate, q=q); SAVED[name] = 1
def flush(part):                                               # each build script records what it made and which recordings it used
    json.dump(dict(meta=META, used=sorted(USED)), open(OUT + '_' + part + '.json', 'w')); n = len(META); s = sum(os.path.getsize(OUT + k + '.wav') for k in META); print(part, n, 'sounds', round(s / 88200, 1), 's mono-equivalent')

# ---- cutting whole actions out of a recording: stretches of sound with less than gap seconds of quiet inside
def acts(k, gap=.35, floor=-34, ch=1):
    x = load(k, ch); e = db(env(x, .01))[::441]; b = np.percentile(e, 20); th = max(e.max() + floor, b + 8); on = np.where(e > th)[0]; o = []
    if not len(on): return []
    on = [int(i) for i in on]; s = p = on[0]
    for i in on[1:]:
        if i - p > gap * 100: o.append((s / 100, p / 100)); s = i
        p = i
    o.append((s / 100, p / 100)); return [q for q in o ]
def act(k, i=0, gap=.35, pre=.012, tail=.14, lo=90, hi=None, floor=-34, clean=True, maxs=4):
    x = load(k); A = acts(k, gap, floor) or [(0, len(x) / SR)]; a, b = A[min(i, len(A) - 1)]; a = max(0, a - pre); long = b + tail > a + maxs; b = min(len(x) / SR, b + tail, a + maxs); y = sec(x, a, b); y = fade(y, 0, (b - a) * .55) if long else y      # cut short by maxs: die away, do not stop
    if clean: y = expand(y, -40, 1.8)
    return fade(norm(bp(y, lo, hi), 0), .003, min(tail, .1))
def loop_of(x, T, xf=.25):                                     # any steady sound made to join end to start (mono or stereo)
    n = int(T * SR); f = int(xf * SR)
    while len(x) < n + f: g = min(f, len(x) // 3); w = np.sqrt(np.linspace(0, 1, g)); w = w if x.ndim == 1 else w[:, None]; x = np.concatenate([x[:-g], x[-g:] * np.sqrt(1 - w ** 2) + x[:g] * w, x[g:]])
    w = np.sqrt(np.linspace(0, 1, f)); w = w if x.ndim == 1 else w[:, None]; y = x[:n + f].copy(); y[:f] = y[:f] * w + y[n:n + f] * np.sqrt(1 - w ** 2); return y[:n]
def even(x, w=.06, k=.12): e = env(x, w); g = 1 / (e + k * e.max()); return x * (g if x.ndim == 1 else g[:, None])   # level out slow swells
def pk(x, p=0): return norm(x, p)

# ---- real crumbs: tiny cuts from recordings, scattered in time. What falls after a break, what a boot grinds
BIT = dict(gravel=['fsGravel', 'cd_plmove_walk_t_gravel_1', 'cd_plmove_walk_t_gravel_3', 'cd_plmove_walk_t_gravel_5', 'cd_plmove_walk_t_gravel_7'], dirt=['cd_plmove_walk_dirt_1', 'cd_plmove_walk_dirt_2', 'cd_plmove_walk_dirt_3', 'cd_plmove_walk_dirt_4', 'fz_FantozziSandL1', 'fz_FantozziSandR2'],
    wood=['wd_crack01', 'wd_crack02', 'wd_crack04', 'wd_crack06', 'wd_crack08', 'mw_woodfalling01', 'mw_woodfalling02', 'mw_woodhit05', 'mw_woodhit06', 'wm_wood14', 'wm_wood17', 'wm_wood6'], stone=['bf_bfh1rockfalling01', 'bf_bfh1rockfalling03', 'bf_bfh1rockfalling04', 'bf_bfh1rockfalling06', 'bf_bfh1hit05', 'bf_bfh1hit09'],
    glass=['bf_bfh1glassfalling01', 'bf_bfh1glassfalling02', 'bf_bfh1glassfalling04', 'cd_glass_smash_success_glass_1'], metal=['wm_metal1', 'wm_metal4', 'wm_metal7', 'mw_metalhit02', 'bf_bfh1metalhit01', 'bf_bfh1metalhit03'], leaf=['rustle%d' % i for i in range(1, 21)])
@functools.lru_cache(maxsize=None)
def bits(kind, lo=250):
    out = []
    for k in BIT[kind]:
        x = bp(load(k), lo, None); T = len(x) / SR
        for t in onsets(x, .06, .03, .002)[:24]:
            i = max(0, int((t - .002) * SR)); m = int((.06 if kind != 'leaf' else .12) * SR); y = x[i:i + m]
            if len(y) > 200: out.append(fade(norm(y, 0), .001, len(y) / SR * .6))
    return out
def scatter(kind, T, seed, n, k=3., p=(.8, 1.6), lo=250, soft=1.5, t0=0., grow=False):   # n crumbs over T seconds, thinning out with rate k and getting quieter
    r = np.random.default_rng(seed); b = bits(kind, lo); y = np.zeros(int((T + .15) * SR))
    for _ in range(int(n)):
        u = min(1., -np.log(1 - r.random() * (1 - np.exp(-k))) / max(k, 1e-3)); u = 1 - u if grow else u; t = t0 + u * (T - t0); g = r.random() ** soft * (.35 + .65 * (u if grow else 1 - u)); x = pitch(b[r.integers(len(b))], r.uniform(*p)); x = bp(x, None, r.uniform(2500, 14000), 1); i = int(t * SR); m = min(len(x), len(y) - i); y[i:i + m] += x[:m] * g if m > 0 else 0
    return norm(y, 0)
def wander(n, seed, lo=.5, hi=1., f=4.): x = cbp(noise(n, seed), None, f, 3); x = (x - x.min()) / (x.max() - x.min()); return lo + (hi - lo) * x       # a level that drifts and closes on itself
