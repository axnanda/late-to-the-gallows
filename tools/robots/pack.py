# Step 4: put every machine together: bones, three levels of detail, colours for the far ones, pictures. Writes assets/models/robots/*
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from kit import *; from kit import _grid; from lowpoly import *; import pickle, json, os, time
from PIL import Image; import stickers
OUT='/home/user/late-to-the-gallows/assets/models/robots/'; N=int(os.environ.get('BAKE','2048'))
J=dict(f0a=(.211,.723,.004),f1a=(.218,.72,.022),f2a=(.223,.722,.042),f3a=(.226,.729,.061),f0b=(.207,.685,.003),f1b=(.214,.681,.023),f2b=(.219,.684,.045),f3b=(.223,.69,.064),ta=(.216,.788,.006),tb=(.21,.77,-.019))
def two(l): 
    o=[]
    for s,x in(('_R',1),('_L',-1)):
        for n,p,a in l: o.append((n+s,p+s if p+s in [k+s for k,_,_ in l] else p,(a[0]*x,a[1],a[2])))
    return o
BONES=dict(
 biped=[('pelvis','',(0,1.0,.01)),('waist','pelvis',(0,1.11255,-.03)),('waist2','waist',(0,1.11255,-.03)),('chest','waist2',(0,1.11255,-.03)),('neck','chest',(0,1.44096,.0003)),('head','neck',(0,1.64062,-.02729)),('whip','chest',(.150,1.485,.215)),('pack','chest',(-.052,1.352,.216))]
  +two([('shoulderA','chest',(.2,1.43255,.02)),('shoulderB','shoulderA',(.2,1.43255,.02)),('upperarm','shoulderB',(.23912,1.43255,.00952)),('elbow','upperarm',(.23265,1.11755,-.01463)),('forearm','elbow',(.243,1.05755,.02401)),('wrist','forearm',(.26715,.85755,.01754)),('hand','wrist',(.26715,.85755,.01754))]
  +[(k,'hand' if k[-1]=='a' else k[:-1]+'a',J[k]) for k in('f0a','f1a','f2a','f3a','ta','f0b','f1b','f2b','f3b','tb')]+[('hipA','pelvis',(.11,.91255,.02)),('hipB','hipA',(.11,.91255,.02)),('thigh','hipB',(.11,.91255,.02)),('shin','thigh',(.11,.48755,.07)),('ankle','shin',(.11,.06255,.02)),('foot','ankle',(.11,.06255,.02))]),
 hound=[('body','',(0,.62,0)),('neck','body',(0,.640,-.470)),('head','neck',(0,.768,-.497)),('whip','body',(.052,.828,-.06)),('pack','body',(0,.808,.115))]+[(n+'_'+l,'body' if n=='hip' else p+'_'+l,(x*sx,y,z*sz)) for l,sx,sz in(('FR',1,1),('FL',-1,1),('HR',1,-1),('HL',-1,-1)) for n,p,(x,y,z) in(('hip','body',(.104,.62,-.2999)),('thigh','hip',(.18781,.62,-.3598)),('shank','thigh',(.28811,.335,-.3598)))],
 mule=[('body','',(0,.55,0)),('rock_R','body',(.50,.47,0)),('rock_L','body',(-.50,.47,0))]+[('wheel_'+a+b,'rock_'+b,(.5682*(1 if b=='R' else -1),.304,-.457 if a=='F' else .457)) for a in 'FR' for b in 'RL']+[('turret','body',(.085,1.03,.40)),('gun','turret',(.085,1.19,.40)),('whip','body',(-.245,.805,.45))],
 hunter=[('body','',(0,0,0)),('head','body',(0,-.040,-.075))]+[('rot%d'%k,'body',None) for k in range(4)], fibre=[('body','',(0,0,0))]+[('rot%d'%k,'body',None) for k in range(4)],
 dock=[('body','',(0,0,0))], rig=[('body','',(0,0,0)),('headset','body',(0,1.30,.02)),('glove_R','body',(.29,.80,-.24)),('glove_L','body',(-.29,.80,-.24))])
