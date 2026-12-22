from bake import *
H = load('hand_fine'); FR = load('hand_base')['frame']; X, A, D = FR.T; B = base(); b = B['bones']; Hw = b['R_Hand']; mm = 1e-3; unit = lambda x: x / np.linalg.norm(x)
fa = unit(Hw - b['R_Forearm'])
class HF:
    """hand coordinates as pictures for a built piece; idx: for every vertex of the piece its vertex in hand_fine"""
    def __init__(h, P, idx):
        f = lambda k: P.feat(H[k][idx]); h.s = P.feat(H['s'][idx]); h.dd, h.lat, h.r, h.on, h.nail, h.vein, h.x, h.a, h.d = (f(k) for k in ('dd', 'lat', 'r', 'on', 'nail', 'vein', 'x', 'a', 'd')); h.fi = np.rint(f('fi')).astype(int); p, N = P.P, P.N; h.p, h.N = p, N
        h.fin = smoothstep(.45, .8, h.on); h.cos = np.clip(h.dd / np.maximum(h.r, 1e-4), -1, 1); h.up = smoothstep(.15, .6, h.cos) * h.fin; h.dn = smoothstep(.05, .5, -h.cos) * h.fin; h.bk = smoothstep(.0, .45, N @ D) * (1 - h.fin); h.pm = smoothstep(.0, .45, -(N @ D)) * (1 - h.fin)
def tile_img(name, m='Diffuse', res='2k'):
    im = cv2.imread(f'{DL}/ph/{name}_{m}_{res}.jpg', cv2.IMREAD_UNCHANGED).astype(np.float32) / 255; return im[..., ::-1].copy() if im.ndim == 3 else im
def scan(name, uv, size, m='Diffuse', res='2k', crop=None):
    """a scanned cloth laid on the piece; uv in metres, size of the picture in metres. crop (x0, x1): use only that strip, mirrored"""
    im = tile_img(name, m, res); n = np.array([im.shape[1], im.shape[0]]); q = uv / size
    if crop: x0, x1 = crop; w_ = x1 - x0; t = (q[..., 0] / w_) % 2; q = np.stack([x0 + w_ * np.where(t > 1, 2 - t, t), q[..., 1]], -1)
    q = q % 1 * n; r = cv2.remap(np.pad(im, ((0, 2), (0, 2)) + ((0, 0),) * (im.ndim - 2), mode='wrap'), q[..., 0].astype(np.float32), q[..., 1].astype(np.float32), cv2.INTER_LINEAR); return lin(r) if m == 'Diffuse' else r
def rel(c):
    """how much lighter or darker than its average"""
    l = c @ np.array([.2126, .7152, .0722], np.float32); return l / l.mean()
def stitch(dist, along, off=1.6 * mm, pitch=3.0 * mm, ln=2.0 * mm, wd=.32 * mm, slant=.18):
    t = (along % pitch) - pitch / 2; e = dist - off - t * slant; d = np.hypot(np.maximum(np.abs(t) - ln / 2, 0), e); m = smoothstep(wd * 1.25, wd * .7, d); hole = np.exp(-(np.hypot(np.abs(t) - ln / 2 - .25 * mm, e) / (.35 * mm)) ** 2); groove = np.exp(-(e / (.7 * mm)) ** 2); return m, .16 * mm * m * (1 - (np.abs(t) / (ln / 2 + wd)) ** 2 * .5) - .10 * mm * hole - .07 * mm * groove
def convex(V, F, it=6, w=None):
    """>0 on ridges, <0 in hollows, about the size of `it` rounds of smoothing"""
    n = weldn(V, F); return ((V - lap(V, F, it)) * n).sum(1)
def loops(F, n):
    """ordered border loops of a triangle or quad mesh"""
    E = {}; 
    for f in F:
        f = list(dict.fromkeys(int(i) for i in f))
        for a, b_ in zip(f, f[1:] + f[:1]): E[(a, b_)] = 1
    nx = {a: b_ for (a, b_) in E if (b_, a) not in E}; out = []; seen = set()
    for a in list(nx):
        if a in seen: continue
        l = [a]; seen.add(a); c = nx[a]
        while c in nx and c not in seen: l.append(c); seen.add(c); c = nx[c]
        out.append(l)
    return out
