# legs.py <canvas|wool|softshell> : trousers from the settled cloth to a finished piece
import sys,pickle; sys.path.insert(0,sys.path[0]); from cloths import *; from fit import *; from garb import NH, NC
name=sys.argv[1]; SIZE=(1536,1536); CF=dict(canvas=dict(q=1.9*mm,hemst=.020,detail=0),wool=dict(q=3.0*mm,hemst=.034,detail=1),softshell=dict(q=1.6*mm,hemst=.016,detail=4))[name]
reset(); B=base(); b=B['bones']; GV,GF,I=pickle.load(open(f'{W}/legs_{name}.pkl','rb')); D0=load('legs_'+name); T_=I['T']; rows=max(k[0] for k in T_); q_=NH//4; cr=I['crotch']; seam=set(); sm=lambda a,b_: seam.add((min(a,b_),max(a,b_))); lines=dict(side=[],inner=[],mid=[])
for c in(q_,3*q_): [sm(T_[r,c],T_[r+1,c]) for r in range(rows)]; lines['mid'].append([T_[r,c] for r in range(rows+1)])
[sm(cr[i],cr[i+1]) for i in range(len(cr)-1)]; lines['mid'].append(list(cr))
for s,c in(('R',0),('L',NH//2)):
    R=I['legs'][s]; side=[T_[r,c] for r in range(rows+1)]+[R[j][q_] for j in range(1,len(R))]; inn=[R[j][2*q_+NC//2] for j in range(len(R))]; assert R[0][q_]==T_[rows,c]; [sm(side[i],side[i+1]) for i in range(len(side)-1)]; [sm(inn[i],inn[i+1]) for i in range(len(inn)-1)]; lines['side'].append(side); lines['inner'].append(inn)
o=mesh('g',GV,[list(f) for f in GF]); me=o.data; me.uv_layers.new(name='uv')
for e in me.edges: e.use_seam=tuple(sorted(e.vertices)) in seam
unwrap(o); uvl=get_uv(o); fl=[list(p.vertices) for p in me.polygons]; bpy.data.objects.remove(o)
def cc(V,F,uv=None,w=None):
    o=mesh('q',V,F,None,w); 
    if uv is not None: l=o.data.uv_layers.new(name='uv'); l.data.foreach_set('uv',np.asarray(uv,np.float32).ravel())
    m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=1; m.boundary_smooth='ALL'; m.uv_smooth='PRESERVE_BOUNDARIES'; apply_mods(o); r=verts(o),faces(o),(get_uv(o) if uv is not None else None),(weights(o) if w is not None else None); bpy.data.objects.remove(o); return r
V,F,uv=GV,fl,uvl
for k in range(2): V,F,uv,_=cc(V,F,uv)
print('pattern fits the cloth',np.abs(V-D0['b0']).max()); b0=V; V,w=D0['v'],D0['w']; o=mesh('t',V,F); l=o.data.uv_layers.new(name='uv'); l.data.foreach_set('uv',np.asarray(uv,np.float32).ravel()); Ft,uvt=tri_uv(o); bpy.data.objects.remove(o)
uvt=metric(b0,Ft,uvt); isl=uv_islands(Ft,uvt); g=b0[:,2]
for i in range(isl.max()+1):
    k=isl==i; u=uvt[k].reshape(-1,2); A_=np.c_[u,np.ones(len(u))]; q=np.linalg.lstsq(A_,g[Ft[k]].ravel(),rcond=None)[0][:2]; a=np.arctan2(q[0],q[1]); c,s_=np.cos(a),np.sin(a); uvt[k]=(u@np.array([[c,s_],[-s_,c]])).reshape(-1,3,2)
print('panels',isl.max()+1,[(np.ptp(uvt[isl==i].reshape(-1,2),axis=0)).round(2).tolist() for i in range(isl.max()+1)],'verts',len(V),flush=True)
lp=sorted(loops(Ft,len(V)),key=len)[::-1][:3]; q=CF['q']; idx=np.arange(len(V)); VV,FF,UU,WW=V,Ft,uvt,w
for l in lp:
    top=b0[l].mean(0)[2]>.8; pr=[(.35*q,.45*q),(0,.95*q),(-.8*q,1.1*q),(-1.6*q,.8*q),(-1.8*q,-.2*q),(-1.8*q,-6*mm),(-2.0*q,-22*mm)]
    if top: pr=[(0,.3*q),(-1.2*q,.3*q),(-1.3*q,-6*mm)]
    VV,FF,UU,WW,sr=hem(VV,FF,UU,WW,l,pr,smooth_n=5); idx=idx[sr]
S_=Surf(V,Ft,uvt,w); P=Piece('legs-'+name,SIZE); P.add(VV,FF,UU,WW,detail=CF['detail'],tag='shell',keep=1.); add=lambda t,g,**k:P.add(*g,tag=t,**k); f_=np.array([.0,1.,0])
knee={s:b[s+'_Calf']+np.array([0,.075,0.012]) for s in 'RL'}
if name=='canvas': # double front: a second layer from the thigh to the shin
    for i,s in enumerate('RL'): add('dbl'+s,slab(S_,knee[s]+[0,0,.02],(.172,.40),thick=q*1.0,r=.012,off=.0003,res=.0075,bulge=.0012,wrinkle=.0018,seed=i+2,wmode='near' if 0 else 'soft'),detail=0,keep=1.)
if name=='softshell':
    for i,s in enumerate('RL'):
        g=1 if s=='R' else -1; add('cargo'+s,slab(S_,b[s+'_Thigh']*.42+b[s+'_Calf']*.58+np.array([g*.095,.01,.02]),(.150,.175),thick=q,r=.012,bulge=.010,wrinkle=.003,seed=i+4,res=.0065),detail=4,keep=1.); add('cflap'+s,slab(S_,b[s+'_Thigh']*.42+b[s+'_Calf']*.58+np.array([g*.095,.01,.093]),(.156,.052),thick=q*1.1,r=.006,off=q+.0065,bulge=.0015,res=.0065,seed=i+8),detail=4,keep=.9)
        kc=knee[s]; v,f,u,ww=slab(S_,kc,(.118,.150),thick=5.5*mm,r=.040,off=.0010,bulge=.010,res=.0065); ww=ww*.4+.6*ww.mean(0); add('pad'+s,(v,f,u,ww),detail=2,keep=1.); v,f,u,ww=slab(S_,kc+[0,.012,-.002],(.088,.112),thick=3.5*mm,r=.034,off=.0135,bulge=.006,res=.006); add('cap'+s,(v,f,u,np.repeat(ww.mean(0)[None],len(v),0)),detail=8,keep=1.)
        for j,dz in enumerate((.040,-.052)):
            c0=np.array([b[s+'_Calf'][0],b[s+'_Calf'][1]+.004,kc[2]+dz]); an=np.linspace(np.radians(62),np.radians(298),40); pt=np.stack([c0[0]+np.sin(an)*.085,c0[1]+np.cos(an)*.085,np.full(40,c0[2])+.006*np.sin(an)],1); pt[:,0]=g*np.maximum(g*pt[:,0],.040); # stay inside this leg, or the strap jumps over to the other one
            p2,n2,w2=S_.near(pt); 
            for _ in range(6): p2[1:-1]=(p2[:-2]+2*p2[1:-1]+p2[2:])/4
            add(f'kst{s}{j}',strap(p2+n2*3.0*mm,n2,.024,1.7*mm,w2*.5+.5*w2.mean(0)),detail=2,keep=.8)
P.build(rays=56,aod=.12,pad=4); p,N,uv=P.P,P.N,P.uvmap; no=sum(len(z['v']) for z in P.parts[1:]); pad0=lambda a:np.concatenate([a,np.zeros((no,)+a.shape[1:])]); sh=P.part==0; pb=P.feat(pad0(b0[idx])); cvf=P.feat(pad0(convex(V,Ft,14)[idx])); cvl=P.feat(pad0(convex(V,Ft,80)[idx])); hemf=P.feat(pad0((np.arange(len(idx))>=len(b0)).astype(float)))
KIND=dict(canvas='canvas',wool='wool',softshell='shell')[name]; TH=dict(canvas=S(140,118,84),wool=S(52,52,46),softshell=S(46,48,44))[name]; TINT=dict(canvas=np.array([.86,.72,.60]),wool=np.array([.95,.90,.86]),softshell=np.array([.66,.66,.64]))[name]
if name=='wool': # plain grey-brown melton, no check
    def cloth(uv,p,seed=0): c,h,r=fabric('wool',uv,p,seed); L=c.mean(-1,keepdims=True); n1,n3=noise(p,40,3,seed+7),noise(p,900,2,seed+8); return S(66,62,54)*(1+.10*n1+.18*n3)[...,None]*rel(scan('caban',uv,.34))[...,None],h,r
else: cloth=lambda uv,p,seed=0: fabric(KIND,uv,p,seed)
col,h,r=cloth(uv,p); col=col*TINT; th=np.zeros(sh.shape,np.float32); shade=np.zeros(sh.shape,np.float32)
def line(m,d,al,**k):
    global h,th,shade
    a,t,s=seam_line(d,al,p,**k); h=h+a*m+pucker(d,al,int(d.size)%97,p)*m; th=np.maximum(th,t*m); shade=np.maximum(shade,s*m)
def edge(m,sd,offs=(2.2*mm,),pitch=3*mm):
    global th,h,shade
    for o_ in offs: a1,b1=stitch(-sd,uv[...,0]+uv[...,1],o_,pitch,pitch*.7,.28*mm); th=np.maximum(th,a1*m); h=h+b1*m
    shade=np.maximum(shade,.8*m*np.exp(-(sd/(1.3*mm))**2))
def over(m,c,hh,rr):
    global col,h,r
    col=np.where(m[...,None],c,col); h=np.where(m,hh,h); r=np.where(m,rr,r)
for k_,ls in lines.items():
    for l in ls: d,al=polydist(pb,b0[np.array(l)]); line(sh,d,al,**(dict(wid=3.0*mm) if name=='canvas' else {}))
zz=pb[...,2]; zh=min(b0[l][:,2].min() for l in lp); k=sh*(1-hemf); hd=zz-zh-CF['hemst']; a1,b1=stitch(np.abs(hd),pb[...,0]*1.4+pb[...,1],0,3.2*mm,2.2*mm,.30*mm); th=np.maximum(th,a1*k); h=h+b1*k; shade=np.maximum(shade,.7*k*np.exp(-(hd/(1.4*mm))**2))
part=P.part; tag={z['tag']:i for i,z in enumerate(P.parts)}; U,Vv=uv[...,0],uv[...,1]
if (part>0).any(): # cloth under a patch or a pad is not painted black: where a bent knee lets it through for a moment nobody sees it
    from scipy.spatial import cKDTree
    low=sh&(P.ao<.6); d_,_=cKDTree(p[part>0][::5]).query(p[low],distance_upper_bound=.007); P.ao[low]=np.where(d_<.007,np.maximum(P.ao[low],.86),P.ao[low]); print('under patches',(d_<.007).mean().round(3))
if name=='canvas':
    for i,s in enumerate('RL'): m=part==tag['dbl'+s]; c,hh,rr=cloth(uv,p,3+i); over(m,c*TINT*.96,hh,rr); edge(m,sdbox(U,Vv,.172,.40,.012),(2.4*mm,7*mm))
if name=='softshell':
    for i,s in enumerate('RL'):
        m=part==tag['cargo'+s]; c,hh,rr=cloth(uv,p,3+i); over(m,c*TINT,hh,rr); edge(m,sdbox(U,Vv,.150,.175,.012)); m=part==tag['cflap'+s]; c,hh,rr=cloth(uv,p,5+i); over(m,c*TINT*.9,hh,rr); edge(m,sdbox(U,Vv,.156,.052,.006))
        m=part==tag['pad'+s]; c,hh,rr=fabric('cordura',uv,p,2); sd=sdbox(U,Vv,.118,.150,.040); over(m,c*.42,hh-1.2*mm*np.exp(-((sd+.012)/(2*mm))**2),rr); edge(m,sd,(3*mm,)); m=part==tag['cap'+s]; c,hh,rr=fabric('rubber',uv,p,2); gr=np.minimum(np.abs(((U-.044)/.0215+.5)%1-.5)*.0215,np.abs(((Vv-.056)/.027+.5)%1-.5)*.027); over(m,c*np.array([.95,.95,.88]),hh-1.1*mm*np.exp(-(gr/(1.1*mm))**2),rr+.08)
        for j in(0,1): m=part==tag[f'kst{s}{j}']; c,hh,rr=fabric('webbing',uv,p,2); over(m,c*.45,hh,rr)
n1,n2=noise(p,24,4,51),noise(p,160,3,52); soft=np.isin(part,[i for t_,i in tag.items() if t_[:3] not in('cap','pad','kst')]); kn=sum(np.exp(-(np.linalg.norm((p-knee[s])/np.array([.055,.09,.085]),axis=-1))**2) for s in 'RL')
wear=np.clip(smoothstep(.12*mm,1.2*mm,cvf)*.9+smoothstep(.55,1,shade)*.35+.55*kn*(part==tag.get('dblR',0))+.55*kn*(part==tag.get('dblL',0))+.3*kn,0,1)*smoothstep(-.4,.35,n1+.5*n2)*soft; col=mix(col,(col*1.4*.65+.35*S(150,130,100)*(1+.1*n2)[...,None]),wear*dict(canvas=.40,wool=.18,softshell=.25)[name]); r=np.clip(r+.06*wear*soft,0,.96)
low=smoothstep(.36,.10,p[...,2]); gr=np.clip(smoothstep(.0,.7,noise(p,17,4,61)*.9+.25*n2+.9*low+.55*kn),0,1); col=mix(col,S(70,56,40)*(1+.18*n2)[...,None],gr*(.30+.35*low)); r=np.clip(r+.08*gr*low,0,.97)
col=col*(1-.42*np.clip(shade,0,1)*soft)[...,None]; col=mix(col,TH*(1+.15*n2)[...,None],np.clip(th,0,1)*.8*soft); ao=np.clip(P.ao,0,1); col=col*mix(np.array([.34,.32,.31]),np.ones(3),ao**1.15)
P.finish(col,h,r,14000 if name=='softshell' else 11000,lods=(.30,.075),err=(.004,.015,.04)); print('done')
