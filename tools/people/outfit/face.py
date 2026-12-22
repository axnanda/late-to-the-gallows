# face.py : head and neck with a short beard and cropped hair, and the top of an undershirt
import sys; sys.path.insert(0,sys.path[0]); from cloths import *; from fit import *; import bake
from PIL import ImageDraw
SIZE=(2048,1024); reset(); B=base(); V,F,M,UV=B['v'].copy(),B['f'],B['mat'],B['uv']; isl=islands(B,1); k1=np.where(M==1)[0]; isl=isl if len(isl)==len(F) else np.r_[[-1]*0,isl]; 
IS=np.full(len(F),-1); 
if len(isl)==len(F): IS[k1]=isl[k1]
else: IS[k1]=isl
head=np.where(IS==1)[0]; eyes=np.where(np.isin(IS,(10,11)))[0]; print('head',len(head),'eyes',len(eyes),'uv',UV[head].reshape(-1,2).min(0),UV[head].reshape(-1,2).max(0),'eye uv',UV[eyes].reshape(-1,2).min(0),UV[eyes].reshape(-1,2).max(0))
T=np.asarray(Image.open(ROOT+'/people/av/Delivery_Male_01/m112_head_color.tga').convert('RGB'))/255.; TN=np.asarray(Image.open(ROOT+'/people/av/Delivery_Male_01/m112_head_normal.tga').convert('RGB'))/255.
def smp(im,uv): x=np.clip(uv[...,0],0,1)*im.shape[1]-.5; y=np.clip(uv[...,1],0,1)*im.shape[0]-.5; return np.stack([map_coordinates(im[...,c],[y,x],order=1,mode='nearest') for c in range(im.shape[2])],-1)
from scipy.ndimage import map_coordinates, gaussian_filter, distance_transform_edt
flip=False
# is v counted from the top? the eyes must land on the eye holes (y .28 of the picture)
ev=B['v'][F[eyes]].reshape(-1,3).mean(0); near=head[np.linalg.norm(V[F[head]].mean(1)-[ev[0]+.03,ev[1]+.01,ev[2]],axis=1).argmin()]; vv=UV[near].mean(0)[1]; print('v at the eyes',vv); 
if vv>.5: UV=UV.copy(); UV[...,1]=1-UV[...,1]
# ---- under the cap: a skull
cap=[(0,333),(60,338),(130,335),(180,328),(240,302),(258,285),(285,240),(325,200),(380,175),(450,160),(520,175),(575,200),(615,240),(640,285),(660,302),(720,328),(770,337),(840,338),(900,333),(900,-40),(0,-40)]
im=Image.new('L',(900,900),0); ImageDraw.Draw(im).polygon([(x,y) for x,y in cap],fill=255); cm=np.asarray(im)/255.
fc=smp(cm[...,None],UV[head]).squeeze(-1); vc=np.zeros(len(V)); vc[F[head].ravel()]=np.maximum(vc[F[head].ravel()],fc.ravel()); inc=vc>.5; N=vnormals(V,F[head]); c0=np.array([0,.012,1.700]); hv=np.unique(F[head]); Fh=F[head]
rim=distance=np.zeros(len(V)); V0=V.copy(); V[inc]-=N[inc]*.0085
ring=np.unique(np.concatenate([Fh[(inc[Fh].any(1))&(~inc[Fh]).any(1)].ravel()])); free=inc.copy(); free[ring]=True; 
A=adj(Fh,len(V)); V=V0.copy()
# the shape of a real skull from the MakeHuman head (CC0), laid on this one where skin shows, then carried on under the cap
from mh import mhload; from mathutils.bvhtree import BVHTree; from scipy.optimize import least_squares
mv,mf,_,_,mg,mj,_,_=mhload([('caucasian-male-young',1.)]); body=[f for f,q_ in zip(mf,mg) if q_=='body']; hb=[f for f in body if mv[f].mean(0)[2]>mj['neck']['z' ] ] if 0 else body; zt=mv[np.unique(np.concatenate(body))][:,2].max(); hb=[f for f in body if mv[f][:,2].mean()>zt-.30]; tm=np.array([x for f in hb for x in((f[0],f[1],f[2]),(f[0],f[2],f[3]))]); us,ti=np.unique(tm,return_inverse=True); mv=mv[us]; tm=ti.reshape(-1,3); mv=mv-[0,0,zt]
rimv=np.array([v for v in hv if not inc[v] and V0[v,2]>1.60 and cKDTree(V0[inc]).query(V0[v])[0]<.028 and not(abs(V0[v,0])>.072 and -.03<V0[v,1]<.05 and V0[v,2]<1.72)]); mt=cKDTree(mv); bt=BVHTree.FromPolygons([tuple(x) for x in mv],[tuple(int(k_) for k_ in f) for f in tm])
def tr(q,P): c_,s_=np.cos(q[3]),np.sin(q[3]); P=(P-[0,q[1],q[2]])/q[0]; return np.stack([P[:,0],P[:,1]*c_+P[:,2]*s_,-P[:,1]*s_+P[:,2]*c_],1)
facev=np.array([v for v in hv if not inc[v] and V0[v,2]>1.585 and not(abs(V0[v,0])>.070 and -.035<V0[v,1]<.055 and V0[v,2]<1.72) and not(abs(V0[v,0])<.022 and V0[v,1]>.095)]); facev=facev[::max(1,len(facev)//260)]; print('fitting points',len(facev),len(rimv))
def res(q): X=tr(q,np.r_[V0[rimv],V0[facev]]); return np.array([bt.find_nearest(tuple(x))[3] for x in X])*q[0]*np.r_[np.full(len(rimv),1.6),np.ones(len(facev))]
best=min((least_squares(res,[1.,y0,z0,0.],bounds=([.92,-.10,1.74,-.22],[1.10,.10,1.86,.22]),diff_step=1e-3) for y0 in(-.02,.02) for z0 in(1.80,1.83)),key=lambda r_:r_.cost); q_=best.x; print('skull: scale %.3f moved %.3f %.3f tilt %.3f, off by %.1f mm'%(*q_,1e3*np.sqrt(2*best.cost/len(rimv))))
c_,s_=np.cos(q_[3]),np.sin(q_[3]); X=mv*1.; X=np.stack([X[:,0],X[:,1]*c_-X[:,2]*s_,X[:,1]*s_+X[:,2]*c_],1)*q_[0]+[0,q_[1],q_[2]]; sb=BVHTree.FromPolygons([tuple(x) for x in X],[tuple(int(k_) for k_ in f) for f in tm]); print('its top',X[:,2].max())
def onto(P):
    o=[]
    for p_ in P: d=p_-c0; l=np.linalg.norm(d); d/=l; h_=sb.ray_cast(Vector(c0+d*.4),Vector(-d),.4); o.append(l if h_[0] is None else np.linalg.norm(np.array(h_[0])-c0))
    return np.array(o)
r0=np.linalg.norm(V0[rimv]-c0,axis=1); dl=r0-onto(V0[rimv]); print('rim difference mm',np.percentile(dl*1e3,(5,50,95)).round(1)); ci=np.where(inc)[0]
def seat(): 
    P=V[ci]; d=np.linalg.norm(P[:,None]-V0[rimv][None],axis=2); w_=np.exp(-d/.012)+1e-12; de=(w_*dl).sum(1)/w_.sum(1)*np.exp(-(d.min(1)/.040)**2); u=P-c0; l=np.linalg.norm(u,axis=1,keepdims=True); V[ci]=c0+u/l*(onto(P)+de)[:,None]
seat()
for _ in range(30): L_=(A@V)/np.maximum(np.asarray(A.sum(1)).reshape(-1,1),1); V[ci]=V[ci]*.5+L_[ci]*.5; seat()
print('crown',V[ci][:,2].max(),'was',V0[ci][:,2].max())
# ---- the undershirt: skin of the body model round the neck
px=load('proxy'); pv,pf,pw=px['v'],px['f'],px['w']; pc=pv[pf].mean(1); nk=np.array([0,-.005]); r=np.hypot(pc[:,0]/1.15,pc[:,1]-nk[1]); lim=lambda y:1.515+.045*np.clip((.05-y)/.06,0,1); k=(pc[:,2]>1.33)&(pc[:,2]<lim(pc[:,1]))&(r<.135); sf=pf[k]; u_,sf=np.unique(sf,return_inverse=True); sf=sf.reshape(-1,3); sv=pv[u_]; o=mesh('s',sv,sf); m=o.modifiers.new('d','DECIMATE'); m.ratio=min(1,700/len(sf)); apply_mods(o); sv,sf=verts(o),tris(o); sn=weldn(sv,sf); up_=[l for l in loops(sf,len(sv)) if sv[l][:,2].mean()>1.49]; bz=np.concatenate(up_) if up_ else np.zeros(0,int); sv=sv+sn*.0025; sv[bz,2]=lim(sv[bz,1]); [sv.__setitem__(l,(sv[np.roll(l,1)]+2*sv[l]+sv[np.roll(l,-1)])/4) for l in up_ for _ in range(4)]; sw=surf_weights(sv,B,smooth_it=4,F=sf); print('undershirt',len(sf))
# ---- layout: the head picture cut at 72 %, eyes and cloth in the empty corners
W_,H_=SIZE; CUT=.735; px1=UV[head].copy(); px1[...,1]/=CUT; e=UV[eyes]; ec=e.reshape(-1,2); ec=(ec.min(0)+ec.max(0))/2; es=np.ptp(e.reshape(-1,2),axis=0).max(); print('eye size in the picture',es)
esz=.105; e1=(e-ec)/es*esz*np.array([1,2.]); e1=e1+np.array([.058,1-.118]); su=np.stack([sv[sf][...,0]/.30*.10+.94,(1.45-sv[sf][...,2])/.30*.18+.90],-1); uvs=[px1*[W_,H_],e1*[W_,H_],np.clip(su,[.885,.80],[.995,.995])*[W_,H_]]
bake.pack=lambda F_,uvm,size,pad,dens,grid:(np.concatenate(uvs),1000.)
P=Piece('face',SIZE); used=lambda tr:(lambda u,i:(V[u],i.reshape(-1,3),B['w'][u]))(*np.unique(F[tr],return_inverse=True))
hv_,hf_,hw_=used(head); P.add(hv_,hf_,UV[head],hw_,detail=7,skin=1,tag='skin',keep=1.); v_,f_2,w_2=used(eyes); P.add(v_,f_2,UV[eyes],w_2,detail=255,skin=0,flag=1,tag='eye',keep=1.); P.add(sv,sf,su,sw,detail=5,skin=0,tag='shirt',keep=.8); P.build(rays=48,aod=.05,pad=4)
def corner(at): 
    o=np.zeros((H_,W_,at.shape[2]),np.float32); t=np.full((H_,W_),-1,np.int32); bake.raster(P.uv,at.astype(np.float32),o,t); return o[P.ix[0],P.ix[1]]
src=corner(np.concatenate([UV[head],UV[eyes],np.zeros((len(sf),3,2))])); p=P.P; part=P.part; sk=part==0; col=smp(T,src); nr=smp(TN,src); capm=smp(cm[...,None],src)[...,0]*sk
az=np.degrees(np.arctan2(np.abs(p[...,0]),p[...,1]-.0)); z=p[...,2]; n1,n2,n3=noise(p,40,3,3),noise(p,300,3,4),noise(p*np.array([1,1,.45]),1400,2,5)
hl=np.interp(az,[0,20,38,52,64,74,84,100,118,140,180],[1.762,1.762,1.768,1.752,1.728,1.690,1.683,1.678,1.655,1.622,1.610])
dark=sk&(col.mean(-1)<.30)&(az>95)&(z<1.70); dark=gaussian_filter(dark.astype(float),3)>.12
bad=((capm>.02)|dark)&sk; bad=gaussian_filter(bad.astype(float),2.5)>.05; good=sk&~bad&(col.mean(-1)>.36)&(z>1.52); ix=distance_transform_edt(~good,return_distances=False,return_indices=True); fill=col[ix[0],ix[1]]; w0=gaussian_filter(good.astype(float),40)+1e-6; far=np.stack([gaussian_filter(col[...,c]*good,40)/w0 for c in range(3)],-1); far=np.where((w0>1e-3)[...,None],far,np.array([.72,.52,.42])); fill=np.stack([gaussian_filter(fill[...,c],6) for c in range(3)],-1)*.45+far*.55; fill=fill*(1+.05*n1+.05*n2)[...,None]
bs=np.clip(gaussian_filter(bad.astype(float),5)*1.0,0,1); bs=np.where(bad,np.maximum(bs,.95),bs*.6); skin=mix(col,fill,bs)
hk=smoothstep(-.006,.010,z-hl+.0035*n1+.002*n2)*(az>-1)*sk; ear=(np.abs(p[...,0])>.079)&(z<1.70)&(p[...,1]>-.03)&(p[...,1]<.045); hk=hk*(1-gaussian_filter((ear&sk).astype(float),2)); n4=noise(p*np.array([1,1,.40]),2100,2,7); n4=n4/(n4[sk].std()*2+1e-6); grow=smoothstep(-.006,.036,z-hl+.005*n1+.004*n2)*sk*np.clip(hk*3,0,1); hair=np.array([.185,.140,.108])*(1+.30*n3+.12*n2)[...,None]; dens_=grow*.42+(1-grow*.42)*smoothstep(-.30,.30,n4+2.6*grow-1.5)*hk; out=mix(skin,hair,dens_*.88); rough=np.where(sk,.52+.10*n2+.25*hk,.5); h=.25*mm*n3*hk*sk
ek=part==1; out=np.where(ek[...,None],col,out); m=part==2; c2,h2,r2=fabric('knit',np.stack([p[...,0],p[...,2]],-1),p,2); out=np.where(m[...,None],srgb(c2*.55),out); rough=np.where(m,.95,rough); h=np.where(m,h2*.5,h)
lin=lambda c:np.where(c<=.04045,c/12.92,((np.clip(c,0,1)+.055)/1.055)**2.4); alb=lin(np.clip(out,0,1)); alb=alb*mix(np.array([.55,.42,.38]),np.ones(3),np.clip(P.ao,0,1)**.8)*np.where(m[...,None],1,1)
P.finish(alb,h,rough,len(P.F),lods=(.42,.12),err=(.0005,.012,.05))
q=np.asarray(Image.open(f'{W}/face_n.png')).astype(float)/255; keepn=(sk&~bad)[...,None]*(1-hk[...,None])+ek[...,None]*1.; q[...,:2]=q[...,:2]*(1-keepn)+np.stack([nr[...,0],nr[...,1]],-1)*keepn; Image.fromarray((np.clip(q,0,1)*255+.5).astype(np.uint8)).save(f'{W}/face_n.png'); print('ok')
