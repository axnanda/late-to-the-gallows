# Step H2: sculpt the bare hand (macro forms in the mesh, creases and pores in the pictures)
import sys; sys.path.insert(0,sys.path[0]); from bake import *
reset(); H=load('hand_base'); B=base(); b=B['bones']; FR=H['frame']; D,A,X=FR[:,2],FR[:,1],FR[:,0]; U=lambda x:x/np.linalg.norm(x)
V,F,w=H['v'],[list(f) for f in H['f']],H['w']; J=lambda f,k:b[f'R_Finger{f}{k or ""}']; Hw=b['R_Hand']; fa=U(Hw-b['R_Forearm'])
keep=(V-Hw)@fa>-.085; F=[f for f in F if all(keep[i] for i in f)]; ids=sorted({i for f in F for i in f}); mp={a:i for i,a in enumerate(ids)}; F=[[mp[i] for i in f] for f in F]; V=V[ids]; w=w[ids]
tip=[J(f,2)+U(J(f,2)-J(f,1))*[.030,.0245,.0258,.0245,.0215][f] for f in range(5)]
def fields(V,w):
    """finger number, signed distances along the finger from its three joints, dorsal direction dot, lateral"""
    fw=np.stack([w[:,[BI[f'R_Finger{f}{k or ""}'] for k in range(3)]].sum(1) for f in range(5)],1); fi=fw.argmax(1); on=fw.max(1); n=len(V); s=np.zeros((n,3)); dv=np.zeros((n,3)); lat=np.zeros(n); r=np.zeros(n); dd=np.zeros(n)
    for f in range(5):
        m=fi==f; dor=D if f else U(A*.85+D*.42)
        P=[J(f,0),J(f,1),J(f,2),tip[f]]; ax=[U(P[k+1]-P[k]) for k in range(3)]
        for k in range(3): s[m,k]=(V[m]-P[k])@U(ax[max(k-1,0)]+ax[k])
        seg=np.clip((s[m,1]>0).astype(int)+(s[m,2]>0),0,2); 
        for k in range(3):
            q=np.where(m)[0][seg==k]; rel=V[q]-P[k]; rel=rel-np.outer(rel@ax[k],ax[k]); dk=U(dor-ax[k]*(dor@ax[k])); sd=np.cross(ax[k],dk); dd[q]=rel@dk; lat[q]=rel@sd; r[q]=np.linalg.norm(rel,axis=1)
    return fi,on,s,dd,lat,r
# --- uv: back and palm, cut along the sides
o=mesh('h',V,F); n=vnormals(V,tris(o)); fi,on,s,dd,lat,r=fields(V,w); Fq=np.array([f if len(f)==4 else f+[f[2]] for f in F]); c=V[Fq].mean(1); fn=np.cross(V[Fq[:,1]]-V[Fq[:,0]],V[Fq[:,2]]-V[Fq[:,1]]); fn/=np.maximum(np.linalg.norm(fn,axis=1,keepdims=True),1e-9)
dor=np.zeros((len(F),3)); ff=np.array([np.bincount(fi[f]).argmax() if on[f].mean()>.55 else -1 for f in Fq]); dor[:]=D; dor[ff==0]=U(A*.85+D*.42); side=(fn*dor).sum(1)
# thumb base blends between the two directions
wt=w[:,[BI['R_Finger0'],BI['R_Finger01'],BI['R_Finger02']]].sum(1)[Fq].mean(1); dor=D[None]*(1-wt[:,None])+U(A*.85+D*.42)[None]*wt[:,None]; dor/=np.linalg.norm(dor,axis=1,keepdims=True); side=(fn*dor).sum(1); lab=side>-.05
Adj={}; 
for i,f in enumerate(F):
    for a,b_ in zip(f,f[1:]+f[:1]): Adj.setdefault((min(a,b_),max(a,b_)),[]).append(i)
nb_=[[] for _ in F]; [ (nb_[q[0]].append(q[1]),nb_[q[1]].append(q[0])) for q in Adj.values() if len(q)==2]
for _ in range(8): lab=np.array([ (sum(lab[j] for j in nb_[i])+.5*lab[i]+(.6 if side[i]>.25 else -.6 if side[i]<-.35 else 0))>(len(nb_[i])+.5)/2 for i in range(len(F))])
for e in o.data.edges: q=Adj[(min(e.vertices),max(e.vertices))]; e.use_seam=bool(len(q)==2 and lab[q[0]]!=lab[q[1]])
o.data.uv_layers.new(name='uv'); unwrap(o); uv=get_uv(o)
# --- nails: the plate the modeller left on each finger tip
nail=np.zeros(len(F),bool); ar=np.linalg.norm(np.cross(V[Fq[:,2]]-V[Fq[:,0]],V[Fq[:,3]]-V[Fq[:,1]]),axis=1)/2; nailv=np.zeros(len(V))
for f in range(5):
    P2,T=J(f,2),tip[f]; ax=U(T-P2); do=D if f else U(A*.85+D*.42); do=U(do-ax*(do@ax)); q=T-ax*(.0095 if f==0 else .0078 if f<4 else .0062)+do*.006; sel=np.where(ff==f)[0]; cand=sel[(np.linalg.norm(c[sel]-q,axis=1)<(.0085 if f<4 else .0065))&(fn[sel]@do>.7)]; sd=cand[np.argmax(ar[cand])]; st=[sd]; got={sd}; ref=ar[sd]
    while st:
        i=st.pop()
        for j in nb_[i]:
            if j not in got and ar[j]>ref*.42 and fn[j]@do>.55 and np.linalg.norm(c[j]-c[sd])<(.012,.0095,.0095,.0095,.0078)[f]: got.add(j); st.append(j)
    nail[list(got)]=True; print('nail',f,len(got),ref*1e6,np.round(c[list(got)].mean(0)-T,4))
