# Shapes of the machines, first shelf: everything tools/robots/kit.py has, plus plates with holes, panels cut out of a curved body, screws, cable ends, louvres.
# NH = work folder with the downloads (see README.md).
import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE+'/../robots'); sys.dont_write_bytecode=True
from common import *; import kit; from kit import *; from kit import _grid
OUTW=os.environ.get('NH','.')+'/machines/out/'; os.makedirs(OUTW,exist_ok=True)
import cad_pieces; MAT=cad_pieces.MAT
for i,k in enumerate(('anod','ceramic','web','lens','plug','paintsteel')): MAT.setdefault(k,33+i)          # dark anodised aluminium, white radome, webbing, coated lens glass, connector shell, thick painted steel

def _ears(P,idx):
    """ear clipping of one simple loop, counter-clockwise"""
    idx=list(idx); T=[]; cr=lambda a,b,c:(P[b][0]-P[a][0])*(P[c][1]-P[a][1])-(P[b][1]-P[a][1])*(P[c][0]-P[a][0]); guard=0
    while len(idx)>3 and guard<20000:
        n=len(idx); best=None
        for i in range(n):
            a,b,c=idx[i-1],idx[i],idx[(i+1)%n]; guard+=1
            if cr(a,b,c)<=1e-14: continue
            q=P[[k for k in idx if k not in(a,b,c)]]; A,B,C=P[a],P[b],P[c]
            if len(q):
                s=lambda u,v:(v[0]-u[0])*(q[:,1]-u[1])-(v[1]-u[1])*(q[:,0]-u[0]); 
                if ((s(A,B)>=-1e-13)&(s(B,C)>=-1e-13)&(s(C,A)>=-1e-13)&(np.abs(q-A).sum(1)>1e-9)&(np.abs(q-C).sum(1)>1e-9)&(np.abs(q-B).sum(1)>1e-9)).any(): continue
            e=[np.linalg.norm(A-B),np.linalg.norm(B-C),np.linalg.norm(C-A)]; sc=cr(a,b,c)/max(e)**2
            if best is None or sc>best[0]: best=(sc,i,(a,b,c))
            if sc>.35: break
        if best is None: idx.pop(int(np.argmin([abs(cr(idx[i-1],idx[i],idx[(i+1)%n])) for i in range(n)]))); continue
        T.append(best[2]); idx.pop(best[1])
    if len(idx)==3: T.append(tuple(idx))
    return T
def triangulate(loops):
    """loops[0] counter-clockwise outline, the others clockwise holes; one list of points"""
    P=np.concatenate(loops); o=np.cumsum([0]+[len(l) for l in loops]); outer=list(range(len(loops[0])))
    for h in sorted(range(1,len(loops)),key=lambda h:-loops[h][:,0].max()):
        H=list(range(o[h],o[h+1])); k=max(H,key=lambda i:P[i][0]); H=H[H.index(k):]+H[:H.index(k)]; m=P[k]; best=None
        for i,q in enumerate(outer):
            d=np.linalg.norm(P[q]-m); 
            if best is not None and d>=best[0]: continue
            ok=True; a,b=m,P[q]
            for L in [outer]+[list(range(o[x],o[x+1])) for x in range(1,len(loops))]:
                A=P[L]; B=P[L[1:]+L[:1]]; s=lambda p,q_,r:(q_[...,0]-p[...,0])*(r[...,1]-p[...,1])-(q_[...,1]-p[...,1])*(r[...,0]-p[...,0]); 
                if ((s(a,b,A)*s(a,b,B)<-1e-18)&(s(A,B,a)*s(A,B,b)<-1e-18)).any(): ok=False; break
            if ok: best=(d,i)
        i=best[1]; outer=outer[:i+1]+H+[k]+outer[i:]
    return _ears(P,outer)
def _off(q,d): e=np.roll(q,-1,0)-q; e=e/np.maximum(np.linalg.norm(e,axis=1),1e-9)[:,None]; n=np.stack([e[:,1],-e[:,0]],1); m=n+np.roll(n,1,0); m=m/np.maximum((m*np.roll(n,1,0)).sum(1),.3)[:,None]; return q-m*d
def _ccw(q): q=np.asarray(q,float); a=(q[:,0]*np.roll(q[:,1],-1)-np.roll(q[:,0],-1)*q[:,1]).sum(); return q if a>0 else q[::-1]
def plate(poly,th,holes=(),b=.001,back=True):
    """outline in XY, thickness along Z (front = +Z), edges broken by b"""
    loops=[_ccw(poly)]+[_ccw(h)[::-1] for h in holes]; V=[];F=[];n=0; inn=[_off(l,b) for l in loops]; tops=[];bots=[]
    for l,i in zip(loops,inn):
        m=len(l); 
        for q,z in ((i,-th/2),(l,-th/2+b),(l,th/2-b),(i,th/2)): V.append(np.c_[q,np.full(m,z)])
        for a in range(3):
            for k in range(m): A,B=n+a*m+k,n+a*m+(k+1)%m; F+=[(A,B,B+m),(A,B+m,A+m)]
        bots+=list(range(n,n+m)); tops+=list(range(n+3*m,n+4*m)); n+=4*m
    for a,b_,c in triangulate(inn):
        F.append((tops[a],tops[b_],tops[c])); 
        if back: F.append((bots[a],bots[c],bots[b_]))
    return weld(np.concatenate(V),np.array(F,int),1e-6)
