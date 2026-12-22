"""Gear: many small parts of known stuff, put together, painted by rules and baked to one piece."""
import pickle,os; from cloths import *; from fit import *
class Gear:
    def __init__(g,name,size=(1024,1024)): reset(); g.B=base(); g.b=g.B['bones']; g.P=Piece(name,size); g.k=[]; g.loc=[]; g.name=name; g.c=[]
    def add(g,kind,part,tint=1.,local=None,edge=None,keep=1.,dens=1.,seed=None,uvrot=False,draw=None,wear=1.):
        """part = V,F,uv,w. local: same points in the part's own frame (metres), for drawing. edge: (w,h,r) of a sewn outline in local x,z. draw(l,ctx): own marks"""
        v,f,u,w=part; det={'canvas':0,'cord':0,'quilt':4,'wool':1,'felt':1,'cordura':2,'webbing':2,'nylon':2,'leather':3,'shell':4,'knit':5,'fleece':5,'rubber':8,'plastic':8,'metal':8,'horn':8,'glass':8,'led':8}[kind]
        g.P.add(v,f,u,w,detail=det,keep=keep,dens=dens,tag=f'{len(g.k)}-{kind}'); g.k.append(dict(kind=kind,tint=np.array(tint)*np.ones(3),edge=edge,seed=len(g.k)%7 if seed is None else seed,rot=uvrot,draw=draw,wear=wear)); g.loc.append(np.asarray(v if local is None else local,float)); return g
    def finish(g,budget,lods=(.32,.08),err=(.004,.016,.05),dirt=.5,rays=48,aod=.09,ctx=()):
        if os.environ.get('DRY'): preview(g,f'{W}/../out/dry_{g.name}.jpg',context=g.c); print(g.name,'parts',len(g.k),'tris',sum(len(q['f']) for q in g.P.parts)); return g
        P=g.P; P.build(context=ctx,rays=rays,aod=aod,pad=4); p,N,uv,part=P.P,P.N,P.uvmap,P.part; L=P.feat(np.concatenate(g.loc)); H,Wd=part.shape; col=np.zeros((H,Wd,3)); h=np.zeros((H,Wd)); r=np.zeros((H,Wd)); th=np.zeros((H,Wd)); sh=np.zeros((H,Wd)); cv=P.feat(np.concatenate([convex(q['v'],q['f'],5) for q in P.parts])); hard=np.zeros((H,Wd)); wr=np.zeros((H,Wd))
        for i,k in enumerate(g.k):
            m=part==i; 
            if not m.any(): continue
            ys,xs=np.where(m); a,b_=ys.min(),ys.max()+1; c,d=xs.min(),xs.max()+1; sl=(slice(a,b_),slice(c,d)); mm_=m[sl]; u=uv[sl]; u=u[...,::-1] if k['rot'] else u; kd=k['kind']
            if kd=='glass': cc,hh,rr=np.ones(mm_.shape+(3,))*S(16,18,20),np.zeros(mm_.shape),np.full(mm_.shape,.12)
            elif kd=='led': cc,hh,rr=np.ones(mm_.shape+(3,))*S(60,150,90),np.zeros(mm_.shape),np.full(mm_.shape,.3)
            else: cc,hh,rr=fabric(kd,u,p[sl],k['seed'])
            cc=cc*k['tint']; tt=np.zeros(mm_.shape); ss=np.zeros(mm_.shape)
            if k['edge']:
                e=k['edge']; l=L[sl]; sd=sdbox(l[...,0]+e[0]/2,l[...,2]+e[1]/2,e[0],e[1],e[2]); off=e[3] if len(e)>3 else 3*mm; front=np.abs(N[sl]@np.zeros(3))*0+1
                a1,b1=stitch(np.maximum(-sd,0),l[...,0]+l[...,2],off,3*mm,2.1*mm,.28*mm); tt=np.maximum(tt,a1); hh=hh+b1; ss=np.maximum(ss,.8*np.exp(-(sd/(1.5*mm))**2))
            if k['draw']: cc,hh,rr,tt,ss=k['draw'](L[sl],dict(p=p[sl],uv=u,N=N[sl],col=cc,h=hh,r=rr,th=tt,sh=ss))
            for A_,v_ in((col,cc),(h,hh),(r,rr),(th,tt),(sh,ss)): A_[sl]=np.where(mm_[...,None] if v_.ndim==3 else mm_,v_,A_[sl])
            hard[sl]=np.where(mm_,float(kd in('metal','plastic','glass','rubber','led','horn')),hard[sl]); wr[sl]=np.where(mm_,k['wear'],wr[sl])
        n1,n2=noise(p,24,4,51),noise(p,170,3,52); soft=1-hard; w1=np.clip(smoothstep(.12*mm,1.0*mm,cv),0,1)*smoothstep(-.35,.35,n1+.5*n2)*wr; col=mix(col,col*1.45+.012,w1*.5*soft); col=mix(col,col*1.7+.02,w1*.55*hard); r=np.clip(r+.06*w1*soft-.08*w1*hard,.08,.97)
        gr=smoothstep(.0,.8,noise(p,17,4,61)*.9+.3*n2+.35*(1-np.clip(P.ao,0,1)))*dirt; col=mix(col,S(66,54,39)*(1+.18*n2)[...,None],gr*(.5*soft+.32*hard)); r=np.clip(r+.10*gr,0,.97)
        col=col*(1-.42*np.clip(sh,0,1)*soft)[...,None]; col=mix(col,S(98,90,68)*(1+.12*n2)[...,None]*g.thread,np.clip(th,0,1)*.7); ao=np.clip(P.ao,0,1); col=col*mix(np.array([.32,.30,.29]),np.ones(3),ao**1.1); P.finish(col,h,r,budget,lods=lods,err=err); return g
    thread=1.
