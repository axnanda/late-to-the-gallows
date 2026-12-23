#!/usr/bin/env python3
"""Sound bank of the native game:  python3 tools/cook_sound.py OUT_FOLDER ASSETS     -> OUT_FOLDER/sound.pack with one file, sound/bank (read by src/snd/bank.cpp)
The recordings are those of the first version (ASSETS/audio: bank.json and *.bin, small mp3 files; who made them: ASSETS/CREDITS-audio.md). Needs ffmpeg and numpy.
sound/bank, little endian: '4s 7I' "LFS1", sounds, families, namesAt, namesSize, dataAt, dataSize, 0
  sound  32 bytes: I name, I family, I dataAt (from dataAt, 16-aligned), I frames, H rate, B channels, B format (0 = 16 bit, 1 = 4 bit), I loops, f level (dB, how loud the recording is), I loose peak*1000
  family 48 bytes: I name, I first sound, I count, f db, f near, f far, f dull, f pri, f wet, f doppler, I bus (0 world, 1 interface, 2 music), I placed (1 = has a place in the world)
  format 1: blocks of 128 samples in 68 bytes: h first, B step, B 0, 64 bytes of 4 bit differences (IMA, low half first); stereo: all of the left, then all of the right"""
import json, os, re, struct, subprocess, sys, tempfile
import numpy as np
from concurrent.futures import ThreadPoolExecutor
# pattern, dB at "near", near m, far m, dull (how fast air and trees take the top off; 1 = as in nature), priority, more. The first that fits counts.
FAR = 1e9
KIND = [
 ('shot_at20', -8, 60, 5000, .3, 9), ('shot_m4', -14, 9, 700, .7, 7), ('shot_hush', -20, 5, 260, .9, 6), ('shot_pistol', -21, 4, 160, .9, 6), ('shot_(xbow|sling)', -20, 3, 70, 1, 5), ('shot_bow', -24, 2, 45, 1, 5), ('shot_', -10, 40, 3000, .4, 8),
 ('mid_quiet', -30, 30, 700, .6, 6), ('mid_', -13, 60, 2500, .3, 7), ('far_at20', -16, 260, 7000, .15, 8), ('far_blast', -15, 260, 7000, .12, 8), ('far_', -23, 200, 5000, .2, 6), ('echo_', -22, FAR, FAR, 0, 4), ('launch', -18, 4, 200, .7, 6),
 ('crack', -11, 4, 70, .1, 9, {'wet': .3}), ('(whizz|arrow)', -19, 2, 24, .1, 7), ('ricochet', -22, 7, 260, .5, 4), ('hit_(metal|machine|sheet|plate)', -18, 6, 420, .5, 5), ('hit_', -20, 5, 240, .7, 4), ('case_', -34, 1.4, 25, 1, 1),
 ('blast_l', -7, 34, 5000, .25, 10), ('blast_m', -8, 20, 3000, .3, 9), ('blast_s', -10, 10, 1500, .4, 8), ('(bang|tyre_burst)', -13, 7, 900, .5, 7), ('crash_l', -11, 10, 1200, .5, 8), ('crash_', -14, 7, 700, .6, 7), ('(windshield|bottom)', -18, 5, 250, .7, 5),
 ('step_', -26, 2, 70, 1, 4), ('(creep|crawl)_', -32, 1.5, 24, 1, 3), ('sole_', -33, 2, 40, .9, 2), ('(cloth|gear|pack|slosh)', -34, 1.5, 18, 1.2, 1), ('(land|slide|drop_prone|vault|climb)', -24, 2, 60, .9, 4),
 ('shout_', -19, 7, 380, .5, 7), ('talk', -26, 2.8, 70, .7, 6), ('(radio_|murmur|warden|squelch|static)', -29, 1.9, 45, .8, 6), ('(hurt|groan|cough)', -25, 2, 70, .8, 6), ('(breath|teeth|swallow|drink)', -40, 1, 9, 1.4, 2),
 ('jay', -25, 10, 420, .2, 5), ('(crow|raven)', -29, 50, 1300, .12, 3), ('(squirrel|chipmunk|chickadee_alarm)', -29, 9, 260, .2, 4), ('(chickadee|nuthatch)', -34, 10, 200, .25, 2), ('(woodpecker|pileated)', -31, 24, 600, .15, 2), ('(owl|dog$)', -32, 70, 1600, .1, 3), ('(coyotes|geese)', -33, 220, 4000, .05, 3),
 ('grouse', -15, 4, 160, .4, 7), ('flush', -25, 4, 90, .6, 3), ('deer_snort', -19, 7, 380, .4, 6), ('deer_run', -23, 6, 160, .6, 5), ('scurry', -33, 3, 40, .9, 2), ('bark', -17, 6, 700, .35, 7), ('growl', -26, 2, 30, .7, 6),
 ('leaf_fall', -42, 2, 20, 1, 1), ('acorn', -35, 3, 50, .8, 2), ('(trunk_creak|trunk_knock|frost_pop)', -34, 14, 260, .3, 2), ('thud_far', -34, 90, 900, .1, 2), ('drip', -40, 1.5, 16, 1, 1), ('thunder', -24, FAR, FAR, 0, 5),
 ('wind_gust', -31, FAR, FAR, 0, 3), ('wind_', -36, FAR, FAR, 0, 3), ('leaves$', -38, FAR, FAR, 0, 3), ('quiet', -52, FAR, FAR, 0, 3), ('rain_hood', -31, FAR, FAR, 0, 3), ('rain_', -32, FAR, FAR, 0, 3), ('brook_l', -27, 5, 190, .5, 4, {'wet': .2}), ('brook_s', -31, 3.5, 90, .6, 4, {'wet': .2}), ('dam', -21, 9, 500, .4, 4, {'wet': .2}),
 ('v8', -24, 5, 900, .5, 7, {'dop': 1}), ('ev', -34, 4, 160, .6, 5, {'dop': 1}), ('(tyres|skid)', -29, 4, 260, .8, 5, {'dop': 1}), ('(engine|gen_)', -22, 4, 500, .6, 7), ('(horn|beeper|siren)', -17, 8, 1400, .3, 7, {'dop': 1}), ('(van_rattle|susp|brush|gear)', -31, 2.5, 90, .9, 3), ('(car_|trunk_|van_|handbrake|key_)', -24, 3, 180, .8, 6),
 ('generator', -25, 6, 520, .6, 5), ('(hum|buzz|fan|oven|pump|jammer)', -38, 1.5, 40, .9, 3), ('(breaker|power_)', -20, 5, 300, .6, 6),
 ('(quad|hexa|fpv)', -25, 7, 480, .45, 7, {'dop': 1}), ('uav', -39, 100, 1600, .2, 5, {'dop': 1}), ('drone_', -20, 7, 420, .5, 7), ('rotor_hit', -22, 5, 200, .6, 6), ('(servo|dog_motor)', -35, 3, 90, .8, 4), ('(dogstep|sentry_turn)', -30, 3, 90, .8, 5), ('(bodystep|sentry_step)', -25, 3, 140, .8, 6), ('machine_', -25, 4, 200, .6, 7), ('jam$', -24, 3, 60, .8, 5),
 ('fire_(m|l)', -26, 4, 260, .5, 5), ('fire_', -33, 2, 60, .7, 4), ('(ignite|steam)', -24, 3, 120, .7, 5), ('(arc|spark|fuse)', -30, 2, 60, .8, 4), ('tree_', -18, 9, 700, .4, 8), ('branch', -23, 4, 180, .7, 5), ('twig', -26, 2.5, 70, .9, 5),
 (r'break_\w+_l', -14, 7, 600, .5, 7), ('break_', -20, 4, 260, .6, 5), ('debris', -26, 3, 120, .8, 3), ('creak_big', -24, 6, 260, .5, 6), ('creak', -31, 3, 90, .7, 4), ('(scrape|roll)', -28, 3, 90, .8, 4), (r'\w+_l$', -14, 6, 420, .6, 6), (r'\w+_m$', -21, 4, 180, .7, 4), (r'\w+_s$', -28, 2.5, 60, .9, 2),
 ('(chop|hammer|hammer_metal|weld)$', -19, 4, 380, .6, 6), ('(saw_|dig|pry|rope_snap|nails)', -25, 3, 160, .7, 5), ('(rattle|windup)', -22, 4, 180, .7, 6), ('flare', -25, 3, 150, .7, 5), ('(ui_|phone_|hack|make_|hitmark|pickup|drop_item|map_|tag|key|switch|pencil|camera)', -31, FAR, FAR, 0, 8, {'bus': 1}), ('(mu_|sting)', -27, FAR, FAR, 0, 8, {'bus': 2}), ('heart', -26, FAR, FAR, 0, 3), ('ring', -24, FAR, FAR, 0, 8)]