kit.plate=plate
def slot(w,h,c=(0,0),n=3): return flat(w,h,min(w,h)/2.01,n)+np.array(c)
def chamfer(w,h,c,at=(0,0)): return np.array([(w/2-c,h/2),(-w/2+c,h/2),(-w/2,h/2-c),(-w/2,-h/2+c),(-w/2+c,-h/2),(w/2-c,-h/2),(w/2,-h/2+c),(w/2,h/2-c)])+np.array(at)

def cbox(size,r=.002):
    """box with broken edges: 44 triangles; the normals make the edge look round"""
    h=np.asarray(size,float)/2; r=min(r,h.min()*.95); V=[]; K={}
    for sx in(-1,1):
        for sy in(-1,1):
            for sz in(-1,1):
                for ax in range(3): p=np.array([sx,sy,sz])*(h-r); p[ax]=[sx,sy,sz][ax]*h[ax]; K[sx,sy,sz,ax]=len(V); V.append(p)
    V=np.array(V); F=[]
    def face(ids):
        a,b,c=V[ids[0]],V[ids[1]],V[ids[2]]; m=V[ids].mean(0); ids=ids if np.cross(b-a,c-a)@m>0 else ids[::-1]
        for k in range(1,len(ids)-1): F.append((ids[0],ids[k],ids[k+1]))
    S=(-1,1)
    for ax in range(3):
        u,w=(ax+1)%3,(ax+2)%3
        for sg in S:
            q=[]
            for a,b in((-1,-1),(1,-1),(1,1),(-1,1)): t=[0]*3; t[ax]=sg; t[u]=a; t[w]=b; q.append(K[(*t,ax)])
            face(q)
        for a in S: # edge along ax
            for b in S:
                q=[]
                for e,x in((-1,u),(1,u),(1,w),(-1,w)): t=[0]*3; t[ax]=e; t[u]=a; t[w]=b; q.append(K[(*t,x)])
                face(q)
    for a in S:
        for b in S:
            for c in S: face([K[a,b,c,0],K[a,b,c,1],K[a,b,c,2]])
    return V,np.array(F)