DRESS=dict(vest=1,coat=2,rope=2,poncho=3,beanie=4,hardhat=5,crates=6,tarp=7)
GLOWS={MAT['lamp']:1,MAT['glow']:2,MAT['screen']:3,MAT['red']:9}
VERB=os.environ.get('VERB')
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def cloth_bones(name,x):
    """two bones for every point of a garment"""
    n=len(x); a=np.full(n,'chest',object); b=np.full(n,'pelvis',object); w=np.zeros(n); y=x[:,1]; side=np.where(x[:,0]>=0,'_R','_L')
    w=ss(1.16,1.02,y); lo=y<1.0; a[lo]='pelvis'; b[lo]=np.char.add('thigh',side[lo].astype(str)); w[lo]=ss(.96,.74,y[lo])*.72*ss(.0,.07,np.abs(x[lo,0]))
    if name!='vest': arm=(np.abs(x[:,0])>.185)&(y>1.1); a[arm]=np.char.add('upperarm',side[arm].astype(str)); b[arm]='chest'; w[arm]=1-ss(.185,.235,np.abs(x[arm,0]))*(.85 if name=='coat' else .55)
    return a,b,w
def corners(v,f,deg=58): return lnormals(v,f,deg)
class Mesh:
    def __init__(s): s.P=[];s.N=[];s.U=[];s.B=[];s.F=[];s.n=0
    def add(s,p,n,u,b,f): s.P.append(p);s.N.append(n);s.U.append(u);s.B.append(b);s.F.append(f+s.n);s.n+=len(p)
    def out(s): 
        P,Nn,U,B,F=[np.concatenate(x) for x in(s.P,s.N,s.U,s.B,s.F)]
        import meshoptimizer as mo
        I=np.ascontiguousarray(F.reshape(-1),np.uint32); o=np.zeros_like(I); mo.optimize_vertex_cache(o,I,len(I),len(P)); remap=np.zeros(len(P),np.uint32); c=np.zeros((len(P),3),np.float32); 
        _,first,inv=np.unique(o,return_index=True,return_inverse=True); order=np.argsort(first); rank=np.empty(len(order),int); rank[order]=np.arange(len(order)); keep=np.unique(o)[order]; return P[keep],Nn[keep],U[keep],B[keep],rank[inv].reshape(-1,3)
def flagsof(q,tri_um):
    """what each low triangle is (lamp, glow, screen): ask the detailed surface under it"""
    v=q['lv'][q['um'][q['uf']]].mean(1); k=np.isin(q['m'],list(GLOWS))
    fl=np.zeros(len(v),int)
    if not k.any(): return fl
    from scipy.spatial import cKDTree
    fc=q['v'][q['f']].mean(1); fn,fa=fnormal(q['v'],q['f']); ln=fnormal(q['lv'],q['um'][q['uf']])[0]; g=np.flatnonzero(k); d,j=cKDTree(fc[g]).query(v); 
    R=Rays(q['v'],q['f']); T,D,_,_=R.hit(v+ln*.003,-ln); ok=(T>=0)&(D<.0075); fl[ok]=[GLOWS.get(x,0) for x in q['m'][T[ok]]]; return fl
def bid(names): return {n:i for i,n in enumerate(names)}
def lod0(t,qs,names,O):
    m=Mesh(); ID=bid(names); samples=[]
    for q in qs:
        short=q['name'].split('/')[1]; dr=DRESS.get(short,0); lv=q['lv']; f=q['um'][q['uf']]; cn=corners(lv,f); fl=flagsof(q,None)
        # split vertices where the normal or the lamp flag breaks
        key=np.c_[q['uf'].reshape(-1),np.round(cn.reshape(-1,3)*60).astype(int),np.repeat(fl,3)]; _,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); f2=inv.reshape(-1,3); vi=f.reshape(-1)[fi]; uv=q['uv'][q['uf'].reshape(-1)[fi]]; nn=cn.reshape(-1,3)[fi]; fv=np.repeat(fl,3)[fi]
        for bone,T in q['place']:
            bone=bone.replace('wheel_B','wheel_R')
            R=T[:3,:3]; p=lv[vi]@R.T+T[:3,3]; n=nn@R.T; g=f2[:,::-1] if np.linalg.det(R)<0 else f2; B=np.zeros((len(p),4),np.uint8); B[:,3]=fv+dr*16
            if q.get('cloth'): a,b,w=cloth_bones(short,p); B[:,0]=[ID[x] for x in a]; B[:,1]=[ID[x] for x in b]; B[:,2]=np.round(w*255)
            else: b0={'beanie':'head','hardhat':'head','coat':'pelvis','cargo':'body','tarp':'body'}.get(bone,bone); B[:,0]=B[:,1]=ID[b0]
            u=np.stack([np.round(np.clip(uv,0,1)*65535),],0)[0].astype(np.uint16); m.add(p,n,u,B,g)
            if q.get('cloth'): m.add(p-n*.0008,-n,u,B,g[:,::-1])
            samples.append(dict(p=p,n=n,f=g,uv=uv,page=q['page'],bone=B,short=short,cloth=q.get('cloth'),thin=short in('whip','prop'),fl=fv))
    return m,samples
