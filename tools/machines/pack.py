# Put every machine together: bones, three levels of detail, light in the corners, labels, leaves, boxes for bullets. Writes assets/models/robots/machines.bin
# python pack.py [type ...] [test]      with types: only those are made again, the others are taken from the last run
from cadin import *; import mats, grain, pickle, json, gzip, time, importlib, stickers; from view import soft; from collections import defaultdict
sys.path.insert(0,HERE+'/../robots'); _a=sys.argv; import types as _t
OUT=os.path.normpath(HERE+'/../../assets/models/robots')+'/'
src=open(HERE+'/../robots/pack.py').read(); ns={'__name__':'old','sys':sys,'__file__':HERE+'/../robots/pack.py'}          # bones, box maker and leaf places are still the ones of the first set
exec(src[src.index('J=dict('):src.index('DRESS=dict(')],{**globals(),**ns},ns); exec(src[src.index('def boxes('):src.index('def main()')],{**globals()},ns); BONES=ns['BONES']; boxes=ns['boxes']
TYPES=['biped','hound','mule','hunter','fibre','dock','rig']; FAR=dict(biped=(8200,1500),hound=(6200,1250),mule=(6200,1350),hunter=(2000,420),fibre=(1700,400),dock=(2400,600),rig=(3600,850))
LAMPS={MAT['lamp']:1,MAT['glow']:2,MAT['screen']:3,MAT['red']:9,MAT['lens']:10,MAT['copper']:10}
M2=dict(f0a='hand',f1a='hand',f2a='hand',f3a='hand',f0b='hand',f1b='hand',f2b='hand',f3b='hand',ta='hand',tb='hand',shoulderA='chest',shoulderB='chest',waist='pelvis',waist2='chest',hipB='hipA',ankle='foot',wrist='forearm')
TOUCH=dict(biped=lambda p,b:np.clip(.25+.9*np.exp(-p[:,1]/.16)+(.65 if b[:4] in('hand','f0a_','f1a_','f2a_','f3a_','f0b_','f1b_','f2b_','f3b_') else 0)+.6*np.exp(-((p[:,1]-.52)/.10)**2)*(p[:,2]<.06)+(.6 if b[:5]=='elbow' else 0)+(.5 if b=='pack' else 0),0,1),
 hound=lambda p,b:np.clip(.25+.9*np.exp(-p[:,1]/.10)+.6*np.exp(-((p[:,1]-.33)/.07)**2)+.7*(np.abs(p[:,2])>.50)+.6*(p[:,1]<.54)*(p[:,1]>.48)+(.5 if b=='pack' else 0)+.3*(p[:,1]>.74),0,1),
 mule=lambda p,b:np.clip(.3+.6*(p[:,1]<.42)+.6*(p[:,2]<-.74)+.5*(np.abs(p[:,0])>.68)+.5*(p[:,1]>.63)*(p[:,1]<.70)*(np.abs(p[:,0])<.32)+(.5 if b=='gun' else 0),0,1))
