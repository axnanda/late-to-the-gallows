# tops.py <name> : from the settled cloth to a finished piece
import sys,pickle; sys.path.insert(0,sys.path[0]); from fit import *; from garb import NT
name=sys.argv[1]; SIZE=(2048,2048)
CF=dict(
 wool=dict(q=3.2*mm,cuff=.0,hemst=.030,collar='fold',stand=.034,fall=.066,ct=5.5*mm,plk=.060,btn=.0135,nb=5,detail=1),
 canvas=dict(q=1.7*mm,cuff=.058,hemst=.022,collar='fold',stand=.032,fall=.062,ct=4.5*mm,plk=.056,btn=.0085,nb=6,detail=0),
 shell=dict(q=1.8*mm,cuff=.050,hemst=.016,collar='stand',stand=.058,fall=0,ct=4.5*mm,plk=.030,btn=0,nb=0,detail=4),
 cold=dict(q=3.6*mm,cuff=.0,hemst=.030,collar='stand',stand=.040,fall=0,ct=6.0*mm,plk=.056,btn=.0080,nb=6,detail=4),
 flannel=dict(q=1.2*mm,cuff=.062,hemst=.009,collar='fold',stand=.030,fall=.058,ct=2.6*mm,plk=.036,btn=.0055,nb=7,detail=6))[name]
reset(); B=base(); b=B['bones']; GV,GF,I=pickle.load(open(f'{W}/top_{name}.pkl','rb')); D0=load('top_'+name); D0={k:D0[k] for k in D0}
if name=='cold': # the hem hangs, it does not stand out at the hips
    v_=D0['v']; k_=(v_[:,2]<.88)&(np.abs(v_[:,0])<.36); L_=.196+.030*np.clip((.86-v_[:,2])/.18,0,1); x_=np.abs(v_[:,0]); v_[:,0]=np.where(k_&(x_>L_),np.sign(v_[:,0])*(L_+.022*np.tanh((x_-L_)/.022*.8)),v_[:,0]); D0['v']=v_
