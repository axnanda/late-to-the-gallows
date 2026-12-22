# kit.py: what is made (run by shapes.py, in its name space). Metres, y up, 0 = ground.
def tube(pts, rad, sides=7, seed=0, L=7, K=2, T=128, rough=.12, vs=1.0, cap=True):
    """a round, slightly crooked limb along points; uv: round, along"""
    P = np.asarray(pts, float); n = len(P); r = np.broadcast_to(np.asarray(rad, float), (n,)); d = norm(np.gradient(P, axis=0)); u = np.cross(d[0], [0, 1, 0]); u = np.array([1., 0, 0]) if np.linalg.norm(u) < .1 else u; X = []
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    for i in range(n): u = norm(u - d[i] * (u @ d[i])); w = np.cross(d[i], u); a = np.arange(sides) / sides * 2 * np.pi; ring = P[i] + r[i] * (np.cos(a)[:, None] * u + np.sin(a)[:, None] * w); X.append(ring + (ring - P[i]) * (vn(ring * 5 / max(r[i] * 6, .1) , seed)[:, None] * rough))
    F, U = [], []; c = 2 * np.pi * r.max(); nu = max(1, round(c / .4)) * .5
    for i in range(n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides; q = [a, b, b + sides, a + sides]; uv = [(k / sides * nu, run[i] * vs), ((k + 1) / sides * nu, run[i] * vs), ((k + 1) / sides * nu, run[i + 1] * vs), (k / sides * nu, run[i + 1] * vs)]; F += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]; U += [[uv[0], uv[1], uv[2]], [uv[0], uv[2], uv[3]]]
    V = np.vstack(X); Kt = [K] * len(F)
    if cap:
        for e, i in ((0, 0), (1, n - 1)):
            if r[i] < .006: continue
            b = i * sides
            for k in range(1, sides - 1): t = [b, b + k + 1, b + k] if e == 0 else [b, b + k, b + k + 1]; F.append(t); U.append([((V[j] - P[i]) @ [1, .3, .3] * vs, (V[j] - P[i]) @ [.3, .2, 1] * vs) for j in t]); Kt.append(4 if K == 2 else K)
    m = Me(V, F, np.array(U), L, T, Kt); m.N = smooth(V, m.F); return m
def crook(a, b, n, amp, seed): # a wandering line from a to b
    t = np.linspace(0, 1, n)[:, None]; a, b = np.asarray(a, float), np.asarray(b, float); q = a + (b - a) * t; w = np.stack([vn(np.column_stack([t[:, 0] * 2.7 + k * 9.1, np.full(n, seed * 1.7), np.zeros(n)]), seed) for k in range(3)], 1); return q + w * amp * np.sin(t * np.pi * .5 + .0)
def stone(k, size, M, seed): q = SRC[k]['m']; return q.move(M, k=size)

# ---- boulders ----
BOULD = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
if want('boulder'):
    for j, k in enumerate(BOULD):
        m = SRC[k]['m']; h = reduce(m, 2600); put(f'boulder{j}', [h, reduce(m, 520), reduce(m, 110)], (.6, 0))
if want('cobble'):
    for j, k in enumerate((0, 6, 7, 9)): # water-worn: rounded copies
        s = SRC[k]['m']; P, F, U = bl(s.P, s.F, s.U, [('SMOOTH', dict(factor=.5, iterations=60))]); e = (P - (P.max(0) + P.min(0)) / 2); r = np.ptp(P, 0) / 2; b = norm(e / r) * r * .92; P = e * .45 + b * .55; P[:, 1] -= P[:, 1].min(); P /= np.ptp(P, 0).max(); m = Me(P, F, None, 5); m.N = smooth(P, F); L = [reduce(m, n) for n in (320, 84)]; put(f'cobble{j}', [boxuv(x) for x in L], (.6, 0))

# ---- blocky granite: boxes split by joints, run together, weathered ----
def rockmass(blocks, vox, seed, rough=1.):
    V, F = [], []
    for c, s, M in blocks:
        q = np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)], float); q = q * (np.asarray(s) / 2) * (1 + .10 * R.uniform(-1, 1, (8, 3))); f = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]); F.append(f + 8 * len(V)); V.append(q @ M.T + np.asarray(c))
    P, F = np.vstack(V), np.vstack(F); P, F, _ = bl(P, F, None, [('REMESH', dict(mode='VOXEL', voxel_size=vox)), ('SMOOTH', dict(factor=.5, iterations=max(2, round(.09 / vox))))])
    for a, f, s in ((.075, .9, 1), (.040, 2.6, 2), (.020, 7, 3), (.010, 17, 4)):
        N = smooth(P, F); n = fbm(P * f, seed + s, 3); n = n if s != 2 else np.sign(n) * np.abs(n) ** .5; P = P + N * (n * a * rough)[:, None]
    m = Me(P, F, None, 5); m.N = smooth(P, F); return m
