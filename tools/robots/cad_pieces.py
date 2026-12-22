# Step 2a: the parts taken from makers' CAD: who sits on which bone, what each solid is made of, how many triangles it may keep.
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from common import *
MAT=dict(shell=0,frame=1,alu=2,steel=3,black=4,rubber=5,nylon=6,glass=7,cable=8,accent=9,battery=10,lamp=11,vest=12,canvas=13,tape=14,wool=15,copper=16,screen=17,wood=18,tarp=19,shell2=20,white=21,carbon=22,label=23,brown=24,glow=25,fabric=26,galv=27,foam=28,red=29,skin=30,paper=31,button=32)
def load(name): return np.load(W+f'out/{name}_clean.npz')
def comps(d,b):
    v,f,c,s=[d[b+'|'+k] for k in 'vfcs']; _,c=np.unique(c,return_inverse=True); return v.copy(),f,c,s
def paint(v,f,c,rule,small='black',base='frame',lim=.024):
    """material of every triangle: small solids are fasteners, the rest follows the list"""
    m=np.full(len(f),MAT[base],np.uint8); n=c.max()+1; e=v[f]; lo=np.full((n,3),9.); hi=-lo
    for k in range(3): np.minimum.at(lo,c,e[:,k]); np.maximum.at(hi,c,e[:,k])
    s=(hi-lo).max(1); m[s[c]<lim]=MAT[small]
    for mat,l in rule.items(): m[np.isin(c,l)]=MAT[mat]
    return m,s
def piece(name,v,f,m,place,tris,dens=1.,**k): return dict(name=name,v=v,f=f,m=np.broadcast_to(np.asarray(m,np.uint8),(len(f),)).copy(),place=place,tris=tris,dens=dens,**k)
FLIP=M(np.diag([-1.,1,1]))
def biped():
    d=load('apollo'); out=[]
    def add(body,bone,tris,rule,mirror=False,dens=1.,skip=(),**k):
        v,f,c,s=comps(d,body); m,size=paint(v,f,c,rule,**k); ok=~np.isin(c,skip); v,f2=prune(v,f[ok]); out.append(piece('biped/'+bone,v,f2,m[ok],[(bone,np.eye(4))]+([(bone.replace('_R','_L'),FLIP)] if mirror else []),tris,dens,small=size[c][ok]<.011,vis=d[body+'|o'][ok]))
    add('torso_link','chest',5600,dict(shell=[481],shell2=[488,489,241,242],nylon=[295,17,3,67,83,201],battery=[2],alu=[88,92,385,497],accent=[14],white=[486]),skip=[0,1])
    add('base_link','pelvis',2600,dict(nylon=[0],alu=[5,6,120,119],accent=[1,2]))
    add('torso_roll_link','waist',700,dict(alu=[7]),base='frame'); add('torso_pitch_link','waist2',350,{},base='alu')
    add('neck_yaw_link','neck',900,dict(frame=[0]),base='alu')
    for b,n,t,r in [('r_shoulder_aa_link','shoulderA_R',200,{}),('r_shoulder_ie_link','shoulderB_R',650,dict(alu=[11])),('r_shoulder_fe_link','upperarm_R',2100,dict(shell=[13],shell2=[14,76],nylon=[0,2],alu=[1,60],accent=[],black=[58])),
        ('r_elbow_fe_link','elbow_R',420,{}),('r_wrist_roll_link','forearm_R',1250,dict(shell=[12],alu=[8,41,42],nylon=[21,18])),('r_wrist_yaw_link','wrist_R',160,{}),
        ('r_hip_ie_link','hipA_R',1000,dict(nylon=[0],alu=[4,22,3])),('r_hip_aa_link','hipB_R',300,{}),('r_hip_fe_link','thigh_R',2100,dict(shell=[1,100],shell2=[],black=[0,160],alu=[17,50,19,20])),
        ('r_knee_fe_link','shin_R',1500,dict(shell=[0],shell2=[111],alu=[19,20])),('r_ankle_ie_link','ankle_R',160,{}),('r_foot_link','foot_R',950,dict(rubber=[5],nylon=[0],shell2=[4],alu=[39]))]: add(b,n,t,r,True)
    # hand: palm on the hand bone; one finger and one thumb shared by all
    v,f,c,s=comps(d,'r_wrist_pitch_link'); m,size=paint(v,f,c,dict(alu=[9],nylon=[47,48]),small='black',base='black'); ok=s<4; vv,ff=prune(v,f[ok]); out.append(piece('biped/hand_R',vv,ff,m[ok],[('hand_R',np.eye(4)),('hand_L',FLIP)],900,1.3,small=size[c][ok]<.006))
    g,tree,files=mjcf('apptronik_apollo','apptronik_apollo.xml'); g=[x for x in g if x['body']=='r_wrist_pitch_link']; at={}
    for k,(a,b) in enumerate([(4,5),(6,7),(8,9),(10,11)]):
        for q,i in enumerate((a,b)): at[f'f{k}{"ab"[q]}']=M(ZUP)@g[i]['m']
    at['ta']=M(ZUP)@g[12]['m']; at['tb']=M(ZUP)@g[13]['m']; J={}
    for q,t in (('a',150),('b',170)):
        fn,sc=files[g[4 if q=='a' else 5]['mesh']]; v,f=read(fn); v=v*np.array(sc); pl=[]
        for k in range(4): m=at[f'f{k}{q}']; pl+=[(f'f{k}{q}_R',m),(f'f{k}{q}_L',FLIP@m)]; J[f'f{k}{q}']=m[:3,3]
        out.append(piece('biped/finger_'+q,v,f,MAT['nylon'] if q=='a' else MAT['rubber'],pl,t,1.5))
    for q,i,t in (('a',12,70),('b',13,120)):
        fn,sc=files[g[i]['mesh']]; v,f=read(fn); v=v*np.array(sc); m=at['t'+q]; out.append(piece('biped/thumb_'+q,v,f,MAT['nylon'] if q=='a' else MAT['rubber'],[(f't{q}_R',m),(f't{q}_L',FLIP@m)],t,1.5)); J['t'+q]=m[:3,3]
    return out,J
