# All pieces of all machines, and their low-poly versions with one shared unwrap. Writes out/low.pkl
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from kit import *; from lowpoly import *; import pickle, time, os
import cad_pieces, own_biped, own_hound, own_mule, own_quads, own_places
from cloth import loop
def clothes():
    d=np.load(W+'out/dress.npz'); out=[]
    for k,mat,tris in(('vest','vest',1150),('coat','canvas',1250),('poncho','tarp',1050)):
        x,t,p=[d[k+'|'+q] for q in 'xtp']; e=np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1); u,cn=np.unique(e,axis=0,return_counts=True); from scipy.spatial import cKDTree; p=np.c_[p,cKDTree(p[np.unique(u[cn==1])]).query(p)[0]]; x,t,p=loop(x,t,p); lx,lt=x,t; x,t,p=loop(x,t,p); c=p[t].mean(1); m=np.full(len(t),MAT[mat],np.uint8); a=np.abs(c[:,1])
        if k=='vest':
            band=lambda q,lo,hi:(q>lo)&(q<hi); orange=band(a,.372,.452)|band(np.abs(c[:,0]),.094,.160)&(a<.40); tape=band(a,.387,.437)|band(np.abs(c[:,0]),.106,.148)&(a<.395); m[orange]=MAT['accent']; m[tape]=MAT['tape']
        ln,la=fnormal(lx,lt); f1=lt[:,::-1]; low1=simplify(lx,lt,tris,.004); q=piece('biped/'+k,x,t,m,[(k,np.eye(4))],tris,.95 if k!='poncho' else .7); q['attr']=p; q['cloth']=k
        v,f=low1; q['lv']=np.r_[v,v]; q['lf']=np.r_[f,f[:,::-1]+len(v)]; q['back']=np.r_[np.zeros(len(v),bool),np.ones(len(v),bool)]; out.append(q)
    r=own_biped.Part('biped/rope','coat',260,.9); x=d['coat|x']; p=d['coat|p']; s=np.abs(np.abs(p[:,1])-.52)<.012; q=x[s]; a=np.arctan2(q[:,2]-.02,q[:,0]); P=[]
    for t in np.linspace(-np.pi,np.pi,36,endpoint=False):
        w=np.abs((a-t+np.pi)%(2*np.pi)-np.pi)<.14; P.append(q[w].mean(0)*[1.035,1,1.035] if w.any() else P[-1])
    P=np.array(P); r.add(sweep(P,circle(.0062,8),True),'accent'); k=P[np.argmin(P[:,2])]; r.tube([k+[0,0,-.004],k+[.02,-.05,-.012],k+[.012,-.13,-.010],k+[.022,-.20,-.004]],.0055,'accent',8); r.tube([k+[0,0,-.004],k+[-.022,-.045,-.014],k+[-.030,-.10,-.012]],.0055,'accent',8); r.box((.022,.020,.018),k+[0,0,-.006],'accent',.006); out.append(r.out()); return out
def everything():
    h,fb=own_quads.pieces(); return dict(biped=cad_pieces.biped()[0]+own_biped.pieces()+clothes(),hound=cad_pieces.hound()+own_hound.pieces(),mule=own_mule.pieces(),hunter=h,fibre=fb,dock=own_places.dock(),rig=own_places.rig())
SOLO=[MAT[k] for k in('lamp','glow','screen','red')]; PANEL=[MAT[k] for k in('shell','shell2')]
def lowp(q,k):
    """keep lamps and screens as their own triangles, treat thin panels gently"""
    if 'lv' in q: return q['lv'],q['lf']
    v,f,m=q['v'],q['f'],q['m']; ok=~q['small'] if 'small' in q else np.ones(len(f),bool); size=np.linalg.norm(v.max(0)-v.min(0)); e=min(.0045,size*.008); out=[]; T=q['tris']*k
    solo=np.isin(m,SOLO)&ok; pan=np.zeros(len(f),bool); rest=ok&~solo&~pan; A=fnormal(v,f)[1]; n=0
    if solo.any():
        a,b=weld(*prune(v,f[solo]),1e-4); a,b=simplify(a,b,max(8*len(np.unique(components(a,b))),int(len(b)*.12)),e*.4); out.append((a,b)); n+=len(b)
    if 'vis' in q and 'biped' in q['name'] and len(f)>2000:
        fn=W+'out/sw_'+q['name'].replace('/','_')+'.npz'
        if os.path.exists(fn): z=np.load(fn); a0,b0=z['v'],z['f']
        else: a0,b0=shrinkwrap(*prune(v,f[pan|rest])); np.savez(fn,v=a0,f=b0)
        for er in(.0008,.0012,.0018,.0026,.004,.0055):
            a,b=simplify(a0,b0,int(T-n),er)
            if len(b)<(T-n)*1.15: break
        out.append((a,b))
    elif rest.any():
        if 'vis' in q: rest&=q['vis']>.075
        a0,b0=weld(*prune(v,f[rest]),3e-4); want=max(24,int(T-n))
        for g in(1,1.7,2.8,4.5,7):
            a,b=simplify(a0,b0,want,e*g)
            if len(b)<want*1.2: break
        out.append((a,b))
    return join(out)
