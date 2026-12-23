#!/usr/bin/env python3
"""CONSOLE: the second, larger set of pictures (picture level 3), for the package inside the console app only. Nothing of it goes into the repository.
   python3 -I tools/ship/big.py OUT --cache=DIR [--set=ground] [--side=2048]        (without --set: every set that can be made)
Fetches the scans of tools/ship/big.json from Poly Haven (all CC0) into DIR, checks size and md5 against what the library itself says, gives them the same colours as the usual set
(the same scripts, only a larger size) and writes OUT/<name as in assets/>, OUT/list.json (name -> side) and OUT/CREDITS-big.md. Then: node tools/ship/build.mjs PACKAGE --big=OUT
While building the game: a link assets-big -> OUT beside index.html and ?level=3&big in the address."""
import sys, os, json, hashlib, subprocess, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); arg = dict((a[2:].split('=', 1) + ['1'])[:2] for a in sys.argv[1:] if a.startswith('--')); pos = [a for a in sys.argv[1:] if not a.startswith('--')]
if not pos or 'cache' not in arg: sys.exit(__doc__)
OUT, CACHE = os.path.abspath(pos[0]), os.path.abspath(arg['cache']); PLAN = json.load(open(HERE + '/big.json')); want = arg['set'].split(',') if 'set' in arg else [k for k, v in PLAN['sets'].items() if v.get('make')]
for d in (OUT, CACHE):
    if os.path.realpath(d).startswith(os.path.realpath(ROOT) + os.sep): sys.exit(d + ' lies in the repository; these pictures must not')
def get(url): return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'asset-fetch/1.0'}), timeout=120).read()
SHORT = {'Diffuse': 'd', 'nor_gl': 'n', 'Rough': 'r', 'Displacement': 'h'}
def fetch(i, res):  # the four pictures of a scan as DIR/<res>/<id>_d.jpg, _n, _r, _h
    d = f'{CACHE}/{res}'; os.makedirs(d, exist_ok=True); info = f'{d}/{i}.json'
    if not os.path.exists(info): open(info, 'wb').write(get('https://api.polyhaven.com/files/' + i))
    files = json.load(open(info)); n = 0
    for m, s in SHORT.items():
        f = files[m][res]['jpg']; p = f'{d}/{i}_{s}.jpg'
        if not f['url'].startswith('https://dl.polyhaven.org/'): sys.exit('unexpected address: ' + f['url'])
        if not (os.path.exists(p) and os.path.getsize(p) == f['size']):
            b = get(f['url']); assert len(b) == f['size'] and hashlib.md5(b).hexdigest() == f['md5'], p; open(p + '.new', 'wb').write(b); os.replace(p + '.new', p)
        n += f['size']
    return d, n
LIST = json.load(open(OUT + '/list.json')) if os.path.exists(OUT + '/list.json') else {}; credits = ['Scanned textures from Poly Haven, https://polyhaven.com, all CC0 1.0 (public domain), recoloured and packed for this game by its own scripts.', '']
for s in want:
    S = PLAN['sets'][s]; side = int(arg.get('side', S['side'])); res = '2k' if side <= 2048 else '4k'; total = 0; ids = [q['id'] for q in S['scans']]
    if not S.get('make'): sys.exit(f'{s}: planned, but its script cannot make a larger set yet ({S["todo"]})')
    for i in ids: d, n = fetch(i, res); total += n; print(f'{i} {n / 1e6:.1f} MB', flush=True)
    os.makedirs(f'{OUT}/{S["folder"]}', exist_ok=True); env = {**os.environ, 'GROUND_OUT': f'{OUT}/{S["folder"]}/', 'GROUND_SIDE': str(side)}
    subprocess.run([sys.executable, f'{ROOT}/{S["make"]}', d, *S.get('args', [])], check=True, env=env, cwd=OUT)
    for name, k in S['gives'].items():
        p = f'{OUT}/{name}'
        if os.path.exists(p): LIST[name] = [side if k == 'side' else k]
        else: print('missing:', name)
    credits += [f'| {name} | {q["name"]} | {q["by"]} | https://polyhaven.com/a/{q["id"]} | CC0 |' for name in [s] for q in S['scans']]; print(f'{s}: {total / 1e6:.0f} MB fetched, side {side}')
json.dump(LIST, open(OUT + '/list.json', 'w'), indent=1); open(OUT + '/CREDITS-big.md', 'w').write('\n'.join(credits) + '\n')
print(f'{len(LIST)} pictures, {sum(os.path.getsize(f"{OUT}/{k}") for k in LIST) / 1e6:.0f} MB in {OUT}')
