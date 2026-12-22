# Our own hard-surface parts, built from numbers: rounded boxes, turned parts, bent tubes, cut plates, bolts, zip ties, cables.
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from common import *
from cad_pieces import MAT,piece,FLIP
def _grid(a,b,flip=False):
    i=np.arange((a-1)*(b-1)); r,c=np.divmod(i,b-1); p=r*b+c; f=np.concatenate([np.stack([p,p+1,p+b+1],1),np.stack([p,p+b+1,p+b],1)]); return f[:,::-1] if flip else f
def rbox(size,r=.004,seg=3):
    h=np.asarray(size,float)/2; r=min(r,h.min()*.999); V=[];F=[]; n=0; t=np.linspace(0,np.pi/4,seg+1); s=np.tan(t); k=np.r_[-1-0*s[::-1],0]  # cube faces, denser in the corners
    for ax in range(3):
        u,w=(ax+1)%3,(ax+2)%3
        for sg in(-1,1):
            line=lambda e:np.r_[-(h[e]-r)-r*np.tan(t[::-1]),(h[e]-r)+r*np.tan(t)]
            a,b=np.meshgrid(line(u),line(w),indexing='ij'); p=np.zeros(a.shape+(3,)); p[...,ax]=sg*h[ax]; p[...,u]=a; p[...,w]=b; q=p.reshape(-1,3); c=np.clip(q,-(h-r),h-r); d=q-c; l=np.linalg.norm(d,axis=1)[:,None]; q=c+d/np.maximum(l,1e-12)*r; m=a.shape[0]; F.append(_grid(m,a.shape[1],sg<0)+n); V.append(q); n+=len(q)
    return weld(np.concatenate(V),np.concatenate(F),1e-6)
def lathe(prof,n=32,cap=True,arc=2*np.pi):
    """prof: [(radius, height)] from bottom to top, turned round +Y"""
    p=np.asarray(prof,float); full=arc>6.28; m=n if full else n+1; a=np.arange(m)/n*arc; v=np.stack([p[None,:,0]*np.cos(a)[:,None],np.broadcast_to(p[None,:,1],(m,len(p))),p[None,:,0]*np.sin(a)[:,None]],2).reshape(-1,3); L=len(p); F=[]
    for i in range(n):
        j=(i+1)%m
        for k in range(L-1): A,B,C,D=i*L+k,j*L+k,j*L+k+1,i*L+k+1; F+=[(A,C,B),(A,D,C)]
    return weld(v,np.array(F),1e-6)
def cylp(r,h,b=.0015,r2=None,seg=2):
    r2=r if r2 is None else r2; b=min(b,h/2.01,max(r,1e-4),max(r2,1e-4)); t=np.linspace(0,np.pi/2,seg+1); lo=[(r-b+b*np.sin(x),-h/2+b-b*np.cos(x)) for x in t]; hi=[(r2-b+b*np.cos(x),h/2-b+b*np.sin(x)) for x in t]; return [(0,-h/2)]+lo+hi+[(0,h/2)]
def toward(d):
    """rotation that takes +Y to d"""
    d=np.asarray(d,float); d=d/np.linalg.norm(d); y=np.array([0,1.,0]); c=y@d
    if c>.999999: return np.eye(3)
    if c<-.999999: return np.diag([1.,-1,-1])
    x=np.cross(y,d); return axis(x,np.arccos(c))
def smoothpath(p,n=8):
    p=np.asarray(p,float); q=np.r_[[2*p[0]-p[1]],p,[2*p[-1]-p[-2]]]; o=[]
    for i in range(1,len(q)-2):
        for t in np.arange(n)/n: a,b,c,d=q[i-1:i+3]; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return np.array(o+[p[-1]])
def sweep(path,ring,closed=False,up=(0,1,0)):
    """ring: Nx2 outline carried along path without twisting"""
    p=np.asarray(path,float); n=len(p); ring=np.asarray(ring,float); m=len(ring); T=np.gradient(p,axis=0) if not closed else np.roll(p,-1,0)-np.roll(p,1,0); T/=np.linalg.norm(T,axis=1)[:,None]; u=np.asarray(up,float)
    if abs(T[0]@u)>.95: u=np.array([1.,.1,.05])
    a=np.cross(T[0],u); a/=np.linalg.norm(a); V=[]
    for i in range(n): a=a-T[i]*(a@T[i]); a/=np.linalg.norm(a); b=np.cross(a,T[i]); V.append(p[i]+ring[:,:1]*a+ring[:,1:]*b)
    F=[]
    for i in range(n if closed else n-1):
        for k in range(m): A,B=i*m+k,i*m+(k+1)%m; j=(i+1)%n; C,D=j*m+(k+1)%m,j*m+k; F+=[(A,B,C),(A,C,D)]
    if not closed:
        for k in range(1,m-1): F+=[(0,k+1,k),((n-1)*m,(n-1)*m+k,(n-1)*m+k+1)]
    v=np.concatenate(V); f=np.array(F); # outward?
    if (np.cross(v[f[:,1]]-v[f[:,0]],v[f[:,2]]-v[f[:,0]])*v[f[:,0]]).sum()<0: f=f[:,::-1]
    return v,f
