# pv.py <out> <viewset> <spp> <px> <piece[,piece]> [pose]
import sys; sys.path.insert(0,sys.path[0]); from bake import *
out,vs,spp,px,names=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),sys.argv[5].split(','); pose=sys.argv[6] if len(sys.argv)>6 and sys.argv[6]!='-' else None; lod=int(sys.argv[7]) if len(sys.argv)>7 else 0
reset(); studio(); B=base(); b=B['bones']; FR=load('hand_base')['frame']; X,A,D=FR.T; J=b['R_Finger2']; [preview(n,pose,lod) for n in names]
def vw(p,off,dist,f=30): p=np.array(p,float); return (tuple(p+np.array(off)/np.linalg.norm(off)*dist),tuple(p),f)
if pose: M=posemats(pose); jp=lambda n:(M[BI[n]]@np.r_[b[n],1])[:3]
else: jp=lambda n:b[n]
V={'hand':[vw(J-X*.03,D+X*.2,.46),vw(J-X*.02,-D,.46),vw(J-X*.03,A+D*.3,.46),vw(b['R_Finger1']+X*.004,D+A*.4,.2)],
 'top':[((0,-2.1,1.35),(0,0,1.17),30),((1.3,1.5,1.45),(0,0,1.2),32),((0,1.9,1.35),(0,0,1.2),30),((.9,-.75,1.6),(.2,0,1.25),30)],
 'full':[((0,-3.2,1.2),(0,0,.93),36),((2.1,2.3,1.3),(0,0,.93),36),((0,3.2,1.2),(0,0,.93),36),((-2.3,-2.1,1.4),(0,0,.93),36)],
 'legs':[((0,-2.2,.7),(0,0,.52),32),((1.5,1.7,.8),(0,0,.52),32),((.55,.75,.25),(.1,.03,.08),32),((.6,-.4,.3),(.12,.03,.09),32)],
 'head':[((0,-1.1,1.72),(0,.0,1.66),28),((.75,.8,1.72),(0,.02,1.66),28),((0,1.1,1.68),(0,0,1.66),28),((1.1,0,1.7),(0,0,1.66),28)],
 'fp':[(tuple(jp('Head')+[0,.10,.09]),tuple(jp('Head')+[.05,.6,-.18]),75),(tuple(jp('Head')+[0,.10,.09]),tuple(jp('Head')+[0,.35,-.6]),75)]}[vs]
sheet(out,V,size=(px,px),spp=spp,cols=2 if len(V)>2 else 2)