# labels: name, from where, looking where, height in metres, turn in degrees, group. The width follows from the sheet.
L_=lambda n,o,d,h,a=0,g=0,nx=3,only=None:(n,o,d,h,a,g,nx,only)
LABELS=dict(
 biped=[L_('volt',(-.030,1.418,1),(0,0,-1),.030),L_('batt',(-.030,1.368,1),(0,0,-1),.046),L_('stop',(.118,1.303,1),(0,0,-1),.013),L_('stencil1',(0,1.262,-1),(0,0,1),.019,0,1),L_('plate',(.186,1.275,.030),(-1,0,0),.028),L_('pinch',(.186,1.235,.000),(-1,0,0),.026,0,0,4),L_('check',(-.186,1.310,.020),(1,0,0),.020),L_('service',(-.186,1.255,.030),(1,0,0),.036),L_('scuffA',(.050,1.395,-1),(0,0,1),.055,24,1),L_('scuffB',(-.060,1.270,-1),(0,0,1),.050,-35,1),L_('torque',(.076,1.415,-1),(0,0,1),.012,30,1),
  L_('scuffA',(1,1.385,.01),(-1,0,0),.045,70,0,4),L_('scuffB',(-1,1.09,-.01),(1,0,0),.040,40,0,4),L_('scuffA',(.110,.260,-1),(0,0,1),.055,80,2,4),L_('scuffB',(-.110,.330,-1),(0,0,1),.055,60,2,4),L_('scuffA',(-.110,.680,-1),(0,0,1),.060,75,2,4),L_('smear',(.060,1.340,-1),(0,0,1),.085,12,1),L_('tapeA',(-1,1.150,-.015),(1,0,0),.026,4,0,5),L_('tally',(.085,1.755,-1),(0,0,1),.0) ,L_('tapeB',(1,.980,.020),(-1,0,0),.022,-3,0,5),L_('drip',(.150,1.330,-1),(0,0,1),.070,0,0,4),L_('check',(1,.700,.03),(-1,0,0),.018),L_('cap',(1,.880,.030),(-1,0,0),.016)],
 hound=[L_('batt',(0,2,.120),(0,-1,0),.052,0),L_('volt',(1,.820,.150),(-1,0,0),.024),L_('stencil2',(1,.655,.110),(-1,0,0),.030,0,0,5),L_('stencil2',(-1,.655,-.130),(1,0,0),.030,0,0,5),L_('pinch',(1,.600,-.335),(-1,0,0),.026),L_('pinch',(-1,.600,.335),(1,0,0),.026),L_('keep',(0,.600,1),(0,0,-1),.024,0,0,5),L_('plate',(-.030,.665,1),(0,0,-1),.026,0,0,4),L_('scuffA',(1,.470,-.355),(-1,0,0),.050,70,0,4),L_('scuffB',(1,.330,.40),(-1,0,0),.040,30),L_('scuffA',(-1,.340,-.40),(1,0,0),.040,20),L_('scuffA',(1,.690,.02),(-1,0,0),.055,5,0,5),L_('scuffB',(-.09,.560,-1),(0,0,1),.050,15,0,4),L_('service',(.0,.780,1),(0,0,-1),.040),L_('lift',(-1,.665,.205),(1,0,0),.034,0,0,4),L_('drip',(-1,.690,-.050),(1,0,0),.060,0,0,5),L_('check',(1,.775,-.50),(-1,0,0),.018),L_('smear',(.040,2,-.300),(0,-1,0),.060,10,0,4),L_('torque',(.050,2,-.120),(0,-1,0),.010,20,1)],
 mule=[L_('keep',(2,.640,-.10),(-1,0,0),.050,0,0,3),L_('keep',(-2,.640,.10),(1,0,0),.050,0,0,3),L_('stripes',(0,.505,-2),(0,0,1),.026,0,0,3),L_('pinch',(2,.760,-.34),(-1,0,0),.060),L_('pinch',(-2,.760,-.34),(1,0,0),.060),L_('volt',(-.170,.760,2),(0,0,-1),.050),L_('plate',(-.100,.480,2),(0,0,-1),.050),L_('fuse',(.045,.472,2),(0,0,-1),.026),L_('stop',(.085,.905,2),(0,0,-1),.019),L_('stencil1',(2,1.105,.415),(-1,0,0),.018),L_('service',(2,1.120,.415),(-1,0,0),.0),L_('scuffA',(2,.690,-.45),(-1,0,0),.120,20),L_('scuffA',(2,.560,.50),(-1,0,0),.140,8),L_('scuffB',(-2,.700,.42),(1,0,0),.120,-20),L_('scuffA',(.21,.560,-2),(0,0,1),.060,30,0,3),L_('scuffA',(-.05,2,-.52),(0,-1,0),.090,10),L_('drip',(-2,.700,-.12),(1,0,0),.110),L_('patch',(2,.720,.10),(-1,0,0),.140,3),L_('chalk',(.0,.80,-2),(0,0,1),.080,-3,6),L_('tapeB',(-.02,2,-.17),(0,-1,0),.050,4,6),L_('tally',(-2,.585,-.02),(1,0,0),.055,0),L_('check',(-2,1.120,.42),(1,0,0),.0),L_('cap',(-.30,.690,2),(0,0,-1),.030),L_('tread',(.60,2,.02),(0,-1,0),.050,-90),L_('tread',(-.60,2,.02),(0,-1,0),.050,90),L_('arrow',(.27,.455,2),(0,0,-1),.026)],
 hunter=[L_('batt',(0,2,.010),(0,-1,0),.032,90)],fibre=[L_('batt',(0,2,.006),(0,-1,0),.040,90),L_('stripes',(1,-.040,.01),(-1,0,0),.016,0,0,4)],
 dock=[L_('volt',(-.24,1.10,-2),(0,0,1),.055),L_('stripes',(0,.09,-2),(0,0,1),.040),L_('charge',(.18,1.28,-2),(0,0,1),.036),L_('fuse',(.42,1.0,2),(0,0,-1),.07),L_('plate',(-.30,.90,2),(0,0,-1),.07),L_('service',(2,1.20,.45),(-1,0,0),.09),L_('scuffA',(-2,.55,.30),(1,0,0),.12),L_('scuffB',(.25,.55,-2),(0,0,1),.10)],
 rig=[L_('strip',(0,.69,-2),(0,0,1),.022),L_('cap',(.98,.42,-2),(0,0,1),.03)])
TAGS=dict(biped=[('tape',(.0,1.4000,-1),(0,0,1),.100,.024,1),('num',(1,1.225,-.008),(-1,0,0),.074,.060,0),('num',(-1,1.225,-.008),(1,0,0),.074,.060,0),('num',(0,1.350,-1),(0,0,1),.104,.084,1)],hound=[('num',(1,.690,.225),(-1,0,0),.105,.080,0),('num',(-1,.690,-.235),(1,0,0),.105,.080,0),('tape',(0,2,-.180),(0,-1,0),.0,.0,1)],mule=[('num',(2,.735,.36),(-1,0,0),.20,.15,0),('num',(-2,.735,.36),(1,0,0),.20,.15,0),('num',(-.25,.560,-2),(0,0,1),.12,.090,0)],
 hunter=[('num',(0,2,.058),(0,-1,0),.030,.022,0)],fibre=[('num',(0,2,.062),(0,-1,0),.030,.022,0)],dock=[('num',(.18,1.43,-2),(0,0,1),.12,.085,0)],rig=[('tape',(0,.98,2),(0,0,-1),.20,.05,0)])