def ledge(w, h, d, seed, cols, rows):
    global R; R = np.random.default_rng(seed); B = [((0, h * .36, -d * .42), (w * .97, h * .74, d * .42), np.eye(3))]; edges = np.sort(R.uniform(-.5, .5, cols - 1)) * .9 * w if cols > 1 else np.array([]); X = np.concatenate([[-w / 2], (np.linspace(-w / 2, w / 2, cols + 1)[1:-1] + R.uniform(-.28, .28, cols - 1) * w / cols), [w / 2]]); lift = R.uniform(-.18, .10, cols)
    for i in range(cols):
        top = h * (1 + lift[i]) * (1 - .25 * (abs(X[i] + X[i + 1]) / w) ** 2); ys = [0]
        while ys[-1] < top - .25: ys.append(min(top, ys[-1] + R.uniform(.55, 1.45) * h / rows)) if top - ys[-1] > .5 * h / rows else ys.append(top)
        for a, b in zip(ys[:-1], ys[1:]):
            m = (a + b) / 2; back = (m / h) ** 1.4 * d * .22 + R.uniform(-.13, .13) * d; dep = d * .78; B.append((((X[i] + X[i + 1]) / 2 + R.uniform(-.04, .04), m - (.18 if a == 0 else 0), d * .32 - back - dep / 2 + .30 * d), (X[i + 1] - X[i] - R.uniform(.02, .09), b - a - R.uniform(.01, .06) + (.36 if a == 0 else 0), dep), rot(R.uniform(-.17, .17), R.uniform(-.07, .09), R.uniform(-.06, .06))))
    for _ in range(cols): s = R.uniform(.35, .95); B.append(((R.uniform(-.45, .45) * w, s * .16, d * R.uniform(.28, .46)), (s * R.uniform(.9, 1.7), s * .75, s), rot(R.uniform(0, 3), R.uniform(-.3, .3), R.uniform(-.3, .3))))
    m = rockmass(B, .045, seed); P = m.P; e = np.clip(np.abs(P[:, 0]) / (w / 2), 0, 1.2); y = np.clip(P[:, 1] / h, 0, 1.2)      # sink the ends into the hill, round the brow, lean the face back
    P[:, 1] *= 1 - .20 * e ** 4; P[:, 2] -= .38 * e ** 3 + .42 * y ** 3 * np.clip(1 + P[:, 2] / d, 0, 1.4); P[:, 0] += .16 * P[:, 1] * vn(np.column_stack([P[:, 0] * .4, P[:, 2] * .4, np.full(len(P), seed)]), 5)
    m.N = smooth(m.P, m.F); return m
def hide(m, d): # drop what is inside the hill, after cutting down
    P = m.P; g = P[m.F].mean(1); n = norm(np.cross(P[m.F[:, 1]] - P[m.F[:, 0]], P[m.F[:, 2]] - P[m.F[:, 0]])); k = ~((g[:, 1] < .12) & (n[:, 1] < -.3)) & ~((n[:, 2] < -.45) & (g[:, 2] < -d * .45) & (g[:, 1] < 1.35)); m.F, m.U, m.L, m.T, m.K = m.F[k], m.U[k], m.L[k], m.T[k], m.K[k]; return m
def three(name, m, n, ao): L = [boxuv(reduce(m, k)) for k in n]; put(name, L, ao)
if want('ledge'):
    for j, (w, h, d, c, r) in enumerate(((5.4, 2.2, 2.6, 4, 3), (4.6, 2.2, 2.4, 3, 2), (6.2, 2.2, 2.8, 5, 3), (3.2, 2.2, 2.2, 2, 2), (5.6, 2.2, 2.6, 5, 4))): (lambda m: put(f'ledge{j}', [hide(boxuv(reduce(m, k)), d) for k in (3900, 860, 170)], (1.4, 0)))(ledge(w, h, d, 100 + j * 7, c, r))