def circle(r,n=10): a=np.arange(n)/n*2*np.pi; return np.stack([r*np.cos(a),r*np.sin(a)],1)
def flat(w,t,r=None,n=2):
    r=min(w,t)/2.01 if r is None else r; o=[]
    for (sx,sy,a0) in ((1,1,0),(-1,1,90),(-1,-1,180),(1,-1,270)):
        for k in range(n+1): a=np.radians(a0+90*k/n); o.append((sx*(w/2-r)+r*np.cos(a),sy*(t/2-r)+r*np.sin(a)))
    return np.array(o)
def plate(poly,th,holes=(),b=.001):
    """outline in XY, thickness along Z, edges broken by b"""
    import bpy; from mathutils.geometry import tessellate_polygon
    def off(q,d): q=np.asarray(q,float); e=np.roll(q,-1,0)-q; e/=np.maximum(np.linalg.norm(e,axis=1),1e-9)[:,None]; n=np.stack([e[:,1],-e[:,0]],1); m=n+np.roll(n,1,0); m/=np.maximum((m*np.roll(n,1,0)).sum(1),.3)[:,None]; return q-m*d
    def ccw(q): q=np.asarray(q,float); a=(q[:,0]*np.roll(q[:,1],-1)-np.roll(q[:,0],-1)*q[:,1]).sum(); return q if a>0 else q[::-1]
    loops=[ccw(poly)]+[ccw(h)[::-1] for h in holes]; V=[];F=[];n=0; inn=[off(l,b) for l in loops]
    for l,i in zip(loops,inn):
        m=len(l); rings=[(i,-th/2),(l,-th/2+b),(l,th/2-b),(i,th/2)]
        for q,z in rings: V.append(np.c_[q,np.full(m,z)])
        for a in range(3):
            for k in range(m): A,B=n+a*m+k,n+a*m+(k+1)%m; F+=[(A,B,B+m),(A,B+m,A+m)]
        n+=4*m
    tri=tessellate_polygon([[(*p,0) for p in i] for i in inn]); idx=np.concatenate([np.arange(len(l)) for l in loops]); base=np.concatenate([np.full(len(l),sum(4*len(x) for x in loops[:k])) for k,l in enumerate(loops)]); m_=np.concatenate([np.full(len(l),len(l)) for l in loops]); flatp=np.concatenate(inn)
    for t in tri:
        a,b_,c=[flatp[k] for k in t]; e,g=b_-a,c-a; s=e[0]*g[1]-e[1]*g[0]; t=t if s>0 else (t[0],t[2],t[1]); top=[base[k]+3*m_[k]+idx[k] for k in t]; bot=[base[k]+idx[k] for k in t]; F+=[tuple(top),(bot[0],bot[2],bot[1])]
    return weld(np.concatenate(V),np.array(F,int),1e-6)
def ell(rx,ry,n=24,c=(0,0),p=2.): a=np.arange(n)/n*2*np.pi; f=lambda x:np.sign(x)*np.abs(x)**(2/p); return np.stack([c[0]+rx*f(np.cos(a)),c[1]+ry*f(np.sin(a))],1)
def rrect(w,h,r,n=4,c=(0,0)): return flat(w,h,r,n)+np.array(c)

def loft(secs,cap=True):
    """secs: list of Nx3 outlines with the same number of points"""
    m=len(secs[0]); V=np.concatenate(secs); F=[]
    for i in range(len(secs)-1):
        for k in range(m): A,B=i*m+k,i*m+(k+1)%m; F+=[(A,B,B+m),(A,B+m,A+m)]
    if cap:
        for q,o in((0,1),(len(secs)-1,-1)):
            c=len(V); V=np.r_[V,[secs[q].mean(0)]]
            for k in range(m): a,b=q*m+k,q*m+(k+1)%m; F.append((c,b,a) if o>0 else (c,a,b))
    return weld(V,np.array(F),1e-6)