LEAVES=dict(biped=[((.115,2,-.080),.060,8),((-.105,2,-.060),.055,9),((-.120,2,.020),.060,10),((-.030,2,.170),.060,8),((.070,2,.060),.050,9),((.115,2,-.150),.045,10),((-.190,2,.010),.050,8)],hound=[((.05,2,-.27),.060,8),((-.05,2,.02),.060,9),((.045,2,.205),.060,10),((-.08,2,.09),.055,8),((.10,2,.27),.055,9),((-.02,2,-.36),.055,10),((.08,2,-.12),.050,10),((-.10,2,-.20),.055,8)],
 mule=[((.60,2,-.30),.070,8),((-.58,2,.45),.066,8),((-.60,2,-.10),.070,9),((.20,2,.30),.070,10),((-.2,2,-.55),.065,9),((.52,2,.20),.070,9),((-.55,2,-.42),.066,10),((.24,2,.12),.068,8),((-.22,2,.20),.064,10),((.05,2,.48),.070,9),((.15,2,-.50),.066,8),((-.62,2,.20),.060,10)],dock=[((-.30,2,-.45),.08,8),((.42,2,-.15),.085,9),((.12,2,.70),.08,10),((.05,2,-.2),.075,8)])
class Mesh:
    def __init__(s): s.P=[];s.N=[];s.S=[];s.B=[];s.F=[];s.n=0
    def add(s,p,n,u,b,f): s.P.append(np.asarray(p,float));s.N.append(np.asarray(n,float));s.S.append(np.asarray(u,np.uint8));s.B.append(np.asarray(b,np.uint8));s.F.append(np.asarray(f,int)+s.n);s.n+=len(p)
    def out(s):
        P,Nn,U,B,F=[np.concatenate(x) for x in(s.P,s.N,s.S,s.B,s.F)]; I=np.ascontiguousarray(F.reshape(-1),np.uint32); o=np.zeros_like(I); mo.optimize_vertex_cache(o,I,len(I),len(P)); _,first,inv=np.unique(o,return_index=True,return_inverse=True); order=np.argsort(first); rank=np.empty(len(order),int); rank[order]=np.arange(len(order)); keep=np.unique(o)[order]; return P[keep],Nn[keep],U[keep],B[keep],rank[inv].reshape(-1,3)
def assemble(t):
    """every piece at every place, in the rest pose: list of dicts p f n(corners) m g bone"""
    P=importlib.import_module(t).pieces(); S=[]
    for q in P:
        cn=q.get('n'); cn=soft(q['v'],q['f']) if cn is None else cn; short=q['name'].split('/')[1]
        for bone,T in q['place']:
            bone={'cargo':'body'}.get(bone,bone); R=T[:3,:3]; v=q['v']@R.T+T[:3,3]; c=cn@R.T; f=q['f']; m=q['m']; g=q['g']
            if np.linalg.det(R)<0: f=f[:,::-1]; c=c[:,::-1]
            S.append(dict(p=v,f=f,n=c,m=np.asarray(m),g=np.asarray(g),bone=bone,short=short))
    return P,S
def occl(V,Nn,R,n=40,far=.16):
    """how open the surface is, 0..1, within `far` metres"""
    t,b=frame(Nn); o=V+Nn*.0012; s=np.zeros(len(V))
    for h in hemi(n,3): T,D,_,_=R.hit(o,t*h[0]+b*h[1]+Nn*h[2]); s+=np.where(T<0,1.,np.clip(D/far,0,1)**1.2)
    return s/n
def comp(p,f): # which solid a triangle belongs to
    _,i=np.unique(np.round(p/2e-5).astype(np.int64),axis=0,return_inverse=True); return components(p,i.reshape(-1)[f])
from numba import njit
@njit(cache=True)
def _join(o,start,n,cls,lim):
    m=len(o); g=np.full(m,-1); k=0; A=np.zeros((m,3)); T=np.zeros(m); 
    for v in range(len(start)-1):
        first=k
        for a in range(start[v],start[v+1]):
            i=o[a]; hit=-1; b=lim
            for q in range(first,k):
                if T[q]!=cls[i]: continue
                l=np.sqrt(A[q,0]**2+A[q,1]**2+A[q,2]**2)+1e-12; d=(A[q,0]*n[i,0]+A[q,1]*n[i,1]+A[q,2]*n[i,2])/l
                if d>b: b=d; hit=q
            if hit<0: hit=k; T[k]=cls[i]; k+=1
            A[hit]+=n[i]; g[i]=hit
    return g,A[:k]