def closed(P, F): # weld, fill the holes of a scan
    import bmesh
    b = bmesh.new(); V = [b.verts.new(p) for p in P.tolist()]
    for f in F.tolist():
        try: b.faces.new([V[i] for i in f])
        except ValueError: pass
    bmesh.ops.remove_doubles(b, verts=b.verts[:], dist=2e-3); e = [x for x in b.edges if x.is_boundary]; print('open edges', len(e)); bmesh.ops.holes_fill(b, edges=e, sides=0); bmesh.ops.triangulate(b, faces=b.faces[:]); b.verts.index_update(); b.verts.ensure_lookup_table(); print('left', sum(x.is_boundary for x in b.edges)); P, F = np.array([v.co[:] for v in b.verts]), np.array([[v.index for v in f.verts] for f in b.faces]); b.free(); return P, F
# ---- Split Rock: a five metre erratic, burst by frost, .9 m of air between the halves ----
if want('split'):
    q = SRC[11]['m']; P = q.P - [0, q.P[:, 1].max() / 2, 0]; P = P * np.array([6.6, 5.6, 5.9]); P[:, 1] -= P[:, 1].min(); half = []; P, QF = closed(P, q.F)
    for s in (-1, 1): # cut along x = 0 with a wandering face; keep one side, push it off
        P0, F0, _ = bl(P, QF, None, [('REMESH', dict(mode='VOXEL', voxel_size=.07))]); wave = lambda p: .16 * fbm(np.column_stack([p[:, 1] * .7, p[:, 2] * .7, np.zeros(len(p))]), 5, 3)
        bx = np.array([[x, y, z] for x in (0, 9) for y in (-1, 8) for z in (-7, 7)], float); bx[:, 0] *= s; f = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]); f = f if s > 0 else f[:, ::-1]
        cut = bpy.data.objects.new('c', bpy.data.meshes.new('c')); cut.data.from_pydata(bx.tolist(), [], f.tolist()); bpy.context.scene.collection.objects.link(cut); A, Fa, _ = bl(P0, F0, None, [('BOOLEAN', dict(operation='INTERSECT', object=cut, solver='EXACT')), ('REMESH', dict(mode='VOXEL', voxel_size=.06)), ('SMOOTH', dict(factor=.5, iterations=2))]); bpy.data.objects.remove(cut)
        near = np.exp(-np.abs(A[:, 0]) / .8); A[:, 0] += wave(A) * near
        for a, fr, sd in ((.10, .5, 1), (.05, 1.7, 2), (.022, 5, 3), (.010, 14, 4)): N = smooth(A, Fa); A = A + N * (fbm(A * fr, 70 + sd, 3) * a)[:, None]
        A, Fa, _ = bl(A, Fa, None, [('REMESH', dict(mode='VOXEL', voxel_size=.05)), ('SMOOTH', dict(factor=.4, iterations=1))])   # heal where a thin edge was pushed through itself
        A = A @ rot(0, 0, -s * .035).T; A[:, 0] += s * .45; half.append(Me(A, Fa, None, 5))
    L = []
    for n in (9000, 1900, 320): L.append(boxuv(join([(lambda h: (setattr(h, 'N', smooth(h.P, h.F)), reduce(h, n // 2))[1])(h.copy()) for h in half])))
    put('split', L, (1.8, 0))

# ---- field walls: stones dropped between two boards and left to settle, as the farmers did ----
def heap(seed, L=2.1, W=.78, H=.95, sizes=(.62, .30), n=46, fallen=0, square=0):
    rg = np.random.default_rng(seed); sc = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(sc.objects)]
    if sc.rigidbody_world is None: bpy.ops.rigidbody.world_add()
    sc.rigidbody_world.point_cache.frame_end = 400; sc.rigidbody_world.substeps_per_frame = 6; sc.rigidbody_world.solver_iterations = 16
    def body(P, F, kind, name): mid = (P.max(0) + P.min(0)) / 2; P = P - mid; me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], F.tolist()); o = bpy.data.objects.new(name, me); o.location = mid; sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; [x.select_set(False) for x in sc.objects]; o.select_set(True); bpy.ops.rigidbody.object_add(type=kind); o.rigid_body.collision_shape = 'CONVEX_HULL' if kind == 'ACTIVE' else 'BOX'; o.rigid_body.friction = .9; o.rigid_body.restitution = 0; o.rigid_body.use_margin = True; o.rigid_body.collision_margin = .002; return o
    cube = np.array([[x, y, z] for x in (-.5, .5) for y in (-.5, .5) for z in (-.5, .5)]); cf = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
    # Blender: z up. x along the wall, y across.
    body(cube * [9, 9, 1] - [0, 0, .5], cf, 'PASSIVE', 'g')
    if not fallen: [body(cube * [L + 2, .5, 4] @ np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1]]) + [0, s * (W / 2 + .25), 1.9], cf, 'PASSIVE', 'b') for s in (-1, 1)]; [body(cube * [.5, 3, 4] + [s * (L / 2 + .25), 0, 1.9], cf, 'PASSIVE', 'e') for s in (-1, 1)]
    st = []; z = .25; vol = 0
    for i in range(n):
        t = i / n; k = int(rg.choice([0, 1, 2, 3, 4, 5, 6, 7, 8] if not square else [3, 6, 7])); s = (sizes[0] * (1 - t) + sizes[1] * t) * rg.uniform(.75, 1.25); q = SRC[k]['m']; kx = s * np.array([1, rg.uniform(.75, 1.05), rg.uniform(.8, 1.1)]); 
        if square: kx = kx * np.array([1, .8, 1])
        ext = np.ptp(q.P, 0) * kx; P, F, _ = bl(q.P, q.F, None, [('DECIMATE', dict(ratio=90 / len(q.F)))]); P = P * kx; c = (P.max(0) + P.min(0)) / 2; P = P - c; B = np.column_stack([P[:, 0], -P[:, 2], P[:, 1]]); o = body(B, F, 'ACTIVE', f's{i}'); o.rigid_body.mass = 2600 * ext.prod() * .5; o.rigid_body.linear_damping = .2; o.rigid_body.angular_damping = .4
        z += ext[1] * .30; along = rg.random() < .6; o.location = (rg.uniform(-1, 1) * (L / 2 - ext[0] * .5), rg.uniform(-1, 1) * max(0, W / 2 - ext[2 if along else 0] * .5) * (1.6 if fallen else 1), z); o.rotation_euler = (rg.uniform(-.2, .2), rg.uniform(-.2, .2), (0 if along else math.pi / 2) + rg.uniform(-.35, .35) + (math.pi if rg.random() < .5 else 0)); st.append((o, k, kx, c)); vol += ext.prod() * .55
        if vol > L * W * H * (.72 if not fallen else .45): break
    for f in range(1, 330): sc.frame_set(f)
    res = []; dg = bpy.context.evaluated_depsgraph_get()
    for o, k, kx, c in st: M = np.array(o.evaluated_get(dg).matrix_world); C = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float); res.append((k, kx, c, C.T @ M[:3, :3] @ C, C.T @ M[:3, 3])) # back to y up: (x, z, -y)
    [bpy.data.objects.remove(o) for o in list(sc.objects)]; return [r for r in res if -.4 < r[4][1] < 2.2 and abs(r[4][0]) < 3 and abs(r[4][2]) < 3]