def hem(V, F, uv, w, loop, prof, uvshift=(0, 0), smooth_n=4):
    """adds rings along a border loop. prof: [(out along normal, on past the edge)] in metres measured from the border. Gives cloth a real thickness.
    returns V, F, uv(tri corners), w and the index each new vertex came from"""
    N = weldn(V, F); L = np.array(loop); n = len(L); Nl = N[L]; T = np.roll(V[L], -1, 0) - np.roll(V[L], 1, 0); T /= np.linalg.norm(T, axis=1, keepdims=True); Oo = np.cross(T, Nl); Oo /= np.linalg.norm(Oo, axis=1, keepdims=True)
    inn = V.copy(); c = V[F].mean(1); cen = c[np.isin(F, L).any(1)].mean(0); 
    # away from the cloth
    tri = {}; 
    for f in F:
        for a in f: tri.setdefault(int(a), []).append(f)
    aw = np.array([V[i] - np.mean([V[f].mean(0) for f in tri[int(i)]], 0) for i in L]); sg = np.sign((aw * Oo).sum()); Oo *= sg; for_ = Oo
    for _ in range(smooth_n): Nl = (np.roll(Nl, 1, 0) + 2 * Nl + np.roll(Nl, -1, 0)) / 4; for_ = (np.roll(for_, 1, 0) + 2 * for_ + np.roll(for_, -1, 0)) / 4
    Nl /= np.linalg.norm(Nl, axis=1, keepdims=True); for_ /= np.linalg.norm(for_, axis=1, keepdims=True); rings = [L]; VV = [V]; src = [np.arange(len(V))]; o = len(V)
    for a, c_ in prof: VV.append(V[L] + Nl * a + for_ * c_); src.append(L); rings.append(np.arange(o, o + n)); o += n
    Vn = np.concatenate(VV); src = np.concatenate(src); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[V[L], V[L[:1]]], axis=0), axis=1))]; r = np.r_[0, np.cumsum([np.hypot(a - p, c_ - q) for (p, q), (a, c_) in zip([(0, 0)] + prof[:-1], prof)])]; NF = []; NU = []; base_uv = np.array([uv.reshape(-1, 2).max(0)[0] + .02 + uvshift[0], uvshift[1]])
    # does the border run with the triangles? then the strip runs against it
    for j in range(len(rings) - 1):
        for i in range(n):
            k = (i + 1) % n; a, b_, c_, d = rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]; ua, ub, uc, ud = (s[i], r[j]), (s[i + 1], r[j]), (s[i + 1], r[j + 1]), (s[i], r[j + 1]); NF += [[b_, a, d], [b_, d, c_]]; NU += [[ub, ua, ud], [ub, ud, uc]]
    return Vn, np.r_[F, np.array(NF)], np.r_[uv, np.array(NU) + base_uv], w[src], src
