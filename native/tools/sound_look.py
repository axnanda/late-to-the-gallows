#!/usr/bin/env python3
"""Measures bangs in recordings of the game:  python3 tools/sound_look.py a.wav [b.wav ...] [--at=3.0,6.5]
Per bang: peak, loudest 100 ms (K-weighted, ITU-R BS.1770), what was there before, rise, crest of the first 100 ms, share of bands in the first 200 ms, tail until 30 dB below, what a small TV speaker leaves of it"""
import sys, numpy as np
from scipy import signal as S
from scipy.io import wavfile
SR = 48000
def kw(x):
    b1, a1 = [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, .73248077421585]; b2, a2 = [1, -2, 1], [1, -1.99004745483398, .99007225036621]
    return S.lfilter(b2, a2, S.lfilter(b1, a1, x, axis=0), axis=0)
def loud(x, w=.1):
    y = (kw(x) ** 2).sum(1); k = int(w * SR); c = np.concatenate([[0], np.cumsum(np.pad(y, (0, k)))]); return -.691 + 10 * np.log10(np.maximum(1e-12, (c[k:] - c[:-k]) / k))
def tv(x): return S.sosfilt(S.butter(4, 170, 'high', fs=SR, output='sos'), x, axis=0)     # a flat television: nothing below 170 Hz
def bangs(x, gap=1.2):
    l = loud(x, .02); out = []; i = SR // 4
    while i < len(l):
        if l[i] > -26 and l[i] > np.median(l[max(0, i - SR // 2):i]) + 12: out.append(i / SR); i += int(gap * SR)
        else: i += 240
    return out
def one(x, t):
    a = max(0, int((t - .05) * SR)); m = np.abs(x[a:a + int(.35 * SR)]).max(1); pk = m.max(); top = int(np.argmax(m > pk * .7)); q = m[max(0, top - 960):top + 1][::-1]; quiet = np.convolve(q > pk * .1, np.ones(48), 'valid') == 0; on = a + top - (int(np.argmax(quiet)) if quiet.any() else len(q) - 1); p90 = a + top; e = min(len(x), on + int(3.4 * SR)); y = x[on:e]; before = x[max(0, on - SR // 2):max(1, on - SR // 50)]
    f = np.fft.rfftfreq(SR // 5, 1 / SR); X = (np.abs(np.fft.rfft(np.pad(y[:SR // 5], ((0, max(0, SR // 5 - len(y))), (0, 0))), axis=0)) ** 2).sum(1); T = X.sum(); band = lambda lo, hi: 10 * np.log10(X[(f >= lo) & (f < hi)].sum() / T + 1e-9)
    l = loud(y, .05); L = l.max(); base = np.median(loud(before, .05)) if len(before) > 4800 else -70; below = np.where(l < L - 30)[0]; tail = below[0] / SR if len(below) else 9.9; l60 = np.where(l < max(L - 50, base + 3))[0]; full = l60[0] / SR if len(l60) else 9.9
    r = np.sqrt((y[:SR // 10] ** 2).mean()); 
    return dict(peak=20 * np.log10(pk + 1e-9), fast=loud(y).max(), tv=loud(tv(x[max(0, on - 4800):e])).max(), before=base, rise=(p90 - on) / SR * 1e3, crest=20 * np.log10(pk / r), lt60=band(0, 60), sub=band(0, 120), body=band(80, 200), mid=band(200, 2000), top=band(2000, 24000), t20=(np.where(l < L - 20)[0][:1].tolist() or [9.9 * SR])[0] / SR, t30=tail, all=full, clip=int((np.abs(y) > .985).sum()))
if __name__ == '__main__':
    at = [a for a in sys.argv[1:] if a.startswith('--at=')]; files = [a for a in sys.argv[1:] if not a.startswith('--')]; print('file               at  ' + ''.join(f'{k:>7}' for k in ('peak', 'fast', 'tv', 'before', 'rise', 'crest', '<60', '<120', '80-200', '-2k', '>2k', 't20', 't30', 'all', 'clip')))
    for n in files:
        r, x = wavfile.read(n); x = x.astype(np.float64); x = x / 32768 if x.max() > 2 or x.min() < -2 else x; x = x if x.ndim > 1 else np.stack([x, x], 1); x = x if r == SR else S.resample_poly(x, SR // 100, r // 100, axis=0)
        for t in ([float(v) for v in at[0][5:].split(',')] if at else bangs(x)): print(f"{n.split('/')[-1][:-4]:<16}{t:6.2f} " + ''.join(f'{v:7.1f}' if k not in ('t20', 't30', 'all') else f'{v:7.2f}' for k, v in one(x, t).items()))