def corners(p,f,n,cls,deg=17):
    """corners at one point whose normals nearly agree become one corner: (first corner of each, corner -> new point, normals)"""
    _,i=np.unique(np.round(p/2e-5).astype(np.int64),axis=0,return_inverse=True); v=i.reshape(-1)[f.reshape(-1)]; o=np.argsort(v,kind='stable'); st=np.searchsorted(v[o],np.arange(v.max()+2)); _,c=np.unique(cls,axis=0,return_inverse=True); g,A=_join(o.astype(np.int64),st.astype(np.int64),n.reshape(-1,3).astype(float),c.reshape(-1).astype(float),np.cos(np.radians(deg))); _,fi=np.unique(g,return_index=True); return fi,g,A/np.maximum(np.linalg.norm(A,axis=1),1e-12)[:,None]
def lensuv(p,f,m):
    """glass of a camera: where a point lies on the disc, -1..1"""
    uv=np.zeros((len(f)*3,2)); k=np.isin(m,(MAT['lens'],MAT['copper']))
    if k.any():
        w=p; g=f[k]; c=comp(w,g); idx=np.flatnonzero(k)
        for i in range(c.max()+1):
            s=c==i; q=w[np.unique(g[s])]; ax=fnormal(w,g[s]); a=(ax[0]*ax[1][:,None]).sum(0); a/=np.linalg.norm(a)+1e-12; up=np.array([0,1.,0]) if abs(a[1])<.8 else np.array([0,0,-1.]); x=np.cross(up,a); x/=np.linalg.norm(x); y=np.cross(a,x); mid=(q.max(0)+q.min(0))/2; r=np.linalg.norm(q-mid-((q-mid)@a)[:,None]*a,axis=1).max(); e=w[g[s]]-mid; u=np.nan_to_num(np.stack([e@x,e@y],2)/max(r,1e-6)).clip(-1,1); ii=idx[s]; uv[(ii[:,None]*3+np.arange(3)).ravel()]=u.reshape(-1,2)
    return uv
def screenuv(p,f,m):
    """a monitor: which part of the label sheet its glass shows, in units of 8 pixels; the largest monitor gets the first picture"""
    uv=np.zeros((len(f)*3,2)); k=m==MAT['screen']
    if k.any():
        g=f[k]; c=comp(p,g); idx=np.flatnonzero(k); ar=np.bincount(c,fnormal(p,g)[1])
        for r,i in enumerate(np.argsort(-ar)):
            s=c==i; n,a=fnormal(p,g[s]); a=n[a.argmax()]; mid=p[g[s]].mean((0,1)); a=a if a[0]*mid[0]+a[2]*mid[2]<0 else -a          # the front looks to the middle of the thing, where the person is
            up=np.array([0,1.,0]) if abs(a[1])<.8 else np.array([0,0,-1.]); x=np.cross(up,a); x/=np.linalg.norm(x); y=np.cross(a,x); q=p[g[s]]; e=np.stack([q@x,-(q@y)],2); lo=e.min((0,1)); hi=e.max((0,1)); u=(e-lo)/np.maximum(hi-lo,1e-6); uv[(idx[s][:,None]*3+np.arange(3)).ravel()]=(np.array([(r%3)*80,128.])+u*[79.6,39.6]).reshape(-1,2)
    return uv
def near(t,S,names):
    ID={n:i for i,n in enumerate(names)}; m=Mesh(); keep=lambda s,no:~np.isin(s['g'],no); A=[(s['p'],s['f'][keep(s,(12,))]) for s in S if s['short']!='prop']; Ro=Rays(*join(A)); Ri=Rays(*join([(s['p'],s['f'][keep(s,(1,))]) for s in S if s['short']!='prop'])); rg=np.random.default_rng(7); touch=TOUCH.get(t,lambda p,b:np.full(len(p),.4)); out=[]
    for s in S:
        f=s['f']; fl=np.array([LAMPS.get(int(k),0) for k in s['m']]); c=comp(s['p'],f); tone=np.clip(128+rg.normal(0,16,c.max()+1),70,190)[c].astype(int); uv=lensuv(s['p'],f,s['m']); su=screenuv(s['p'],f,s['m']); S3=np.repeat(fl,3)==3; L3=np.repeat(fl,3)==10
        fi,inv,nn=corners(s['p'],f,s['n'],np.c_[np.repeat(s['m'],3),np.repeat(s['g'],3),np.repeat(tone,3),np.round(uv*120).astype(int)+np.round(su*2).astype(int)]); f2=inv.reshape(-1,3); p=s['p'][f.reshape(-1)[fi]]; ti=fi//3; ce=s['p'][f].mean(1)[ti]; q=p+(ce-p)*np.clip(.0015/np.maximum(np.linalg.norm(ce-p,axis=1),1e-6),0,.3)[:,None]
        g=s['g'][ti]; ao=np.where(g==12,occl(q,nn,Ri) if (g==12).any() else 1,occl(q,nn,Ro) if (g!=12).any() else 1); w=touch(p,s['bone']); U=np.c_[s['m'][ti],np.round(ao*255),np.round(w*255),tone[ti]].astype(np.uint8); L=L3[fi]; U[L,1:3]=np.round((uv[fi][L]*.5+.5)*255); L=S3[fi]; U[L,1:3]=np.round(su[fi][L]); B=np.zeros((len(p),4),np.uint8); B[:,0]=B[:,1]=ID[s['bone']]; B[:,3]=fl[ti]+g*16; m.add(p,nn,U,B,f2); out.append(dict(s,U=U,B=B,P=p,Nn=nn,F=f2,ao=ao))
    return m,out
