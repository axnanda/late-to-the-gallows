#!/usr/bin/env python3
"""All packs from their sources:   python3 tools/cook.py OUT [part ...] [--assets=../assets] [--data=data] [--jobs=4] [--force] [--list]
Every part is a file tools/cook_<part>.py. Either   def cook(out, assets, data)   writes the whole part into the folder out (tex/, model/, sound/, data/), or, better, the part can be split:
   def jobs(assets) -> list of names;   def one(name, out, assets, data) -> anything printable      (each runs by itself in some process; keep the files apart)
What makes a part new again: its own file, cooklib.py, lf.py, the C++ ones, and all files that it names in  INPUTS = ['assets/models/*.glb', 'data/farm/**']  (without INPUTS: only the tools and data/<part>). Pictures cooked once come from the cache ($COOK_CACHE).
Then OUT/<part>.pack is made. An error in one part does not stop the others; the return value tells."""
import concurrent.futures as cf, hashlib, importlib, json, os, shutil, subprocess, sys, time, traceback
from pathlib import Path
T = Path(__file__).resolve().parent; sys.path.insert(0, str(T))
opt = dict(a[2:].split('=', 1) if '=' in a else (a[2:], '1') for a in sys.argv[1:] if a.startswith('--')); arg = [a for a in sys.argv[1:] if not a.startswith('--')]
A = Path(opt.get('assets') or next((p for p in (T.parent / '../assets', T.parent / '../../../late-to-the-gallows/assets', Path(os.environ.get('OLD', '/none')) / 'assets') if p.exists()), T.parent / '../assets')).resolve(); D = Path(opt.get('data') or T.parent / 'data').resolve()
def run(part, job, out):
    t = time.time()
    try:
        m = importlib.import_module('cook_' + part); r = m.cook(out, str(A), str(D)) if job is None else m.one(job, out, str(A), str(D)); return part, job, True, r, time.time() - t
    except Exception: return part, job, False, '\n'.join(traceback.format_exc().splitlines()[-4:]), time.time() - t
def stamp(part):
    h = hashlib.sha1(); fs = [T / f'cook_{part}.py', T / 'cooklib.py', T / 'lf.py', T / 'texc.cpp', T / 'meshc.cpp']; m = importlib.import_module('cook_' + part); fs += sorted((D / part).rglob('*')) + sorted(T.glob(part + '_*.py'))
    for g in getattr(m, 'INPUTS', []): base, rest = g.split('/', 1); fs += sorted((A if base == 'assets' else D).glob(rest))
    for f in fs:
        if f.is_file(): h.update(f.name.encode()); h.update(hashlib.sha1(f.read_bytes()).digest())
    return h.hexdigest()
if __name__ == '__main__':
    parts = sorted(p.stem[5:] for p in T.glob('cook_*.py'))
    if 'list' in opt: print(*parts); sys.exit()
    out = Path(arg[0]).resolve(); want = arg[1:] or parts; out.mkdir(parents=True, exist_ok=True); bad = 0; n = int(opt.get('jobs', os.cpu_count() or 2)); work = []; todo = {}; t0 = time.time()
    import cooklib; cooklib.L()                                                                   # the C++ part is compiled once, before the others want it
    for p in want:
        try: s = stamp(p); f = out / 'stamps' / p
        except Exception: traceback.print_exc(); bad += 1; continue
        if not opt.get('force') and f.exists() and f.read_text() == s and (out / f'{p}.pack').exists(): print(f'{p}: nothing new'); continue
        dir_ = out / 'loose' / p; shutil.rmtree(dir_, ignore_errors=True); dir_.mkdir(parents=True); m = importlib.import_module('cook_' + p); js = m.jobs(A) if hasattr(m, 'jobs') else [None]; todo[p] = [s, len(js), True, dir_]; work += [(p, j, str(dir_)) for j in js]
    with cf.ProcessPoolExecutor(max(1, n)) as ex:
        for f in cf.as_completed([ex.submit(run, *w) for w in work]):
            p, j, ok, r, t = f.result(); x = todo[p]; x[1] -= 1; x[2] &= ok
            if not ok: print(f'{p} {j or ""}: ERROR\n{r}', flush=True); bad += 1
            elif 'loud' in opt: print(p, j or '', f'{t:.1f} s', r if r else '', flush=True)
            if x[1] == 0:
                q = subprocess.run([sys.executable, str(T / 'pack.py'), str(out / f'{p}.pack'), str(x[3]), '--lz4'], capture_output=True, text=True); print(p, q.stdout.strip() + q.stderr.strip(), f'{time.time() - t0:.0f} s', flush=True); bad += q.returncode != 0
                if 'keep' not in opt: shutil.rmtree(x[3], ignore_errors=True)
                if x[2] and not q.returncode: (out / 'stamps').mkdir(exist_ok=True); (out / 'stamps' / p).write_text(x[0])
    print(f'cook: {len(want)} parts, {bad} errors, {time.time() - t0:.0f} s, {sum(f.stat().st_size for f in out.glob("*.pack")) / 1048576:.0f} MB'); sys.exit(1 if bad else 0)
