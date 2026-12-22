# Step 3: paint the two 2k pages. For every texel: find the detailed surface, take its normal (edges rounded), shade the crevices, then lay on paint, wear, dirt, stickers.
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from kit import *; import pickle, time, os
from PIL import Image
N=int(os.environ.get('BAKE','2048')); Q=os.environ.get('Q','1')=='1'
@nb.njit
def raster(uv,f,N,own,tri,ba):
    """own the texels of every triangle, a little beyond its border"""
    for t in range(len(f)):
        a,b,c=uv[f[t,0]]*N,uv[f[t,1]]*N,uv[f[t,2]]*N; d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
        if abs(d)<1e-9: continue
        x0=max(0,int(min(a[0],b[0],c[0])-1.2)); x1=min(N-1,int(max(a[0],b[0],c[0])+1.2)); y0=max(0,int(min(a[1],b[1],c[1])-1.2)); y1=min(N-1,int(max(a[1],b[1],c[1])+1.2))
        la=((c[0]-b[0])**2+(c[1]-b[1])**2)**.5/abs(d); lb=((a[0]-c[0])**2+(a[1]-c[1])**2)**.5/abs(d); lc=((b[0]-a[0])**2+(b[1]-a[1])**2)**.5/abs(d)
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                px,py=x+.5,y+.5; u=((b[0]-px)*(c[1]-py)-(b[1]-py)*(c[0]-px))/d; v=((c[0]-px)*(a[1]-py)-(c[1]-py)*(a[0]-px))/d; w=1-u-v
                e=max(-u/la,-v/lb,-w/lc)     # texels outside
                if e<1.05 and e<own[y,x]:
                    own[y,x]=e; tri[y,x]=t; u=min(1.,max(0.,u)); v=min(1.,max(0.,v)); w=min(1.,max(0.,w)); s=u+v+w; ba[y,x,0]=u/s; ba[y,x,1]=v/s; ba[y,x,2]=w/s
def noise3(p,f,seed=0):
    """smooth value noise 0..1"""
    q=p*f+seed*17.31+1000; i=np.floor(q).astype(np.int64); t=q-i; t=t*t*(3-2*t); o=np.zeros(len(p),np.float32)
    for k in range(8):
        a=np.array([k&1,k>>1&1,k>>2&1]); j=i+a; h=(j[:,0]*73856093)^(j[:,1]*19349663)^(j[:,2]*83492791); h=(h^(h>>13))*1274126177&0xffffffff; w=np.where(a,t,1-t).prod(1); o+=(((h^(h>>16))&0xffff)/65535.*w).astype(np.float32)
    return o
def fbm(p,f,o=4,seed=0): return sum(noise3(p,f*2**k,seed+k)*.5**k for k in range(o))/sum(.5**k for k in range(o))
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def low_normals(v,f): 
    n=lnormals(v,f,58); return n
def bake(q,A_full):
    v,f=q['v'],q['f']; R=Rays(v,f); hn=cnormals(v,f,38 if 'cloth' not in q else 180); lv=q['lv']; um=q['um']; uf=q['uf']; uv=q['uv']; lf=um[uf]; ln=low_normals(lv,lf); size=np.linalg.norm(v.max(0)-v.min(0)); return R,hn,lv,lf,ln,uv,uf,size
