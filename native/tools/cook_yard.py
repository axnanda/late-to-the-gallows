"""The scanned furniture of the compound and of the halls under it: ../assets/models/yard/*.glb (tools/export/yard_models.py: Poly Haven, CC0) -> model/prop/<name>. Every model stands with the middle of its bottom on (0,0,0).
Where they stand: tools/farm_yard.py, farm_fill.py, farm_deep_rooms.py (only what one of the files tools/farm_*.py names in quotes is cooked); what they do when they are hit: src/farm/extra.cpp
A file with several things in it (a row of pipes, of bottles) can be used whole, 'modular_pipes', or one thing out of it, 'modular_pipes__pipe_100cm_pvc': <file>__<name of a net>; what touches it comes along, but not in the sets called modular_*.
YARD_ALL=1 cooks everything there is.      python3 tools/cook_yard.py ASSETS  prints every name with its size in metres and its triangles"""
import ctypes, os, re, sys
import numpy as np
from pathlib import Path
from cooklib import *
from cook_props import model
INPUTS = ['assets/models/yard/*.glb']; HERE_ = Path(__file__).parent
BIG = {'sofa_03', 'covered_car', 'vintage_radio_transceiver', 'old_drill_press', 'vintage_spacecraft_instrument', 'korean_public_payphone_01', 'filmstrip_projector_8mm'}                       # looked at from close by
def nets(g): return [o for o in g.nodes if o.mesh is not None]
def box(g, nodes): q = np.concatenate([transform(o.world, d['pos']) for o in nodes for d in g.prims(o)]); return q.min(0), q.max(0)
def clean(n): return re.sub(r'[^A-Za-z0-9_]+', '_', n)
def pieces(g, gap=.004):
    """the things in one file, by name of their first net: nodes whose boxes touch belong together; -> groups from left to right (then from the back to the front)"""
    N = nets(g)
    if g.path.stem.startswith('modular_'): return {clean(o.name): [o] for o in N}
    B = [box(g, [o]) for o in N]; at = list(range(len(N)))
    def root(i):
        while at[i] != i: i = at[i]
        return i
    for i in range(len(N)):
        for j in range(i):
            if (B[i][0] - gap < B[j][1]).all() and (B[j][0] - gap < B[i][1]).all(): at[root(i)] = root(j)
    G = {}; [G.setdefault(root(i), []).append(o) for i, o in enumerate(N)]; m = lambda s: (box(g, s)[0] + box(g, s)[1]) / 2; return {clean(q[0].name): q for q in sorted(G.values(), key=lambda s: (round(float(m(s)[0]), 2), float(m(s)[2])))}
def called():
    if os.environ.get('YARD_ALL'): return None
    text = ''.join(p.read_text() for p in sorted(HERE_.glob('farm_*.py'))); return set(re.findall(r"'([A-Za-z0-9_]+)'", text))
def jobs(A):
    want = called(); there = {p.stem for p in (A / 'models/yard').glob('*.glb')}; return sorted(there if want is None else [n for n in want if n.split('__')[0] in there])
def small(im, most): f = most / max(im.size); return im if f >= 1 else im.resize((max(4, round(im.width * f)), max(4, round(im.height * f))), Image.LANCZOS)
def lean(g, share):
    """the nearest level too has only as many triangles as a thing of its size needs"""
    if share > .9: return
    old = g.prims
    def fewer(o):
        r = old(o)
        for d in r:
            idx = np.ascontiguousarray(d['idx'], np.uint32); pos = np.ascontiguousarray(d['pos'], np.float32); at = np.ascontiguousarray(np.concatenate([d.get('nrm', pos * 0), d.get('uv', pos[:, :2] * 0)], 1), np.float32)
            if len(idx) < 600: continue
            w = np.array([.3] * 3 + [.06] * 2, np.float32); q = np.empty(len(idx), np.uint32); e = F(0); k = L().mesh_simplify(P(q), P(idx), Z(len(idx)), P(pos), Z(len(pos)), P(at), P(w), Z(5), None, Z(int(len(idx) * share) // 3 * 3), F(.02), 0, 0, ctypes.byref(e)); d['idx'] = q[:k].copy()
        return r
    g.prims = fewer
def one(job, out, assets, data):
    file, _, part = job.partition('__'); g = glb(Path(assets) / 'models/yard' / (file + '.glb')); N = nets(g) if not part else next(q for q in pieces(g).values() if any(clean(o.name) == part for o in q))
    tri = sum(len(q['idx']) // 3 for o in N for q in g.prims(o)); lo, hi = box(g, N); long_ = float(np.linalg.norm(hi - lo))
    if not part and len(pieces(g)) > 3: long_ = min(long_, 2.)              # a row of things, each of them small
    most = 1024 if long_ > 2.4 or job in BIG else 512 if long_ > .75 else 256; old = g.picture; skin = {m['pbrMetallicRoughness']['metallicRoughnessTexture']['index'] for m in g.materials if 'metallicRoughnessTexture' in m.get('pbrMetallicRoughness', {})}; g.picture = lambda i: small(old(i), most >> (i in skin)); want = 20000 if job in BIG or long_ > 3 else 9000 if long_ > .75 else 5000; lean(g, min(1., want / max(1, tri)))      # relief no finer than the colour, surface half of it
    first = min(1., (20000 if job in BIG or long_ > 3 else 8000) / max(1, min(tri, want))); return model(out, g, 'prop/' + job, N, 'prop/', most, lods=(first, first * .35, first * .1, first * .03))
if __name__ == '__main__':
    import json; keep = '--sizes' in sys.argv; table = {}; f = HERE_ / 'yard_sizes.json'; table = json.loads(f.read_text()) if keep and f.exists() else {}      # --sizes: into tools/yard_sizes.json (width, height, depth), for tools/farm_fill.py and whoever places things
    for p in sorted(q for a in sys.argv[1:] if not a.startswith('--') for q in Path(a).glob('models/yard/*.glb')):
        g = glb(p); lo, hi = box(g, nets(g)); s = hi - lo; tri = sum(len(q['idx']) // 3 for o in nets(g) for q in g.prims(o)); G = pieces(g); table[p.stem] = [round(float(v), 3) for v in s]
        for k, q in G.items() if len(G) > 1 else (): a, b = box(g, q); table[f'{p.stem}__{k}'] = [round(float(v), 3) for v in b - a]
        print(p.stem, '%.2f x %.2f x %.2f' % (s[0], s[1], s[2]), tri, p.stat().st_size >> 10, 'KB', '' if len(G) < 2 else '| ' + ' | '.join('%s %.2fx%.2fx%.2f' % (k, *(box(g, q)[1] - box(g, q)[0])) for k, q in G.items()), flush=True)
    if keep: f.write_text('{\n' + ',\n'.join(f'"{k}": {json.dumps(v)}' for k, v in sorted(table.items())) + '\n}\n')
