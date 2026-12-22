# out/*.wav -> mp3 (every browser can read it) -> a few .bin files and one index, assets/audio/bank.json
# bank.json: packs: [[file, bytes]...]; sounds: name -> [pack, offset, bytes, loop seconds or 0, loudness in dB]
import os, subprocess, json, wave, re, sys, glob; import numpy as np
from concurrent.futures import ThreadPoolExecutor
B = os.environ.get('AUDIO_WORK', os.environ.get('NH', '.') + '/audio/') + 'out/'; DST = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../assets/audio/')
PART = ['ui', 'you', 'guns', 'matter', 'world', 'machines', 'music']; META = {}; WHERE = {}
for p in PART:
    for n, m in json.load(open(B + f'_{p}.json'))['meta'].items(): META[n] = m; WHERE[n] = p
# what must be there first: everything your own body does, the air, the guns, what bullets do. The rest follows in the background, sooner if asked for
RULE = [('boot', r'ui_|hitmark|hack|map_|tag$|zip|phone_|key_|switch|pencil|wind_|leaves$|quiet|leaf_fall|step_|creep_|crawl_|sole_|cloth_|land|slide|drop_|gear_|breath|heart|ring|hurt|sting_seen'),
        ('core', r'shot_|crack_|whizz|ricochet|arrow|launch|mag_|bolt_|charge|selector|dry|stock|round_|lever_|gate_|hammer_back|hammer_cock|pump_|shell_|pistol_|cyl_|revolver|at20|xbow|bow_|sling|gl_|case_|hit_|twig|branch|blast_m|(wood|metal|sheet|dirt|leaves|cloth|body)_[sm]_|squelch|radio_key|murmur|shout_|machine_|static|jam$|tag|mud|bandage|vault|climb|velcro|make_|pickup'),
        ('far', r'mid_|far_|echo_'), ('machines', None), ('world', None), ('matter', None), ('music', None)]
RULE_ = {'you': 'boot', 'ui': 'boot', 'guns': 'core'}; order = [r[0] for r in RULE]
def pack_of(n):
    if n.startswith(('at20', 'shot', 'case')): return 'core'
    if WHERE[n] == 'guns' and re.match(RULE[2][1], n): return 'far'
    for k, r in RULE[:2]:
        if r and re.match(r, n) and WHERE[n] not in ('music',) and not (WHERE[n] == 'matter' and k == 'boot') and not (WHERE[n] == 'machines' and not re.match(r'squelch|radio_key|murmur|shout_|machine_|static|jam$', n)): return k
    return RULE_.get(WHERE[n], WHERE[n])
DEF = dict(guns=88, matter=72, you=72, world=72, machines=64, music=72, ui=64)
def enc(n):
    f = B + n + '.wav'; w = wave.open(f); d = w.getnframes() / w.getframerate(); ch = w.getnchannels(); q = META[n].get('q') or DEF[WHERE[n]]; q = q if ch == 1 else max(q, 64); q = min(160, q); r = [] if q > 48 or ch == 2 else ['-ar', '32000']
    lead = 0
    if not META[n]['loop']: x = np.abs(np.frombuffer(w.readframes(w.getnframes()), np.int16).reshape(-1, ch)).max(1); lead = max(0, int(np.argmax(x > x.max() * .01)) / w.getframerate() - .004)     # a sound starts when it starts
    b = subprocess.run(['ffmpeg', '-v', 'error', *(['-ss', f'{lead:.4f}'] if lead > .006 else []), '-i', f, *([] if META[n]['loop'] else ['-af', 'areverse,afade=t=in:d=0.012,areverse']), '-c:a', 'libmp3lame', '-b:a', f'{q}k', *r, '-map_metadata', '-1', '-id3v2_version', '0', '-write_xing', '0', '-f', 'mp3', '-'], capture_output=True).stdout
    return n, b, round(d - .24, 4) if META[n]['loop'] else 0, META[n]['lev']
os.makedirs(DST, exist_ok=True)
with ThreadPoolExecutor(2) as ex: R = sorted(ex.map(enc, META))
idx = {}; packs = []
for i, p in enumerate(order):
    o = 0
    with open(DST + p + '.bin.new', 'wb') as f:
        for n, b, l, lev in R:
            if pack_of(n) == p: idx[n] = [i, o, len(b), l, lev]; f.write(b); o += len(b)
    packs.append([p + '.bin', o]); print(p, sum(v[0] == i for v in idx.values()), 'sounds', o // 1024, 'KB')
json.dump(dict(packs=packs, sounds=idx), open(DST + 'bank.json.new', 'w'), separators=(',', ':')); [os.replace(DST + f + '.new', DST + f) for f in [p + '.bin' for p in order] + ['bank.json']]; print(len(idx), 'sounds', sum(p[1] for p in packs) // 1024, 'KB; index', os.path.getsize(DST + 'bank.json') // 1024, 'KB'); print('largest', sorted(((v[2] // 1024, k) for k, v in idx.items()), reverse=True)[:12])