class Body:
    """a smooth body given by outlines at some heights: (y, half width, half depth, centre z, squareness). p(a,y): point at angle a (0 = front, -Z; + to the right), height y"""
    def __init__(s,secs): s.S=np.array(secs,float); s.y=s.S[:,0]
    def row(s,y):
        y=np.asarray(y,float); i=np.clip(np.searchsorted(s.y,y)-1,0,len(s.y)-2); h=s.y[i+1]-s.y[i]; t=np.clip((y-s.y[i])/h,0,1); o=[]
        for k in range(1,s.S.shape[1]):
            v=s.S[:,k]; d=np.diff(v)/np.diff(s.y); m=np.r_[d[0],[0 if a*b<=0 else 2*a*b/(a+b) for a,b in zip(d[:-1],d[1:])],d[-1]]; a,b,c,e=v[i],v[i+1],m[i]*h,m[i+1]*h; o.append((2*t**3-3*t*t+1)*a+(t**3-2*t*t+t)*c+(-2*t**3+3*t*t)*b+(t**3-t*t)*e)
        return o
    def p(s,a,y,off=0.):
        rx,rz,cz,p=s.row(y); f=lambda x:np.sign(x)*np.abs(x)**(2/p); q=np.stack([rx*f(np.sin(a)),np.broadcast_to(y,np.shape(rx)).astype(float),cz-rz*f(np.cos(a))],-1)
        if np.any(off): 
            e=1e-3; n=np.cross(s.p(a+e,y)-s.p(a-e,y),s.p(a,np.minimum(y+e,s.y[-1]))-s.p(a,np.maximum(y-e,s.y[0]))); n=n/np.maximum(np.linalg.norm(n,axis=-1),1e-12)[...,None]; q=q-n*np.asarray(off)[...,None] if np.ndim(off) else q-n*off
        return q
    def panel(s,a0,a1,y0,y1,th=.003,na=10,ny=5,lift=0.,b=.0012,open_=False,cut=.0,shape=None):
        """a shell cut out of the body: angles in degrees; corners cut by `cut` (share of the side); real thickness and broken edges"""
        a=np.radians(np.linspace(a0,a1,na+1)); y=np.linspace(y0,y1,ny+1); A,Y=np.meshgrid(a,y,indexing='ij')
        if cut: # corners pulled in: the panel becomes a rectangle with cut corners
            u=np.abs(np.linspace(-1,1,na+1))[:,None]; v=np.abs(np.linspace(-1,1,ny+1))[None]; k=np.clip((u+v-(2-cut))/cut,0,1)*cut/2; ca,cy=(a[0]+a[-1])/2,(y0+y1)/2; A=ca+(A-ca)*(1-k); Y=cy+(Y-cy)*(1-k)
        if shape: A,Y=shape(A,Y)
        n=(na+1)*(ny+1); G=np.arange(n).reshape(na+1,ny+1); rim=np.r_[G[:-1,0],G[-1,:-1],G[:0:-1,-1],G[0,:0:-1]]; top=s.p(A,Y,lift+th).reshape(-1,3); ed=(top-0)[rim]
        # rim: inner top ring pulled in by b, then down to the back
        mid=top.mean(0); inn=top.copy(); m=len(rim); c=ed; t=np.roll(c,-1,0)-np.roll(c,1,0); t/=np.maximum(np.linalg.norm(t,axis=1),1e-9)[:,None]; lo=s.p(A,Y,lift).reshape(-1,3)[rim]; nn=c-lo; nn/=np.maximum(np.linalg.norm(nn,axis=1),1e-9)[:,None]; w=np.cross(t,nn); sg=np.sign(((mid-c)*w).sum(1).mean()); w*=sg; inn[rim]=c+w*b; V=np.r_[inn,c-nn*b,lo]; F=[]
        for i in range(na):
            for j in range(ny): p,q,r,u_=G[i,j],G[i+1,j],G[i+1,j+1],G[i,j+1]; F+=[(p,q,r),(p,r,u_)]
        for k in range(m): j=(k+1)%m; A_,B,C,D=rim[k],rim[j],n+j,n+k; F+=[(A_,D,C),(A_,C,B),(D,D+m,C+m),(D,C+m,C)]
        F=np.array(F); 
        if (np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])[:2*na*ny]*(V[F[:2*na*ny,0]]-s.p(np.radians((a0+a1)/2),(y0+y1)/2,-.03))).sum()<0: F=F[:,::-1]
        return weld(V,F,1e-6)
    def closed(s,y0,y1,na=28,ny=6,off=0.,cap=True):
        a=np.linspace(0,2*np.pi,na,endpoint=False); ys=np.linspace(y0,y1,ny+1); secs=[s.p(a,np.full(na,y),off) for y in ys]; return loft(secs,cap)