def hound():
    """leg of the left front corner, body shells; turned so that it looks along -Z"""
    d=load('anymal'); T=M(np.diag([-1.,1,-1])); out=[]
    def add(body,bone,tris,rule,place,keep=None,skip=(),**k):
        v,f,c,s=comps(d,body); v=v@T[:3,:3].T; m,size=paint(v,f,c,rule,**k); ok=~np.isin(c,skip) if keep is None else np.isin(c,keep); vv,ff=prune(v,f[ok]); out.append(piece('hound/'+bone,vv,ff,m[ok],place,tris,1.,vis=d[body+'|o'][ok]))
    add('base','body',7000,dict(shell=[25,7],shell2=[17,6],nylon=[8,5,4],black=[21,22,23,16]),[('body',np.eye(4))],skip=[13,10,12,11,14,15,19,20,9],base='frame')
    legs=[('FR',1,1),('FL',-1,1),('HR',1,-1),('HL',-1,-1)]
    R=lambda n:[(n+'_'+l,M(np.diag([float(sx),1,float(sz)]))) for l,sx,sz in legs]
    add('RF_HIP','hip',330,dict(alu=[]),R('hip')); add('RF_THIGH','thigh',900,dict(shell=[1],shell2=[0],alu=[2]),R('thigh')); add('RF_SHANK','shank',900,dict(shell2=[0],rubber=[1]),R('shank'),base='frame')
    return out
if __name__=='__main__':
    p,J=biped(); print({k:v.round(3).tolist() for k,v in J.items()}); print(sum(q['tris']*len(q['place']) for q in p)); 
    for q in hound(): v=q['v']; print(q['name'],len(q['f']),v.min(0).round(3),v.max(0).round(3))