def main():
    t0=time.time(); A=everything(); P=[q for l in A.values() for q in l]; K=dict(biped=.63,hound=.95,mule=.92,hunter=.85,fibre=.85,dock=.9,rig=.85)
    D={'dock/base':.30,'dock/guides':.35,'rig/desk':.44,'rig/chair':.44,'rig/heater':.45,'rig/headset':1.2,'rig/glove':1.1,'mule/chassis':.34,'mule/rocker':.55,'mule/crates':.46,'mule/deck':.54,'mule/wheel':.66,'hound/body':1.35,'hound/bow':1.2,'hound/hip':1.25,'hound/thigh':1.25,'hound/shank':1.25,'hound/head':1.9,'hound/tarp':.8,'biped/head':1.45,'biped/coat':.85,'biped/hardhat':1.,'biped/poncho':.62}
    for q in P: q['dens']=D.get(q['name'],q['dens']); q['page']=0 if q['name'].startswith('biped') else 1
    for q in P: q['lv'],q['lf']=lowp(q,K[q['name'].split('/')[0]]); q['lv'],q['lf']=prune(*(q['lv'],q['lf']))if 'back' not in q else (q['lv'],q['lf'])
    for k,l in A.items(): print(k,'unique',sum(len(q['lf']) for q in l),'drawn',sum(len(q['lf'])*len(q['place']) for q in l),{q['name'].split('/')[1]:len(q['lf']) for q in l},flush=True)
    import xatlas; at=xatlas.Atlas(); co=xatlas.ChartOptions(); co.max_cost=12.; co.normal_deviation_weight=.5; co.normal_seam_weight=.5; co.roundness_weight=.02; co.straightness_weight=1.; co.max_iterations=2
    for q in P:
        v,f=q['lv'],q['lf']; f=f[:len(f)//2] if 'back' in q else f; at.add_mesh((v*q['dens']).astype(np.float32),f.astype(np.uint32))
    at.generate(co,xatlas.PackOptions()); print('charts',at.chart_count,round(time.time()-t0),flush=True); U=[]
    for i,q in enumerate(P): m,f,uv=at[i]; U.append((m,f.reshape(-1,3).astype(int),uv*[at.width,at.height]))
    # real size of every chart back, then pack once more at the largest density that fits one page
    B=[]
    for (m,f,uv),q in zip(U,P):
        w=q['lv'][m]*q['dens']; a3=fnormal(w,f)[1].sum(); e1=uv[f[:,1]]-uv[f[:,0]]; e2=uv[f[:,2]]-uv[f[:,0]]; a2=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]).sum()/2; B.append(uv*np.sqrt(a3/max(a2,1e-12)))
    def pack(t,pg):
        a=xatlas.Atlas(); po=xatlas.PackOptions(); po.resolution=2048; po.padding=2; po.texels_per_unit=t; po.bruteForce=False; po.bilinear=True; po.rotate_charts=True
        for q,(m,f,uv),b in zip(P,U,B):
            if q['page']==pg: a.add_uv_mesh(b.astype(np.float32),f.astype(np.uint32))
        a.generate(xatlas.ChartOptions(),po); return a
    ar=lambda q:fnormal(q['lv'],q['lf'][:len(q['lf'])//(2 if 'back' in q else 1)])[1].sum()
    for k,l in A.items(): print(k,'area m2 %.2f'%sum(ar(q) for q in l),'weighted %.2f'%sum(ar(q)*q['dens']**2 for q in l))
    for pg in(0,1):
        lo,hi=250.,1100.
        for _ in range(8): t=(lo+hi)/2; a=pack(t,pg); one=a.atlas_count==1; lo,hi=(t,hi) if one else (lo,t)
        a=pack(lo,pg); print('page',pg,'texels per metre',round(lo),'size',a.width,a.height,a.atlas_count,flush=True)
        for i,(q,(m,f,uv)) in enumerate([x for x in zip(P,U) if x[0]['page']==pg]):
            m2,f2,uv2=a[i]; q['uv']=uv2*[a.width/2048,a.height/2048]; q['uf']=f2.reshape(-1,3).astype(int); q['um']=m[m2]
    [q.pop('matfn',None) for q in P]; pickle.dump(A,open(W+'out/low.pkl','wb')); print('done',round(time.time()-t0))
if __name__=='__main__': main()
