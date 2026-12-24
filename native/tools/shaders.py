#!/usr/bin/env python3
"""Compiles every shaders/<name>.<vs|ps|cs>.hlsl to <out>/shader/<name>.<stage> with DXC, only what has changed, several at once.
   python3 tools/shaders.py OUT [--dxc=PATH] [--debug] [--only=text]        exit code 1 if one does not compile"""
import sys, os, re, subprocess, hashlib, concurrent.futures as cf
here = os.path.dirname(os.path.abspath(__file__)); src = os.path.join(here, '..', 'shaders'); args = [a for a in sys.argv[1:] if not a.startswith('--')]; opt = dict((a[2:].split('=', 1) + ['1'])[:2] for a in sys.argv[1:] if a.startswith('--'))
out = os.path.join(args[0], 'shader'); os.makedirs(out, exist_ok=True); dxc = opt.get('dxc') or os.environ.get('DXC') or 'dxc'; env = dict(os.environ)
lib = os.path.join(os.path.dirname(os.path.dirname(dxc)), 'lib')
if os.path.isdir(lib) and os.name != 'nt': env['LD_LIBRARY_PATH'] = lib + ':' + env.get('LD_LIBRARY_PATH', '')
def parts(p, seen):
    p = os.path.normpath(p)
    if p in seen: return
    s = open(p, encoding='utf-8').read(); seen[p] = s
    for m in re.finditer(r'^\s*#include\s+"([^"]+)"', s, re.M):
        for d in (os.path.dirname(p), src):
            q = os.path.join(d, m.group(1))
            if os.path.exists(q): parts(q, seen); break
def doubles(to):                                                          # numbers of 64 bits slip in by themselves (select or ? : between two plain literals): this console's driver or the test one may refuse the whole shader
    b = open(to, 'rb').read(); i = b.find(b'SFI0'); return b[:4] == b'DXBC' and i > 0 and b[i + 8] & 1
def one(f):
    name = f[:-5]; root = f == 'root.hlsl'; stage = name.rsplit('.', 1)[-1]; to = os.path.join(out, 'root.sig' if root else name.replace(os.sep, '/')); os.makedirs(os.path.dirname(to), exist_ok=True)
    new = re.match(r'// shader model (\d_\d)', open(os.path.join(src, f), encoding='utf-8').read(40)); model = '_' + (new.group(1) if new else '6_4')   # only for what is made after asking the machine (rhi/accel.cpp)
    cmd = [dxc, '-nologo', '-I', src, '-HV', '2021', '-Zpc', '-WX', '-Wno-conversion', '-O3', '-validator-version', '1.8'] + (['-T', 'rootsig_1_1', '-E', 'ROOT'] if root else ['-T', stage + model, '-E', 'main']) + (['-Zi', '-Qembed_debug'] if 'debug' in opt and not root else []) + [os.path.join(src, f), '-Fo', to]
    seen = {}; parts(os.path.join(src, f), seen); key = hashlib.sha1((' '.join(cmd[1:]) + ''.join(k + v for k, v in sorted(seen.items()))).encode()).hexdigest(); stamp = os.path.join(args[0], 'stamps', name.replace(os.sep, '_'))
    if os.path.exists(to) and os.path.exists(stamp) and open(stamp).read() == key: return f, 0, ''
    r = subprocess.run(cmd, capture_output=True, text=True, env=env)
    if r.returncode == 0 and not root and doubles(to): os.remove(to); return f, 2, 'uses numbers of 64 bits: write 1.0f instead of 1.0 where select or ? : chooses between literals'
    if r.returncode == 0: os.makedirs(os.path.dirname(stamp), exist_ok=True); open(stamp, 'w').write(key)
    elif os.path.exists(stamp): os.remove(stamp)
    return f, 1 if r.returncode == 0 else 2, (r.stderr or r.stdout).strip()
files = ['root.hlsl'] + sorted(os.path.relpath(os.path.join(d, f), src) for d, _, fs in os.walk(src) for f in fs if re.search(r'\.(vs|ps|cs)\.hlsl$', f))
if 'only' in opt: files = [f for f in files if opt['only'] in f]
bad = new = 0
with cf.ThreadPoolExecutor(int(opt.get('jobs', os.cpu_count() or 4))) as ex:
    for f, s, text in ex.map(one, files): new += s > 0; bad += s == 2; (s == 2 or text) and print(f'--- {f}\n{text}')
keep = {('root.sig' if f == 'root.hlsl' else f[:-5]) for f in files}
print(f'shaders: {len(files)}, compiled now {new}, broken {bad}'); sys.exit(1 if bad else 0)
