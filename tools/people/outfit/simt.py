# simt.py <name> [levels] : hangs a top on the body and lets it settle with xc. Result in the bind pose -> work/top_<name>.npz
import sys,os,pickle; sys.path.insert(0,sys.path[0]); from garb import *; from xc import *
TOPS=dict(
 wool=dict(off=.0150,hem=.795,cuff=-.006,len=.012,gir=.012,slen=.030,sgir=.0,bend=9e-4,mass=.45,thick=.0065,shear=250.),
 canvas=dict(off=.0135,hem=.835,cuff=-.004,len=.014,gir=.010,slen=.050,sgir=.0,bend=1.8e-4,mass=.30,thick=.005,shear=300.),
 shell=dict(off=.0110,hem=.86,cuff=-.004,len=.008,gir=.004,slen=.040,sgir=-.03,bend=6e-5,mass=.20,thick=.005,shear=80.),
 cold=dict(off=.0240,hem=.86,cuff=-.012,len=.012,gir=.035,slen=.050,sgir=.16,bend=7e-4,mass=.42,thick=.0075,shear=200.,skirt=6),
 flannel=dict(off=.0090,hem=.85,cuff=.002,len=.022,gir=.018,slen=.060,sgir=.0,bend=2.5e-5,mass=.16,thick=.0035,shear=100.),
)
name=sys.argv[1]; C=TOPS[name]; LV=int(sys.argv[2]) if len(sys.argv)>2 else 2; POSE='ready'
reset(); B=base(); b=B['bones']; px=load('proxy'); GV,GF,I=top(B,off=C['off'],hem=C['hem'],cuff=C['cuff']); GV,GF,I=skirt(GV,GF,I,C['skirt']) if 'skirt' in C else (GV,GF,I); gw=surf_weights(GV,B,smooth_it=14 if 'skirt' in C else 5,F=GF); M=posemats(POSE); GQ=[list(f) for f in GF]
bp=skin(px['v'],px['w'],M); o=mesh('b',bp,px['f']); bn=vnormals(bp,px['f']); bpy.data.objects.remove(o); body=(bp,bn)
def rest_of(V):
    R=V.copy(); zb=.985; Sx=np.abs(V[:,0]); R[:,2]=zb+(R[:,2]-zb)*np.where(R[:,2]>zb,1+C['len']*.7,1.0); sl=np.zeros(len(V))
    for s in 'LR':
        sg=-1 if s=='L' else 1; S,H=b[s+'_UpperArm'],b[s+'_Hand']; ax=(H-S)/np.linalg.norm(H-S); k=(V[:,0]*sg>0)*smoothstep(.17,.25,V[:,0]*sg); t=(V-S)@ax; R+=ax[None]*(np.clip(t,0,None)*k*C['slen'])[:,None]; c=S+np.outer(t,ax); taper=1-.6*smoothstep(.40,.50,t); R+=(V-c)*(k*C['sgir']*taper)[:,None]; sl=np.maximum(sl,k)
    R[:,:2]+=V[:,:2]*((1-smoothstep(.17,.23,Sx))*C['gir'])[:,None]; return R,sl
V=GV; F=GQ; w=gw; X=None; R=None
from bake import subdiv, weights
def cc(V,F,name='q',w=None):
    o=mesh(name,V,F,None,w); m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=1; m.boundary_smooth='ALL'; apply_mods(o); r=verts(o),faces(o),(weights(o) if w is not None else None); bpy.data.objects.remove(o); return r
nk0=cKDTree(GV[np.array(I['neck'])])
for lv in range(0,LV+1):
    if lv==0: F2=F; X=skin(V,w,M)
    else: X,F2,_=cc(X,F); V,_,w=cc(V,F,'r',w)
    F=F2; R,sl=rest_of(V); Tq=np.array([f if len(f)==4 else list(f)+[f[2]] for f in F]); T=np.r_[Tq[:,[0,1,2]],Tq[:,[0,2,3]]]; T=T[(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2])]
    Hx=skin(V-vnormals(V,T)*0,w,M) # where the pattern hangs if it follows the body
    z=V[:,2]; zb=.985; dn=nk0.query(V)[0]; pin=1-smoothstep(.010,.045,dn); belt=np.exp(-((z-zb)/.016)**4)*(sl<.3)*(0 if 'skirt' in C else 1)
    n=vnormals(V,T); Tg=skin(V-n*(belt*.005)[:,None],w,M); pull=.35*pin+.10*belt
    for s in 'LR':
        sg=-1 if s=='L' else 1; d=(b[s+'_Hand']-b[s+'_Forearm']); d/=np.linalg.norm(d); e=b[s+'_Hand']-d*C['cuff']; t=(V-e)@d; k=(V[:,0]*sg>.35); pull=np.maximum(pull,.25*k*(1-smoothstep(.030,.046,np.abs(t+.018))))
    # the envelope that vests and straps are cut for: a very soft hold near the pattern on the upper body
    env=(sl<.5)*smoothstep(1.02,1.08,z)*(1-smoothstep(1.44,1.50,z)); pull=np.maximum(pull,(.0008*env+.0002*(sl<.5)+.0012*(sl>=.5))*(1 if lv else 2))
    c=Cloth(R,F,bend=C['bend'],shear=C['shear'],mass=C['mass']); st=(400,300,160,60)[lv]; X=X+np.random.default_rng(lv).normal(size=X.shape)*(1e-3,1e-4,5e-5,2e-5)[lv]
    X=c.run(X,body,st,10,dt=1/600,pin=None,pull=pull,target=Tg,thick=C['thick'],mu=(.05,.15,.3,.4)[lv],damp=.985,selfr=(.0,.009,.0065,.004)[lv],log=f'level {lv}'); L_=np.linalg.norm(X[c.I]-X[c.J],axis=1)/c.L; print('  strain',[np.percentile(L_[c.kind==k],(5,50,95)).round(3).tolist() for k in (0,1,2)],'fast at',V[c.speed>np.percentile(c.speed,95)].mean(0).round(2),flush=True)
Hb=skin(X,w,M,True); save('top_'+name,v=Hb,f=Tq,w=w,b0=V,rest=R,posed=X,neck=np.array(I['neck']),hem=np.array(I['hem']),gv=GV); pickle.dump((GV,GF,I),open(f'{W}/top_{name}.pkl','wb')); print('saved',flush=True)
if 'norender' not in sys.argv:
    studio(); o=mesh('j',X,F); c=mesh('body',bp,px['f']); o.data.materials.append(mat('c',(.33,.29,.2))); c.data.materials.append(mat('e',(.6,.45,.4))); q=mesh('bind',Hb+[1.3,0,0],F); q.data.materials.append(o.data.materials[0])
    for x in (o,q): m=x.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=1; x.data.polygons.foreach_set('use_smooth',np.ones(len(x.data.polygons),bool))
    sheet('sim_'+name,[((0,-1.9,1.35),(0,0,1.18),32),((1.2,1.5,1.4),(0,0,1.2),30),((1.3,-1.9,1.35),(1.3,0,1.18),38),((-.7,.9,1.35),(-.12,.1,1.2),36)],size=(560,560),spp=5,cols=2)