KIND = [(re.compile('^' + k[0]),) + k[1:] for k in KIND]
def kind(f):
    for k in KIND:
        if k[0].match(f): m = k[6] if len(k) > 6 else {}; return k[1], k[2], k[3], k[4], k[5], m.get('wet', 1), m.get('dop', 0), m.get('bus', 0)
    return -28, 2, 90, .8, 3, 1, 0, 0
STEREO = re.compile(r'^(wind_|leaves$|quiet|rain_|mu_|sting|echo_|thunder)')       # what surrounds you keeps two sides; all else is a point in the world
PLAIN = re.compile(r'^(shot_|hit_|crack|step_|twig|ui_|key|break_|blast_|sole_|creep_|crawl_|breath_|heart)')   # short, near and often heard: 16 bit. The rest: 4 bit
STEP = np.array([7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767], np.int32)
MOVE = np.array([-1, -1, -1, -1, 2, 4, 6, 8] * 2, np.int32)
def adpcm(x):
    """all blocks at the same time; four ways to begin, the best one stays"""
    x = np.asarray(x, np.int32); x = np.concatenate([x, np.zeros(-len(x) % 128, np.int32)]).reshape(-1, 128); n = len(x); best, bytes_ = np.full(n, np.inf), np.zeros((n, 68), np.uint8)
    d = np.abs(np.diff(x[:, :24], axis=1)).mean(1); base = np.searchsorted(STEP, d * .8)
    for off in (-4, 0, 5, 11):
        i = np.clip(base + off, 0, 88); i0 = i.copy(); p = x[:, 0].copy(); err = np.zeros(n); codes = np.zeros((n, 128), np.uint8)
        for t in range(128):
            s = STEP[i]; e = x[:, t] - p; neg = e < 0; a = np.abs(e); c = np.minimum((a * 4) // s, 7); v = (s >> 3) + ((c & 1) * (s >> 2)) + ((c >> 1 & 1) * (s >> 1)) + ((c >> 2 & 1) * s); p = np.clip(np.where(neg, p - v, p + v), -32768, 32767); err += (x[:, t] - p).astype(np.float64) ** 2; codes[:, t] = c | neg * 8; i = np.clip(i + MOVE[c], 0, 88)
        b = np.zeros((n, 68), np.uint8); b[:, :2] = x[:, 0].astype('<i2').view(np.uint8).reshape(-1, 2); b[:, 2] = i0; b[:, 4:] = codes[:, ::2] | codes[:, 1::2] << 4; w = err < best; best[w] = err[w]; bytes_[w] = b[w]
    return bytes_.tobytes(), best.sum()
def decode(assets, bank, tmp):
    """all recordings as arrays (frames, channels); many files in one call of ffmpeg"""
    packs = [open(os.path.join(assets, 'audio', p[0]), 'rb').read() for p in bank['packs']]; names = list(bank['sounds']); out = {}; rates = {}
    for i, n in enumerate(names):
        p, at, l = bank['sounds'][n][:3]; b = packs[p][at:at + l]; open(f'{tmp}/{i}.mp3', 'wb').write(b); k = 0
        while not (b[k] == 0xff and b[k + 1] & 0xe0 == 0xe0): k += 1
        assert b[k + 1] & 0x18 == 0x18, n; rates[n] = (44100, 48000, 32000)[b[k + 2] >> 2 & 3], 1 if b[k + 3] >> 6 == 3 else 2
    def some(a):
        c = ['ffmpeg', '-v', 'error', '-y']; ids = range(a, min(a + 40, len(names)))
        for i in ids: c += ['-i', f'{tmp}/{i}.mp3']
        for j, i in enumerate(ids): c += ['-map', f'{j}:a', '-f', 's16le', '-acodec', 'pcm_s16le', f'{tmp}/{i}.raw']
        subprocess.run(c, check=True)
        for i in ids: n = names[i]; out[n] = np.fromfile(f'{tmp}/{i}.raw', '<i2').reshape(-1, rates[n][1]).astype(np.float32), rates[n][0]; os.remove(f'{tmp}/{i}.raw'); os.remove(f'{tmp}/{i}.mp3')
    with ThreadPoolExecutor(int(os.environ.get('JOBS', 3))) as e: list(e.map(some, range(0, len(names), 40)))
    return out
def build(assets):
    bank = json.load(open(os.path.join(assets, 'audio', 'bank.json'))); fams = {}
    with tempfile.TemporaryDirectory() as tmp: pcm = decode(assets, bank, tmp)
    for n in bank['sounds']: fams.setdefault(re.sub(r'_\d+$', '', n), []).append(n)
    names, data, sounds, families, noise = bytearray(), bytearray(), [], [], [0., 0.]
    def text(s): at = len(names); names.extend(s.encode() + b'\0'); return at
    for f in sorted(fams):
        k = kind(f); placed = k[1] < 1e8; families.append(struct.pack('<3I7f2I', text(f), len(sounds), len(fams[f]), *k[:7], k[7], placed))
        for n in fams[f]:
            x, rate = pcm[n]; loop, lev = bank['sounds'][n][3:5]
            if not STEREO.match(n): x = x.mean(1, keepdims=True)
            if loop: a = round(.07 * rate); x = x[a:a + round(loop * rate)]
            else:
                m = np.abs(x).max(1); pk = max(m.max(), 1); a = max(0, int(np.argmax(m > pk * .012)) - rate // 1000) if m[:int(rate * .09)].max() > pk * .012 else 0; last = len(m) - int(np.argmax(m[::-1] > max(pk * .0006, 2))); x = x[a:last + 1].copy(); z = min(len(x), rate // 100); x[len(x) - z:] *= np.linspace(1, 0, z)[:, None]; z = min(len(x), 24); x[:z] *= np.linspace(0, 1, z)[:, None]
            q = np.clip(np.round(x), -32768, 32767).astype(np.int16); fmt = 0 if PLAIN.match(n) and not loop else 1; data.extend(b'\0' * (-len(data) % 16)); at = len(data)
            for c in range(q.shape[1]):
                if fmt: b, e = adpcm(q[:, c]); noise[0] += e; noise[1] += float((q[:, c].astype(np.float64) ** 2).sum()); data.extend(b)
                else: data.extend(q[:, c].astype('<i2').tobytes())
            sounds.append(struct.pack('<4IH2BIfI', text(n), len(families) - 1, at, len(q), rate, q.shape[1], fmt, 1 if loop else 0, lev, int(np.abs(x).max() / 32.768)))
    data.extend(b'\0' * 64); names.extend(b'\0' * (-len(names) % 16)); head = 32; namesAt = head + 32 * len(sounds) + 48 * len(families); dataAt = namesAt + len(names); pad = -dataAt % 16
    print(f'sound: {len(sounds)} recordings, {len(families)} families, {len(data) / 1e6:.1f} MB, 4 bit noise {10 * np.log10(noise[0] / noise[1]):.1f} dB')
    return struct.pack('<4s7I', b'LFS1', len(sounds), len(families), namesAt, len(names), dataAt + pad, len(data), 0) + b''.join(sounds) + b''.join(families) + bytes(names) + b'\0' * pad + bytes(data)
INPUTS = ['assets/audio/*']
def cook(out, assets, data=None):   # called by cook.py, which makes the pack: the part is one file, sound/bank
    b = build(assets); os.makedirs(os.path.join(out, 'sound'), exist_ok=True); open(os.path.join(out, 'sound', 'bank'), 'wb').write(b)
if __name__ == '__main__':          # by hand: OUT_FOLDER/sound.pack
    with tempfile.TemporaryDirectory() as t: cook(t, sys.argv[2]); subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'pack.py'), os.path.join(sys.argv[1], 'sound.pack'), t], check=True)
