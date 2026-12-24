#!/usr/bin/env python3
"""Records what tools/speech/words.py asks for:  python -I tools/speech/say.py WORKFOLDER [seconds] [part/of parts]
WORKFOLDER holds the voice model (Kokoro 82M, Apache-2.0: kokoro-v1.0.onnx and voices-v1.0.bin of github.com/thewh1teagle/kokoro-onnx, release model-files-v1.0) and gets clips*.bin.
Two steps: the model reads the line in a voice that is a mixture of its styles; then the acting: a vocoder (WORLD, by way of pyworld) takes the voice apart into melody, throat and breath and puts it together again louder, higher, tenser, breathless, frightened, in pain or without any voice at all (whisper).
Nothing of these tools goes into the game, only the sound. What is there already is not made again."""
import ctypes, hashlib, os, re, struct, sys, time
try: import numpy as np
except ImportError: np = None
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import words
RATE = 24000
VOICES = {'dunphy': ({'am_santa': .45, 'am_michael': .55}, .94, .97, 1.), 'brandt': ({'am_onyx': .7, 'am_adam': .3}, .97, 1.0, .5), 'amsden': ({'am_liam': .55, 'am_echo': .45}, 1.05, 1.1, 0), 'pell': ({'am_fenrir': .75, 'am_onyx': .25}, .98, 1.04, 0),
          'ortiz': ({'af_sarah': .5, 'af_kore': .35, 'af_nicole': .15}, .96, 1.07, 0), 'rusk': ({'am_michael': .5, 'bm_george': .3, 'am_adam': .2}, .93, .98, 0), 'colby': ({'af_heart': .6, 'af_nova': .4}, 1.0, 1.05, 0), 'moody': ({'am_puck': .65, 'am_michael': .35}, 1.0, 1.05, 0),
          'warden': ({'am_michael': .3, 'af_heart': .3, 'bm_george': .2, 'bf_emma': .2}, 1.0, .95, 0)}     # styles, pitch, quickness, how much of an old Yankee
WOMEN = ('ortiz', 'colby')
#        quick  pitch  melody  tilt dB  breath  shake  rough  level
HOW = {'t': (1.08, 1.0, 1.05, 0, 0, 0, 0, 1), 'c': (1.13, 1.03, 1.05, 1.5, .05, 0, 0, 1), 'm': (1.0, .96, .85, -3, .12, 0, 0, .8), 'w': (.95, 1, 1, 0, 1, 0, 0, .6), 'f': (1.12, 1.09, 1.15, -2, .3, .025, 0, .75),
       'r': (1.1, 1.14, 1.12, 5, 0, 0, .05, 1.2), 's': (1.1, 1.36, 1.22, 9, 0, .008, .16, 1.6), 'p': (1.02, 1.16, 1.25, 3, .25, .05, .2, 1.2), 'b': (1.05, 1.05, 1.1, 1, .35, .015, .05, 1), 'h': (1, 1, .62, 1, 0, 0, 0, 1), 'x': (1.08, 1, 1, 1, 0, 0, 0, 1)}
def yankee(p, k):
    """the r after a vowel goes, the way it goes in the north-east"""
    V = 'aeiouæɑɐɒɔəɛɜɪʊʌɚᵻ'
    if k >= 1: p = re.sub(r'ɑːɹ(?!\s?[ˈˌ]?[' + V + '])', 'aː', p)
    p = re.sub(r'ɚ(?!\s?[ˈˌ]?[' + V + '])', 'ə', p); p = re.sub(r'(oː|ɔː)ɹ(?!\s?[ˈˌ]?[' + V + '])', 'ɔːə', p)
    if k >= 1: p = re.sub(r'ɛɹ(?!\s?[ˈˌ]?[' + V + '])', 'ɛə', p); p = re.sub(r'ɪɹ(?!\s?[ˈˌ]?[' + V + '])', 'iə', p)
    return p
def spell(t):
    t = t.replace('WARDEN', 'Warden').replace('"', '').replace("Goddamn", "Goddam").replace("goddamn", "goddam"); return re.sub(r"\boh-four\b", "oh four", t)
def breath(rng, seconds, in_):
    import scipy.signal as S
    n = int(seconds * RATE); x = rng.normal(size=n); a = S.sosfilt(S.butter(2, [500, 3200] if in_ else [250, 2200], 'band', fs=RATE, output='sos'), x) + .5 * S.sosfilt(S.butter(2, [1500, 1900] if in_ else [900, 1300], 'band', fs=RATE, output='sos'), x)
    t = np.linspace(0, 1, n); e = np.sin(np.pi * t ** (.6 if in_ else .35)) ** 1.5; a = a * e; return a / (np.abs(a).max() + 1e-9)