class Part:
    """collects solids for one piece; small=True ones are only baked, never drawn as triangles"""
    def __init__(s,name,bone='',tris=1000,dens=1.,place=None): s.name=name; s.tris=tris; s.dens=dens; s.place=place or [(bone,np.eye(4))]; s.V=[];s.F=[];s.Mt=[];s.S=[];s.n=0; s.T=np.eye(4)
    def add(s,vf,mat,at=(0,0,0),rot=None,small=False,mirror=None):
        v,f=vf
        if mat not in('vest','canvas','tarp') and (np.cross(v[f[:,0]]-v[0],v[f[:,1]]-v[0])*(v[f[:,2]]-v[0])).sum()<0: f=f[:,::-1]
        R=np.eye(3) if rot is None else (euler(*rot) if np.ndim(rot)==1 else np.asarray(rot)); v=v@R.T+np.asarray(at,float); v=v@s.T[:3,:3].T+s.T[:3,3]; s.V.append(v); s.F.append(f+s.n); s.n+=len(v); s.Mt.append(np.full(len(f),MAT[mat],np.uint8)); s.S.append(np.full(len(f),small))
        if mirror: s.add((v*np.array([-1.,1,1]),f[:,::-1]),mat,small=small)
        return s
    def box(s,size,at,mat,r=.004,rot=None,seg=3,**k): return s.add(rbox(size,r,seg),mat,at,rot,**k)
    def cyl(s,a,b,r,mat,bev=.0015,n=28,r2=None,**k): a=np.asarray(a,float); b=np.asarray(b,float); d=b-a; return s.add(lathe(cylp(r,np.linalg.norm(d),bev,r2),n),mat,(a+b)/2,toward(d),**k)
    def turn(s,prof,at,d,mat,n=32,**k): return s.add(lathe(prof,n),mat,at,toward(d),**k)
    def tube(s,pts,r,mat,n=10,sm=8,**k): return s.add(sweep(smoothpath(pts,sm) if sm else np.asarray(pts,float),circle(r,n)),mat,**k)
    def strap(s,pts,w,t,mat,sm=8,up=(0,1,0),closed=False,**k): return s.add(sweep(smoothpath(pts,sm) if sm else np.asarray(pts,float),flat(w,t),closed,up),mat,**k)
    def band(s,pts,w,t,mat,closed=True,sm=0,**k): return s.add(sweep(smoothpath(pts,sm) if sm else np.asarray(pts,float),flat(t,w),closed,(0,1,0)),mat,**k)
    def ring(s,c,rx,rz,w,t,mat,wob=0,n=28,**k): a=np.linspace(0,2*np.pi,n,endpoint=False); return s.band(np.stack([c[0]+rx*np.cos(a),c[1]+wob*np.sin(3*a+1),c[2]+rz*np.sin(a)],1),w,t,mat,**k)
    def bolt(s,at,d,r=.004,mat='black',h=None,small=True,**k):
        h=h or r*.9; s.turn([(0,0),(r*1.0,0),(r,h*.7),(r*.86,h),(r*.5,h),(r*.5,h*.35),(0,h*.35)],at,d,mat,12,small=small,**k); return s
    def tie(s,c,d,r,mat='white',w=.0048,tail=.03,a0=0,**k):
        """a zip tie round axis d with its head and cut tail"""
        R=toward(d); a=np.linspace(0,2*np.pi,25)[:-1]+a0; p=np.stack([np.cos(a)*r,0*a,np.sin(a)*r],1)@R.T+np.asarray(c); s.add(sweep(p,flat(.0016,w),True,tuple(R[:,1])),mat,**k); h=np.array([np.cos(a0),0,np.sin(a0)]); t=np.array([-np.sin(a0),0,np.cos(a0)]); s.box((.007,w*1.5,.008),(h*(r+.003))@R.T+c,mat,.001,R@axis([0,1,0],-a0)); 
        q=[(h*(r+.003)+t*x+h*x*x*6) for x in np.linspace(0,tail,5)]; s.add(sweep(np.array(q)@R.T+c,flat(.0014,w*.8),False,tuple(R[:,1])),mat,**k); return s
    def mesh(s,v,f,mat,**k): return s.add((v,f),mat,**k)
    def lens(s,at,d,r,depth=.01,body='black',ring='alu',glass='glass',n=28):
        """a camera: barrel, ring, sunk front glass"""
        s.turn([(r*1.35,-depth),(r*1.35,0),(r*1.3,depth*.18),(r*1.12,depth*.2),(r*1.02,0),(r*1.0,-.001)],at,d,body,n); s.turn([(r*1.02,-.0012),(r*.75,.0006*r/.01),(r*.4,.0014*r/.01),(0,.0018*r/.01)],at,d,glass,n); return s
    def out(s,**k):
        v,f=join([(a,b-0) for a,b in [(np.concatenate(s.V),np.concatenate(s.F))]]); return piece(s.name,v,f,np.concatenate(s.Mt),s.place,s.tris,s.dens,small=np.concatenate(s.S),**k)