class Pages:
    def __init__(s): s.z=[np.load(W+f'out/page{i}_{N}.npz') for i in(0,1)]; s.z=[{k:x[k] for k in x} for x in s.z]
    def at(s,pg,uv):
        z=s.z[pg]; X=np.clip((uv[:,0]*N).astype(int),0,N-1); Y=np.clip((uv[:,1]*N).astype(int),0,N-1); return np.c_[z['T0'][Y,X]/65535.,z['T1'][Y,X,2:]/255.,z['T2'][Y,X]/255.]
def far(t,S,names,tris,level,PG,merge):
    """a light body with colours on its corners"""
    from scipy.spatial import cKDTree
    m=Mesh(); ID=bid(names); nm=lambda i:names[i]; groups={}
    for s in S:
        b=nm(s['bone'][0,0]); dr=int(s['bone'][0,3]>>4); b=merge.get(b.rsplit('_',1)[0],b.rsplit('_',1)[0])+b[len(b.rsplit('_',1)[0]):] if '_' in b else merge.get(b,b); b=b if b in ID else b.rsplit('_',1)[0]; groups.setdefault((b,dr,bool(s['cloth']),s['thin']),[]).append(s)
    area={k:sum(fnormal(s['p'],s['f'])[1].sum() for s in l) for k,l in groups.items()}; W_={k:area[k]**.75*(1.5 if k[0]=='head' else 1)*(.55 if k[2] else 1) for k in groups if not k[3]}; tot=sum(w for k,w in W_.items() if not k[2] or k[1]==1); done={}
    for k,l in groups.items():
        b,dr,cl,thin=k; v,f=join([(s['p'],s['f']) for s in l]); v,f=weld(v,f,1e-5); g=np.random.default_rng(1)
        # colour samples spread over the near model
        SP=[];SC=[];SN=[];SF=[]
        for s in l:
            n_,a=fnormal(s['p'],s['f']); 
            if a.sum()<=0: continue
            c=min(30000,max(200,int(a.sum()/2.2e-6 if level==1 else a.sum()/6e-6))); i=g.choice(len(a),c,p=a/a.sum()); u=g.random((c,2)); q=u.sum(1)>1; u[q]=1-u[q]; w=np.c_[1-u.sum(1),u]; SP.append((s['p'][s['f'][i]]*w[...,None]).sum(1)); SC.append(PG.at(s['page'],(s['uv'][s['f'][i]]*w[...,None]).sum(1))); SN.append(n_[i]); SF.append(s['fl'][s['f'][i,0]])
        SP,SC,SN,SF=[np.concatenate(x) for x in(SP,SC,SN,SF)]
        if thin:
            for s in l:
                p=s['p'].copy(); c=(p.max(0)+p.min(0))/2; 
                if s['short']=='whip': p[:,[0,2]]=c[[0,2]]+(p[:,[0,2]]-c[[0,2]])*(1.6 if level==1 else 2.6); vv,ff=weld(p,s['f'],1e-6); vv,ff=simplify(vv,ff,16 if level==1 else 8,.01)
                else: vv,ff=weld(p,s['f'],1e-4); vv,ff=simplify(vv,ff,40 if level==1 else 10,.01)
                emit(m,vv,ff,ID,b,b,None,dr,SP,SC,SN,None,cKDTree(SP),level)
            continue
        T=max(10,int(tris*W_[k]/tot)); tail=b.rsplit('_',1)[-1]; twin=dict(L=('R',-1,1),FL=('FR',-1,1),HR=('FR',1,-1),RR=('FR',1,-1),HL=('FR',-1,-1),RL=('FR',-1,-1)).get(tail); tk=twin and (b[:-len(tail)]+twin[0],dr,cl,thin)
        if tk in done:
            V,F,_=done[tk]; V=V*[twin[1],1,twin[2]]; F=F[:,::-1] if twin[1]*twin[2]<0 else F
        elif cl: V,F=simplify(v,f,T,.02 if level==1 else .05)
        else:
            size=np.linalg.norm(v.max(0)-v.min(0)); h=np.clip(size/100,.0028,.010) if level==1 else np.clip(size/50,.005,.02)
            for go in range(4):   # small tunnels keep a skin from getting light: wrap it more loosely until it does
                if os.environ.get('QUICK'): V,F=simplify(*weld(v,f,.002),T,.02); a_,b_=V,F; break
                try: V,F=shrinkwrap(v,f,h,h*3.2)
                except Exception as e: print('   plain',k,e); V,F=v,f
                a_,b_=V,F
                for er in((.003,.006,.012,.025) if level==1 else (.012,.03,.06,.12)):
                    x_,y_=simplify(V,F,T,er)
                    if len(y_)<max(4,T*.35): break
                    a_,b_=x_,y_
                    if len(b_)<=T*1.2: break
                if len(b_)<=T*1.35: break
                h*=1.55
            V,F=a_,b_
        done[k]=(V,F,None); VERB and print('     ',level,k,'want',T,'got',len(F),flush=True)
        if cl: wt=lambda x:cloth_bones(l[0]['short'],x)
        else: wt=None
        emit(m,V,F,ID,b,b,wt,dr,SP,SC,SN,SF,cKDTree(SP),level)
        if cl: emit(m,V-fnv(V,F)*.001,F[:,::-1],ID,b,b,wt,dr,SP,SC,-SN,SF,cKDTree(SP),level)
        # lamps stay visible from far away: their own little facets
        for s in l:
            for c in (1,2,3,9):
                kf=(s['fl'][s['f']]==c).all(1)
                if kf.any():
                    pv,pf=weld(s['p'],s['f'][kf],1e-5); co=components(pv,pf)
                    for i in range(co.max()+1):
                        x,y=prune(pv,pf[co==i]); sz=np.ptp(x,0)
                        if np.linalg.norm(sz)<(.011 if level==1 else .03): continue
                        x0,y0=x,y; x,y=simplify(x,y,10 if level==1 else 4,.02)
                        if not len(y): x,y=(x0,y0) if len(y0)<=16 else (None,None)
                        if y is None: continue
                        cc=(x.max(0)+x.min(0))/2; nav=fnormal(x,y)[0].mean(0); x=cc+(x-cc)*(1.05 if level==1 else 1.2)+nav/(np.linalg.norm(nav)+1e-9)*(.003 if level==1 else .008); emit(m,x,y,ID,b,b,None,dr,SP,SC,SN,None,cKDTree(SP),level,lamp=c)
    return m
