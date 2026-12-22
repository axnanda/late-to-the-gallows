# Music is not a loop here. It is a box of single notes, each already in its room, and src/audio/music.js decides when, and mostly whether, to play one.
import sys; sys.path.insert(0, __file__.rsplit('/', 1)[0])
from lib import *
from matter import one
HZ = {n + str(o): 440 * 2 ** ((i + 12 * (o - 4) - 9) / 12) for o in range(1, 7) for i, n in enumerate(('C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'))}
def hall(T=3.6, k=1.55, lo=110, hi=2600, seed=5):
    n = int(T * SR); t = np.arange(n) / SR; h = np.stack([bp(noise(n, seed + c), lo, hi) * np.exp(-t * k) * (1 - np.exp(-t * 28)) for c in range(2)], -1); return h / np.sqrt((h ** 2).sum(0))
H = hall(); HS = hall(1.6, 3.6, 120, 3400, 9)
def room(x, wet=.4, p=.5, T=None, h=None, b=1.5):                # one note, panned, in a wooden hall with nobody in it
    h = H if h is None else h; w = np.stack([S.fftconvolve(x, h[:, c]) for c in range(2)], -1); w *= np.abs(x).max() / max(1e-9, np.abs(w).max()); y = np.zeros_like(w); y[:len(x)] = np.stack([x * np.cos(p * np.pi / 2), x * np.sin(p * np.pi / 2)], -1) * 1.3; y = y * (1 - wet * .35) + w * wet; T = T or len(y) / SR; return fade(y[:int(T * SR)], .002, min(b, T * .5))
_f0 = {}
def f0(k):                                                       # where the string really is, not where the file name says
    if k not in _f0:
        x = load(k); x = x[int(.8 * SR):int(1.8 * SR)]; x = x * np.hanning(len(x)); X = np.abs(np.fft.rfft(x, 1 << 18)); f = np.fft.rfftfreq(1 << 18, 1 / SR); g = HZ[re.search(r'cel_(\w\d)', k)[1]]; c = g * 2 ** (np.linspace(-150, 150, 301) / 1200); s = sum(np.interp(c * h, f, X) / h ** .3 for h in (1, 2, 3, 4)); _f0[k] = c[np.argmax(s)]
    return _f0[k]
def cel(note, kind, base): k = f'cel_{base}_{kind}'; return pitch(load(k), HZ[note] / f0(k))
def bow(note, base, T, a=2., b=2.5, kind='Sustain1', hi=1500):
    x = cel(note, kind, base)[int(.4 * SR):]; x = loop_of(x[int(.6 * SR):-int(1.2 * SR)], T, .6) if len(x) < (T + .1) * SR else x[:int(T * SR)]; x = bp(x, 38, hi); return fade(x / np.sqrt((x ** 2).mean()) * .1, a, b)
def stab(note, base, T=1.1, hi=2600): x = cel(note, 'Sforzando1', base); x = x[np.argmax(np.abs(x) > .06 * np.abs(x).max()):]; return fade(norm(bp(x, 38, hi), 0)[:int(T * SR)], .002, T * .6)
def pluck(f, T=4., pos=.17, bright=.55, seed=1, hold=.9975, det=1.6):   # steel string: a circle of noise that forgets its high notes, on a small wooden box
    n = int(T * SR); y = np.zeros(n); r = R(seed)
    for d, g in ((0, 1), (det, .55)):
        p = SR / (f * 2 ** (d / 1200)) - .5; m = int(p); fr = p - m; b = np.zeros(n); e = r.uniform(-1, 1, m); e = S.lfilter([bright], [1, bright - 1], e); e -= np.roll(e, max(1, int(m * pos))); b[:m] = e; s = .5; k = np.convolve([1 - s, s], [1 - fr, fr]) * hold; a = np.zeros(m + 3); a[0] = 1; a[m:m + 3] -= k; y += S.lfilter([1], a, b) * g
    box = sum(g * S.lfilter(*S.iirpeak(q / (SR / 2), 5), y) for q, g in ((104, .7), (208, .5), (395, .35), (640, .2))); y = bp(y, 70, 6500) * .7 + box; y += pad(burst(.02, 900, 4200, 260, seed, 1), n) * .05 * np.abs(y).max(); return fade(norm(y, 0), .001, T * .4)
R = np.random.default_rng
def slide(fs, T, seed, vib=.006):                                # glass on the same string: it arrives late and leaves early
    t = tt(T); f = np.interp(t / T, *fs); f = np.convolve(np.pad(f, 2000, 'edge'), np.hanning(4001) / np.hanning(4001).sum(), 'valid')[:len(t)] * (1 + vib * np.sin(2 * np.pi * 5.1 * t) * np.clip((t - .7) / .8, 0, 1)); ph = 2 * np.pi * np.cumsum(f) / SR; r = R(seed); y = sum(np.sin(k * ph + r.uniform(0, 6)) * k ** -1.1 * np.exp(-t * (.45 + .2 * k)) * (abs(np.sin(np.pi * k * .17)) + .1) for k in range(1, 18)); y *= 1 - np.exp(-t * 90); y += bp(noise(len(t), seed), 1500, 5000, 1) * .02 * np.abs(np.gradient(f)) / max(1e-9, np.abs(np.gradient(f)).max()) * np.abs(y).max() * 3; return fade(norm(bp(y, 90, 5200), 0), .002, T * .4)
