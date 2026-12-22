# Step H1: MakeHuman hand moved onto the game's finger bones (right hand, bind pose) -> hand_base.npz
import sys; sys.path.insert(0,sys.path[0]); from mh import *
reset(); V,F,FT,UV,G,J,w,sk=mhload([('caucasian-male-young',1),('universal-male-young-maxmuscle-averageweight',.8),('universal-male-young-averagemuscle-averageweight',.2),('r-hand-fingers-diameter-incr',.35)])
B=base(); b=B['bones']; U=lambda x:x/np.linalg.norm(x)
names=['Hand','Forearm']+[f'f{f}{k}' for f in range(5) for k in range(3)]
mj={'Hand':J['wrist.R____head'],'Forearm':J['lowerarm01.R____head']}; rj={'Hand':b['R_Hand'],'Forearm':b['R_Forearm']}
for f in range(5):
    for k in range(3): mj[f'f{f}{k}']=J[f'finger{f+1}-{k+1}.R____head']; rj[f'f{f}{k}']=b[f'R_Finger{f}{k or ""}']
    mj[f'f{f}3']=J[f'finger{f+1}-3.R____tail']
for f in range(5): print(f,[round(np.linalg.norm(mj[f'f{f}{k+1}']-mj[f'f{f}{k}']),4) for k in range(3)],[round(np.linalg.norm(rj[f'f{f}{k+1}']-rj[f'f{f}{k}']),4) for k in range(2)], 'palm',round(np.linalg.norm(mj[f'f{f}0']-mj['Hand']),4),round(np.linalg.norm(rj[f'f{f}0']-rj['Hand']),4))
# RB finger tips from its mesh
F_=B['f']; hv=np.where(B['w'][:,[BI['R_Finger%d2'%f] for f in range(5)]].sum(1)>.5)[0]
for f in range(5):
    i=np.where(B['w'][:,BI['R_Finger%d2'%f]]>.5)[0]; a=rj[f'f{f}2']; d=U(a-rj[f'f{f}1']); print('tip',f,((B['v'][i]-a)@d).max().round(4))