def wall(name, seed, per=(74, 24), back=150, **k):
    H = heap(seed, **k); rg = np.random.default_rng(seed + 1); L = []; tone = rg.integers(60, 200, len(H))
    for g, n in enumerate(per):
        ms = []
        for (q, kx, c, M, t), tn in zip(H, tone):
            key = (q, n); 
            if key not in RED: RED[key] = reduce(SRC[q]['m'], n)
            r = RED[key].copy(); r.P = r.P * kx - c; r.N = norm(r.N / kx); ms.append(r.move(M, t).tone(tn))
        m = join(ms); a = light(m, 128, .5, 0); vis = a[m.F].max(1) > .045; f = Me(m.P, m.F[vis], m.U[vis], m.L[vis], m.T[vis], m.K[vis], m.N); L.append(f)
    big = sorted(range(len(H)), key=lambda i: -np.prod(H[i][1]) * (1 + .6 * (abs(H[i][4][2]) > .15) + .5 * (H[i][4][1] > .7)))[:34]; ms = []                    # far off: the stones one sees, ten triangles each, before a dark heart
    for i in big:
        q, kx, c, M, t = H[i]; key = (q, 11)
        if key not in RED: RED[key] = reduce(SRC[q]['m'], 11)
        r = RED[key].copy(); m0 = r.P.mean(0); r.P = ((r.P - m0) * 1.14 + m0) * kx - c; r.N = norm(r.N / kx); ms.append(r.move(M, t).tone(tone[i]))
    Pm = np.vstack([h[4] for h in H]); hi = np.percentile(Pm[:, 1], 66); d = .11; box = np.array([[x, y, z] for x in (-1.0, 1.0) for y in (0, hi) for z in (-d, d)]); bf = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]); core = Me(box, bf, None, 5, 30); core.N = smooth(box, bf); core = boxuv(core); core.L[:] = 5; core.T[:] = 7
    L.append(join(ms + ([] if name.startswith('wallf') else [core]))); print(name, len(H), 'stones'); put(name, L, (.5, 0))
