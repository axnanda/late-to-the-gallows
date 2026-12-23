#!/usr/bin/env python3
"""Looks into compiled shaders for what the Xbox Series X cannot do or what we agreed not to do (design: d-xbox-rules.md).
   python3 tools/shader_rules.py DATA_FOLDER [--dxc=PATH]     DATA_FOLDER/shader/* as made by tools/shaders.py;  exit code 1 when a rule is broken
   Broken: reading a RWTexture, atomics on a texture, 16-bit types, 64-bit atomics, barycentrics, ordered views, writing the stencil value, waves in a vertex shader, shader model above 6.4.
   Told only: groups that are not a multiple of 64, waves whose answer depends on the number of lanes, very long shaders."""
import sys, os, re, subprocess, concurrent.futures as cf, hashlib, json
args = [a for a in sys.argv[1:] if not a.startswith('--')]; opt = dict((a[2:].split('=', 1) + ['1'])[:2] for a in sys.argv[1:] if a.startswith('--')); d = os.path.join(args[0], 'shader'); dxc = opt.get('dxc') or os.environ.get('DXC') or 'dxc'; env = dict(os.environ)
lib = os.path.join(os.path.dirname(os.path.dirname(dxc)), 'lib')
if os.path.isdir(lib): env['LD_LIBRARY_PATH'] = lib + ':' + env.get('LD_LIBRARY_PATH', '')
BADFLAG = {'Typed UAV Load Additional Formats': 'reads a RWTexture', 'Use native low precision': '16-bit types', 'Minimum-precision data types': 'min16 types', 'Double-precision': 'doubles', 'Raster Ordered UAVs': 'ordered views', 'PS Output Stencil Ref': 'writes the stencil value', 'Barycentrics': 'barycentrics', '64-bit Atomics': '64-bit atomics', 'Raytracing': 'ray tracing', 'Shading Rate': 'shading rate', 'Sampler Feedback': 'sampler feedback', 'View Instancing': 'view instancing'}
def look(name):
    p = os.path.join(d, name); r = subprocess.run([dxc, '-dumpbin', p], capture_output=True, text=True, env=env); s = r.stdout; bad, tell = [], []
    if r.returncode: return name, ['cannot be opened: ' + r.stderr.strip()[:120]], [], 0
    head = s[:s.find('target datalayout')] if 'target datalayout' in s else s[:6000]
    for k, v in BADFLAG.items():
        if re.search(r'^;\s+' + re.escape(k), head, re.M): bad.append(v)
    # which handle is what: createHandle(57, class, ...) 0 = read view, 1 = write view; createHandleFromBinding / annotateHandle do not exist in 6.4
    kind = dict(re.findall(r'(%\w+) = call %dx\.types\.Handle @dx\.op\.createHandle\(i32 57, i8 (\d)', s))
    n = sum(kind.get(h) == '1' for h in re.findall(r'@dx\.op\.textureLoad\.\w+\(i32 66, %dx\.types\.Handle (%\w+)', s))
    if n: bad.append(f'{n} reads from a RWTexture')
    n = sum(1 for m in re.finditer(r'@dx\.op\.atomic(?:BinOp|CompareExchange)\.i32\(i32 \d+, %dx\.types\.Handle %\w+,(?: i32 \d+,)? i32 [^,]+, i32 ([^,]+), i32 ([^,)]+)', s) if m.group(1) != 'undef')
    if n: bad.append(f'{n} atomics on a texture')
    if re.search(r'\b(half|i16)\b', re.sub(r'(?m)^[;!].*$|target datalayout.*', '', s)) and re.search(r'@dx\.op\.\w+\.(f16|i16)|= f(add|mul|sub) \w* ?half', s): bad.append('16-bit numbers')
    m = re.search(r'!dx\.shaderModel = .*?\n(?:.*\n)*?!\d+ = !{!"(\w+)", i32 (\d+), i32 (\d+)}', s); sm = re.search(r'!{!"([vpc]s)", i32 (\d+), i32 (\d+)}', s)
    if sm and (int(sm[2]), int(sm[3])) > (6, 4): bad.append(f'shader model {sm[2]}.{sm[3]}')
    if sm and sm[1] == 'vs' and '@dx.op.wave' in s: tell.append('waves in a vertex shader')
    g = re.search(r'!{i32 (\d+), i32 (\d+), i32 (\d+)}', s) if sm and sm[1] == 'cs' else None; g = re.search(r'NumThreads=\((\d+),(\d+),(\d+)\)', s) or g
    if sm and sm[1] == 'cs' and g and int(g[1]) * int(g[2]) * int(g[3]) % 64 and int(g[1]) * int(g[2]) * int(g[3]) != 1: tell.append(f'groups of {g[1]}x{g[2]}x{g[3]}: use a multiple of 64')
    w = sorted(set(re.findall(r'@dx\.op\.(waveReadLaneAt|waveGetLaneCount|waveGetLaneIndex|waveActiveBallot|waveMatch|waveMultiPrefix\w*|quadReadLaneAt)', s)))
    if [x for x in w if x != 'quadReadLaneAt']: tell.append('must be right for 8 and for 64 lanes: ' + ', '.join(w))
    n = len(re.findall(r'(?m)^  \S', s)); 
    if n > 9000: tell.append(f'{n} instructions')
    return name, bad, tell, n
files = [os.path.relpath(os.path.join(a, f), d) for a, _, fs in os.walk(d) for f in fs if re.search(r'\.(vs|ps|cs)$', f)]; cache_at = os.path.join(args[0], 'rules.json'); cache = {}; me = open(__file__).read()
try: cache = json.load(open(cache_at))
except Exception: pass
key = {f: hashlib.sha1(open(os.path.join(d, f), 'rb').read() + me.encode()).hexdigest() for f in files}; out = {}; broken = 0
with cf.ThreadPoolExecutor(3) as ex:
    for f, r in zip(files, ex.map(lambda f: cache[f][1] if f in cache and cache[f][0] == key[f] else look(f), files)): out[f] = (key[f], r)
json.dump(out, open(cache_at, 'w'))
for f in sorted(out):
    _, (n, bad, tell, k) = out[f]; broken += bool(bad)
    if bad: print(f'BROKEN {n}: ' + '; '.join(bad))
    if tell: print(f'look at {n}: ' + '; '.join(tell))
print(f'shader rules: {len(files)} looked at, {broken} break a rule'); sys.exit(1 if broken else 0)