def patchgrid(o,d,w,h,ang,nx,R,TB,TG,lift,want=None):
    """a sheet of small squares laid on the surface; returns points, a, b (0..1), outward normal, bone, group"""
    d=np.asarray(d,float); up=np.array([0,1.,0]) if abs(d[1])<.7 else np.array([0,0,-1.]); up=axis(d,np.radians(ang))@up; x=np.cross(d,up); ny=2 if nx<4 else 3; a,b=np.meshgrid(np.linspace(0,1,nx),np.linspace(0,1,ny)); a=a.ravel(); b=b.ravel(); q=np.asarray(o,float)+x*((a-.5)*w)[:,None]+up*((.5-b)*h)[:,None]; T,D,_,_=R.hit(q,np.broadcast_to(d,q.shape)); ok=T>=0
    if ok.mean()<.6: return None
    med=np.median(D[ok]); k=np.bincount(TB[T[ok]]).argmax(); gr=np.bincount(TG[T[ok]]).argmax(); near_=ok&(np.abs(D-med)<max(.02,h*.6)); D=np.where(near_,D,med); return q+d*(D[:,None]-lift),a,b,-d,int(k),int(gr),nx,ny
def gridf(nx,ny): i,j=np.meshgrid(np.arange(nx-1),np.arange(ny-1)); a=(j*nx+i).ravel(); return np.concatenate([np.c_[a,a+nx,a+1],np.c_[a+1,a+nx,a+nx+1]])
def fnv(V,F): n=fnormal(V,F)[0]; o=np.zeros_like(V); [np.add.at(o,F[:,i],n) for i in range(3)]; return o/np.maximum(np.linalg.norm(o,axis=1),1e-9)[:,None]
def extras(t,m,S,names,level=0):
    ID={n:i for i,n in enumerate(names)}
    def solid(groups): v,f=join([(s['P'],s['F'][np.isin(s['B'][s['F'][:,0],3]>>4,groups)]) for s in S]); TB=np.concatenate([s['B'][s['F'][:,0],0][np.isin(s['B'][s['F'][:,0],3]>>4,groups)] for s in S]); TG=np.concatenate([(s['B'][s['F'][:,0],3]>>4)[np.isin(s['B'][s['F'][:,0],3]>>4,groups)] for s in S]); return Rays(v,f),TB,TG,fnormal(v,f)[0]
    C={}; sol=lambda g:C.setdefault(g,solid((0,) if g==0 else (0,g))); miss=[]
    def lay(o,d,w,h,ang,g,nx,flag,U):
        R,TB,TG,_=sol(g); r=patchgrid(o,d,w,h,ang,nx,R,TB,TG,.0009 if level==0 else .003)
        if r is None: return False
        p,a,b,n,k,gr,nx,ny=r; f=gridf(nx,ny); vn=fnv(p,f)
        if (vn@n).mean()<0: f=f[:,::-1]; vn=-vn
        B=np.zeros((len(p),4),np.uint8); B[:,0]=B[:,1]=k; B[:,3]=flag+gr*16; m.add(p,vn,U(a,b),B,f); return True
    for kind,o,d,w,h,g in TAGS.get(t,[]):
        if w<=0 or (level and kind=='tape'): continue
        if not lay(o,d,w,h,0,g,5 if level==0 else 2,6 if kind=='tape' else 7,lambda a,b:np.c_[np.round(a*255),np.round(b*255),0*a+128,0*a+200]): miss.append(kind)
    if level: return
    for n,o,d,h,ang,g,nx,_ in LABELS.get(t,[]):
        if h<=0: continue
        x,y,w8,h8=grain.SHEET[n]
        if not lay(o,d,h*w8/h8,h,ang,g,nx,11,lambda a,b:np.c_[np.round(x+a*w8),np.round(y+b*h8),0*a+(200 if n[:4] in('scuf','smea','drip') else 90),0*a+128]): miss.append(n)
    v0=sol(1)
    for k,(o,s,bit) in enumerate(LEAVES.get(t,[])):
        P=np.array(stickers.leafpts(0,0,1.,40+k*97)) if k%3<2 else np.array([(.45*np.sin(u),-np.cos(u)) for u in np.linspace(0,2*np.pi,15)[:-1]]); R1,TB,TG,FN=v0; T,D,_,_=R1.hit(np.array([o],float),np.array([[0,-1.,0]])); 
        if T[0]<0 or TG[T[0]]: miss.append('leaf%d'%k); continue
        c=np.asarray(o)+np.array([0,-1.,0])*D[0]; nrm=FN[T[0]]; nrm=nrm if nrm[1]>0 else -nrm
        if nrm[1]<.3: nrm=(nrm+[0,.8,0]); nrm/=np.linalg.norm(nrm)
        tx,bx=frame(nrm[None]); q=c+(tx*P[:,:1]+bx*P[:,1:])*s/2+nrm*(.002+.011*(P**2).sum(1)*np.abs(np.sin(np.arange(len(P))*1.7)))[:,None]; q=np.r_[q,[c+nrm*.003]]; i=np.arange(len(P)); f_=np.c_[i,(i+1)%len(P),np.full(len(P),len(P))]; nn=np.tile(nrm,(len(q),1))
        if (fnormal(q,f_)[0]@nrm).mean()<0: f_=f_[:,::-1]
        col=[(120,56,24),(158,104,40),(96,58,34),(116,42,24),(150,118,58)][(k*2+len(t))%5]; U=np.tile(np.array([[*col,128]],np.uint8),(len(q),1)); U[-1,:3]=(U[-1,:3]*.6).astype(np.uint8); B=np.zeros((len(q),4),np.uint8); B[:,0]=B[:,1]=TB[T[0]]; B[:,3]=4+bit*16; m.add(q,nn,U,B,f_); m.add(q-nrm*.0006,-nn,U,B,f_[:,::-1])
    if miss: print('   not laid:',t,miss)
