# Reads the packed files back and measures them: loop seams, clipping, silence, clicks at the ends. Prints only what looks wrong.
import sys, json, subprocess, re; sys.path.insert(0, __file__.rsplit('/', 1)[0])
import numpy as np; from concurrent.futures import ThreadPoolExecutor
from lib import SR, lin
try: from lib import FF
except ImportError: FF = 'ffmpeg'
A = sys.argv[1]; J = json.load(open(f'{A}/bank.json')); D = [open(f'{A}/{p[0]}', 'rb').read() for p in J['packs']]; only = sys.argv[2] if len(sys.argv) > 2 else ''
def dec(b): r = subprocess.run([FF, '-v', 'error', '-i', '-', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], input=b, capture_output=True); return np.frombuffer(r.stdout, np.float32).reshape(-1, 2).astype(float)
def look(it):
    n, (p, o, l, loop, lev) = it; x = dec(D[p][o:o + l]); bad = []; pk = np.abs(x).max() if len(x) else 0
    if pk < .2 or pk > 1.12: bad.append(f'peak {pk:.2f}')
    if loop:
        a, b = int(.07 * SR), int((.07 + loop) * SR)
        if b >= len(x): return n, ['loop runs past the end'], 0
        w = int(.004 * SR); d = np.abs(np.diff(x[:, 0])); step = abs(x[b - 1, 0] - x[a, 0]); usual = np.percentile(d, 99.5) + 1e-6; r = lambda i: np.sqrt((x[max(0, i):i + int(.06 * SR)] ** 2).mean()) + 1e-6
        before, after = r(b - int(.06 * SR)), r(a); jump = 20 * np.log10(after / before); same = np.abs(x[b - w:b] - x[a - w:a]).max() / (np.abs(x[a - w:a]).max() + 1e-3) if a > w else 0
        if step > usual * 1.6: bad.append(f'seam step {step / usual:.1f} x usual')
        lev50 = [20 * np.log10(r(i)) for i in range(0, len(x) - int(.06 * SR), int(.06 * SR))]; sway = np.percentile(np.abs(np.diff(lev50)), 97)
        if abs(jump) > max(3, sway * 1.3): bad.append(f'seam jump {jump:.1f} dB (usual {sway:.1f})')
    else:
        end = np.abs(x[-int(.004 * SR):]).max() / max(pk, 1e-6); i = np.argmax(np.abs(x).max(1) > pk * .012)
        if end > .03: bad.append(f'ends at {20 * np.log10(end):.0f} dB')
        if i / SR > .088: bad.append(f'starts late {i / SR * 1000:.0f} ms')
    return n, bad, len(x) / SR
with ThreadPoolExecutor(2) as P: R = list(P.map(look, [(k, v) for k, v in J['sounds'].items() if only in k]))
print(len(R), 'sounds', round(sum(r[2] for r in R)), 's'); [print(' ', n, '; '.join(b)) for n, b, _ in R if b]