RED = {}
if want('wall'):
    for j in range(5): wall(f'wall{j}', 300 + j, H=(.95, .8, 1.0, .88, .7)[j])
    for j in range(2): wall(f'wallfall{j}', 330 + j, fallen=1, n=30, H=.8, W=1.1)
    wall('wallneat', 340, W=.6, H=.75, sizes=(.55, .42), n=26, square=1)

# ---- root plates: the earth and stones a blown-down tree tore up. Trunk lies along +z, the torn side looks to -z. ----
def plate(name, seed, r0):
    rg = np.random.default_rng(seed); n = 44; m = 18; V, F = [], []
    for side in (0, 1):
        for i in range(m + 1):
            for k in range(n): a = k / n * 2 * np.pi; rr = r0 * (.82 + .30 * vn(np.array([[math.cos(a) * 1.6, math.sin(a) * 1.6, seed * .37]]), seed)[0]); rr *= 1 if math.sin(a) > -.45 else .72; f = i / m; x, y = math.cos(a) * rr * f, math.sin(a) * rr * f; th = (.20 + .42 * (1 - f ** 2.2)) * (1 if side == 0 else .55); V.append((x, y, -th if side == 0 else th * .5))
    o = (m + 1) * n
    for side in (0, 1):
        for i in range(m):
            for k in range(n): a, b = side * o + i * n + k, side * o + i * n + (k + 1) % n; q = [a, b, b + n, a + n]; F += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] if side == 0 else [[q[0], q[2], q[1]], [q[0], q[3], q[2]]]
    for k in range(n): a, b = m * n + k, m * n + (k + 1) % n; F += [[a, b, b + o], [a, b + o, a + o]]
    P, F, _ = bl(np.array(V), np.array(F), None, [('REMESH', dict(mode='VOXEL', voxel_size=.05)), ('SMOOTH', dict(factor=.5, iterations=3))])
    for a, fr, s in ((.13, 1.5, 1), (.07, 4, 2), (.035, 10, 3), (.015, 24, 4)): N = smooth(P, F); P = P + N * (fbm(P * fr, seed + s, 3) * a)[:, None]
    soil = Me(P, F, None, 6, 128, 1); soil.N = smooth(P, F); lim, fine, stones = [], [], []; NR = int(rg.integers(10, 14))
    for i in range(NR): # great roots: from the butt over the torn face and out past the rim
        a = i / NR * 2 * np.pi + rg.uniform(-.2, .2); up = math.sin(a); L = r0 * rg.uniform(1.02, 1.5) * (1 if up > -.3 else .62); d = np.array([math.cos(a), math.sin(a), 0]); n_ = 11; t = np.linspace(0, 1, n_); z = .28 - .62 * np.sin(np.clip(t * 1.25, 0, 1) * np.pi * .62) + rg.uniform(-.10, .05); q = d * (t[:, None] * L); q[:, 2] = z; w = np.stack([vn(np.column_stack([t * 4, np.full(n_, i * 3.1 + s), np.full(n_, seed)]), s) for s in range(3)], 1); q += w * np.array([.16, .16, .07]) * t[:, None]; q[:, 2] += np.clip(t - .8, 0, 1) * rg.uniform(-1.6, 1.2); rb = rg.uniform(.07, .13); rad = rb * (1 - t) ** .75 + .012; rad[0] *= 1.35; lim.append(tube(q, rad, 8, seed + i, 7, 2, int(rg.integers(90, 170)), .16, 1.2))
        for b in range(int(rg.integers(2, 5))): j = int(rg.integers(3, n_ - 1)); e = q[j]; dd = norm(d + rg.normal(size=3) * .7); ln = rg.uniform(.25, .75); lim.append(tube(crook(e, e + dd * ln + [0, -.12 * ln, -.05], 9, .13, seed + i * 7 + b), np.linspace(rad[j] * .62, .004, 9), 6, seed + b, 7, 2, int(rg.integers(80, 150)), .1, 1.2, False))
    for i in range(120): a = rg.uniform(0, 6.283); rr = r0 * math.sqrt(rg.random()) * .95; e = np.array([math.cos(a) * rr, math.sin(a) * rr, -.30 - .2 * (1 - (rr / r0) ** 2)]); fine.append(tube(crook(e + [0, 0, .12], e + [rg.normal() * .16, -rg.uniform(.05, .42), -rg.uniform(.02, .2)], 5, .09, i + seed), np.linspace(.008, .0015, 5), 3, i, 7, 2, int(rg.integers(60, 130)), 0, 1.2, False))
    for i in range(int(rg.integers(6, 10))): a = rg.uniform(0, 6.283); rr = r0 * rg.uniform(.25, .92); s = rg.uniform(.16, .46); k = int(rg.integers(0, 9)); M = rot(rg.uniform(0, 6.28), rg.uniform(-1, 1), rg.uniform(-1, 1)); stones.append((k, M, (math.cos(a) * rr, math.sin(a) * rr, -.36 - .16 * (1 - (rr / r0) ** 2)), s, int(rg.integers(90, 190))))
    butt = tube([[0, 0, -.05], [0, 0, .25], [0, .0, .6], [0, 0, 1.0]], [.52, .36, .29, .26], 14, seed + 50, 7, 2, 128, .10, 1.0); hold = min(.62 * r0, 1.05); L = []
    for g, (ns, nb, keep) in enumerate(((1500, 110, 1), (380, 26, .0), (110, 0, 0))):
        ms = [boxuv(reduce(soil, ns))]; ms += [(lambda q: q.move(t=(0, -SRC[k]['P'][:, 1].max() / 2, 0)))(reduce(SRC[k]['m'], nb)).move(M, t, s).tone(tn) for k, M, t, s, tn in stones] if nb else []
        big = [x for x in lim if len(x.F) >= 160]; ms += (lim + fine + [butt] if g == 0 else [reduce(x, 34 if g == 1 else 10) for x in big] + [reduce(butt, 40 if g == 1 else 14)]); q = join(ms); L.append(q.move(rot(0, -.10, 0), (0, hold, 0)))
    put(name, L, (.7, 0))