def rotors(t,m,S,names,n=24):
    """the blur of a turning propeller: a flat ring, 0 at the hub and 1 at the rim"""
    ID={n:i for i,n in enumerate(names)}
    for s in S:
        if s['short']!='prop': continue
        c=(s['p'].max(0)+s['p'].min(0))/2; r=np.hypot(*(s['p']-c)[:,[0,2]].T).max(); i=np.arange(n)*2*np.pi/n; ring=lambda k:np.c_[c[0]+k*np.cos(i),np.full(n,c[1]+.001),c[2]+k*np.sin(i)]; q=np.r_[ring(r),ring(r*.08)]; j=np.arange(n); k=(j+1)%n; f_=np.concatenate([np.c_[k,j,j+n],np.c_[k,j+n,k+n]]); B=np.zeros((2*n,4),np.uint8); B[:,0]=B[:,1]=ID[s['bone']]; B[:,3]=5; u=np.zeros((2*n,4),np.uint8); u[:n,1]=255; u[:,3]=128
        if (fnormal(q,f_)[0][:,1]).mean()<0: f_=f_[:,::-1]
        m.add(q,np.tile([0,1.,0],(2*n,1)),u,B,f_); m.add(q-[0,.0008,0],np.tile([0,-1.,0],(2*n,1)),u,B,f_[:,::-1])
