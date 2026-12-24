"""Last step: puts the finished hands and gloves where the cook finds them.   python3 tools/hands/store.py WORK ASSETS
data/people/palms.npz (shapes, about half a megabyte), ASSETS/models/you/palm-*_{c,n,s}.jpg (pictures) and src/anim/palm.inc (how the new hand stands against the straight one all grips are written for)."""
import sys, shutil, numpy as np
from pathlib import Path
H = Path(__file__).resolve().parents[1]; sys.path[:0] = [str(H), str(H / 'hands')]
from shape import *
KINDS = ('bare', 'wool', 'leather', 'tac', 'thin')
def quat(m):
    w = np.sqrt(max(0, 1 + m[0, 0] + m[1, 1] + m[2, 2])) / 2; q = np.array([m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1]]) / (4 * w); return [*q, w]
def tight(P, N, uv, X): i = np.argsort(-X, 1)[:, :4]; w = np.take_along_axis(X, i, 1); w = np.where(w < .012, 0, w); w /= w.sum(1, keepdims=True); q = np.floor(w * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1); return dict(P=np.round((P - ORIGIN) * 1e5).astype(np.int16), N=np.round(N * 127).astype(np.int8), uv=np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), si=i.astype(np.uint8), sw=q.astype(np.uint8))
def inc(z):
    b, old = z['bind'], z['old']; f = lambda v: '{' + ', '.join(f'{x:.6f}f' for x in v) + '}'
    t = '// written by tools/hands/store.py: the right hand of the player. Its joints from the wrist as it is bound, half bent; the joints of the straight hand all bends are written for; and the turn of each link from the one to the other. The left one is its mirror picture\n'
    t += 'constexpr V3 BOUND[15] = {' + ', '.join(f(b[F + i] - b[WR]) for i in range(15)) + '};\nconstexpr V3 STRAIGHT[15] = {' + ', '.join(f(old[F + i] - old[WR]) for i in range(15)) + '};\nconstexpr f32 TURNS[15][4] = {' + ', '.join(f(quat(z['turns'][i // 3][i % 3])) for i in range(15)) + '};\n'; (H.parent / 'src/anim/palm.inc').write_text(t)
def main(work, assets):
    global ORIGIN
    O, A = Path(work), Path(assets) / 'models/you'; A.mkdir(parents=True, exist_ok=True); z = dict(np.load(O / 'levels.npz')); b, old = z['bind'], z['old']; ORIGIN = b[WR]; out = dict(origin=ORIGIN, bind=b[F:F + 15], tips=z['tips'], straight=old[F:F + 15] - old[WR], turns=z['turns'].reshape(15, 3, 3))
    for k in KINDS:
        src = O / ('levels.npz' if k == 'bare' else f'{k}.npz')
        if not src.exists(): print('not there:', k); continue
        q = dict(np.load(src)); out.update({f'{k}.{n}': v for n, v in tight(q['P'], q['N'], q['uv'], q['X']).items()}); out.update({f'{k}.l{i}': q[f'l{i}'].astype(np.uint16) for i in range(3)}); e = np.linalg.norm(np.cross(q['P'][q['l0'][:, 1]] - q['P'][q['l0'][:, 0]], q['P'][q['l0'][:, 2]] - q['P'][q['l0'][:, 0]]), axis=1).sum(); u = q['uv'][q['l0']]; a, c = u[:, 1] - u[:, 0], u[:, 2] - u[:, 0]; g = abs(a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]).sum(); out[f'{k}.metres'] = float(np.sqrt(e / g))
        for n in 'cns': shutil.copyfile(O / f'{"palm" if k == "bare" else k}_{n}.jpg', A / f'palm-{k}_{n}.jpg')
    np.savez_compressed(H.parent / 'data/people/palms.npz', **out); inc(z)
    print({p.name: p.stat().st_size for p in sorted(A.glob('palm-*'))}, (H.parent / 'data/people/palms.npz').stat().st_size)
if __name__ == '__main__': main(*sys.argv[1:3])