def main(only=None):
    from paint import paint
    A=pickle.load(open(W+'out/low.pkl','rb')); t0=time.time(); pages=[]
    for pg in(0,1):
        P=[q for l in A.values() for q in l if q['page']==pg and(not only or q['name'] in only)];
        if not P: continue
        T0=np.zeros((N,N,3),np.float32); T1=np.zeros((N,N,3),np.float32); T1[...,:2]=.5; T2=np.ones((N,N,3),np.float32); filled=np.zeros((N,N),bool)
        for q in P:
            v,f=q['v'],q['f']; R,hn,lv,lf,ln,uv,uf,size=bake(q,None); own=np.full((N,N),9.,np.float32); tri=np.full((N,N),-1,np.int32); ba=np.zeros((N,N,3),np.float32); raster(uv.astype(np.float64),uf,N,own,tri,ba); own[filled&(own>.0)]=9; tri[own>8]=-1; yx=np.argwhere(tri>=0)
            if not len(yx): print(q['name'],'no texels'); continue
            t=tri[yx[:,0],yx[:,1]]; b=ba[yx[:,0],yx[:,1]].astype(float); P0=(lv[lf[t]]*b[...,None]).sum(1); n=(ln[t]*b[...,None]).sum(1); n/=np.maximum(np.linalg.norm(n,axis=1),1e-9)[:,None]
            # closest detailed surface along the normal line, both ways
            cage=min(.012,max(.0015,size*.02)) if 'cloth' not in q else .012; best=np.full(len(P0),1e9); H=np.full(len(P0),-1,np.int64); hb=np.zeros((len(P0),3)); o=P0+n*cage; d=-n; trav=np.zeros(len(P0)); act=np.arange(len(P0))
            for step in range(5):
                T,D,u_,v_=R.hit(o[act],d[act]); ok=T>=0; trav[act]+=D; k=act[ok]; T=T[ok]; u_=u_[ok]; v_=v_[ok]; dist=np.abs(trav[k]-cage); nn=fn_(v,f)[T]
                if len(k) and 'cloth' not in q: hq=o[k]+d[k]*D[ok][:,None]+nn*2e-5; cov=R.hit(hq,nn)[1]; dist=dist+np.where(cov<.0045,.009,0)   # a surface buried right under another one is not what the eye sees: a label wins over the case beneath it
                good=((nn*n[k]).sum(1)>.05)&(trav[k]<2.2*cage)&(dist<best[k]); g=k[good]; best[g]=dist[good]; H[g]=T[good]; hb[g]=np.stack([1-u_-v_,u_,v_],1)[good]; act=k[trav[k]<2.2*cage]
                if not len(act): break
                D_=trav[act]; o[act]=P0[act]+n[act]*(cage-D_[:,None])-n[act]*2e-5; trav[act]+=2e-5
            miss=H<0
            if miss.any():      # nothing along the line: take the nearest triangle centre
                from scipy.spatial import cKDTree
                c=v[f].mean(1); j=cKDTree(c).query(P0[miss])[1]; H[miss]=j; hb[miss]=1/3
            hp=(v[f[H]]*hb[...,None]).sum(1); hnn=(hn[H]*hb[...,None]).sum(1); hnn/=np.maximum(np.linalg.norm(hnn,axis=1),1e-9)[:,None]; fnn=fn_(v,f)[H]
            # rounded edges and wear: look at the surface a hair's breadth around
            r1=min(.0011,size*.004); r2=min(.0032,size*.010); acc=hnn*1.; conv=np.zeros(len(hp)); rng=np.random.default_rng(1); tx,bx=frame(hnn); K=9 if Q else 4
            for k in range(K):
                a=k*2.39996+rng.random(len(hp))*.6
                for r,w in((r1,1),(r2,0)):
                    if 'cloth' in q: continue
                    off=(tx*np.cos(a)[:,None]+bx*np.sin(a)[:,None])*r*np.sqrt((k+.5)/K); T,D,u_,v_=R.hit(hp+off+hnn*r*1.6,-hnn); ok=(T>=0)&(D<r*4.5); m=np.zeros_like(hnn); bb=np.stack([1-u_-v_,u_,v_],1); m[ok]=(hn[T[ok]]*bb[ok][...,None]).sum(1); 
                    if w: acc+=np.where(ok[:,None],m,hnn+off/r*1.2)
                    else: conv+=np.where(ok,np.clip(((m-hnn)*off).sum(1)/r,-1,1)+(D-r*1.6)/r*.6*(D<r*4),1.0)
            hnn2=acc/np.maximum(np.linalg.norm(acc,axis=1),1e-9)[:,None]; conv/=K
            # crevices: near ones for dirt, far ones for shade; other parts of the machine count half
            nr=28 if Q else 8; hs=hemi(nr,3); tx,bx=frame(hnn2); far=np.zeros(len(hp)); near=np.zeros(len(hp)); rot=rng.random(len(hp))*6.283; rn=min(.022,size*.05); po=hp+hnn2*1.5e-4+fnn*1.5e-4
            for h in hs:
                cx=h[0]*np.cos(rot)-h[1]*np.sin(rot); cy=h[0]*np.sin(rot)+h[1]*np.cos(rot); D=R.hit(po,tx*cx[:,None]+bx*cy[:,None]+hnn2*h[2])[1]; near+=np.minimum(1,D/rn); far+=np.minimum(1,D/.30)**.6
            near/=nr; far/=nr
            c=paint(dict(name=q['name'],cloth=q.get('cloth'),attr=None if 'attr' not in q else (q['attr'][f[H]]*hb[...,None]).sum(1),p=hp,n=hnn2,fn=fnn,m=q['m'][H],conv=conv,near=near,far=far,tri=H,v=v,f=f,place=q['place'][0][1],places=q['place'],small=q['small'][H] if 'small' in q else None,size=size,mv=q['m'],attrv=q.get('attr')))
            nz=c.get('n',hnn2); 
            # into the tangent frame three.js rebuilds from the unwrap: T, B = surface gradients of u and v, scaled alike
            e1=lv[lf[t,1]]-lv[lf[t,0]]; e2=lv[lf[t,2]]-lv[lf[t,0]]; du=uv[uf[t,1]]-uv[uf[t,0]]; dv=uv[uf[t,2]]-uv[uf[t,0]]; g=np.cross(e1,e2); g2=np.maximum((g*g).sum(1),1e-24)[:,None]; c1=np.cross(e2,g)/g2; c2=np.cross(g,e1)/g2; Gu=c1*du[:,:1]+c2*dv[:,:1]; Gv=c1*du[:,1:]+c2*dv[:,1:]; Gu-=n*(Gu*n).sum(1)[:,None]; Gv-=n*(Gv*n).sum(1)[:,None]; s=1/np.sqrt(np.maximum(np.maximum((Gu*Gu).sum(1),(Gv*Gv).sum(1)),1e-24))[:,None]; Mx=np.stack([Gu*s,Gv*s,n],2); det=np.linalg.det(Mx); bad=np.abs(det)<.05; Mx[bad]=np.eye(3); x=np.linalg.solve(Mx,nz[...,None])[...,0]; x[bad]=[0,0,1]; x/=np.maximum(np.linalg.norm(x,axis=1),1e-9)[:,None]; x[x[:,2]<.05]=[0,0,1]
            Y,X=yx[:,0],yx[:,1]; T0[Y,X]=c['rgb']; T1[Y,X,:2]=x[:,:2]*.5+.5; T1[Y,X,2]=c['rough']; T2[Y,X,0]=np.clip(far*(.55+.45*near),0,1)**.9; T2[Y,X,1]=c['metal']; T2[Y,X,2]=c['a']; filled[Y,X]=True; print(q['name'],len(yx),'miss',int(miss.sum()),round(time.time()-t0),flush=True)
        T0=np.nan_to_num(T0); T1=np.nan_to_num(T1,nan=.5); T2=np.nan_to_num(T2,nan=1.)
        if only:      # only some parts: put them into the pages that are there
            old=np.load(W+f'out/page{pg}_{N}.npz'); O={k:old[k].copy() for k in old.files}
            for k,T,m,ty in(('T0',T0,65535,np.uint16),('T1',T1,255,np.uint8),('T2',T2,255,np.uint8)): O[k][filled]=(np.clip(T[filled],0,1)*m).astype(ty)
            rebleed(O,[q for l in A.values() for q in l if q['page']==pg])
            np.savez(W+f'out/page{pg}_{N}.npz',**O); print('page',pg,'part of it',filled.mean().round(3),round(time.time()-t0),flush=True); continue
        # bleed colours outwards so that small mip levels do not pick up black
        from scipy import ndimage as nd
        idx=nd.distance_transform_edt(~filled,return_distances=False,return_indices=True); T0=T0[idx[0],idx[1]]; T1=T1[idx[0],idx[1]]; T2=T2[idx[0],idx[1]]
        np.savez(W+f'out/page{pg}_{N}.npz',T0=(np.clip(T0,0,1)*65535).astype(np.uint16),T1=(np.clip(T1,0,1)*255+.5).astype(np.uint8),T2=(np.clip(T2,0,1)*255).astype(np.uint8)); print('page',pg,'cover',filled.mean().round(3),round(time.time()-t0),flush=True)
def rebleed(O,P):      # colours outwards again, once every part's texels are known
    from scipy import ndimage as nd
    have=np.zeros((N,N),bool)
    for q in P: own=np.full((N,N),9.,np.float32); tri=np.full((N,N),-1,np.int32); raster(q['uv'].astype(np.float64),q['uf'],N,own,tri,np.zeros((N,N,3),np.float32)); have|=tri>=0
    i=nd.distance_transform_edt(~have,return_distances=False,return_indices=True)
    for k in O: O[k]=O[k][i[0],i[1]]
_f={}
def fn_(v,f):
    k=id(f)
    if k not in _f: _f.clear(); _f[k]=fnormal(v,f)[0]
    return _f[k]
if __name__=='__main__':
    import bake as me; me.main(sys.argv[1:] or None)