if want('plate'):
    for j, r in enumerate((1.55, 1.25, 1.95)): plate(f'plate{j}', 500 + j * 11, r)

# ---- roots of a living tree over the edge of a ledge or wall: trunk foot at 0,0,0, the drop begins at z = .35 and is 1.1 m high ----
if want('roots'):
    for j in range(3):
        rg = np.random.default_rng(700 + j); ms = []
        for i in range(6):
            a = -1.15 + i * .46 + rg.uniform(-.12, .12); L = 14; s = np.linspace(0, 1, L); x = np.sin(a) * s * rg.uniform(.9, 1.7) + .10 * vn(np.column_stack([s * 4, np.full(L, i * 5.), np.full(L, j * 3.)]), 3); run = s * rg.uniform(1.5, 2.0); z = np.minimum(run * math.cos(a) , .42 + .10 * s); over = np.maximum(run * math.cos(a) - .40, 0); y = .06 - over * 1.0 + .05 * vn(np.column_stack([s * 5, np.full(L, i * 2.), np.full(L, j + 9.)]), 4) + .10 * (1 - s) ** 3; z += .05 * vn(np.column_stack([s * 5, np.full(L, i * 7.), np.full(L, j + 2.)]), 6); rad = rg.uniform(.05, .085) * (1 - s) ** .7 + .010; ms.append(tube(np.column_stack([x, y, z]), rad, 8, i + j * 9, 7, 2, int(rg.integers(100, 170)), .14, 1.2, False))
            q = ms[-1]; b = int(rg.integers(5, 9)); e = np.array([x[b], y[b], z[b]]); ms.append(tube(crook(e, e + [rg.normal() * .35, -.55, .10], 6, .08, i), np.linspace(rad[b] * .6, .005, 6), 5, i, 7, 2, 120, .1, 1.2, False))
        m = join(ms); put(f'roots{j}', [m, join([reduce(x, 26) for x in ms])], (.5, None))

