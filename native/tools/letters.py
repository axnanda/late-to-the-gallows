#!/usr/bin/env python3
"""The letters of the signs below: outlines of free fonts cut into triangles, once and by hand, so that the cook needs neither fonts nor a cutter.   python3 tools/letters.py FOLDER_WITH_TTF     (needs fonttools, mapbox_earcut)  -> data/farm/letters.json.gz
{font: {letter: [advance, [x, y, ...], [three corners of each triangle ...]]}}; a capital is 1 high and stands on 0. Fonts: S Allerta Stencil, B Barlow Condensed (SIL Open Font License), H Permanent Marker (Apache License 2.0)"""
import gzip, json, sys
import numpy as np
import mapbox_earcut as earcut
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
FONTS = {'S': ('AllertaStencil-Regular.ttf', .012), 'B': ('BarlowCondensed-SemiBold.ttf', .008), 'H': ('PermanentMarker-Regular.ttf', .016)}
CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,-!:?'/+%&()"; MARKS = {     # drawn here, one high: arrows, a bolt, waves
    '<': [(0, .5), (.42, .92), (.42, .64), (.95, .64), (.95, .36), (.42, .36), (.42, .08)], '>': [(.95, .5), (.53, .92), (.53, .64), (0, .64), (0, .36), (.53, .36), (.53, .08)], '^': [(.42, 1), (.84, .56), (.56, .56), (.56, 0), (.28, 0), (.28, .56), (0, .56)], '|': [(.42, 0), (.84, .44), (.56, .44), (.56, 1), (.28, 1), (.28, .44), (0, .44)],
    '\x01': [(.46, 1), (.08, .44), (.34, .44), (.20, 0), (.66, .60), (.38, .60), (.62, 1)]}
def thin(P, e):
    """a closed line with the points left out that change it by less than e"""
    def cut(a):
        if len(a) < 3: return a
        d = a[-1] - a[0]; n = np.linalg.norm(d); h = np.abs(d[0] * (a[:, 1] - a[0, 1]) - d[1] * (a[:, 0] - a[0, 0])) / n if n > 1e-9 else np.linalg.norm(a - a[0], axis=1); k = int(h.argmax())
        return np.concatenate([cut(a[:k + 1])[:-1], cut(a[k:])]) if h[k] > e else a[[0, -1]]
    P = np.array(P); far = int(np.linalg.norm(P - P[0], axis=1).argmax()); return np.concatenate([cut(P[:far + 1])[:-1], cut(np.concatenate([P[far:], P[:1]]))[:-1]])
def area(P): return .5 * float(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))
def inside(q, P):
    x, y = P.T; X, Y = np.roll(x, -1), np.roll(y, -1); m = (y > q[1]) != (Y > q[1]); return bool(np.sum(m & (q[0] < x + (q[1] - y) * (X - x) / np.where(Y == y, 1e-12, Y - y))) & 1)
def cutup(rings):
    rings = sorted(rings, key=lambda r: -abs(area(r))); groups = []
    for r in rings:
        deep = [g for g in groups if inside(r[0], g[0])]; host = deep[-1] if deep else None
        if host is not None and not any(inside(r[0], h) for h in host[1:]): host.append(r)
        else: groups.append([r])
    V, I = [], []
    for g in groups: P = np.concatenate(g); I += [int(k) + len(V) for k in earcut.triangulate_float64(P, np.cumsum([len(r) for r in g]).astype(np.uint32))]; V += P.tolist()
    return [round(v, 3) for p in V for v in p], I
def main(folder):
    out = {}
    for key, (file, e) in FONTS.items():
        f = TTFont(f'{folder}/{file}'); cm, gs = f.getBestCmap(), f.getGlyphSet(); hm = f['hmtx']; g = out[key] = {}
        def rings(c):
            pen = DecomposingRecordingPen(gs); gs[cm[ord(c)]].draw(pen); R, cur = [], []
            for op, a in pen.value:
                if op == 'moveTo': cur = [a[0]]
                elif op == 'lineTo': cur.append(a[0])
                elif op == 'qCurveTo':
                    pts = list(a); p0 = cur[-1]
                    for k in range(len(pts) - 1): q = pts[k]; p1 = pts[k + 1] if k == len(pts) - 2 else ((pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2); cur += [tuple((1 - t) ** 2 * p0[i] + 2 * t * (1 - t) * q[i] + t * t * p1[i] for i in (0, 1)) for t in (.25, .5, .75, 1)]; p0 = p1
                elif op == 'curveTo': p0 = cur[-1]; b, c_, d = a; cur += [tuple((1 - t) ** 3 * p0[i] + 3 * t * (1 - t) ** 2 * b[i] + 3 * t * t * (1 - t) * c_[i] + t ** 3 * d[i] for i in (0, 1)) for t in (.2, .4, .6, .8, 1)]
                elif op in ('closePath', 'endPath') and len(cur) > 2: R.append(np.array(cur, float))
            return R
        cap = max(r[:, 1].max() for r in rings('H'))
        for c in CHARS:
            if ord(c) not in cm: continue
            R = [thin(r / cap, e) for r in rings(c)]; V, I = cutup([r for r in R if len(r) > 2]); g[c] = [round(hm[cm[ord(c)]][0] / cap, 3), V, I]
        g[' '] = [round(max(hm[cm[32]][0] / cap, .3), 3), [], []]
        for c, p in MARKS.items(): V, I = cutup([np.array(p, float)]); g[c] = [max(p)[0] + .12, V, I]
        print(key, len(g), sum(len(v[2]) for v in g.values()) // 3 / len(g))
    with open('data/farm/letters.json.gz', 'wb') as f: f.write(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0))
if __name__ == '__main__': main(sys.argv[1])
