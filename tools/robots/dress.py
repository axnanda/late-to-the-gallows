# Step 2c: what the people here hang on the humanoids. Output: pieces with their own pattern coordinates (stripes, seams, pockets are painted by them).
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from cloth import *; from cad_pieces import biped,MAT,piece
def body(names):
    p,J=biped(); P=[]
    for q in p:
        for b,T in q['place']:
            if b in names: w=q['v']@T[:3,:3].T+T[:3,3]; P.append((w,q['f'][:,::-1] if np.linalg.det(T[:3,:3])<0 else q['f']))
    from kit import rbox
    for x in(-.15,.15): v,f=rbox((.15,.05,.17),.02); P.append((v+np.array([x,1.462,.015]),f))
    return join(P)
def tabard(sh,arm,chest,hem_f,hem_b,neck_w,neck_f,neck_b,drop,flare=0.,ragged=0.):
    """outline of vest/coat laid flat; s>0 is the front (towards -Z); half widths"""
    side=lambda sg,hem:[(sh,sg*.0),(sh*.97,sg*arm*.45),(chest*.86,sg*arm*.86),(chest,sg*arm),(chest+flare,sg*hem)]
    R=side(1,hem_f)[::-1]+side(-1,hem_b)[1:]; L=[(-x,y) for x,y in R[::-1]]; o=np.array(R+L)[::-1]
    if ragged: r=np.random.default_rng(3); o=resample(o,.03); o=o+r.normal(0,ragged,o.shape)*(np.abs(o[:,1:2])<arm)
    a=np.linspace(0,2*np.pi,28,endpoint=False); hole=np.stack([neck_w*np.cos(a),np.where(np.sin(a)>0,neck_f,neck_b)*np.sin(a)],1); return o,hole
def garment(name,o,hole,S,y0,z0,sew_from=None,step=.0135,steps=300,curl=0,fold=0,mats='vest',sidegap=0.,belt=None,**k):
    P,T=cut(o,[hole],step); x0=np.c_[P[:,0],np.full(len(P),y0)-np.abs(P[:,1])*.12,z0-P[:,1]]; x0[:,1]+=np.random.default_rng(2).normal(0,.002,len(P)); sew=[]
    if sew_from is not None:   # side seams: front and back edge meet
        t=cKDTree(P); f=np.flatnonzero(P[:,1]>sew_from); ed=np.zeros(len(P),bool); e,b=edges_of(P,T); E=np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1); u,c=np.unique(E,axis=0,return_counts=True); ed[u[c==1]]=True
        for i in f:
            if ed[i] and abs(P[i,0])>.12 and P[i,1]<o[:,1].max()-.02:
                d,j=t.query([P[i,0],-P[i,1]]); 
                if d<step*1.2: sew.append((i,j))
    b=np.zeros(len(P)) if belt is None else np.where(np.abs(np.abs(P[:,1])-belt[0])<belt[1],belt[2],0.); k1=dict(k); x=drape(P,T,x0,S,sew,sidegap,steps,belt=b,**k1); return x,T,P
def main():
    B=body({'chest','waist','waist2','pelvis','shoulderA_R','shoulderA_L','shoulderB_R','shoulderB_L'}); S=sdf(*B,close=.05); A=body({'chest','waist','waist2','pelvis','shoulderA_R','shoulderA_L','shoulderB_R','shoulderB_L','upperarm_R','upperarm_L','elbow_R','elbow_L','thigh_R','thigh_L','forearm_R','forearm_L','neck'}); S2=sdf(*body({'chest','waist','waist2','pelvis','shoulderA_R','shoulderA_L','shoulderB_R','shoulderB_L','upperarm_R','upperarm_L','elbow_R','elbow_L'}),close=.045); out={}
    o,h=tabard(.185,.33,.375,.575,.59,.088,.10,.085,.0,.01); out['vest']=garment('vest',o,h,S,1.60,.03,.35,mats='vest',bend=.07,crumple=.03,belt=(.47,.008,.03),steps=420,g=5.,it=20)
    o,h=tabard(.20,.31,.41,.73,.74,.10,.11,.09,.0,.03,.006); out['coat']=garment('coat',o,h,S,1.60,.03,.33,bend=.22,crumple=.05,belt=(.52,.01,.012),steps=420,g=5.,it=20)
    q=.52; o=resample([(-q,-q-.06),(q,-q),(q+.02,q-.1),(-q+.03,q-.06)],.2)[::1]; a=np.linspace(0,2*np.pi,24,endpoint=False); h=np.stack([.088*np.cos(a),.10*np.sin(a)],1); c,s=np.cos(.35),np.sin(.35); o=o@np.array([[c,s],[-s,c]]); out['poncho']=garment('poncho',o,h,S2,1.60,.02,None,bend=.3,crumple=.02,steps=460,g=3.5,it=24,fric=.4)
    d={}
    for k,(x,T,P) in out.items(): d[k+'|x']=x; d[k+'|t']=T; d[k+'|p']=P; print(k,len(x),x.min(0).round(2),x.max(0).round(2))
    np.savez(W+'out/dress.npz',**d); from cad_pieces import biped as bp; p,J=bp(); P=[];K=[]
    for q in p:
        for b,M_ in q['place']: P.append((q['v']@M_[:3,:3].T+M_[:3,3],q['f'][:,::-1] if np.linalg.det(M_[:3,:3])<0 else q['f'])); K.append(np.full((len(q['f']),3),.25))
    v,f=join(P); K=np.concatenate(K)
    for k,col in (('vest',(.75,.75,.05)),('coat',(.35,.22,.1)),('poncho',(.1,.25,.55))):
        x,T,_=out[k]; x,T=loop(x,T)[:2]; n=fnormal(x,T)[0]; vv=np.r_[v,x,x-0*x]; ff=np.r_[f,T+len(v),T[:,::-1]+len(v)+len(x)]; C=np.r_[K,np.tile(col,(2*len(T),1))]
        for i,e in enumerate([(1.3,1.7,-1.9),(-1.2,1.6,1.9)]): shot(W+f'out/d_{k}{i}.jpg',vv,ff,C,eye=e,at=(0,1.15,0),fov=30,w=520,h=640,ao=6,deg=60)
if __name__=='__main__': main()