def fnv(V,F): n=fnormal(V,F)[0]; o=np.zeros_like(V); [np.add.at(o,F[:,i],n) for i in range(3)]; return o/np.maximum(np.linalg.norm(o,axis=1),1e-9)[:,None]
def emit(m,V,F,ID,b0,b1,wt,dr,SP,SC,SN,SF,tree,level,lamp=0):
    n=corners(V,F,66 if level==1 else 85); key=np.c_[F.reshape(-1),np.round(n.reshape(-1,3)*40).astype(int)]; _,fi,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); f=inv.reshape(-1,3); p=V[F.reshape(-1)[fi]]; nn=n.reshape(-1,3)[fi]
    d,j=tree.query(p,k=min(24 if level==1 else 48,len(SP))); w=np.maximum(0,(SN[j]*nn[:,None]).sum(2))*1/(d+.003)+1e-4
    if SF is not None: w=w*(SF[j]==0)+1e-6
    w/=w.sum(1,keepdims=True); c=(SC[j]*w[...,None]).sum(1); ao=c[:,4]; rgb=c[:,:3]*(.35+.65*ao)[:,None]; tint=np.where(c[:,6]>.72,255,np.where(c[:,6]>.28,128,0)); U=np.c_[np.round(np.sqrt(np.clip(rgb,0,1))*255),tint].astype(np.uint8); B=np.zeros((len(p),4),np.uint8); B[:,3]=dr*16+lamp
    if wt: a,b,x=wt(p); B[:,0]=[ID[k] for k in a]; B[:,1]=[ID[k] for k in b]; B[:,2]=np.round(x*255)
    else: B[:,0]=B[:,1]=ID[b0]
    m.add(p,nn,U.view(np.uint16).reshape(-1,2),B,f); m.extra=getattr(m,'extra',[]); m.extra.append(np.c_[c[:,3],c[:,5]])