def skin_paint(P, g):
    """colour, height, roughness of bare skin and nails"""
    s, dd, lat, r, nail, vein, x, a, fi, p, N, fin, up, dn, bk, pm = g.s, g.dd, g.lat, g.r, g.nail, g.vein, g.x, g.a, g.fi, g.p, g.N, g.fin, g.up, g.dn, g.bk, g.pm
    nail_=smoothstep(.35,.65,nail)
    n1=noise(p,120,3,1); n2=noise(p,420,2,2); n3=noise(p,40,3,3); h=np.zeros_like(x)
    def line(t,wd): return gauss(t,wd)
    jw=.35*mm*n1*2+.25*mm*n2
    # backs of the finger joints: loose skin folded across
    cr=0
    for j,(k,sp_) in enumerate(((1,(-5.2,-3.5,-2.1,-.8,.5,1.8,3.2,4.8)),(2,(-3.0,-1.7,-.5,.7,1.9)))):
        for i,q in enumerate(sp_): t=s[...,k]-(q*mm)*(1+(lat/.011)**2*.55)+jw*1.6+.0005*np.sin(lat*900+i*2.1); cr=cr+line(t,.24*mm)*(.6+.4*np.sin(i*2.7+j))*smoothstep(.0115,.005,np.abs(lat)+0*x)
    hh=None; h-=.42*mm*cr*up; swell=(line(s[...,1],.0052)+.8*line(s[...,2],.0036))*up; h+=.25*mm*swell*noise(p,260,2,5)
    # knuckles: a net of short creases
    kn=0
    for q in range(1,5): J=b[f'R_Finger{q}']; dl=np.linalg.norm((p-J)-((p-J)@D)[...,None]*D,axis=-1); kn=np.maximum(kn,gauss(dl,.0085))
    # skin net everywhere on the back: cells stretched across the hand
    q=np.stack([(p-Hw)@X*1.25,(p-Hw)@A*.75,(p-Hw)@D],-1); w1,w2=worley(q,820,3); net=np.clip((w2-w1)*2.2,0,1); w3,w4=worley(q,330,4); net2=np.clip((w4-w3)*2.6,0,1); backs=np.clip(bk+up+.55*(1-bk-up-dn-pm),0,1)*(1-nail_)
    h+=backs*(.055*mm*net+.075*mm*net2*(.7+.9*kn+.6*swell)); h-=.14*mm*kn*bk*np.clip(noise(q,300,2,8)*2.5,0,1)
    wr=0
    for i,q in enumerate((-.007,-.0045,.0,.004)): wr=wr+line(x-q+.0016*np.sin(a*130+i)+jw,.45*mm)*(1,.6,1,.5)[i]
    h-=wr*(.2*mm*pm+.03*mm*bk)*(.5+.5*np.clip(n3*3+.5,0,1))
    # palm side: joint creases, the three big lines, a scatter of small ones
    pc=0
    for k,qs in ((1,(-1.0,1.3)),(2,(-.5,))):
        for i,q in enumerate(qs): t=s[...,k]-q*mm+jw+.0005*np.sin(lat*260+i); pc=pc+line(t,.42*mm)*(1 if i==0 else .35)
    web=.021; pc=pc+.45*line(s[...,0]-web+jw*2+.0008*np.sin(lat*200),.45*mm)*(fi>0); h-=.42*mm*pc*dn
    hp=np.stack([x,a,0*x],-1); pal=0
    for c_,wd,am in (([(.083,.036),(.070,.014),(.0615,-.010),(.060,-.036)],.6,.8),([(.064,.040),(.056,.018),(.044,-.006),(.030,-.034)],.6,.75),([(.064,.041),(.050,.020),(.030,.010),(.006,.009)],.65,1.),([(.052,-.004),(.030,-.002),(.010,.002)],.4,.45),([(.030,.030),(.022,.022),(.012,.020)],.35,.4),([(.074,-.012),(.066,-.020),(.050,-.026)],.35,.4)):
        dl,_=polydist(hp+np.stack([jw*2,jw*2,0*x],-1),curve([(u,v,0) for u,v in c_],24)); pal=pal+am*line(dl,wd*mm)
    h-=.5*mm*pal*pm; fine=np.abs(noise(p,170,3,11)); small=smoothstep(.07,.0,fine)*(pm+dn); small=small*.5; h-=.05*mm*small
    ridge=np.sin((s[...,2]*np.cos(lat*90)+np.abs(lat)*.35+noise(p,90,1,4)*.6*mm)*2*np.pi/(.62*mm)); h+=.022*mm*ridge*np.clip(dn+pm*.5,0,1)*(1-nail_)
    h+=.05*mm*noise(p,2200,1,9)*(1-nail_)
    # nails: smooth plate, cuticle, groove
    rim=np.clip(1-np.abs(nail-.42)/.26,0,1); h=h*(1-nail_)+nail_*(.02*mm*noise(np.stack([lat*6,s[...,2]*.3,0*x],-1),500,1,6)-.0*mm); h+=.16*mm*np.exp(-((nail-.22)/.1)**2)-.38*mm*rim**2; hang=noise(p,900,2,12)*np.exp(-((nail-.2)/.12)**2); h+=.1*mm*hang
    # colour
    base_=S(188,142,117); red=S(176,104,84); pale=S(206,166,138); yel=S(196,150,112); blue=S(140,122,122)
    col=np.broadcast_to(base_,p.shape).copy(); col=mix(col,pale,np.clip(.5*pm+.45*dn,0,1)*.7); col=mix(col,red,np.clip(.62*kn*bk+.55*swell+.42*smoothstep(.006,.02,s[...,2])*fin*(1-nail_)+.38*smoothstep(.0,.6,-n3)*(pm+dn)*.8+.25*pm*smoothstep(.02,.045,np.abs(a)),0,1)); col=mix(col,blue,np.clip(vein*bk*.17,0,1)); col=mix(col,yel,np.clip(.35*smoothstep(.0,.5,n3),0,1))
    col*=(1+.10*n1+.06*n2+.05*noise(p,1500,1,14))[...,None]; frk=smoothstep(.62,.8,1-worley(p,210,21)[0]*1.6)*smoothstep(.1,.5,noise(p,60,2,22)+.15)*backs; col=mix(col,S(140,92,66),frk*.45)
    deep=np.clip(cr*up*.45+pc*dn*.42+pal*pm*.36+wr*.12+small*.2,0,1); col=mix(col,S(118,66,50),deep*.40)
    dirt=S(52,40,30); lod=smoothstep(.0,.55,noise(p,55,4,31)+.12); grime=np.clip(deep*.75*lod+.22*lod*(1-net2)*backs+.10*lod,0,1)*(1-nail_); col=mix(col,dirt,grime*.62)
    nl=smoothstep(.5,.9,nail); up_n=s[...,2]; ncol=mix(np.broadcast_to(S(206,150,132),p.shape),S(214,176,158),np.clip(1-smoothstep(.0085,.0135,up_n),0,1)*.6); tipn=np.array([.0270,.0222,.0232,.0222,.0195])[np.clip(fi,0,4)]; free=smoothstep(-.0012,.0002,up_n-(tipn-.0022)-(lat/.006)**2*.0012); ncol=mix(ncol,S(196,184,160),free*.85); under=np.exp(-((up_n-(tipn-.0004)-(lat/.006)**2*.0012)/.0008)**2); ncol=mix(ncol,S(62,46,34),under*.55+.12*lod); col=mix(col,ncol*(1+.05*n2)[...,None],nl); col=mix(col,S(70,44,34),np.clip(rim**2*.55,0,1))
    scar,_=polydist(p,[Hw+X*.045+A*.012+D*.03,Hw+X*.056+A*.005+D*.03]); sm=gauss(scar-0,.0009)*bk*0
    aoc=np.clip(P.ao,0,1)**1.1; col*=mix(np.broadcast_to(np.array([.62,.42,.36],np.float32),p.shape),np.array([1.,1,1],np.float32),aoc)
    rough=.60-.08*n2-.10*nail_*1.6+.10*(pm+dn)*.4+.14*grime-.05*swell; rough=np.where(nail_>.5,.34+.12*lod,rough); rough=np.clip(rough,.28,.9)
    return col, h, rough