def act(x, voice, how, seed):
    import pyworld as pw, scipy.signal as S, scipy.ndimage as I
    rng = np.random.default_rng(seed); quick, pitch, melody, tilt, br, shake, rough, level = HOW[how]; throat = VOICES[voice][1] * rng.uniform(.99, 1.01)      # a longer or shorter throat: melody and vowels together, by playing it slower or quicker (read() speaks that much quicker or slower)
    if how == 's' and voice in WOMEN: pitch *= .9
    x = x.astype(np.float64); at = np.arange(0, len(x) - 1, throat); x = np.interp(at, np.arange(len(x)), x) if abs(throat - 1) < .004 else S.resample(np.pad(x, 256), int((len(x) + 512) / throat))[int(256 / throat):-int(256 / throat)]
    if how not in 'tcx':                                         # who just talks keeps his own voice whole
        f0, t = pw.dio(x, RATE, f0_floor=60, f0_ceil=420, frame_period=5); f0 = pw.stonemask(x, f0, t, RATE); sp = pw.cheaptrick(x, f0, t, RATE); ap = pw.d4c(x, f0, t, RATE); f = np.linspace(0, RATE / 2, sp.shape[1]); v = f0 > 0
        if v.any():
            m = np.exp(np.log(f0[v]).mean()); k = pitch * (f0 / m + 1e-9) ** (melody - 1); wob = np.interp(np.arange(len(f0)), np.arange(0, len(f0) + 40, 1), 1 + shake * (np.sin(2 * np.pi * rng.uniform(5, 6.5) * np.arange(0, len(f0) + 40) * .005 + rng.uniform(0, 6)) + .7 * I.gaussian_filter1d(rng.normal(size=len(f0) + 40), 6) * 3))
            f0 = np.where(v, f0 * k * wob * (1 + rough * .12 * I.gaussian_filter1d(rng.normal(size=len(f0)), .8)), 0)
        if tilt: g = np.interp(f, [0, 250, 600, 1500, 3200, 5000, 12000], np.array([-.55, -.35, 0, .6, 1, .75, .45]) * tilt); sp = sp * 10 ** (g / 10)
        if how in 'sr' : # the mouth opens wider: the first formant goes up, the throat gets shorter
            q = 1.09 if how == 's' else 1.04; w = np.interp(f, [0, 200, 900, 2500, 12000], [0, 200 / q ** .3, 900 / q, 2500 / q ** .4, 12000]); sp = np.stack([np.interp(w, f, r) for r in sp])
        if how == 'w': f0[:] = 0; ap[:] = 1; g = np.interp(f, [0, 200, 700, 2000, 5000, 12000], [-30, -20, -6, 3, 2, -4]); sp = sp * 10 ** (g / 10)
        elif br: ap = np.clip(ap + br * np.interp(f, [0, 800, 2500, 12000], [0, .3, 1, 1]) * (1 - ap), 0, 1)
        x = pw.synthesize(np.ascontiguousarray(f0), np.ascontiguousarray(sp), np.ascontiguousarray(ap), RATE, 5)
    sos = S.butter(2, 90 if voice not in WOMEN else 130, 'high', fs=RATE, output='sos'); x = S.sosfilt(sos, x)
    # quiet ends away, then evenly loud: speech stays above wind and boots
    x = np.nan_to_num(x); e = np.sqrt(np.maximum(I.uniform_filter1d(x * x, 480), 0)); top = np.percentile(e, 97) + 1e-9; on = np.nonzero(e > top * .02)[0]
    if len(on): a, z = max(0, on[0] - 480), min(len(x), on[-1] + 1900); x = x[a:z]; e = e[a:z]
    env = np.sqrt(np.maximum(I.uniform_filter1d(x * x, 1200), 0)) + top * .05; x = x * (top / env) ** (.42 if how in 'src' else .28)
    if how in 'sp': x = x / (np.abs(x).max() + 1e-9); x = np.tanh(x * 2.2) + .08 * np.abs(x)
    if how == 'b': x = np.concatenate([breath(rng, rng.uniform(.4, .6), True) * .1 * np.abs(x).max(), x, np.zeros(1200), breath(rng, .5, False) * .1 * np.abs(x).max(), breath(rng, .45, True) * .09 * np.abs(x).max()])
    if how == 'p' and rng.random() < .6: x = np.concatenate([x, np.zeros(1800), breath(rng, .35, True) * .12 * np.abs(x).max()])
    n = min(240, len(x) // 4); x[:n] *= np.linspace(0, 1, n); x[-n * 2:] *= np.linspace(1, 0, n * 2)
    r = np.sqrt((x[np.abs(x) > .02 * np.abs(x).max()] ** 2).mean() + 1e-12); x = x * (.1 / r); p = np.abs(x).max()
    if p > .95: x = np.sign(x) * np.minimum(np.abs(x), .6 + .35 * np.tanh((np.abs(x) - .6) / .35))
    return (np.clip(x, -1, 1) * 32767).astype(np.int16)
def mouth(x):
    """for the jaw: a byte for each 20 ms: high half how far it is open, low half how much it hisses"""
    import scipy.signal as S
    y = x / 32768.; lo = S.sosfilt(S.butter(2, [250, 1100], 'band', fs=RATE, output='sos'), y); hi = S.sosfilt(S.butter(2, 3500, 'high', fs=RATE, output='sos'), y); n = len(x) // 480 + 1; o = np.zeros(n, np.uint8)
    for i in range(n): a = np.sqrt((lo[i * 480:(i + 1) * 480] ** 2).mean() + 1e-12) if i * 480 < len(x) else 0; b = np.sqrt((hi[i * 480:(i + 1) * 480] ** 2).mean() + 1e-12) if i * 480 < len(x) else 0; o[i] = min(15, int(round(15 * min(1, a / .11) ** .75))) << 4 | min(15, int(15 * min(1, b / .06)))
    return o
class Reader:
    def __init__(self, folder):
        import onnxruntime as ort; from kokoro_onnx import Kokoro
        o = ort.SessionOptions(); o.intra_op_num_threads = 1; o.inter_op_num_threads = 1; self.k = Kokoro.from_session(ort.InferenceSession(folder + '/kokoro-v1.0.onnx', o, providers=['CPUExecutionProvider']), folder + '/voices-v1.0.bin')
        self.style = {v: sum(self.k.get_voice_style(n) * w for n, w in m[0].items()) for v, m in VOICES.items()}
    def read(self, voice, how, text):
        p = self.k.tokenizer.phonemize(spell(text), 'en-gb' if False else 'en-us'); a = VOICES[voice][3]
        if a: p = yankee(p, a)
        x, _ = self.k.create(p, voice=self.style[voice], speed=float(np.clip(HOW[how][0] * VOICES[voice][2] / VOICES[voice][1], .7, 1.5)), is_phonemes=True, trim=False); return x
def stored(folder):
    got = {}
    for f in sorted(os.listdir(folder)):
        if not re.fullmatch(r'clips\d*\.bin', f): continue
        b = open(folder + '/' + f, 'rb').read(); i = 0
        while i + 20 <= len(b):
            k, n, m, c = struct.unpack('<QIII', b[i:i + 20])
            if i + 20 + m + c > len(b): break
            got[k] = (n, b[i + 20:i + 20 + m], b[i + 20 + m:i + 20 + m + c]); i += 20 + m + c
    return got
def main():
    folder = sys.argv[1]; t0 = time.time(); limit = float(sys.argv[2]) if len(sys.argv) > 2 else 1e9; part, parts = map(int, (sys.argv[3] if len(sys.argv) > 3 else '0/1').split('/'))
    lib = ctypes.CDLL(folder + '/codec.so') if parts else None; got = stored(folder); todo = [w for i, w in enumerate(words.all_()) if words.key(*w) not in got]; todo = [w for w in todo if words.key(*w) % max(parts, 1) == part]; print(len(got), 'there,', len(todo), 'to do', flush=True); r = Reader(folder); secs = 0
    with open(f'{folder}/clips{part}.bin', 'ab') as out:
        for n, (v, how, text) in enumerate(todo):
            if time.time() - t0 > limit: break
            k = words.key(v, how, text); x = act(r.read(v, how, text), v, how, k & 0xffffffff); room = len(x) + 4096; buf = (ctypes.c_uint8 * room)(); c = lib.speech_encode(x.ctypes.data_as(ctypes.POINTER(ctypes.c_int16)), len(x), buf, room); m = mouth(x).tobytes(); secs += len(x) / RATE
            out.write(struct.pack('<QIII', k, len(x), len(m), c) + m + bytes(buf[:c])); out.flush()
            if n % 25 == 0: print(n, round(secs), 's of speech in', round(time.time() - t0), 's', v, how, text[:50], c * 8 * RATE // max(1, len(x)), 'bit/s', flush=True)
if __name__ == '__main__': main()