_buckle=buckle
def buckle(w,h,r=.0016,**k):
    q=_buckle(w,h,r,**k); V,F,U,o,x=[],[],[],0,0.
    for v,f,u in q: V.append(v); F.append(f+o); U.append(u+[x,0]); o+=len(v); x+=np.ptp(u.reshape(-1,2)[:,0])+.01
    return np.concatenate(V),np.concatenate(F),np.concatenate(U)
def preview(g,out,views=((0,.05),(.8,.05),(3.14159,.05),(-1.6,.05)),px=520,context=None):
    """quick picture without a renderer: points on all triangles, nearest wins"""
    from PIL import Image; C=dict(canvas=(.42,.36,.22),quilt=(.38,.37,.28),wool=(.25,.27,.22),felt=(.3,.32,.24),cordura=(.33,.36,.27),webbing=(.38,.38,.28),nylon=(.3,.33,.25),leather=(.33,.18,.09),knit=(.28,.29,.27),fleece=(.2,.2,.2),rubber=(.06,.06,.06),plastic=(.13,.14,.12),metal=(.5,.45,.36),horn=(.35,.25,.15),glass=(.02,.05,.10),led=(.1,.8,.3),cord=(.4,.35,.25),shell=(.2,.2,.2)); X,N,K=[],[],[]; rng=np.random.default_rng(1); parts=[(q['v'],q['f'],np.clip(np.array(C[k['kind']])*k['tint'],0,1)) for q,k in zip(g.P.parts,g.k)]; allv=np.concatenate([p[0] for p in parts]); c=(allv.min(0)+allv.max(0))/2; ex=np.linalg.norm(np.ptp(allv,axis=0))*.52; parts+=[(v,f,np.array([.55,.5,.5])) for v,f in (context or [])]
    for v,f,col in parts:
        t=v[f]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); a=np.linalg.norm(n,axis=1)/2; n=n/np.maximum(a*2,1e-12)[:,None]; m=int(min(9e5,a.sum()/(2*ex/px)**2*5))+50; i=rng.choice(len(f),m,p=a/a.sum()); b=rng.random((m,2)); s=b.sum(1)>1; b[s]=1-b[s]; X.append(t[i,0]+b[:,:1]*(t[i,1]-t[i,0])+b[:,1:]*(t[i,2]-t[i,0])); N.append(n[i]); K.append(np.repeat(col[None],m,0))
    X,N,K=map(np.concatenate,(X,N,K)); ims=[]
    for yaw,pit in views:
        # yaw 0: seen from the front (+y)
        d=np.array([np.sin(yaw)*np.cos(pit),np.cos(yaw)*np.cos(pit),np.sin(pit)]); r=np.cross([0,0,1.],d); r=r/np.linalg.norm(r); u=np.cross(d,r); q=X-c; x=((q@r)/ex*.5+.5)*px; y=(.5-(q@u)/ex*.5)*px; z=q@d; ok=(x>=0)&(x<px-1)&(y>=0)&(y<px-1); o=np.argsort(z[ok]); im=np.full((px,px,3),.62); L=np.array(d*.6+r*-.4+u*.6); L/=np.linalg.norm(L); back=(N[ok]@d)<-.05; sh=np.clip(N[ok]@L,0,1)*.9+.18; col=np.where(back[:,None],[1.,0,.6],np.clip(K[ok]*sh[:,None]*1.5,0,1)**.45); im[y[ok].astype(int)[o],x[ok].astype(int)[o]]=col[o]; ims.append(im)
    n=len(ims); w=min(n,4); h=-(-n//w); S_=np.zeros((h*px,w*px,3)); 
    for i,m in enumerate(ims): S_[i//w*px:(i//w+1)*px,i%w*px:(i%w+1)*px]=m
    Image.fromarray((S_*255).astype(np.uint8)).save(out,quality=88)
def frame_at(S_,q,up=(0,0,1),out=0.):
    p,n,w=S_.near([q]); return basis(p[0]+n[0]*out,n[0],up),w[0]
def bag(w,h,d,bev=.012,res=.014,puff=.10,sag=.06,seed=0,wr=.0025,top=1.):
    """a soft box: x wide, z high, y deep (front +y). returns V,F,uv in its own frame"""
    v,f,u=rbox((w,d,h),min(bev,d*.45,w*.45,h*.45),3,res); s=np.array([w,d,h])/2; q=v/s; e=lambda t:np.clip(1-np.abs(t)**4,0,1); v=v.copy(); fr=np.clip(q[:,1],0,1); bl=e(q[:,0])*e(q[:,2]); v[:,1]+=puff*d*bl*fr; v[:,0]+=np.sign(q[:,0])*puff*.5*w*e(q[:,1])*e(q[:,2])*np.clip(np.abs(q[:,0])-.5,0,1); lo=np.clip(-q[:,2],0,1); v[:,1]+=sag*d*lo*fr; v[:,0]*=1+(top-1)*np.clip(q[:,2],0,1); n=weldn(v,f); return v+n*(wr*noise(v,34,3,seed)+wr*.5*noise(v,90,2,seed+9))[:,None],f,u
def yz(v): return np.stack([v[:,0],v[:,2],v[:,1]],1)  # own frame (x, depth, height) -> basis frame (x, up, out)
def put(M,part,w,local=None):
    v,f,u=part; q=yz(v); f2=f[:,::-1]; return (place(M,q),f2,u[:,::-1],np.repeat(np.asarray(w)[None],len(v),0))
def pouch(g,S_,at,size,kind='cordura',tint=1.,flap=.42,seed=0,up=(0,0,1),w=None,buttons=None,puff=.12,ft=1.,keep=1.,strapped=False,out=0.,bev=.010):
    """a sewn pouch standing on the cloth, with a lid"""
    W_,H,D_=size; M,ww=frame_at(S_,at,up,out); ww=ww if w is None else w; c=M.copy(); c[:3,3]+=M[:3,2]*D_/2; b=bag(W_,H,D_,bev=bev,seed=seed,puff=puff); g.add(kind,put(c,b,ww),tint=tint,local=b[0],edge=(W_,H,bev),keep=keep)
    if flap:
        fh=H*flap; v,f,u=bag(W_+.006,fh,D_+.006,bev=min(bev,fh*.3),seed=seed+3,puff=puff*.8,wr=.0016); k=v[:,1]<-D_*.2; v=v.copy(); v[:,2]+=.004+.14*fh*np.clip(np.abs(v[:,0])/(W_/2),0,1)**2*np.clip(-v[:,2]/fh*2,0,1)*np.clip(v[:,1]/D_*2,0,1); c2=c.copy(); c2[:3,3]+=M[:3,1]*(H/2-fh/2+.004)+M[:3,2]*.002; g.add(kind,put(c2,(v,f,u),ww),tint=np.array(tint)*ft,local=v,edge=(W_+.006,fh,bev*.8),keep=keep)
        if buttons:
            v,f,u=lathe([(.0015,.0032),(.0045,.0030),(.0062,.0018),(.0065,0)],12); q=c2.copy(); q[:3,3]+=M[:3,2]*(D_/2+.004+puff*D_*.8)-M[:3,1]*fh*.30; g.add('metal',(place(q,v),f,u,np.repeat(ww[None],len(v),0)),keep=.5,tint=(.8,.7,.55) if buttons=='brass' else .5)
        if strapped:
            t=np.linspace(0,1,14); path=[]; 
            for s in t: path.append([0,H/2*(1.02-s*1.45),D_/2+.006+.004*np.sin(np.pi*s)+puff*D_*.75*np.clip(1-np.abs(1-2*np.clip(s*1.1,0,1)),0,1)])
            v,f,u,ww2=strap(place(c,np.array(path)),np.repeat(c[:3,2][None],14,0),.018 if W_>.05 else .014,1.5*mm,np.repeat(ww[None],14,0)); g.add('webbing',(v,f,u,ww2),keep=.5)
    return M,ww,c
def ring_path(S_,z,an,rad=.30,tilt=0.,c=(0,0),smooth=10,out=.002,cinch=None):
    """a path round the body at height z; an: angles from the front, + to the right. returns points, normals, weights"""
    TO=S_.__dict__.setdefault('_torso',None) or Torso(S_); S_._torso=TO; an=np.asarray(an,float); z_=z+tilt*np.cos(an); full=abs(an[-1]-an[0])>6.2; P=TO.at(np.stack([np.sin(an)*.2,np.cos(an)*.2-.012,z_],1)); r=np.hypot(P[:,0],P[:,1]+.012); r0=r.copy()
    for _ in range(smooth): r=np.maximum((np.roll(r,1)+2*r+np.roll(r,-1))/4,r-.0015) if full else np.r_[r[0],np.maximum((r[:-2]+2*r[1:-1]+r[2:])/4,r[1:-1]-.0015),r[-1]]
    if cinch is not None: r=gaussian_filter1d(r0,5,mode='wrap' if full else 'nearest')-cinch  # pulled tight: the game presses the cloth in under it
    n=np.stack([np.sin(an),np.cos(an),0*an],1); d=np.gradient(r,an) if not full else (np.roll(r,-1)-np.roll(r,1))/(2*(an[1]-an[0])); n2=np.stack([r*np.sin(an)-d*np.cos(an),r*np.cos(an)+d*np.sin(an),0*an],1); n2/=np.linalg.norm(n2,axis=1,keepdims=True); q=np.stack([np.sin(an)*(r+out),np.cos(an)*(r+out)-.012,z_],1); _,_,w=S_.near(q); arm=[7,8,9,11,12,13]; w[:,3]+=w[:,arm].sum(1); w[:,arm]=0; return q,n2,w
def body_surface():
    """the canvas jacket as it was sewn: what vests and packs are fitted on"""
    Z=pickle.load(open(f'{W}/tp_canvas.pkl','rb')); q=Z['P'].parts[0]; return Surf(Z['V'],Z['F'],q['uv'][:len(Z['F'])],load('top_canvas')['w'] if 0 else q['w'][:len(Z['V'])]),Z
from scipy.ndimage import gaussian_filter, gaussian_filter1d, maximum_filter1d
class Torso:
    """the jacket's trunk as a radius by direction: angle round the body and height, then angles over the shoulder (as girth() in the game)"""
    A,R=96,64
    def __init__(s,S_):
        s.S=S_; V=S_.V; w=S_.w; arm=w[:,[7,8,9,11,12,13]+list(range(27,57))].sum(1); k=arm<.15; a,v,r,_=s.pol(V[k]); M=np.zeros((s.R,s.A)); np.maximum.at(M,(np.floor(v).astype(int),np.floor(a).astype(int)%s.A),r)
        for _ in range(60):
            if (M>0).all(): break
            T=np.zeros_like(M); C=np.zeros_like(M)
            for dr,da in((0,1),(0,-1),(1,0),(-1,0)): q=np.roll(M,-da,1)[np.clip(np.arange(s.R)+dr,0,s.R-1)]; T+=q; C+=q>0
            M=np.where((M==0)&(C>0),T/np.maximum(C,1),M)
        s.M=gaussian_filter(np.maximum(M,gaussian_filter(M,1.2,mode=('nearest','wrap'))),.8,mode=('nearest','wrap'))
    def pol(s,V):
        V=np.atleast_2d(V); cz=np.minimum(V[:,2],1.36); d=np.stack([V[:,0],V[:,1]+.012,V[:,2]-cz],1); r=np.linalg.norm(d,axis=1); h=np.hypot(d[:,0],d[:,1]); a=(np.arctan2(d[:,0],d[:,1])/(2*np.pi)+.5)*s.A; v=np.where(V[:,2]<=1.36,(V[:,2]-.84)/.02,26+np.arctan2(d[:,2],h)/(np.pi/2)*34); return a,np.clip(v,0,s.R-1.01),r,d/np.maximum(r,1e-9)[:,None]
    def at(s,V,out=0.):
        V=np.atleast_2d(np.asarray(V,float)); a,v,r,d=s.pol(V); i=np.floor(v).astype(int); f=v-i; a=a-.5; j=np.floor(a).astype(int); g=a-j; m=lambda y,x: s.M[np.clip(y,0,s.R-1),x%s.A]; R_=(m(i,j)*(1-g)+m(i,j+1)*g)*(1-f)+(m(i+1,j)*(1-g)+m(i+1,j+1)*g)*f; c=np.stack([0*r,0*r-.012,np.minimum(V[:,2],1.36)],1); return c+d*(R_+out)[:,None]
    def normal(s,P):
        """from the smooth map, not from single folds"""
        e=.006; n=[]
        for p in np.atleast_2d(P): d=s.pol(p)[3][0]; t=np.cross(d,[0,0,1.]); t=t/np.linalg.norm(t) if np.linalg.norm(t)>.05 else np.array([1.,0,0]); u=np.cross(t,d); q=s.at(np.array([p+t*e,p-t*e,p+u*e,p-u*e])); m=np.cross(q[0]-q[1],q[2]-q[3]); m=m/np.linalg.norm(m); n.append(m if m@d>0 else -m)
        return np.array(n)
    def path(s,ctl,n=50,out=.003,smooth=3):
        t=curve(np.array(ctl,float),n); P=s.at(t,out); 
        for _ in range(smooth): P[1:-1]=(P[:-2]+2*P[1:-1]+P[2:])/4
        q=s.at(P,out); _,_,r,d=s.pol(P); rq=s.pol(q)[2]; P=P+d*np.maximum(rq-r,0)[:,None]; N=s.normal(P); N=np.stack([gaussian_filter1d(N[:,k],2,mode='nearest') for k in range(3)],1); N/=np.linalg.norm(N,axis=1,keepdims=True); W_=s.S.near(P)[2]; W_=np.stack([gaussian_filter1d(W_[:,k],2.5,mode='nearest') for k in range(57)],1); arm=[7,8,9,11,12,13]; W_[:,3]+=W_[:,arm].sum(1)*.7; W_[:,arm]*=.3; return P,N,W_/W_.sum(1,keepdims=True)
