#!/usr/bin/env python3
"""The bangs of the game, made anew from the raw recordings:   python3 tools/sound_guns.py RAW_FOLDER OUT_FOLDER [part of a name ...]
RAW_FOLDER holds the takes of The Free Firearm Sound Library (CC0 1.0, letters and numbers as there: W_26.wav). Writes OUT_FOLDER/<name>.flac, 48 kHz; tools/sound_guns.py --pack OUT_FOLDER data/sound
puts them together as data/sound/live.bin and live.json, which tools/cook_sound.py takes instead of the takes of the same family in assets/audio. A development tool, not part of the build.

How a take is built. A close microphone gives 5 ms of bang and then almost nothing; an ear next to the gun hears far more, because it is tired by the bang and because the air, the ground and the shooter's chest move. So:
  edge    the first 4 ms exactly as recorded. Nothing is pressed here; it alone reaches full scale
  body    the same recording, but its loudness is led along a drawn line, in three bands (low dies slowly, high quickly). The grain stays that of the recording, there is no clipping
  push    air: a falling tone with its overtones, so that a television without a woofer still has it
  action  the working parts
and separately the tail (what valley and wood give back), from recordings made 50 m and further away, so that the game can lay the right one behind the shot."""
import json, os, struct, subprocess, sys, functools
import numpy as np
from scipy import signal as S
SR = 48000
RAW = ''
lin = lambda d: 10 ** (np.asarray(d, float) / 20)
db = lambda x: 20 * np.log10(np.maximum(x, 1e-9))
def flt(x, lo=None, hi=None, o=2):
    for f, k in ((lo, 'high'), (hi, 'low')):
        if f and f < SR * .49: x = S.sosfilt(S.butter(o, f, k, fs=SR, output='sos'), x, axis=0)
    return x
def zero(x, lo=None, hi=None, o=2):        # the same without moving anything in time
    for f, k in ((lo, 'high'), (hi, 'low')):
        if f: x = S.sosfiltfilt(S.butter(o, f, k, fs=SR, output='sos'), x, axis=0)
    return x
def bell(x, f, g, q=1.):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); b = np.array([1 + al * A, -2 * np.cos(w), 1 - al * A]); a = np.array([1 + al / A, -2 * np.cos(w), 1 - al / A]); return S.lfilter(b / a[0], a / a[0], x, axis=0)
@functools.lru_cache(maxsize=12)
def raw(k):
    x = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{RAW}/{k}.wav', '-ar', str(SR), '-ac', '2', '-f', 'f32le', '-'], capture_output=True, check=True).stdout, '<f4').reshape(-1, 2).astype(float)
    m = np.abs(x).max(1); h = 240; e = np.array([m[j:j + h].max() for j in range(0, len(m) - h, h)]); on = []; j = 1; top = e.max()
    while j < len(e):
        if e[j] > .25 * top and e[j] > 6 * np.median(e[max(0, j - 20):j] + 1e-6): on.append(j * h); j += int(1.2 * SR / h)
        else: j += 1
    return x, on