def far(t,S,names,tris,level):
    """thinner and thinner, but always the same materials; small things go, lamps stay"""
    ID={n:i for i,n in enumerate(names)}; m=Mesh(); G=defaultdict(list)
    for s in S:
        b=s['bone']; tail=b[b.rindex('_'):] if '_' in b else ''; b2=M2.get(b[:len(b)-len(tail)],b[:len(b)-len(tail)])+tail if level==2 and t=='biped' else b; b2=b2 if b2 in ID else b2.replace(tail,'')
        if s['short']=='prop': continue
        for mat in np.unique(s['m']):
            for g in np.unique(s['g']):
                k=(s['m']==mat)&(s['g']==g)
                if k.any() and not (level==2 and g==12): fl=LAMPS.get(int(mat),0); G[b2 if not fl else b,int(mat) if fl or mat in(MAT['shell'],MAT['shell2'],MAT['paintsteel'],MAT['rubber'],MAT['alu'],MAT['steel'],MAT['ceramic'],MAT['wood'],MAT['galv'],MAT['web'],MAT['fabric'],MAT['white'],MAT['vest'],MAT['paper'],MAT['label'],MAT['button'],MAT['battery'],MAT['nylon']) or level==1 else MAT['black'],int(g)].append((s,k))
    area={k:sum(fnormal(s['p'],s['f'][q])[1].sum() for s,q in l) for k,l in G.items()}; W={k:area[k]**.72*(1.4 if k[0]=='head' else 1)*(.5 if k[2]==12 else 1) for k in G}; tot=sum(W.values()); small=(.018,.055)[level-1]; e0=(.0022,.008)[level-1]
    if t in('hunter','fibre'): small*=(.45,.62)[level-1]; e0*=.5
    big=0
    for k,l in G.items():
        b,mat,g=k; v,f=join([(s['p'],s['f'][q]) for s,q in l]); u=np.concatenate([s['U'][s['F'][q].reshape(-1)] for s,q in l]); fp=np.concatenate([s['p'][s['f'][q].reshape(-1)] for s,q in l]); fn_=np.concatenate([s['n'][q].reshape(-1,3) for s,q in l]); w,ff=weld(v,f,2e-5); ff=ff[(ff[:,0]!=ff[:,1])&(ff[:,1]!=ff[:,2])&(ff[:,0]!=ff[:,2])]
        if not len(ff): continue
        lamp=LAMPS.get(mat,0); c=components(w,ff); lim=small*(.5 if lamp else 1); keep=drop_small(w,ff,c,lim); ff=ff[keep]
        if not len(ff): continue
        T=max(8,int(tris*W[k]/tot)); q=ff
        for e in(1,1.6,2.6,4,6.5,10):
            q=simp(w,ff,T,e0*e)
            if len(q)<=T*1.25: break
        if len(q)<4: q=ff if len(ff)<40 else simp(w,ff,24,.02)
        if len(q)>max(T*1.6,40) and level==2 or len(q)>max(T*2.2,120): # shells with open edges that the careful way cannot thin: the rough way
            P_=np.ascontiguousarray(w,np.float32); I_=np.ascontiguousarray(ff.reshape(-1),np.uint32); z=np.zeros_like(I_); r_=np.zeros(1,np.float32)
            for e in(.05,.1,.2,.4):
                k_=mo.simplify_sloppy(z,I_,P_,target_index_count=int(T*3),target_error=float(e),result_error=r_); z2=z[:k_].astype(np.int64).reshape(-1,3)
                if 6<=len(z2)<=T*1.6: q=z2; break
        if not len(q): continue
        if len(q)>T*1.8 and len(q)>24: # nothing but small boxes: the smallest go
            c=components(w,q); n=c.max()+1; ar=np.bincount(c,fnormal(w,q)[1]); o=np.argsort(-ar); cum=np.cumsum(np.bincount(c)[o]); ok=np.zeros(n,bool); ok[o[:max(1,(cum<T*1.4).sum())]]=1; q=q[ok[c]]
        lv,lf=prune(w,q); cn=normals_from(w,ff,lv,lf,50,.004 if level==1 else .008); 
        if lamp and level==2: mid=lv[lf].mean((0,1)); 
        tr=cKDTree(fp); fi,inv,nn=corners(lv,lf,cn,np.zeros((len(lf)*3,1)),22 if level==1 else 32); p=lv[lf.reshape(-1)[fi]]; dd,ii=tr.query(p,k=min(12,len(fp))); dd=dd.reshape(len(p),-1); ii=ii.reshape(len(p),-1); wt=np.maximum((fn_[ii]*nn[:,None]).sum(2),0)+.02; wt/=(dd+.002); wt/=wt.sum(1,keepdims=True); U=np.round((u[ii].astype(float)*wt[...,None]).sum(1)); U[:,0]=mat; U[:,3]=128
        if lamp==10: U[:,1:3]=128
        if lamp in(1,2,9): # seen from afar a lamp needs a little more face
            c=components(lv,lf); vc=np.zeros(len(lv),int); vc[lf.reshape(-1)]=np.repeat(c,3); ctr=np.stack([np.bincount(vc,lv[:,i])/np.maximum(np.bincount(vc),1) for i in range(3)],1); pv=lf.reshape(-1)[fi]; p=ctr[vc[pv]]+(p-ctr[vc[pv]])*(1.10 if level==1 else 1.35)+nn*(.001 if level==1 else .005)
        B=np.zeros((len(p),4),np.uint8); B[:,0]=B[:,1]=ID[b]; B[:,3]=lamp+g*16; m.add(p,nn,U,B,inv.reshape(-1).reshape(-1,3))
    for s in S:
        if s['short']!='prop' : continue
        w,ff=weld(s['p'],s['f'],2e-5); q=simp(w,ff,60 if level==1 else 14,.004); lv,lf=prune(w,q) if len(q) else (w,ff[:0])
        if len(lf): cn=np.repeat(fnormal(lv,lf)[0][:,None],3,1); p=lv[lf.reshape(-1)]; B=np.zeros((len(p),4),np.uint8); B[:,0]=B[:,1]=ID[s['bone']]; m.add(p,cn.reshape(-1,3),np.tile([MAT['black'],210,60,128],(len(p),1)),B,np.arange(len(p)).reshape(-1,3))
    return m