def knit(u, v, pu, pv, seed=0):
    """stocking stitch: height 0..1 and a random number per stitch. u across, v along, metres"""
    fu = (u / pu) % 1; k = np.abs(fu - .5); vv = v / pv + k * 1.1; fv = vv % 1; leg = (fu * 2) % 1; tube = np.sqrt(np.clip(1 - ((leg - .5) / .52) ** 2, 0, 1)); h_ = tube * (.45 + .55 * np.sin(np.pi * fv) ** .6); iu, iv = np.floor(u / pu).astype(np.int64), np.floor(vv).astype(np.int64); r = (np.sin(iu * 127.1 + iv * 311.7 + seed * 17.3) * 43758.5453) % 1; return h_, r
class Glove:
    """a hand-shaped blank a little larger than the hand, with the tailor's seam round its sides"""
    def __init__(g, it=26):
        V0, F0 = H['v'], H['f']; g.F0 = F0; isl = uv_islands(F0, H['uv']); lab = np.zeros(len(V0)); cn = np.zeros(len(V0))
        for i, s_ in ((0, 1.), (1, -1.)): np.add.at(lab, F0[isl == i].ravel(), s_); np.add.at(cn, F0[isl == i].ravel(), 1)
        lab /= np.maximum(cn, 1); lab = lap(lab[:, None], F0, 90)[:, 0]; e = np.concatenate([F0[:, [0, 1]], F0[:, [1, 2]], F0[:, [2, 0]]]); m = lab[e[:, 0]] * lab[e[:, 1]] < 0; e = e[m]; t = lab[e[:, 0]] / (lab[e[:, 0]] - lab[e[:, 1]]); g.lab = lab
        g.V = lap(V0, F0, it); n = weldn(g.V, F0); n = lap(n, F0, 10); g.n = n / np.linalg.norm(n, axis=1, keepdims=True); pts = g.V[e[:, 0]] * (1 - t[:, None]) + g.V[e[:, 1]] * t[:, None]; g.sd = cKDTree(pts).query(g.V)[0]
        s = H['s']; g.s, g.lat, g.dd, g.r, g.fi, g.on, g.x, g.a = s, H['lat'], H['dd'], H['r'], H['fi'], H['on'], H['x'], H['a']; g.fin = smoothstep(.4, .85, g.on); g.cos = np.clip(g.dd / np.maximum(g.r, 1e-4), -1, 1); g.bk = smoothstep(.1, .6, g.n @ D) * (1 - g.fin); g.pm = smoothstep(.1, .6, -(g.n @ D)) * (1 - g.fin); g.V0 = V0
    def folds(g, k=1.):
        s, lat, fin, fi = g.s, g.lat, g.fin, g.fi; V0 = g.V0; wob = noise(V0, 55, 2, 3); h = np.zeros(len(V0))
        for j, pos in ((1, (-.0165, -.010, -.0042, .0042, .0095)), (2, (-.0065, -.0012, .0045))):
            for i, p in enumerate(pos): t = s[:, j] - p + (lat / .011) ** 2 * .0012 * (1 if p < 0 else -1) + wob * .0035 + .0011 * np.sin(lat * 330 + i * 1.7 + fi); amp = (.55 + .45 * np.sin(i * 2.3 + fi * 1.9 + j)) * (.75 - .35 * g.cos); h -= fin * .95 * mm * amp * np.exp(-(t / (.95 * mm)) ** 2); h += fin * .42 * mm * amp * np.exp(-((t - .0021) / (1.3 * mm)) ** 2)
        x, a_ = g.x, g.a; f1 = noise(np.stack([x * 26 + a_ * 9, a_ * 62, 0 * x], 1), 1, 3, 7); h += g.bk * (.7 * mm * f1 - .55 * mm * np.exp(-(f1 / .10) ** 2)); f2 = noise(np.stack([x * 60 + a_ * 30, a_ * 40 - x * 22, 0 * x], 1), 1, 3, 9); h += g.pm * (1.0 * mm * f2 - 1.0 * mm * np.exp(-(f2 / .09) ** 2) * smoothstep(-.3, .3, noise(V0, 30, 1, 2)))
        return k * h + .5 * mm * wob + .22 * mm * noise(V0, 130, 2, 5)
    def cut(g, V1, keep, uv=None):
        F0 = g.F0; k = keep[F0].all(1); F = F0[k]; ids = np.unique(F); mp = np.full(len(V1), -1); mp[ids] = np.arange(len(ids)); return V1[ids].copy(), mp[F], metric(V1, F0, H['uv'])[k], H['w'][ids], ids
    def even(g, V, F, lp, co, no, reach=.012, it=60, pull=.5):
        """slides a ragged border onto a plane and spreads the change into the cloth"""
        L = np.array(lp); on = np.zeros(len(V), bool); on[L] = True; d0 = cKDTree(V[L]).query(V)[0]; near = (d0 < reach) & ~on
        for k in range(it):
            q = (np.roll(V[L], 1, 0) + np.roll(V[L], -1, 0)) / 2; V[L] += (q - V[L]) * .5; V[L] -= np.outer((V[L] - co) @ no, no) * pull; V = lap(V, F, 1, mask=near)
        return V