# ---- things that differ from robot to robot: a name on tape, a number, leaves
EXTRA=dict(biped=[('tape',(.0,1.372,-1),(0,0,1),.118,.030,'chest'),('num',(1,1.425,.005),(-1,0,0),.062,.050,'upperarm_R'),('num',(-1,1.425,.005),(1,0,0),.062,.050,'upperarm_L')],
 hound=[('num',(1,.745,-.13),(-1,0,0),.105,.080,'body'),('num',(-1,.745,.14),(1,0,0),.105,.080,'body'),('tape',(0,2,.31),(0,-1,0),.105,.027,'body')],
 mule=[('num',(2,.735,.36),(-1,0,0),.19,.13,'rock_R'),('num',(-2,.735,.36),(1,0,0),.19,.13,'rock_L'),('tape',(.0,.80,-2),(0,0,1),.24,.06,'body')],
 hunter=[('num',(0,2,.085),(0,-1,0),.040,.030,'body')],fibre=[('tape',(0,2,.0),(0,-1,0),.060,.016,'body')],dock=[('num',(.18,1.43,-2),(0,0,1),.12,.085,'body'),('tape',(-.20,.16,-2),(0,0,1),.26,.066,'body')],rig=[('tape',(0,.36+.62,2),(0,0,-1),.20,.05,'body')])
LEAVES=dict(biped=[((.12,2,-.055),(0,-1,0),.055,'foot_R',8),((-.10,2,-.05),(0,-1,0),.050,'foot_L',9),((-.17,2,.02),(0,-1,0),.055,'chest',10)],hound=[((.05,2,-.25),(0,-1,0),.06,'body',8),((-.04,2,.34),(0,-1,0),.055,'body',9),((.0,2,.02),(0,-1,0),.062,'body',10)],
 mule=[((.60,2,-.30),(0,-1,0),.07,'rock_R',8),((-.58,2,.45),(0,-1,0),.066,'rock_L',8),((-.60,2,-.10),(0,-1,0),.07,'rock_L',9),((.20,2,.30),(0,-1,0),.07,'body',10),((-.2,2,-.6),(0,-1,0),.065,'body',9)],dock=[((-.30,2,-.45),(0,-1,0),.08,'body',8),((.42,2,-.15),(0,-1,0),.085,'body',9),((.12,2,.70),(0,-1,0),.08,'body',10)])