nf=nail.astype(float)
w3=w; V3,F3,w3,uv3=subdiv(V,F,w,uv,3); 
# nail mask on the fine mesh: subdivide a copy that carries it as a weight
nv=np.zeros(len(V)); [nv.__setitem__(i,1) for f,k in zip(F,nail) if k for i in f]; ww=np.zeros((len(V),57)); ww[:,0]=nv; ww[:,1]=1-nv; nm=subdiv(V,F,ww,None,3)[2][:,0]
fi,on,s,dd,lat,r=fields(V3,w3); N3=vnormals(V3,F3); print('fine',len(V3),len(F3))
# --- forms of a man who works with his hands
h=np.zeros(len(V3)); q=V3-Hw; x,a_,d_=q@X,q@A,q@D; finger=smoothstep(.35,.8,on)
h+=finger*(.0004+.0007*gauss(s[:,1],.0055)+.0004*gauss(s[:,2],.0045)-.0004*gauss(s[:,1]-.016,.006)*(dd>0))   # joints wider than the shafts
back=smoothstep(.1,.6,N3@D)
for f in range(1,5): k=J(f,0)+D*.008-X*.001; h+=.0021*gauss(np.linalg.norm((V3-k)-np.outer((V3-k)@D,D),axis=1),.0072)*back; e=curve([Hw+D*.018+A*(.006*(2.5-f))+X*.012,Hw*.5+J(f,0)*.5+D*.016,J(f,0)+D*.012],20); dl,_=polydist(V3-np.outer((V3-Hw)@D,D),e-np.outer((e-Hw)@D,D)); h+=.0011*gauss(dl,.0024)*back
e=curve([Hw+A*.024+D*.01-X*.005,J(0,0)+U(A*.85+D*.42)*.012,J(0,1)+U(A*.85+D*.42)*.01],20); dl,_=polydist(V3,e); h+=.0012*gauss(dl,.0035)
VE=[[(.018,-.010),(.040,-.002),(.058,.006),(.074,.013),(.088,.0165)],[(.012,.012),(.030,.017),(.046,.014),(.058,.006)],[(.046,.014),(.064,.026),(.080,.031)],[(.022,-.026),(.044,-.022),(.062,-.012),(.080,-.0035)],[(.044,-.022),(.062,-.031),(.080,-.0265)],[(-.030,.004),(-.010,.008),(.012,.012)],[(-.045,-.014),(-.015,-.017),(.022,-.026)]]
pl=np.stack([x,a_,0*x],1); vein=np.zeros(len(V3)); 
for i,c_ in enumerate(VE): dl,_=polydist(pl,curve([(p[0],p[1],0) for p in c_],30)); vein=np.maximum(vein,gauss(dl,.0017))
vein*=smoothstep(.15,.65,N3@D)*(1-finger); h+=.0009*vein
h+=.0032*gauss(np.linalg.norm(V3-(Hw-fa*.012-A*.021+D*.016),axis=1),.0075)   # wrist bone
fwid=1-smoothstep(-.02,.03,x); V3=V3+(N3*h[:,None]); cen=Hw+np.outer((V3-Hw)@fa,fa); V3=cen+(V3-cen)*(1+.13*fwid)[:,None]
V3=lap(V3,F3,2,mask=nm<.05); save('hand_fine',v=V3,f=F3,w=w3,uv=uv3,fi=fi,on=on,s=s,dd=dd,lat=lat,r=r,nail=nm,vein=vein,x=x,a=a_,d=d_)
o2=mesh('fine',V3,F3); o2.data.materials.append(mat('c',(.6,.42,.34),.55)); bpy.data.objects.remove(o); studio(); p=J(2,0)
if len(sys.argv)>1: sys.exit()
nm_o=o2
def vw(p,off,dist,f=30): p=np.array(p); return (tuple(p+np.array(off)/np.linalg.norm(off)*dist),tuple(p),f)
sheet('hand2',[vw(p-X*.02,D+X*.2,.42),vw(p-X*.01,-D,.42),vw(p-X*.02,A+D*.3,.42),vw(J(1,2),D+A*.4,.12)],size=(600,600),spp=14)