def pno(f, T=5, vel=.4, det=7):                                   # a neglected upright: two strings that no longer agree, felt gone hard
    t = tt(T); y = np.zeros(len(t)); r = R(int(f * 10))
    for d in (0, det):
        f1 = f * 2 ** (d / 1200)
        for k in range(1, 16):
            fk = k * f1 * np.sqrt(1 + .00045 * k * k)
            if fk > 5200: break
            y += np.sin(2 * np.pi * fk * t + r.uniform(0, 6.28)) * k ** (-1.35 - (1 - vel) * .8) * np.exp(-t * (.55 + .22 * k)) * (abs(np.sin(np.pi * k / 8.2)) + .15)
    th = bp(r.standard_normal(int(.06 * SR)), 80, 900) * np.exp(-tt(.06) * 60); y[:len(th)] += th * .5 * np.abs(y).max() / np.abs(th).max(); return fade(norm(y, 0), .002, 1)
def harm(f, T=3., seed=1): n = int(T * SR); t = tt(T); return fade(norm(bp(pluck(f, T, .5, .9, seed, .9985, .8), 300, 5200) * np.exp(-t * .8), 0), .001, .8)
def drum(f=44, T=.7, seed=2): return norm(mix((thump(f * 2.1, f, T, 18), 1, 0), (bp(noise(int(.25 * SR), seed), 60, 420) * np.exp(-tt(.25) * 26), .05, 0), (burst(.03, 300, 2200, 160, seed + 4, 1), .05, 0)), 0)

def notes():
    for i, n in enumerate(('D2', 'A2', 'D3', 'G3', 'A3', 'D4')): save('mu_gtr_' + n, room(pluck(HZ[n], 4.5 if i < 3 else 3.6, .17 + .02 * (i % 3), .5, 30 + i), .34, .36, 6.), q=72)
    for i, n in enumerate(('A2', 'D3', 'F3', 'A3')): save('mu_cel_' + n, room(bow(n, {'A2': 'G2', 'D3': 'D3', 'F3': 'D3', 'A3': 'A3'}[n], 7.5, 2.4, 3.4, 'Sustain%d' % (1 + i % 2), 1500), .45, .62, 10., b=2.5), q=72)
    save('mu_cel_D2', room(bow('D2', 'C2', 8.5, 2., 3.6, 'Sustain1', 1000), .4, .42, 11., b=2.5), q=72)
    for i, n in enumerate(('D3', 'A3', 'D4', 'F4')): save('mu_pno_' + n, room(pno(HZ[n], 5, .32), .42, .66, 6.5), q=64)
    for i, (f, T) in enumerate(((([0, .12, .2, .7, 1], [196, 200, 220, 220, 207]), 4.2), (([0, .15, .24, 1], [261.6, 266, 293.7, 293.7]), 4.4), (([0, .1, .55, .66, 1], [220, 220, 220, 174.6, 174.6]), 4.6), (([0, .3, .42, 1], [146.8, 146.8, 110, 110]), 4.6))): save(f'mu_slide_{i + 1}', room(slide(f, T, 50 + i), .5, .3, 7.), q=72)
    for n in ('A5', 'D6', 'Eb6'): save('mu_har_' + n, room(harm(HZ[n], 3., 60), .6, .3 if n != 'A5' else .72, 5.), q=56)