# ---- water works ----
def stick(rg, a, d, L, r, sides, seg, seed, peeled): T = int(rg.integers(150, 250)) if peeled else int(rg.integers(60, 120)); b = np.asarray(a) + norm(np.asarray(d, float)) * L; return tube(crook(a, b, seg + 1, .05 * L, seed), np.linspace(r, r * .55, seg + 1), sides, seed, 7, 4 if peeled else 2, T, .06, 1.6, True)
if want('dam'):
    for j in range(3): # 3 m of dam: x along, z downstream; the crest is .55 over the ground bank
        rg = np.random.default_rng(800 + j); S = []
        for i in range(120):
            t = rg.random(); L = rg.uniform(.7, 2.3); r = rg.uniform(.010, .034) * (1 + .5 * (rg.random() < .08)); x = rg.uniform(-1.6, 1.6); down = rg.random() < .62; z = rg.uniform(-.55, 1.5); y = .30 - max(z, 0) * .36 - max(-z, 0) * .45 + rg.uniform(-.05, .22); d = (rg.normal() * .45, -.33 + rg.normal() * .12, 1) if down else (1 if rg.random() < .5 else -1, rg.normal() * .10, rg.normal() * .35); S.append((r * math.sqrt(L), stick(rg, (x, y, z), d, L, r, 5, 3, 800 + i, rg.random() < .6)))
        S.sort(key=lambda q: -q[0]); g = np.linspace(-1, 1, 15); X, Z = np.meshgrid(g * 1.62, np.linspace(-.9, 1.7, 11)); Y = .27 - np.maximum(Z, 0) * .37 - np.maximum(-Z, 0) * .55 + .09 * fbm(np.stack([X * 1.5, np.full_like(X, j * 3.), Z * 1.5], -1), 9, 3); P = np.column_stack([X.ravel(), Y.ravel(), Z.ravel()]); F = [[a, a + 15, a + 1] for a in range(150) if a % 15 < 14] + [[a + 1, a + 15, a + 16] for a in range(150) if a % 15 < 14]; mud = boxuv(Me(P, F, None, 6, 100, 1)); mud.N = smooth(P, mud.F)
        put(f'dam{j}', [join([mud] + [s for _, s in S]), join([mud] + [reduce(s, 12) for _, s in S[:60]]), join([mud] + [reduce(s, 8) for _, s in S[:16]])], (.5, None))
if want('lodge'):
    rg = np.random.default_rng(880); S = []; n = 20; a = np.linspace(0, 2 * np.pi, n, endpoint=False); V = [(0, 1.55, 0)]; F = []
    for q, (r, y) in enumerate(((.8, 1.38), (1.6, .92), (2.4, .32), (3.0, -.5))): V += [(math.cos(t) * r * (1 + .1 * math.sin(3 * t + q)), y, math.sin(t) * r) for t in a]
    for k in range(n): F.append([0, 1 + (k + 1) % n, 1 + k]); [F.extend([[1 + q * n + k, 1 + q * n + (k + 1) % n, 1 + (q + 1) * n + (k + 1) % n], [1 + q * n + k, 1 + (q + 1) * n + (k + 1) % n, 1 + (q + 1) * n + k]]) for q in range(3)]
    mud = boxuv(Me(np.array(V, float), F, None, 6, 90, 1)); mud.N = smooth(mud.P, mud.F)
    for i in range(210): t = rg.uniform(0, 6.283); r = 2.5 * math.sqrt(rg.random()); y = 1.55 * (1 - (r / 2.95) ** 1.7) + rg.uniform(.0, .12); L = rg.uniform(.8, 2.4); o = np.array([math.cos(t), -.55 - .2 * r, math.sin(t)]); d = norm(np.array([-math.sin(t), 0, math.cos(t)]) * rg.normal() * 1.1 + o * rg.choice([-1, 1])); c = np.array([math.cos(t) * r, y, math.sin(t) * r]); S.append((rg.random(), stick(rg, c - d * L / 2, d, L, rg.uniform(.010, .036), 5, 3, 900 + i, rg.random() < .5)))
    put('lodge', [join([mud] + [s for _, s in S]), join([mud] + [reduce(s, 12) for _, s in S[:90]]), join([mud] + [reduce(s, 8) for _, s in S[:22]])], (.5, 0))