def extras(t,m,S,names):
    ID=bid(names); v,f=join([(s['p'],s['f']) for s in S if int(s['bone'][0,3]>>4)in(0,)]); R=Rays(v,f); FN=fnormal(v,f)[0]; TB=np.concatenate([s['bone'][s['f'][:,0],0] for s in S if int(s['bone'][0,3]>>4)==0])
    def only(b,v=v,f=f,FN=FN): k=TB==b; return Rays(v,f[k]),FN[k]
    def fit(o,d,w,h,nx,ny,ang=0.,lift=.0011):
        d=np.asarray(d,float); up=np.array([0,1.,0]) if abs(d[1])<.7 else np.array([0,0,-1.]); up=axis(d,ang)@up; x=np.cross(up,-d); a,b=np.meshgrid(np.linspace(0,1,nx),np.linspace(0,1,ny)); a=a.ravel();b=b.ravel(); q=np.asarray(o,float)+x*((a-.5)*w)[:,None]+up*((.5-b)*h)[:,None]; T,D,_,_=R.hit(q,np.broadcast_to(d,q.shape)); med=np.median(D[T>=0]); fit.bone=int(np.bincount(TB[T[T>=0]]).argmax()); D=np.where((T<0)|(np.abs(D-med)>.03),med,D); return q+d*(D[:,None]-lift),a,b,-d
    for kind,o,d,w,h,bone in EXTRA.get(t,[]):
        p,a,b,n=fit(o,d,w,h,7,3); f=_grid(3,7)[:,::-1]; nn=fnv(p,f); 
        if (nn@n).mean()<0: f=f[:,::-1]; nn=-nn
        B=np.zeros((len(p),4),np.uint8); B[:,0]=B[:,1]=fit.bone; B[:,3]=6 if kind=='tape' else 7; m.add(p,nn,np.c_[np.round(a*65535),np.round(b*65535)].astype(np.uint16),B,f)
    for k,(o,d,s,bone,bit) in enumerate(LEAVES.get(t,[])):
        P=np.array(stickers.leafpts(0,0,1.,40+k*97)) if k%3<2 else np.array([(.45*np.sin(u),-np.cos(u)) for u in np.linspace(0,2*np.pi,15)[:-1]]); R1,FN1=only(ID[bone]); T,D,_,_=R1.hit(np.array([o],float),np.array([d],float)); 
        if T[0]<0: print('leaf misses',t,k); continue
        c=np.asarray(o)+np.asarray(d,float)*D[0]; nrm=FN1[T[0]]; nrm=nrm if nrm[1]>0 else -nrm; tx,bx=frame(nrm[None]); q=c+(tx*P[:,:1]+bx*P[:,1:])*s/2+nrm*(.002+.009*(P**2).sum(1)*np.abs(np.sin(np.arange(len(P))*1.7)))[:,None]; q=np.r_[q,[c+nrm*.003]]; i=np.arange(len(P)); f_=np.c_[i,(i+1)%len(P),np.full(len(P),len(P))]; nn=np.tile(nrm,(len(q),1))
        if (fnormal(q,f_)[0]@nrm).mean()<0: f_=f_[:,::-1]
        col=[(150,62,18),(182,112,30),(112,58,28),(146,38,18),(176,134,54)][(k*2+len(t))%5]; U=np.tile(np.array([[*col,0]],np.uint8),(len(q),1)); U[-1,:3]=U[-1,:3]*.6; B=np.zeros((len(q),4),np.uint8); B[:,0]=B[:,1]=ID[bone]; B[:,3]=4+bit*16; m.add(q,nn,U.view(np.uint16).reshape(-1,2),B,f_); m.add(q-nrm*.0006,-nn,U.view(np.uint16).reshape(-1,2),B,f_[:,::-1])
    if t in('hunter','fibre'):   # a disc for the blur of a turning propeller, thinned out by the shader
        for s in S:
            if s['short']!='prop': continue
            c=(s['p'].max(0)+s['p'].min(0))/2; r=np.hypot(*(s['p']-c)[:,[0,2]].T).max(); i=np.arange(24)*2*np.pi/24; q=np.r_[np.c_[c[0]+r*np.cos(i),np.full(24,c[1]+.002),c[2]+r*np.sin(i)],[[c[0],c[1]+.004,c[2]]]]; j=np.arange(24); f_=np.c_[(j+1)%24,j,np.full(24,24)]; B=np.zeros((25,4),np.uint8); B[:,0]=B[:,1]=s['bone'][0,0]; B[:,3]=5; u=np.zeros((25,2),np.uint16); u[:24,0]=65535; m.add(q,np.tile([0,1.,0],(25,1)),u,B,f_); m.add(q-[0,.0008,0],np.tile([0,-1.,0],(25,1)),u,B,f_[:,::-1])