class Build(Part):
    """Part with the new small things. Nothing here is thinned afterwards: every triangle is meant."""
    def __init__(s,name,bone='',place=None,group=0): super().__init__(name,bone,0,1.,place); s.G=[]; s.group=group; s.Q=1.
    def add(s,vf,mat,at=(0,0,0),rot=None,small=False,mirror=None,g=None):
        k=len(s.F); super().add(vf,mat,at,rot,small,None)
        for f in s.F[k:]: s.G.append(np.full(len(f),s.group if g is None else g,np.uint8))
        if mirror: v,f=vf; R=np.eye(3) if rot is None else (euler(*rot) if np.ndim(rot)==1 else np.asarray(rot)); w=v@R.T+np.asarray(at,float); s.add((w*np.array([-1.,1,1]),f[:,::-1]),mat,g=g)
        return s
    def box(s,size,at,mat,r=.003,rot=None,seg=1,**k): return s.add(cbox(size,r),mat,at,rot,**k)
    def cyl(s,a,b,r,mat,bev=.0015,n=16,r2=None,**k):
        a=np.asarray(a,float); b=np.asarray(b,float); d=b-a; r2=r if r2 is None else r2; h=np.linalg.norm(d); e=min(bev,h*.4,r*.6); return s.add(lathe([(0,0),(r-e,0),(r,e),(r2,h-e),(r2-e*.99,h),(0,h)],max(5,round(n*s.Q))),mat,a,toward(d),**k)
    def turn(s,prof,at,d,mat,n=32,**k): return s.add(lathe(prof,max(6,round(n*s.Q))),mat,at,toward(d),**k)
    def pl(s,poly,th,at,rot,mat,holes=(),b=.0012,**k): return s.add(plate(poly,th,holes,b),mat,at,rot,**k)
    def screw(s,at,d,r=.004,mat='steel',h=None,**k):
        """cap screw with a dark hexagon in it"""
        h=h or r*.75; R=toward(d); at=np.asarray(at,float); s.add(lathe([(0,h*.25),(r*.55,h),(r,h*.8),(r,-r*.2)],7),mat,at,R,**k); return s
    def screws(s,pts,d,r=.004,mat='steel',**k):
        for p in pts: s.screw(p,d,r,mat,**k)
        return s
    def plug(s,at,d,r=.007,l=.022,mat='plug',**k):
        """round connector: knurled ring, body, boot"""
        s.turn([(r*1.25,0),(r*1.25,l*.18),(r*1.1,l*.2),(r*1.1,l*.6),(r*.8,l),(0,l)],at,d,mat,10,**k); return s
    def cable(s,pts,r=.004,mat='cable',n=6,sm=3,ends=True,**k):
        p=smoothpath(pts,sm); s.add(sweep(p,circle(r,n)),mat,**k)
        if ends:
            for q,u in((p[0],p[1]),(p[-1],p[-2])): s.plug(q,u-q,r*1.45,r*4.6,**k)
        return s
    def louvres(s,at,rot,w,h,n,mat='black',back='foam',t=.0022,**k):
        """a dark opening with n slanted blades"""
        T=s.T.copy(); s.T=T@M(euler(*rot),at); s.box((w,h,.002),(0,0,-.003),back,.0004,**k)
        for i in range(n): s.box((w,h/n*.82,t),(0,-h/2+h*(i+.5)/n,.0),mat,.0006,(38,0,0),**k)
        s.T=T; return s
    def eye(s,at,d,r,mat='lens',body='black',depth=.012,hood=.004,**k):
        """a camera: barrel with a real mouth, glass sunk in it (mat lens gets its inside from the shader)"""
        s.turn([(r*1.42,-depth),(r*1.42,hood*.5),(r*1.32,hood),(r*1.16,hood),(r*1.08,hood*.35),(r*1.04,-.0012)],at,d,body,16,**k)
        R=toward(d); a=np.arange(12)/12*2*np.pi; v=np.r_[np.stack([np.cos(a)*r*1.05,0*a-.001,np.sin(a)*r*1.05],1),np.stack([np.cos(a)*r*.6,0*a+r*.10,np.sin(a)*r*.6],1),[[0,r*.15,0]]]; f=[]
        for i in range(12): j=(i+1)%12; f+=[(i,i+12,j+12),(i,j+12,j),(i+12,24,j+12)]
        s.add((v,np.array(f)),mat,at,R,**k); return s
    def web(s,pts,w=.025,t=.0024,mat='web',sm=4,up=(0,1,0),**k): return s.add(sweep(smoothpath(pts,sm) if sm else np.asarray(pts,float),np.array([(-t/2,-w/2),(t/2,-w/2),(t/2,w/2),(-t/2,w/2)]),False,up),mat,**k)
    def out(s,**k):
        v,f=np.concatenate(s.V),np.concatenate(s.F); return dict(name=s.name,v=v,f=f,m=np.concatenate(s.Mt),g=np.concatenate(s.G),place=s.place,own=True,**k)

MAT.setdefault('flag',max(MAT.values())+1)
def aerial(name,base,L,fw,fh,r=.0040):
    """a sprung whip with a flag and a lamp at its tip, as on farm buggies: lies folded while the machine drives itself, stands while a person steers"""
    x,y,z=base; w=Build(name,'whip'); w.cyl((x-.010,y,z),(x+.010,y,z),.0115,'anod',.0015,10); w.turn([(.0085,0),(.0085,.012),(.0066,.016),(.0066,.046),(.0082,.050),(.0082,.060),(.0050,.066)],(x,y+.004,z),(0,1,0),'steel',8)
    w.cyl((x,y+.055,z),(x,y+L-.018,z),r,'black',.0005,6,r*.62); w.cyl((x,y+L-.022,z),(x,y+L+.012,z),.0085,'lamp',.002,8)
    n=9; u=np.linspace(0,1,n); top=y+L-.040; P=[]                                                                       # a pointed flag, sewn round the rod; it hangs in two soft folds
    for q in u: c=.5*fh*(1-q)+.004*q; o=.016*np.sin(q*7.5+.6)*q+.006*np.sin(q*15)*q; P+=[(x+o,top-fh/2+c-.020*q*q,z+.004+q*fw),(x+o*.6+.003,top-fh/2-.020*q*q,z+.004+q*fw),(x+o,top-fh/2-c-.020*q*q,z+.004+q*fw)]
    P=np.array(P); F=[]
    for i in range(n-1):
        for k in range(2): a=i*3+k; F+=[(a,a+1,a+4),(a,a+4,a+3)]
    F=np.array(F); t=np.zeros_like(P); t[:,0]=.0009; w.add((np.r_[P+t,P-t],np.r_[F,F[:,::-1]+len(P)]),'flag',g=13); w.cyl((x,top-fh,z),(x,top,z),r*1.45,'flag',.0005,6,g=13); return w.out()