def cut(k, i=0, secs=1., pre=.001, thr=.1):
    """from the sample where bang number i of the recording begins; full scale = its peak"""
    x, on = raw(k); a = max(0, on[i % len(on)] - 480); q = np.abs(x[a:a + SR // 4]).max(1); s = a + int(np.argmax(q > thr * q.max())); y = x[max(0, s - int(pre * SR)):s + int(secs * SR)]; y = np.pad(y, ((0, max(0, int((secs + pre) * SR) - len(y))), (0, 0))); return y / np.abs(y).max()
def speed(x, r):                           # slower = lower and bigger
    n = int(len(x) / r); i = np.arange(n) * r; x = zero(x, None, SR / 2 / r * .9, 4) if r > 1.02 else x; return np.stack([np.interp(i, np.arange(len(x)), x[:, c]) for c in (0, 1)], 1)
def level(x, ms=3.):                       # loudness from moment to moment, looks both ways
    k = max(8, int(ms * .001 * SR)); w = np.hanning(k + 2)[1:-1]; return np.sqrt(np.maximum(S.fftconvolve((x ** 2).mean(1), w / w.sum(), 'same'), 1e-14))
def lead(x, line, keep=.004, most=34., firm=.85, ms=6.):
    """leads the loudness of x along line = [(ms, dB)...]; the first keep seconds stay as they are"""
    t = np.arange(len(x)) / SR * 1e3; want = np.interp(np.log(t + 1), np.log(np.array([p[0] for p in line]) + 1.), [p[1] for p in line]); g = np.clip((want - db(level(x, ms))) * firm, -40, most); k = max(8, int(ms * .001 * SR)); w = np.hanning(k + 2)[1:-1]; g = S.fftconvolve(np.pad(g, k, mode='edge'), w / w.sum(), 'same')[k:-k]
    blend = np.clip((np.arange(len(x)) - keep * SR) / (.004 * SR), 0, 1); return x * lin(g * blend)[:, None]
def body(x, low, mid, top, f=(190, 2200), keep=.004):
    a = zero(x, None, f[0]); c = zero(x, f[1]); b = x - a - c; return lead(a, low, keep * 2, 30, .8, 14) + lead(b, mid, keep, 34, .85, 5) + lead(c, top, keep, 34, .85, 4)
def push(f0, f1, secs, bend, drive=1.6, seed=0):
    """a shove of air: more noise than tone (a pure tone is a drum), falling from f0 to f1, pressed so that it grows overtones; both ears almost the same"""
    n = int(secs * SR); t = np.arange(n) / SR; f = f1 + (f0 - f1) * np.exp(-t * bend); y = np.sin(2 * np.pi * np.cumsum(f) / SR + .5); e = (1 - np.exp(-t / .0011)) * np.exp(-t * 5.2 / secs); y = np.tanh(y * e * drive) / np.tanh(drive); r = np.random.default_rng(seed); w = r.standard_normal((n + 4800, 2)); w[:, 1] = w[:, 0] * .8 + w[:, 1] * .6; w = flt(w, f1 * .9, f0 * 1.6)[4800:]; w /= np.abs(w[:n // 3]).max(); y = y[:, None] * .5 + np.tanh(w * 1.6) * (e ** 1.1)[:, None] * .8; y *= np.linspace(1, 0, n)[:, None] ** .4; return y / np.abs(y).max()
def ends(x, a=.0002, b=.08):
    x = x.copy(); n = max(1, int(a * SR)); x[:n] *= np.linspace(0, 1, n)[:, None]; m = min(len(x), int(b * SR)); x[-m:] *= (np.cos(np.linspace(0, np.pi, m)) * .5 + .5)[:, None]; return x
def lay(secs, *parts):                     # (sound, gain, begins at s)
    y = np.zeros((int(secs * SR), 2))
    for x, g, t in parts: i = int(t * SR); m = min(len(x), len(y) - i); y[i:i + m] += x[:m] * g
    return y
def kw(x):
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585]; b2, a2 = [1, -2, 1], [1, -1.99004745483398, .99007225036621]; return S.lfilter(b2, a2, S.lfilter(b1, a1, x, axis=0), axis=0)
def fast(x, w=.1): y = (kw(x) ** 2).sum(1); k = int(w * SR); c = np.concatenate([[0], np.cumsum(np.pad(y, (0, k)))]); return -.691 + 10 * np.log10(((c[k:] - c[:-k]) / k).max() + 1e-12)
CEIL = [(0, 0), (3, 0), (5, -2), (18, -2.5), (45, -4), (100, -7), (200, -12), (420, -23), (900, -40)]
def finish(x, stretch=1.):
    """a ceiling that falls: the edge touches full scale, the body lies 3 to 6 dB below, and so on. Held by a gain that looks ahead 3 ms, never by clipping"""
    from scipy.ndimage import minimum_filter1d
    x = flt(x, 30); m = np.abs(x).max(1); pk = m[:int(.003 * SR)].max(); x = x / pk; m = m / pk; t = np.arange(len(m)) / SR * 1e3 / stretch; lim = lin(np.interp(t, [q[0] for q in CEIL], [q[1] for q in CEIL])); k = 288; g = minimum_filter1d(np.minimum(1, lim / np.maximum(m, 1e-9)), k); w = np.hanning(k // 2 + 2)[1:-1]; g = np.minimum(S.fftconvolve(np.pad(g, k, mode='edge'), w / w.sum(), 'same')[k:-k], np.minimum(1, lim / np.maximum(m, 1e-9)) * 1.12); return x * g[:, None]

DONE = {}; ROWS = {}
def save(name, x): x = x * lin(-.3) / max(np.abs(x).max(), 1e-9); DONE[name] = x; return x
WANT = []
def wanted(n): return not WANT or any(w in n for w in WANT)

# ---- the guns. near: takes at the gun; far: a second perspective laid under it for width; lines in dB below the edge
LOW = {'big': [(0, -8), (12, -8), (60, -10), (180, -19), (420, -36), (800, -60)], 'mid': [(0, -9), (10, -9), (45, -12), (130, -22), (300, -40), (600, -62)], 'small': [(0, -12), (8, -12), (30, -16), (90, -27), (220, -46), (500, -66)]}
MID = {'big': [(0, -5), (8, -7), (35, -10), (90, -16), (220, -26), (450, -38), (900, -62)], 'mid': [(0, -5), (7, -7), (28, -11), (75, -18), (180, -29), (380, -42), (700, -64)], 'small': [(0, -6), (6, -9), (20, -15), (60, -25), (150, -38), (300, -52), (500, -66)]}
TOP = {'big': [(0, -9), (6, -11), (25, -16), (70, -24), (180, -36), (400, -50), (900, -72)], 'mid': [(0, -8), (5, -10), (20, -16), (55, -25), (150, -38), (330, -54), (700, -74)], 'small': [(0, -8), (4, -11), (15, -20), (45, -31), (120, -45), (300, -62), (500, -74)]}
def clack(k, i, lo=500, hi=9000, secs=.12):   # one move of the working parts, out of a recording of the action
    x, _ = raw(k); e = level(x, 4); h = 480; q = e[::h]; order = [j for j in S.find_peaks(q, height=q.max() * .25, distance=20)[0]]; j = order[i % len(order)] * h; a = max(0, j - int(.02 * SR)); y = flt(x[a:a + int(secs * SR)], lo, hi); y = ends(y, .003, secs * .6); return y / np.abs(y).max()
def shot(name, takes, size, f, secs=.62, air=.5, act=(), actGain=.12, slow=1., tilt=(), wide=.35, low=0., mid=0., top=0., extra=None, stretch=1.):
    if not wanted(name): return
    n = len(takes)
    for i, (k, j) in enumerate(takes):
        r = np.random.default_rng(abs(hash_(name)) + i); x = cut(k, j, secs + .3); o = cut(*takes[(i + 1) % n], secs + .3); x = speed(x, slow * r.uniform(.985, 1.015)); o = speed(o, slow * r.uniform(.95, 1.02)); L, M, T = ([(a, b + d) for a, b in q[size]] for q, d in ((LOW, low), (MID, mid), (TOP, top)))
        y = body(x, L, M, T); second = body(o, L, M, T); second = second[:, ::-1] * np.clip(np.arange(len(second)) / (.006 * SR), 0, 1)[:, None]   # a second take, sides changed, comes in after the edge: wide, and never twice the same
        p = push(f[0] * r.uniform(.96, 1.04), f[1], f[2], f[3], f[4] if len(f) > 4 else 1.7, 7 * i + 1); parts = [(y, 1, 0), (second, wide * r.uniform(.8, 1.15), 0), (p, air * r.uniform(.94, 1.06), .0012)]
        if act: parts.append((act[i % len(act)], actGain * r.uniform(.8, 1.2), r.uniform(.036, .046)))
        if extra: parts += extra(i, r)
        z = lay(secs, *parts)
        for b in tilt: z = bell(z, *b)
        save(f'{name}_{i + 1}', ends(finish(z, stretch), .0001, .16))
def hash_(s):
    h = 7
    for c in s: h = (h * 131 + ord(c)) % 100003
    return h
TV = (260, 2.5, .9); NEAR = (3200, 4, .7)     # what a television can play of the shove; what makes it close
def shots():
    bcg = [clack('D_12', 0), clack('D_11', 0), clack('D_13', 0), clack('D_13', 1)] if wanted('shot_') else []
    shot('shot_bolt', [('W_26', 0), ('W_28', 0), ('W_26', 1), ('B_17', 0), ('W_28', 1), ('B_17', 1)], 'big', (190, 50, .30, 24, 2.2), .7, .66, tilt=(TV, NEAR), low=2, mid=3, top=3, stretch=1.2)
    shot('shot_lever', [('I_19', 0), ('I_21', 0), ('I_19', 1), ('L_20', 0), ('L_22', 0)], 'big', (205, 58, .24, 26, 2.), .62, .58, tilt=(TV, (900, 2, .9), (3200, 2, .8)), mid=2)
    shot('shot_dmr', [('M_22', 0), ('M_20', 0), ('M_22', 1), ('M_20', 1), ('M_22', 2)], 'mid', (200, 54, .26, 26, 2.2), .62, .58, act=[speed(b, .88) for b in bcg], actGain=.10, tilt=(TV, (3200, 2, .8)), mid=2, top=1)
    shot('shot_smart', [('D_27', 0), ('D_29', 0), ('D_27', 1), ('D_29', 1), ('D_27', 2)], 'mid', (235, 72, .17, 34, 2.), .5, .56, act=bcg, actGain=.13, tilt=(TV, (3800, 4, .7)), mid=2, top=3, stretch=.8)
    shot('shot_machine', [('C_39', 0), ('C_39', 1), ('C_39', 2), ('C_39', 3), ('U_15', 0), ('U_15', 1)], 'mid', (215, 62, .20, 30, 2.4), .5, .58, act=[speed(b, .72) for b in bcg], actGain=.2, tilt=(TV, (900, 2, 1.2), (3000, 2, .8)), mid=2, top=2, stretch=.8)
    shot('shot_belt', [('M_22', 0), ('C_39', 1), ('M_22', 2), ('C_39', 3), ('M_20', 1), ('U_15', 2)], 'mid', (195, 54, .22, 28, 2.6), .55, .64, act=[speed(b, .66) for b in bcg], actGain=.18, slow=.94, tilt=(TV, NEAR), low=1, mid=2, top=2, stretch=.9)
    shot('shot_pump', [('O_18', 0), ('H_18', 0), ('O_20', 0), ('K_19', 0), ('H_20', 0), ('O_18', 1)], 'big', (170, 44, .32, 20, 2.6), .7, .74, slow=.95, tilt=(TV, (520, 2, .9), (2600, 3, .8)), low=2, mid=3, top=1, stretch=1.2)
    shot('shot_dshot', [('N_28', 0), ('K_19', 1), ('N_30', 0), ('N_28', 1), ('K_19', 0)], 'big', (180, 50, .26, 24, 2.4), .62, .6, act=[speed(b, .8) for b in bcg], actGain=.14, tilt=(TV, (4200, 4, .8)), low=1, mid=2, top=4)
    shot('shot_revolver', [('V_24', 0), ('V_26', 0), ('V_24', 1), ('A_35', 0), ('V_26', 1)], 'mid', (240, 80, .16, 32, 2.), .5, .56, slow=.93, tilt=(TV, (1500, 2, .9)), mid=2, top=2, stretch=.8)
    # a can takes the edge and the low push off and leaves gas, the working parts and the crack of the bullet itself
    crackle = lambda i, r: [(ends(flt(cut('D_27', i, .05), 1200), .0001, .04), 1.1 * r.uniform(.9, 1.1), 0)]
    shot('shot_m4', [('T_29', 0), ('T_31', 0), ('T_29', 1), ('T_31', 1), ('T_29', 1)], 'mid', (230, 92, .11, 40, 2.), .42, .66, act=bcg, actGain=.42, tilt=((300, 3, .8), (1300, 4, .7)), mid=1, top=2, extra=crackle, stretch=.6)
    shot('shot_hush', [('T_29', 0), ('T_31', 0), ('T_29', 1), ('T_31', 1)], 'small', (200, 84, .10, 40, 1.8), .36, .42, act=[speed(b, .92) for b in bcg], actGain=.5, slow=.8, tilt=((320, 3, .8), (1300, 5, .7), (8000, -6, .6)), mid=3, top=1, stretch=.6)
    shot('shot_pistol', [('X_43', 0), ('X_45', 0), ('X_43', 1), ('X_45', 1)], 'small', (240, 105, .08, 44, 1.8), .32, .36, act=[speed(b, 1.18) for b in bcg], actGain=.6, slow=.88, tilt=((340, 3, .8), (1500, 5, .7), (8000, -5, .6)), mid=3, top=2, stretch=.5)
    # the 20 and the fifty: a rifle an octave lower, a second shove 14 ms later (gas thrown back by the brake), and a receiver that sings
    def heavy(f, s): return lambda i, r: [(speed(body(cut('W_26' if i % 2 else 'B_17', i, 1.3), LOW['big'], MID['big'], TOP['big']), s), .8, .013), (push(f, 34, .5, 11, 3, 90 + i), .55, .016), (body(cut('W_28', i, 1.3), LOW['mid'], MID['big'], TOP['big']), .6, .001), (ends(ring(208 + 7 * i, 1.0), .001, .4), .05, .004)]
    shot('shot_at20', [('W_28', 0), ('B_17', 0), ('W_28', 1), ('W_26', 0)], 'big', (150, 40, .55, 13, 3.2), 1.2, .6, slow=.66, tilt=(TV, NEAR, (700, 2, .9)), low=3, mid=3, top=4, extra=heavy(110, .55), stretch=2.2)
    shot('shot_fifty', [('B_17', 1), ('W_28', 0), ('W_26', 1), ('B_17', 0)], 'big', (165, 44, .42, 16, 3.), .95, .58, slow=.78, tilt=(TV, NEAR), low=2, mid=3, top=4, extra=heavy(125, .68), stretch=1.7)
    if wanted('shot_pipe'):                # the rocket leaves: a thump, then gas tearing away
        for i in range(2): g = np.random.default_rng(50 + i).standard_normal((int(1.1 * SR), 2)); t = np.arange(len(g)) / SR; g = flt(g, 160, 3800) * (np.exp(-t * 4.2) * (1 - np.exp(-t / .02)))[:, None]; g /= np.abs(g).max(); save(f'shot_pipe_{i + 1}', ends(finish(lay(1.2, (speed(body(cut('W_28', i, .9), LOW['big'], MID['big'], TOP['big']), .6), 1, 0), (push(150, 40, .5, 12, 3, i), .6, .001), (g, .6, .004)), 3), .0001, .4))
def ring(f0, secs): t = np.arange(int(secs * SR)) / SR; y = sum(np.sin(2 * np.pi * f0 * b * t + b) * np.exp(-t * (6 + 5 * n)) / (n + 1) for n, b in enumerate((1, 2.756, 5.404, 8.933))); return np.stack([y, np.roll(y, 9)], 1) / 2
# ---- what the place gives back. Recorded at 50 to 200 m; the shot itself is taken off the front
def tail(name, takes, line, secs, slow=1., skip=.05, lo=70, hi=None, tilt=(), firm=.72):
    if not wanted(name): return
    for i, (k, j) in enumerate(takes):
        x = cut(k, j, secs + skip + .1); x = speed(x, slow)[int(skip * SR):int((skip + secs) * SR)]; x = flt(x, lo, hi, 1); n = len(x) // 3
        a = zero(x, None, 300); c = zero(x, 2500); b = x - a - c; y = lead(a, line, 0, 46, firm, 40) + lead(b, line, 0, 46, firm, 30) + lead(c, [(t, d - 7 - t / 90) for t, d in line], 0, 40, firm, 30)
        for q in tilt: y = bell(y, *q)
        save(f'{name}_{i + 1}', ends(y / np.abs(y).max(), .012, secs * .45))
def tails():
    L = [(0, -12), (60, -13), (250, -19), (500, -22), (900, -31), (1600, -43), (2600, -56), (4000, -76)]
    tail('tail_rifle', [('W_24', 0), ('W_25', 1), ('B_21', 0), ('W_22', 1), ('B_21', 1)], L, 3.2, tilt=((180, 3, .8),))
    tail('tail_carbine', [('D_25', 0), ('C_31', 0), ('D_25', 1), ('C_31', 1)], [(t * .8, d) for t, d in L], 2.4, tilt=((220, 2, .8),))
    tail('tail_shotgun', [('O_14', 0), ('H_15', 0), ('O_15', 1), ('H_15', 1)], L, 2.9, slow=.95, tilt=((150, 4, .8),))
    tail('tail_pistol', [('V_22', 0), ('V_21', 0), ('V_22', 1)], [(t * .7, d) for t, d in L], 2.0)
    tail('tail_big', [('W_25', 0), ('B_21', 0), ('W_24', 1)], [(t * 1.5, d) for t, d in L], 4.4, slow=.7, lo=36, tilt=((90, 5, .8),))
    tail('tail_quiet', [('T_20', 0), ('T_22', 0), ('T_20', 1)], [(t * .5, d - 4) for t, d in L], 1.0, hi=5000, firm=.6)
# ---- heard from outside: 60 to 250 m with the ground and the trees in it, and beyond the next hill
def air(x, m): n = len(x) * 2; f = np.fft.rfftfreq(n, 1 / SR); a = (f / 1000) ** 1.4 * .0055 * m + (f / 1000) ** .5 * .0035 * m; return np.fft.irfft(np.fft.rfft(x, n, axis=0) * lin(-np.minimum(a, 90))[:, None], n, axis=0)[:len(x)]
def away(name, takes, secs, m, line, slow=1., f=(150, 55, .25, 20), low=.5, tilt=()):
    if not wanted(name): return
    for i, (k, j) in enumerate(takes):
        x = speed(cut(k, j, secs + .2), slow); a = zero(x, None, 250); b = x - a; y = lead(a, line, .006, 40, .75, 25) + lead(b, [(t, d - t / 60) for t, d in line], .004, 40, .75, 10); y = lay(secs, (air(y, m), 1, 0), (push(*f, 1.5, i + 3), .6 * low * np.abs(air(y, m)).max(), .002))
        for q in tilt: y = bell(y, *q)
        save(f'{name}_{i + 1}', ends(y, .0005 if m < 250 else .004, secs * .4))
def distance():
    M = [(0, -6), (15, -9), (60, -14), (180, -21), (500, -27), (1000, -38), (2000, -55), (3000, -72)]; F = [(0, -7), (40, -9), (150, -13), (450, -19), (900, -28), (1800, -42), (3200, -60), (4000, -76)]
    away('mid_rifle', [('W_24', 0), ('W_22', 0), ('B_15', 0), ('W_24', 1)], 2.2, 70, M); away('mid_carbine', [('C_31', 0), ('D_24', 0), ('C_31', 1), ('D_24', 1)], 1.8, 70, M, f=(170, 70, .18, 26), low=.4); away('mid_shotgun', [('H_14', 0), ('O_16', 0), ('K_15', 0)], 2.2, 80, M, .95, (130, 46, .3, 18), .6); away('mid_pistol', [('V_20', 0), ('A_33', 0), ('V_20', 1)], 1.5, 70, M, 1, (180, 80, .14, 28), .35)
    away('mid_at20', [('W_24', 1), ('B_15', 1)], 3.2, 60, M, .62, (100, 32, .5, 11), .9)
    away('far_rifle', [('W_25', 0), ('B_21', 0), ('W_23', 0), ('B_21', 1)], 3.4, 420, F, 1, (110, 46, .4, 12), .45, ((420, 3, .8),)); away('far_carbine', [('D_25', 0), ('C_31', 1), ('D_25', 1)], 2.8, 420, F, 1, (130, 56, .3, 14), .35, ((500, 3, .8),)); away('far_shotgun', [('O_15', 0), ('H_15', 0), ('H_17', 0)], 3.2, 460, F, .92, (100, 42, .45, 11), .5, ((360, 3, .8),)); away('far_at20', [('W_25', 1), ('B_21', 0)], 4.6, 520, F, .6, (78, 30, .7, 8), .7, ((240, 3, .8),))
# ---- a bullet that goes by faster than sound: the microphones stood in front of the guns, the crack comes before the bang
def passes():
    if not wanted('crack'): return
    for i, (k, j) in enumerate([('W_25', 0), ('B_21', 0), ('W_23', 0), ('D_25', 0), ('W_25', 1), ('B_21', 1)]): x = cut(k, j, .5); x = body(x, [(0, -14), (20, -26), (100, -50)], [(0, -6), (4, -10), (18, -20), (70, -30), (200, -44), (400, -64)], [(0, -4), (3, -8), (14, -18), (60, -30), (200, -48), (400, -70)], keep=.002); save(f'crack_{i + 1}', ends(finish(bell(x, 2600, 3, .7), .5), .0001, .2))
def pack(src, out):
    os.makedirs(out, exist_ok=True); at = 0; d = {}; blob = open(os.path.join(out, 'live.bin'), 'wb')
    for f in sorted(os.listdir(src)):
        if f.endswith('.flac'): b = open(os.path.join(src, f), 'rb').read(); d[f[:-5]] = [at, len(b)]; blob.write(b); at += len(b)
    json.dump(d, open(os.path.join(out, 'live.json'), 'w'), indent=0); print(len(d), 'takes', round(at / 1e6, 1), 'MB')
if __name__ == '__main__':
    if sys.argv[1] == '--pack': pack(*sys.argv[2:4]); sys.exit()
    RAW, OUT = sys.argv[1:3]; WANT = sys.argv[3:]; os.makedirs(OUT, exist_ok=True); shots(); tails(); distance(); passes()
    for n, x in DONE.items():
        q = np.clip(np.round(x * 32767 + np.random.default_rng(1).triangular(-1, 0, 1, x.shape) * .7), -32768, 32767).astype('<i2'); subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', str(SR), '-ac', '2', '-i', '-', '-compression_level', '8', f'{OUT}/{n}.flac'], input=q.tobytes(), check=True)
        m = np.abs(x).max(1); f = np.fft.rfftfreq(9600, 1 / SR); X = (np.abs(np.fft.rfft(np.pad(x[:9600], ((0, max(0, 9600 - len(x))), (0, 0))), axis=0)) ** 2).sum(1); T = X.sum(); share = ' '.join(f'{10 * np.log10(X[(f >= a) & (f < b)].sum() / T + 1e-9):6.1f}' for a, b in ((0, 60), (60, 120), (120, 250), (250, 1000), (1000, 4000), (4000, 24000)))
        fam = n.rsplit('_', 1)[0]; row = [len(x) / SR, fast(x), db(m.max() / np.sqrt((x[:4800] ** 2).mean())), fast(flt(x, 170, None, 4))] + [10 * np.log10(X[(f >= a) & (f < b)].sum() / T + 1e-9) for a, b in ((0, 60), (60, 120), (120, 250), (250, 1000), (1000, 4000), (4000, 24000))] + [db(m[int(a * 48):int(b * 48)].max()) if a * 48 < len(m) else -99 for a, b in ((0, 2), (2, 5), (5, 10), (10, 20), (20, 40), (40, 80), (80, 160), (160, 320), (320, 640), (640, 1280), (1280, 2560))]; ROWS.setdefault(fam, []).append(row)
    print('family        takes  secs   fast  crest     tv |   <60  60-120 -250   -1k    -4k    >4k | peak in 0-2 -5 -10 -20 -40 -80 -160 -320 -640 -1280 -2560 ms | fast, from to')
    for k, r in ROWS.items(): v = np.mean(r, 0); print(f'{k:14} {len(r)} ' + ' '.join(f'{q:6.2f}' if i == 0 else f'{q:6.1f}' for i, q in enumerate(v[:4])) + ' | ' + ' '.join(f'{q:6.1f}' for q in v[4:10]) + ' | ' + ' '.join(f'{q:4.0f}' for q in v[10:]) + f' | {min(q[1] for q in r):.1f} {max(q[1] for q in r):.1f}')