def boxes(P,n):
    """a few tight boxes round a cloud of points: cut where the most air falls out"""
    vol=lambda q:float(np.prod(q.max(0)-q.min(0)+.012)); L=[P]
    while len(L)<n:
        best=(0,None)
        for i,q in enumerate(L):
            if len(q)<40: continue
            v=vol(q); lo=q.min(0); hi=q.max(0)
            for a in range(3):
                if hi[a]-lo[a]<.05: continue
                for c in np.linspace(lo[a],hi[a],22)[1:-1]:
                    m=q[:,a]<=c
                    if m.sum()<12 or (~m).sum()<12: continue
                    g=v-vol(q[m])-vol(q[~m])
                    if g>best[0]: best=(g,(i,m))
        if best[1] is None or best[0]<.0012: break
        i,m=best[1]; q=L.pop(i); L+=[q[m],q[~m]]
    return [[*q.min(0).round(3).tolist(),*q.max(0).round(3).tolist()] for q in L]
def main():
    t0=time.time(); A=pickle.load(open(W+('out/low1.pkl' if N<2048 else 'out/low.pkl'),'rb')); PG=Pages(); os.makedirs(OUT,exist_ok=True); blob=bytearray(); H=dict(types={},names=stickers.NAMES); TR=dict(biped=(7400,1500),hound=(6200,1300),mule=(6200,1400),hunter=(2000,460),fibre=(1900,440),dock=(2400,620),rig=(3800,900)); only=sys.argv[1:] 
    M1=dict(f0a='hand',f1a='hand',f2a='hand',f3a='hand',f0b='hand',f1b='hand',f2b='hand',f3b='hand',ta='hand',tb='hand',shoulderA='chest',waist='pelvis',hipB='hipA',wrist='forearm',ankle='foot'); M2={**M1,'shoulderB':'chest','elbow':'upperarm','waist2':'chest','hipA':'pelvis'}
    def put(a):
        while len(blob)%4: blob.append(0)
        o=len(blob); blob.extend(np.ascontiguousarray(a).tobytes()); return o
    for t,qs in A.items():
        if only and t not in only: continue
        rot={b:T[:3,3] for q in qs for b,T in q['place'] if b.startswith('rot')}; B=[(n,p,tuple(rot[n]) if o is None else o) for n,p,o in BONES[t]]; names=[b[0] for b in B]; m0,S=lod0(t,qs,names,B); near=m0.n; extras(t,m0,S,names); L=[m0,far(t,S,names,TR[t][0],1,PG,M1),far(t,S,names,TR[t][1],2,PG,M2)]; R=[]; allp=np.concatenate(L[0].P); lo=allp.min(0); hi=allp.max(0); c=(lo+hi)/2; e=float(np.abs(hi-c).max()*1.12)
        for i,m in enumerate(L):
            if i: m.U=[np.c_[u.astype(np.float64),x] for u,x in zip(m.U,m.extra)]
            else: m.U=[np.c_[u.astype(np.float64),np.zeros((len(u),2))] for u in m.U]
            P,Nn,U,Bn,F=m.out(); assert len(P)<65536,(t,i,len(P)); q=np.zeros((len(P),4),np.int16); q[:,:3]=np.round((P-c)/e*32767); q[:,3]=np.round(U[:,3]*32767); n=np.zeros((len(P),4),np.int8); n[:,:3]=np.round(Nn/np.maximum(np.linalg.norm(Nn,axis=1),1e-9)[:,None]*127); n[:,3]=np.round(U[:,2]*127)
            R.append(dict(verts=len(P),tris=len(F),p=put(q),n=put(n),u=put(U[:,:2].astype(np.uint16)),b=put(Bn),i=put(F.astype(np.uint16)),dress={k:int(((Bn[F[:,0],3]>>4)==d).sum()) for k,d in DRESS.items() if ((Bn[:,3]>>4)==d).any()}))
        # boxes for bullets: one per bone, from the near model without clothes
        box=[]; PP=np.concatenate([s['p'] for s in S if not s['cloth']]); BB=np.concatenate([s['bone'] for s in S if not s['cloth']])
        for i,nm in enumerate(names): k=BB[:,0]==i; box.append([*(PP[k].min(0)-np.array(B[i][2])).round(3).tolist(),*(PP[k].max(0)-np.array(B[i][2])).round(3).tolist()] if k.any() else None)
        sub=[None]*len(names); FF=[]; o=0
        for s in S:
            if s['cloth'] or s['short'] in('whip','beanie','prop'): continue
            _,a=fnormal(s['p'],s['f']); g=np.random.default_rng(3); cn_=int(min(9000,max(60,a.sum()/6e-5))); i=g.choice(len(a),cn_,p=a/a.sum()); u=g.random((cn_,2)); w=u.sum(1)>1; u[w]=1-u[w]; w=np.c_[1-u.sum(1),u]; FF.append((s['bone'][0,0],(s['p'][s['f'][i]]*w[...,None]).sum(1)))
        for i in range(len(names)):
            q=[x for k,x in FF if k==i]
            if q: q=boxes(np.concatenate(q)-np.array(B[i][2]),14 if t in('mule','dock','rig') and i==0 else 8 if i==0 or names[i]=='chest' else 4); sub[i]=q if len(q)>1 else None
        H['types'][t]=dict(sub=sub,bones=[[n,names.index(p) if p else -1,*[round(float(x),5) for x in o]] for n,p,o in B],box=box,c=[float(x) for x in c],e=e,page=0 if t=='biped' else 1,lods=R); print(t,[(r['verts'],r['tris']) for r in R],R[0]['dress'],round(time.time()-t0),flush=True)
    if only: return
    j=json.dumps(H,separators=(',',':')).encode(); j+=b' '*(-(len(j)+4)%4); import gzip; z=gzip.compress(len(j).to_bytes(4,'little')+j+bytes(blob),9,mtime=0); open(OUT+'robots.bin','wb').write(z); print('robots.bin',(len(blob)+len(j))/1e6,'MB, packed',len(z)/1e6); pictures(PG)