def make(t):
    t0=time.time(); P,S=assemble(t); rot={b:T[:3,3] for q in P for b,T in q['place'] if b.startswith('rot') and b!='rot'}; B=[(n,p,tuple(rot[n]) if o is None else o) for n,p,o in BONES[t]]; names=[b[0] for b in B]; m0,S=near(t,S,names); allp=np.concatenate([s['p'] for s in S]); extras(t,m0,S,names); L=[m0]
    for i in(1,2):
        x=far(t,S,names,FAR[t][i-1],i)
        if i==1: extras(t,x,S,names,1)
        L.append(x)
    if t in('hunter','fibre'): [rotors(t,x,S,names,k) for x,k in zip(L,(24,18,10))]
    lo=allp.min(0); hi=allp.max(0); c=(lo+hi)/2; e=float(np.abs(hi-c).max()*1.12); R=[]
    for m in L:
        P_,Nn,U,Bn,F=m.out(); assert len(P_)<65536,(t,len(P_)); assert np.abs((P_-c)/e).max()<1,(t,'box'); q=np.zeros((len(P_),4),np.int16); q[:,:3]=np.round((P_-c)/e*32767); n=np.zeros((len(P_),4),np.int8); n[:,:3]=np.round(Nn/np.maximum(np.linalg.norm(Nn,axis=1),1e-9)[:,None]*127); R.append(dict(P=q,N=n,U=U,B=Bn,I=F.astype(np.uint16)))
    solid=[s for s in S if s['short'] not in('whip','prop')]; box=[]; sub=[None]*len(names); hard=lambda s:~np.isin(s['g'],(12,6,13))
    for i,nm in enumerate(names): q=[s['p'][s['f'][hard(s)].reshape(-1)] for s in S if s['bone']==nm and hard(s).any()]; q=np.concatenate(q) if q else None; o=np.array(B[i][2]); box.append(None if q is None else [*(q.min(0)-o).round(3).tolist(),*(q.max(0)-o).round(3).tolist()])
    for i,nm in enumerate(names):
        if nm.startswith('rot') and box[i]: r=round(max(abs(box[i][k]) for k in(0,2,3,5)),3); box[i]=[-r,box[i][1],-r,r,box[i][4],r]          # a turning propeller is a disc
    def cloud(s,k): f=s['f'][k]; a=fnormal(s['p'],f)[1]; g=np.random.default_rng(3); n=int(min(9000,max(60,a.sum()/6e-5))); i=g.choice(len(a),n,p=a/a.sum()); u=g.random((n,2)); w=u.sum(1)>1; u[w]=1-u[w]; return (s['p'][f[i]]*np.c_[1-u.sum(1),u][...,None]).sum(1)
    for i,nm in enumerate(names):
        q=[cloud(s,hard(s)) for s in solid if s['bone']==nm and hard(s).any()]; c6=[cloud(s,s['g']==6) for s in solid if s['bone']==nm and (s['g']==6).any()]
        if q: b=boxes(np.concatenate(q)-np.array(B[i][2]),14 if t in('mule','dock','rig') and i==0 else 8 if i==0 or nm=='chest' else 4); sub[i]=b if len(b)>1 else None
        if c6: b=[x+[6] for x in boxes(np.concatenate(c6)-np.array(B[i][2]),3)]; sub[i]=(sub[i] or [box[i]])+b; box[i]=[min(box[i][k],*[x[k] for x in b]) for k in range(3)]+[max(box[i][k],*[x[k] for x in b]) for k in(3,4,5)]
    PAD={'biped':.008,'hound':.016}.get(t)          # the new heads are slimmer than the old: a little more room to hit keeps the weak place as hard as it was
    if PAD:
        h=names.index('head'); grow=lambda b:[round(x-PAD,3) for x in b[:3]]+[round(x+PAD,3) for x in b[3:6]]+list(b[6:]); box[h]=grow(box[h]); sub[h]=[grow(b) for b in sub[h]] if sub[h] else None
    print(t,'triangles',[len(r['I']) for r in R],'points',[len(r['P']) for r in R],'%.0f s'%(time.time()-t0),flush=True); return dict(sub=sub,box=box,c=[float(x) for x in c],e=e,bones=[[n,names.index(p) if p else -1,*[round(float(x),5) for x in o]] for n,p,o in B],L=R)
def write(A):
    blob=bytearray(); a,b=mats.table(); H=dict(types={},names=stickers.NAMES,mats=[a,b,[LAMPS.get(i,0) for i in range(mats.N)]])
    def put(x):
        while len(blob)%4: blob.append(0)
        o=len(blob); blob.extend(np.ascontiguousarray(x).tobytes()); return o
    for t in TYPES:
        if t not in A: continue
        T=A[t]; H['types'][t]={**{k:v for k,v in T.items() if k!='L'},'lods':[dict(verts=len(r['P']),tris=len(r['I']),p=put(r['P']),n=put(r['N']),u=put(r['U']),b=put(r['B']),i=put(r['I'])) for r in T['L']]}
    j=json.dumps(H,separators=(',',':')).encode(); j+=b' '*(-(len(j)+4)%4); z=gzip.compress(len(j).to_bytes(4,'little')+j+bytes(blob),9,mtime=0); open(OUT+'machines.bin','wb').write(z); print('machines.bin %.2f MB, packed %.2f'%((len(blob)+len(j))/1e6,len(z)/1e6))
if __name__=='__main__':
    want=[a for a in sys.argv[1:] if a in TYPES] or TYPES; A={}
    for t in TYPES:
        fn=OUTW+t+'.low.pkl'
        if t in want: pickle.dump(make(t),open(fn,'wb'))
        if os.path.exists(fn): A[t]=pickle.load(open(fn,'rb'))
    write(A)