if want('snag'):
    for j in range(4): # trees the pond drowned: grey, bare, broken
        rg = np.random.default_rng(950 + j); H = (8.5, 5.2, 11, 3.1)[j]; r0 = (.15, .13, .19, .16)[j]; n = 12; t = np.linspace(0, 1, n); p = crook((0, -.5, 0), (rg.normal() * .45, H, rg.normal() * .45), n, .16, j + 3); ms = [tube(p, r0 * (1 - t * .72) * (1 + .5 * np.exp(-t * 22)), 10, j, 7, 4, 205, .10, .62)]
        e = p[-1]; ms += [tube([e - [0, .1, 0], e + [rg.normal() * .05, rg.uniform(.12, .5), rg.normal() * .05]], [r0 * .16, .004], 4, k, 7, 4, 215, 0, .9, False) for k in range(5)]
        for i in range(int(H * 2.6)): f = rg.uniform(.18, .97); k = int(f * (n - 1)); c = p[k] + (p[min(k + 1, n - 1)] - p[k]) * (f * (n - 1) - k); a = rg.uniform(0, 6.283); L = rg.uniform(.12, 1.7) * (1.15 - f) ** .5 * (1 if rg.random() < .6 else .35); ms.append(tube(crook(c, c + np.array([math.cos(a), rg.uniform(-.45, .35), math.sin(a)]) * L, 8, .14 * L, i), np.linspace(r0 * .24 * (1.1 - f * .6), .004, 8), 6, i, 7, 4, int(rg.integers(180, 230)), .1, .9, False))
        put(f'snag{j}', [join(ms), join([reduce(ms[0], 60)] + [reduce(x, 10) for x in ms[6:]]), join([reduce(ms[0], 22)] + [reduce(x, 6) for x in ms[6:14]])], (.5, None))
if want('tussock'):
    for j in range(3): # sedge hummock: old straw hanging, a few green blades. uv = colour
        rg = np.random.default_rng(980 + j); L = []
        for nb, wide, seg in ((190, .0055, 3), (64, .011, 2), (16, .03, 1)):
            rg = np.random.default_rng(980 + j); V, F, U, T = [], [], [], []
            for i in range(nb):
                a = rg.uniform(0, 6.283); r = .15 * math.sqrt(rg.random()); ln = rg.uniform(.35, .85); lean = rg.uniform(.15, 1.0); hue = rg.random(); c = np.array([.36, .27, .125]) if hue < .62 else np.array([.21, .20, .075]) if hue < .86 else np.array([.19, .115, .055]); c = c * rg.uniform(.7, 1.15); o = np.array([math.cos(a) * r, .12, math.sin(a) * r]); d = np.array([math.cos(a), 0, math.sin(a)]); s = np.array([-d[2], 0, d[0]]); b = len(V)
                for q in range(seg + 1): f = q / seg; pt = o + d * (lean * ln * f * f * .9 + r * f) + np.array([0, ln * (f - .62 * lean * f * f), 0]); w = wide * (1 - f * .85); V += [pt - s * w, pt + s * w]
                for q in range(seg): k = b + q * 2; T0 = [[k, k + 1, k + 3], [k, k + 3, k + 2]]; F += T0 + [t[::-1] for t in T0]; U += [[(c[0], c[1])] * 3] * 4; T += [int(c[2] * 255)] * 4
            P = np.array(V); m = Me(P, F, np.array(U), 5, T, 3); m.N = norm(P * [1, .4, 1] + [0, .35, 0]); hump = SRC[6]['m']; h = reduce(hump, 60 if nb > 100 else 24).move(k=(.52, .42, .60), t=(0, -.12, 0)); h.L[:] = 6; h.K[:] = 1; h = boxuv(h); L.append(join([m, h]))
        put(f'tussock{j}', L, (.35, 0))
if want('gate'): # a barway in a stone wall: two split granite posts with drill marks, three poles
    B = [rockmass([((s * 1.45, .55, 0), (.24, 1.75, .22), rot(.1 * s, .02, .03 * s))], .03, 40 + s, .28) for s in (-1, 1)]; ms = []
    rg = np.random.default_rng(41); poles = [tube(crook((-1.62, y, .16), (1.62, y + rg.uniform(-.05, .05), .16), 7, .06, i), np.linspace(.055, .040, 7), 7, i, 7, 4, 175, .08, 1.0) for i, y in enumerate((.42, .76, 1.10))]; poles[2] = tube(crook((-1.55, 1.08, .16), (1.35, .03, .55), 7, .06, 9), np.linspace(.055, .04, 7), 7, 9, 7, 4, 160, .08, 1.0)
    put('gate', [join([boxuv(reduce(b, 300)) for b in B] + poles), join([boxuv(reduce(b, 40)) for b in B] + [reduce(p, 26) for p in poles])], (.5, 0))