def minrot(a,b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
def frame(h,i,m,p): d=U(m-h); a=i-p; a=U(a-d*(a@d)); return np.stack([d,a,np.cross(d,a)],1)
FM=frame(mj['Hand'],mj['f10'],mj['f20'],mj['f40']); FR=frame(rj['Hand'],rj['f10'],rj['f20'],rj['f40']); RH=FR@FM.T
s1=np.linalg.norm(rj['f20']-rj['Hand'])/np.linalg.norm(mj['f20']-mj['Hand']); s2=np.linalg.norm(rj['f10']-rj['f40'])/np.linalg.norm(mj['f10']-mj['f40']); s3=.93; print('palm scale',s1,s2,s3)
X={}  # bone -> (A, origin m, origin r)
X['Hand']=(FR@np.diag([s1,s2,s3])@FM.T,mj['Hand'],rj['Hand'])
dm,dr=mj['Hand']-mj['Forearm'],rj['Hand']-rj['Forearm']; Rf=minrot(RH@U(dm),U(dr))@RH; ax=U(dm); sf=np.linalg.norm(dr)/np.linalg.norm(dm); P=np.outer(ax,ax); X['Forearm']=(Rf@(P*sf+(np.eye(3)-P)*.93),mj['Hand'],rj['Hand']); print('forearm len scale',sf)
tipL=[.030,.0245,.0258,.0245,.0215]; rad=[.98,.98,.97,.97,1.02]
for f in range(5):
    for k in range(3):
        d=mj[f'f{f}{k+1}']-mj[f'f{f}{k}']; e=rj[f'f{f}{k+1}']-rj[f'f{f}{k}'] if k<2 else U(rj[f'f{f}2']-rj[f'f{f}1'])*tipL[f]
        R=minrot(RH@U(d),U(e))@RH; a=U(d); P=np.outer(a,a); X[f'f{f}{k}']=(R@(P*(np.linalg.norm(e)/np.linalg.norm(d))+(np.eye(3)-P)*rad[f]),mj[f'f{f}{k}'],rj[f'f{f}{k}'])
# weights
def bone(k):
    if k.startswith('finger'): a,c=k[6:-2].split('-'); return f'f{int(a)-1}{int(c)-1}'
    if k.startswith('metacarpal') or k.startswith('wrist'): return 'Hand'
    if k.startswith('lowerarm'): return 'Forearm'
    if k.startswith('upperarm'): return 'Forearm'
WW=np.zeros((len(V),len(names)))
for k,l in w.items():
    if not k.endswith('.R'): continue
    n=bone(k)
    if n: 
        for i,x in l: WW[int(i),names.index(n)]+=x
tot=WW.sum(1); 
t=((V-mj['Hand'])@U(dm)); keep=(tot>.35)&(t>-.215)
bf=[f for f,g in zip(F,G) if g=='body' and all(keep[i] for i in f)]; bt=[ft for f,ft,g in zip(F,FT,G) if g=='body' and all(keep[i] for i in f)]
ids=sorted({i for f in bf for i in f}); mp={a:i for i,a in enumerate(ids)}; bf=[[mp[i] for i in f] for f in bf]; WW=WW[ids]; WW/=WW.sum(1,keepdims=True); V0=V[ids]
# move with softened weights so the warp has no kinks
Ws=lap(WW,bf,3); out=np.zeros_like(V0)
for i,n in enumerate(names): A,o,r=X[n]; out+=Ws[:,i:i+1]*((V0-o)@A.T+r)
uv=np.array([[UV[i] for i in f] for f in bt])
wid=lambda f,j: None
def width(p,ax,r=.012): 
    i=np.where(np.abs((out-p)@ax)<r*.35)[0]; i=i[np.linalg.norm(out[i]-p,axis=1)<.03]; q=out[i]-p; q=q-np.outer(q@ax,ax); _,s,vt=np.linalg.svd(q-q.mean(0)); return np.ptp(q@vt[0]),np.ptp(q@vt[1])
for f in range(5): print('finger',f,[tuple(np.round(np.array(width(rj[f'f{f}{k}'],U(rj[f'f{f}{k}']-rj[f'f{f}{k-1}'])))*1000,1)) for k in (1,2)])
kn=[rj[f'f{f}0'] for f in (1,4)]; i=np.where(np.abs((out-(kn[0]+kn[1])/2)@FR[:,0])<.012)[0]; print('knuckle breadth',np.ptp((out@FR[:,1])[i]),'depth',np.ptp((out@FR[:,2])[i])); i=np.where(np.abs((out-rj['Hand'])@U(dr))<.01)[0]; q=out[i]; _,s,vt=np.linalg.svd(q-q.mean(0)); print('wrist',np.ptp(q@vt[0]),np.ptp(q@vt[1]))
W57=np.zeros((len(out),57)); 
for i,n in enumerate(names): W57[:,BI[{'Hand':'R_Hand','Forearm':'R_Forearm'}.get(n) or f'R_Finger{n[1]}{["","1","2"][int(n[2])]}']]=WW[:,i]
save('hand_base',v=out,f=np.array(bf),uv=uv,w=W57,frame=FR); print(len(out),len(bf))
o=mesh('h',out,bf); m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=2; o.data.materials.append(mat('c',(.6,.42,.34),.6)); studio(); c=rj['f20']
r=mesh('rb',B['v']+[.35,0,0],B['f']); r.data.materials.append(o.data.materials[0]); D=FR[:,2]; 
def vw(off,dist=.42,c=c): return (tuple(c+np.array(off)*dist),tuple(c-FR[:,0]*.03),30)
sheet('hand1',[vw(D),vw(-D),vw(FR[:,1]),vw(D*.6+FR[:,1]*.6-FR[:,0]*.4)],size=(600,600),spp=12)