def pictures(PG):
    for i,z in enumerate(PG.z):
        c=z['T0']/65535.; c=np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055); a=Image.fromarray((np.clip(c,0,1)*255+.5).astype(np.uint8)); b=Image.fromarray(z['T1']); d=Image.fromarray(z['T2']); a.save(OUT+f'robots{i}_c.webp',quality=86,method=6); b.save(OUT+f'robots{i}_n.jpg',quality=84,subsampling=0,optimize=True); d=d.resize((min(N,1024),)*2,Image.BOX) if N>1024 else d; d.save(OUT+f'robots{i}_m.jpg',quality=86,subsampling=0,optimize=True)
    stickers.names(W+'out/names.png'); Image.open(W+'out/names.png').save(OUT+'names.webp',quality=80,method=6); detail(); print({f:os.path.getsize(OUT+f)//1000 for f in sorted(os.listdir(OUT))},'total MB',sum(os.path.getsize(OUT+f) for f in os.listdir(OUT))/1e6)
def detail(n=512):
    """a tile for things seen from half a metre: R G fine grain normal, B blotches for mud and wet, A not used"""
    r=np.random.default_rng(12); fx=np.fft.fftfreq(n)[:,None]; fy=np.fft.fftfreq(n)[None]; f=np.hypot(fx,fy)+1e-6
    def band(lo,hi,p=0): x=np.fft.ifft2(np.fft.fft2(r.normal(size=(n,n)))*np.exp(-(f/hi)**2)*(1-np.exp(-(f/lo)**2))/f**p).real; return (x-x.mean())/x.std()
    h=band(.10,.30)*.55+band(.04,.14)*.35; h2=np.zeros((n,n))
    for _ in range(170):   # hairline scratches
        a=r.random()*np.pi if r.random()<.5 else .5+r.normal()*.25; x,y=r.random(2)*n; L=int(20+r.random()**2*190); t=np.arange(L); X=(x+np.cos(a)*t+3*np.sin(t/60))%n; Y=(y+np.sin(a)*t)%n; w=np.sin(np.pi*t/L)*(.4+.6*r.random()); 
        for dx,dy in((0,0),(1,0),(0,1),(1,1)): np.minimum.at(h2,(((Y+dy).astype(int))%n,((X+dx).astype(int))%n),-w*2.6)
    h=h+h2; gx=(np.roll(h,-1,1)-np.roll(h,1,1))/2; gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2; b=band(.004,.03,1.1)*.17+.5; Image.fromarray((np.clip(np.stack([.5-gx*.24,.5-gy*.24,b],2),0,1)*255).astype(np.uint8)).save(OUT+'detail.jpg',quality=84,subsampling=0)
if __name__=='__main__': main()