def dread():
    # beds that are barely notes: low strings that beat against themselves; they close on their own tails
    def pad_(ns, T, seed, hi): n = int(T * SR); y = np.zeros((n, 2)); [np.add(y, room(cbp(loop_of(bow(a, b, T + 1.5, .01, .01, k, hi), T, 1.2), 36, hi), 0, p, T, b=0)[:n] * g * (wander(n, seed + i, .35, 1, .22)[:, None]), y) for i, (a, b, k, p, g) in enumerate(ns)]; return y
    save('mu_bed_calm', pad_([('D2', 'C2', 'Sustain1', .4, 1.), ('A2', 'G2', 'Sustain2', .65, .55)], 15., 70, 520), True, q=64)
    save('mu_bed_watch', pad_([('D2', 'C2', 'Sustain2', .35, 1.), ('Eb2', 'C2', 'Sustain1', .6, .8), ('A3', 'A3', 'Sustain1', .8, .10)], 15., 75, 760), True, q=64)
    save('mu_bed_hunt', pad_([('D2', 'C2', 'Sustain1', .4, 1.), ('F2', 'C2', 'Sustain2', .6, .5), ('Ab2', 'G2', 'Sustain1', .7, .4)], 11., 80, 1100), True, q=64)
    def trem(n, b, T, hi, seed): x = bow(n, b, T, .5, .9, 'Sustain2', hi); t = tt(T); r = wander(len(x), seed, -1, 1, 3); return x * (.35 + .65 * np.abs(np.sin(np.pi * (7.3 * t + .4 * r))) ** .7)
    save('mu_trem_D3', room(trem('D3', 'D3', 4.5, 2400, 85), .35, .7, 6.), q=64); save('mu_trem_A3', room(trem('A3', 'A3', 4.5, 2600, 86), .35, .3, 6.), q=64)
    T = 5.5; t = tt(T); x = mix((bow('D3', 'D3', T, .1, .1, 'Sustain1', 3000), 1, 0), (bow('Eb3', 'D3', T, .1, .1, 'Sustain2', 3000), .9, 0), (bow('A3', 'A3', T, .1, .1, 'Sustain1', 3200), .5, 0))[:len(t)]; save('mu_swell', room(fade(norm(x * (t / T) ** 2.6 + .2 * norm(bp(noise(len(t), 88), 200, 2600), 0) * .1 * (t / T) ** 4, 0), .02, .05), .4, .5, 7.5), q=72)
    for i, (f, T) in enumerate(((44, .8), (52, .6), (38, 1.))): save(f'mu_drum_{i + 1}', room(drum(f, T, 90 + i), .22, .5, 1.8, HS, b=.8), q=64)
    for i, k in enumerate(('wm_wood14', 'wm_wood17', 'mw_woodhit06')): save(f'mu_tick_{i + 1}', room(one(k, 0, .15, 400, 6000, p=.8 + .1 * i), .3, .3 + .2 * i, .9, HS, b=.4), q=56)
    for n, b in (('D2', 'C2'), ('F2', 'C2'), ('Eb2', 'C2'), ('A2', 'G2')): save('mu_stab_' + n, room(stab(n, b, .9), .26, .42, 1.9, HS, b=.9), q=64)
    save('mu_plk_D2', room(fade(norm(bp(cel('D2', 'Pluck1', 'C2'), 36, 1400), 0)[:int(2 * SR)], .001, .9), .4, .5, 3.6), q=56)

def stings():
    def place(T, *ev): n = int(T * SR); y = np.zeros((n, 2)); [np.add(y[int(t * SR):int(t * SR) + len(x)], x[:n - int(t * SR)] * g, y[int(t * SR):int(t * SR) + len(x)]) for t, x, g in ev]; return fade(y, .01, 2.)
    g = lambda n, v=0: room(pluck(HZ[n], 4., .17, .55, 100 + v), .4, .36, 6.) * .5; b = lambda n, base, T, *a: room(bow(n, base, T, *a), .5, .6) * 1.6; p = lambda n: room(pno(HZ[n], 5, .4), .45, .68, 6.5) * .4
    save('sting_done', place(10, (0, b('D2', 'C2', 8, 1.2, 4), 1), (.2, b('A2', 'G2', 8, 2, 4), .6), (.6, g('D3'), 1), (1.2, g('A3', 1), .9), (1.8, g('D4', 2), .9), (3.2, g('G3', 3), .8), (3.8, g('A3', 4), .8), (5.2, p('D4'), .7)), q=80)
    save('sting_lost', place(9, (0, room(stab('D2', 'C2', 1.6), .5, .4), 1), (0, room(drum(40, 1.), .4, .5), .9), (.1, b('D2', 'C2', 7, .6, 5), .8), (.8, b('Eb2', 'C2', 6, 2, 4), .5), (2.4, room(slide(([0, .3, .42, 1], [146.8, 146.8, 110, 110]), 4.6, 53), .5, .3, 6.), .3)), q=80)
    save('sting_seen', place(3.6, (0, room(stab('D2', 'C2', 1.4), .4, .4), .8), (0, room(stab('Eb3', 'D3', 1.), .4, .6), .4), (0, room(drum(46, .8), .3, .5), .7), (.05, room(harm(HZ['Eb6'], 2.6, 61), .6, .7), .22)), q=72)
    save('sting_night', place(9, (0, b('D2', 'C2', 7, 2, 4), .8), (1.4, room(slide(([0, .1, .55, .66, 1], [220, 220, 220, 174.6, 174.6]), 4.6, 54), .5, .3, 7.), .35), (4.2, g('D3', 5), .6)), q=72)

if __name__ == '__main__':
    print({k: round(1200 * np.log2(f0(k) / HZ[k[4:6]]), 1) for k in ('cel_C2_Sustain1', 'cel_C2_Sustain2', 'cel_G2_Sustain1', 'cel_G2_Sustain2', 'cel_D3_Sustain1', 'cel_D3_Sustain2', 'cel_A3_Sustain1', 'cel_A3_Sustain2', 'cel_C2_Sforzando1', 'cel_D3_Sforzando1')})
    want = sys.argv[1:] or ['notes', 'dread', 'stings']
    for w in want: globals()[w](); print(w, 'ok', len(META), flush=True)
    flush('music' if not sys.argv[1:] else 'music_' + '_'.join(want))