# the cloth was settled with the left arm across the chest, which left a bulge there: take the left breast from the right one
b_,v_=D0['b0'],D0['v']; dd_,ix_=cKDTree(b_).query(b_*[-1,1,1],k=4); wt_=1/(dd_+1e-4); wt_/=wt_.sum(1,keepdims=True); mir_=b_+((v_-b_)[ix_]*wt_[...,None]).sum(1)*[-1,1,1]; ax_=-b_[:,0]; k_=smoothstep(-.005,.05,ax_)*smoothstep(.215,.165,ax_)*smoothstep(1.05,1.13,b_[:,2])*smoothstep(1.43,1.36,b_[:,2])*smoothstep(-.03,.03,b_[:,1])
sl_=np.zeros(len(b_),bool); print('breast mended',(k_>.5).sum(),np.abs(v_-mir_)[k_>.5].max(0).round(3)); D0['v']=v_+(mir_-v_)*k_[:,None]
T_=I['T']; rows,Rt=I['rows'],I['Rt']; ga=lambda k:np.array(k)
# ---- pattern: cut where a tailor cuts, lay each panel with its grain upright
o=mesh('g',GV,[list(f) for f in GF]); me=o.data; seam=set(); sm=lambda a,b_: seam.add((min(a,b_),max(a,b_)))
for c in (0,NT//2): [sm(T_[r,c],T_[r+1,c]) for r in range(rows)]
[sm(T_[Rt,c],T_[Rt,c+1]) for c in range(NT) if (Rt,c) in T_ and (Rt,c+1) in T_ and T_[Rt,c]!=T_[Rt,c+1] and sum(1 for k,v in T_.items() if v==T_[Rt,c])>1]
for s in 'RL': R=I['sleeves'][s]; n=len(R[0]); [sm(R[0][i],R[0][(i+1)%n]) for i in range(n)]; [sm(R[j][0],R[j+1][0]) for j in range(len(R)-1)]
me.uv_layers.new(name='uv')
for e in me.edges: e.use_seam=tuple(sorted(e.vertices)) in seam
unwrap(o,method='MINIMUM_STRETCH' if 0 else 'ANGLE_BASED'); uvl=get_uv(o); fl=[list(p.vertices) for p in me.polygons]; bpy.data.objects.remove(o)
ax={s:(lambda S,H:(H-S)/np.linalg.norm(H-S))(b[s+'_UpperArm'],b[s+'_Hand']) for s in 'RL'}
def cc(V,F,uv=None,w=None):
    o=mesh('q',V,F,None,w); 
    if uv is not None: l=o.data.uv_layers.new(name='uv'); l.data.foreach_set('uv',np.asarray(uv,np.float32).ravel())
    m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=1; m.boundary_smooth='ALL'; m.uv_smooth='PRESERVE_BOUNDARIES'; apply_mods(o); r=verts(o),faces(o),(get_uv(o) if uv is not None else None),(weights(o) if w is not None else None); bpy.data.objects.remove(o); return r
V,F,uv=GV,fl,uvl
for k in range(2): V,F,uv,_=cc(V,F,uv)
assert all(list(a)==[int(x) for x in q][:len(a)] for a,q in zip(F[:500],D0['f'][:500])),'order'; print('pattern fits the cloth',np.abs(V-D0['b0']).max())
b0=cc(D0['b0'],F)[0]; V,F,uv,w=cc(D0['v'],F,uv,D0['w']); o=mesh('t',V,F); l=o.data.uv_layers.new(name='uv'); l.data.foreach_set('uv',np.asarray(uv,np.float32).ravel()); Ft,uvt=tri_uv(o); bpy.data.objects.remove(o)
sl=np.zeros(len(b0)); 
for s,g in (('R',1),('L',-1)): sl+=g*((b0[:,0]*g>.19)&(cKDTree(b0[np.concatenate(I['sleeves'][s][1:])]).query(b0)[0]<cKDTree(b0[np.array([v for v in T_.values()])]).query(b0)[0]))
uvt=metric(b0,Ft,uvt); isl=uv_islands(Ft,uvt); g=np.where(sl>.5,-(b0-b['R_UpperArm'])@ax['R'],np.where(sl<-.5,-(b0-b['L_UpperArm'])@ax['L'],b0[:,2]))
for i in range(isl.max()+1):
    k=isl==i; u=uvt[k].reshape(-1,2); A_=np.c_[u,np.ones(len(u))]; q=np.linalg.lstsq(A_,g[Ft[k]].ravel(),rcond=None)[0][:2]; a=np.arctan2(q[0],q[1]); c,s_=np.cos(a),np.sin(a); uvt[k]=(u@np.array([[c,s_],[-s_,c]])).reshape(-1,3,2)
print('panels',isl.max()+1,[ (np.ptp(uvt[isl==i].reshape(-1,2),axis=0)).round(2).tolist() for i in range(isl.max()+1)],'verts',len(V),flush=True)
# ---- borders get real edges
lp=sorted(loops(Ft,len(V)),key=len)[::-1][:4]; q=CF['q']; idx=np.arange(len(V)); part=np.zeros(len(V)); VV,FF,UU,WW=V,Ft,uvt,w
for l in lp:
    c=b0[l].mean(0); neck=c[2]>1.4 and abs(c[0])<.05; pr=[(.35*q,.45*q),(0,.95*q),(-.8*q,1.1*q),(-1.6*q,.8*q),(-1.8*q,-.2*q),(-1.8*q,-6*mm),(-2.0*q,-18*mm)]
    if neck: pr=[(0,.3*q),(-1.2*q,.3*q),(-1.3*q,-8*mm)]
    VV,FF,UU,WW,sr=hem(VV,FF,UU,WW,l,pr,smooth_n=6); idx=idx[sr]
S_=Surf(V,Ft,uvt,w); P=Piece('top-'+name,SIZE); sden=1.55; P.add(VV,FF,UU,WW,detail=CF['detail'],tag='shell',keep=1.); fdens=np.where(np.abs(sl[FF%1 if 0 else idx[FF]]).max(1)>.5,sden,1.)
extra=[]; add=lambda t,g,**k:(P.add(*g,tag=t,**k),extra.append(t))[0]
at3=lambda x,z,side=1: S_.near([(x,.25*side,z)])   # a spot on the front (side 1) or back
# ---- collar
nl=max([l for l in lp if b0[l].mean(0)[2]>1.4 and abs(b0[l].mean(0)[0])<.05],key=len); L=V[nl]; cn=L.mean(0); an=np.arctan2(L[:,0]-cn[0],L[:,1]-cn[1]); o_=np.argsort(an); L,an=L[o_],an[o_]; Lw=w[nl][o_]; up=np.array([0,.33,.94]); up/=np.linalg.norm(up); N_=104; gap=(.035 if CF['collar']=='fold' else .010); ta=np.linspace(-np.pi+gap*0,np.pi,N_)
ta=np.linspace(gap,2*np.pi-gap,N_); ip=lambda A_: np.stack([np.interp((ta+np.pi)%(2*np.pi)-np.pi,np.r_[an-2*np.pi,an,an+2*np.pi],np.r_[A_[:,k],A_[:,k],A_[:,k]]) for k in range(A_.shape[1])],1); C0=ip(L); Cw=ip(Lw); 
for _ in range(6): C0[1:-1]=(C0[:-2]+2*C0[1:-1]+C0[2:])/4
rd=C0-cn; rd-=np.outer(rd@up,up); rd/=np.linalg.norm(rd,axis=1,keepdims=True); st,fa_,ct=CF['stand'],CF['fall'],CF['ct']; fr=np.abs(np.cos(ta/2)); endk=smoothstep(.90,.995,fr); R=[]; nz=noise(np.c_[C0*14,],1,2,5)
for i in range(N_):
    f=fa_*(1+.30*endk[i]); lean=-.10-.05*(1-fr[i]); h_=st*(1-.10*endk[i])
    if CF['collar']=='fold': sk=[(-.0045,-.006),(-.0045+lean*h_*.5,h_*.55),(lean*h_,h_*.95),(lean*h_+ct*.5,h_+ct*.55),(lean*h_+ct*1.6,h_+ct*.25),(lean*h_+ct*1.9+f*.14,h_-f*.30),(lean*h_+ct*2.0+f*.36,h_-f*.62),(lean*h_+ct*2.1+f*.60,h_-f*.93)]
    else: sk=[(-.0035,-.008),(-.0045,h_*.25),(-.0055,h_*.5),(-.005,h_*.75),(-.004,h_)]
    sk=np.array(sk); sk=curve(sk,15 if CF['collar']=='fold' else 9); tg=np.gradient(sk,axis=0); tg/=np.linalg.norm(tg,axis=1,keepdims=True); nn=np.c_[-tg[:,1],tg[:,0]]*-1; th=ct*np.clip(np.minimum(np.arange(len(sk))+1.5,len(sk)-np.arange(len(sk)))/3,.55,1)[:,None]; pr=np.r_[sk+nn*th/2,[sk[-1]+tg[-1]*ct*.35],(sk-nn*th/2)[::-1]]; R.append(C0[i]+rd[i]*pr[:,:1]+up*pr[:,1:]+rd[i]*(nz[i]*.004*np.clip(pr[:,1:]/h_,0,1)))
R=np.array(R); m=R.shape[1]; v=R.reshape(-1,3); s_,n_,_=S_.near(v); d=((v-s_)*n_).sum(1); near=np.linalg.norm(v-s_,axis=1)<.05; lift=np.where(near&(np.tile(np.arange(m),N_)>3)&(np.tile(np.arange(m),N_)<m-3 if CF['collar']=='fold' else False),np.clip(.0045-d,0,.03),0); v=v+n_*lift[:,None]; R=v.reshape(N_,m,3); R[1:-1]=(R[:-2]+2*R[1:-1]+R[2:])/4; cv,cf,cu=rings(R); cw=np.repeat(Cw,m,0); cw=np.r_[cw,np.repeat(Cw[:1],m+1,0),np.repeat(Cw[-1:],m+1,0)]
add('collar',(cv,cf,cu,cw),detail=CF['detail'],dens=.8,keep=1.2)
# ---- front strip, buttons
hz=I['hem']; z0=GV[ga(hz),2].min()+.004; z1=C0[0,2]-.004; plk=CF['plk']; hgt=z1-z0; ps=add('strip',slab(S_,(0.004,.25,z0+hgt/2-.01),(plk,hgt*1.02),thick=q*.9,r=.004,res=.0062,off=.0002),detail=CF['detail'])
def on_strip(z,x=.004): p_,n_,w_=S_.near([(x,.25,z)]); return p_[0]+n_[0]*(q*.9+.0002),n_[0],w_[0]
if CF['nb']:
    bs=[]; 
    for z in np.linspace(z1-.028,z0+.16*(CF['btn']>.007)+.06,CF['nb']): p_,n_,w_=on_strip(z); v,f,u=button(CF['btn'],CF['btn']*.42); bs.append((place(basis(p_,n_),v),f,u,np.repeat(w_[None],len(v),0)))
    add('button',join(*bs),keep=.6)
else:
    p_,n_,w_=on_strip(z1-.030); v,f,u=rbox((.007,.034,.003),.0012,2); M_=basis(p_+n_*.004,n_); add('pull',(place(M_,v),f,u,np.repeat(w_[None],len(v),0)),keep=.5)
# ---- pockets: (x, z, width, height, flap height, bulge)
PK=dict(wool=[(.112,.905,.150,.150,.058,.010),(-.112,.905,.150,.150,.058,.012),(-.098,1.275,.108,.115,.045,.005)],canvas=[(.112,.925,.145,.150,.055,.012),(-.112,.925,.145,.150,.055,.010),(.100,1.270,.112,.125,.045,.006),(-.100,1.270,.112,.125,.045,.007)],shell=[],cold=[(.128,.870,.165,.160,.060,.012),(-.128,.870,.165,.160,.060,.010)],flannel=[(.098,1.290,.100,.112,.042,.0035),(-.098,1.290,.100,.112,.042,.0045)])[name]; pks=[]
for i,(x,z,wd,ht,fh,bg) in enumerate(PK):
    c_=min(.018,ht*.15); shp=(lambda u,v,wd=wd,ht=ht:(u,np.where(v<ht*.12,v+ (np.abs(u/wd-.5)*2)**6*0,v))); add(f'pocket{i}',slab(S_,(x,.25,z),(wd,ht),thick=q,r=.012,bulge=bg,wrinkle=.0022,seed=i+3,res=.006),detail=CF['detail'],keep=1.1)
    # flap: two shallow points, sits over the top of the pocket
    fp_=S_.near([(x,.25,z+ht/2-fh/2+.012)])[0][0]; fs=lambda u,v,wd=wd+.006,fh=fh:(u,v+ (1-v/fh)*fh*.16*np.abs(u/wd-.5)*2); add(f'flap{i}',slab(S_,fp_,(wd+.006,fh),thick=q*1.05,r=.006,off=q+bg*.55+.0004,bulge=.0015,res=.006,shape=fs,wrinkle=.001,seed=i+9),detail=CF['detail'],keep=1.1); p2,n2,w2=S_.near([(x,.25,z+ht/2-fh+.026)]); v,f,u=button(CF['btn']*.9,CF['btn']*.4); add(f'pb{i}',(place(basis(p2[0]+n2[0]*(q*2.0+bg*.75+.002),n2[0]),v),f,u,np.repeat(w2,len(v),0)),keep=.6)
# ---- cuffs: a tab with a button, or a strap of hook and loop
def cuffspot(s,back,ang):
    H=b[s+'_Hand']; d=(H-b[s+'_Forearm']); d/=np.linalg.norm(d); e1=np.array([0,1.,0]); e1-=d*(e1@d); e1/=np.linalg.norm(e1); e2=np.cross(d,e1); e2*=np.sign(e2[2]); return H-d*back+(e2*np.cos(ang)+e1*np.sin(ang))*.06,-d
for s in 'RL':
    if name in('canvas','flannel'):
        p_,up_=cuffspot(s,.034,-2.0); p2,n2,w2=S_.near([p_]); v,f,u=button(CF['btn'],CF['btn']*.42); add('cb'+s,(place(basis(p2[0]+n2[0]*(1.2*mm),n2[0]),v),f,u,np.repeat(w2,len(v),0)),keep=.6)
    if name=='shell':
        p_,up_=cuffspot(s,.030,.35); add('tab'+s,slab(S_,p_,(.085,.030),thick=1.8*mm,r=.006,off=.0006,up=up_,res=.005),detail=4,dens=1.5)
    if name=='wool': 
        p_,up_=cuffspot(s,.050,-1.6); add('tab'+s,slab(S_,p_,(.070,.034),thick=3.0*mm,r=.012,off=.0006,up=up_,res=.005),detail=1,dens=1.5); p2,n2,w2=S_.near([cuffspot(s,.050,-1.95)[0]]); v,f,u=button(CF['btn']*.85,CF['btn']*.4); add('cb'+s,(place(basis(p2[0]+n2[0]*4.4*mm,n2[0]),v),f,u,np.repeat(w2,len(v),0)),keep=.6)
if name=='shell': # a pocket with a zip on the left upper arm and two hand pockets
    p_=b['L_UpperArm']*.62+b['L_Forearm']*.38+np.array([-.05,.05,.03]); add('spk',slab(S_,p_,(.075,.095),thick=1.6*mm,r=.008,bulge=.002,up=-ax['L'],res=.005),detail=4,dens=1.4)
    for x in (.125,-.125): add('hz%d'%(x>0),slab(S_,(x,.25,.995),(.013,.150),thick=1.6*mm,r=.004,rot=-.28*np.sign(x),res=.004),detail=4)
P.build.__func__; dd=[np.full(len(p['f']),p['dens']) for p in P.parts]; dd[0]=fdens
# the packer reads one density per part: give it one per triangle
_np=np.concatenate; P.parts[0]['dens']=1.
import bake; op=bake.pack
def pk2(F,uvm,size,pad,dens,grid): d=dens.copy(); d[:len(fdens)]=fdens; return op(F,uvm,size,pad,d,grid)
bake.pack=pk2; P.build(rays=56,aod=.14,pad=5); ppm=P.ppm
part_dens=P.feat(np.r_[np.where(np.abs(sl[idx])>.5,sden,1.),np.ones(sum(len(p['v']) for p in P.parts[1:]))])
np.savez(f'{W}/tp_{name}.npz',b0=b0[idx],sl=sl[idx],hz=GV[ga(hz),2].min()); pickle.dump(dict(P=P,CF=CF,b0=b0,sl=sl,idx=idx,z0=z0,z1=z1,PK=PK,sden=sden,extra=extra,V=V,F=Ft),open(f'{W}/tp_{name}.pkl','wb')); print('built',ppm,flush=True)
