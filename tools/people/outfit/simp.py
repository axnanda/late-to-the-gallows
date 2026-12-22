# simp.py <name> [render] : trousers, settled standing. -> work/legs_<name>.npz/.pkl
import sys,os,pickle; sys.path.insert(0,sys.path[0]); from garb import *; from xc import *
from bake import weights
LEG=dict(canvas=dict(off=.0135,ankle=.082,len=.060,gir=.045,bend=1.3e-4,mass=.34,thick=.006,shear=260.,ck=.013),
 wool=dict(off=.0175,ankle=.080,len=.045,gir=.05,bend=4e-4,mass=.48,thick=.007,shear=250.,ck=.014),
 softshell=dict(off=.0095,ankle=.088,len=.045,gir=.02,bend=5e-5,mass=.24,thick=.0055,shear=90.,ck=.012))
name=sys.argv[1]; C=LEG[name]; reset(); B=base(); b=B['bones']; px=load('proxy'); GV,GF,I=pants(B,off=C['off'],ankle=C['ankle'],waist=1.005); w=surf_weights(GV,B,smooth_it=6,F=GF); M=posemats('relax')
bp=skin(px['v'],px['w'],M); bn=vnormals(bp,px['f']); body=(bp,bn)
def rest_of(V):
    R=V.copy(); z=V[:,2]; R[:,2]=.98-(.98-z)*np.where(z<.98,1+C['len'],1.); k=smoothstep(.98,.80,z); 
    for s in 'LR':
        g=-1 if s=='L' else 1; m=(V[:,0]*g>=0); a,e,h=(b[s+x] for x in('_Thigh','_Calf','_Foot')); t=np.clip((a[2]-z)/(a[2]-h[2]),0,1); c=a+(h-a)*t[:,None]; leg=smoothstep(.86,.72,z)*m; R[:,:2]+=((V-c)*(leg*C['gir'])[:,None])[:,:2]
    return R
def cc(V,F,w=None):
    o=mesh('q',V,F,None,w); m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=1; m.boundary_smooth='ALL'; apply_mods(o); r=verts(o),faces(o),(weights(o) if w is not None else None); bpy.data.objects.remove(o); return r
V=GV; F=[list(f) for f in GF]
for lv in range(3):
    if lv==0: X=skin(V,w,M)
    else: X,F2,_=cc(X,F); V,_,w=cc(V,F,w); F=F2
    R=rest_of(V); Tq=np.array([f if len(f)==4 else list(f)+[f[2]] for f in F]); z=V[:,2]; Tg=skin(V,w,M); pull=.35*smoothstep(.955,.985,z); pull=np.maximum(pull,.03*smoothstep(C['ankle']+.018,C['ankle'],z)); pull=np.maximum(pull,.0004*(1 if lv else 2)); th=C['thick']+C['ck']*smoothstep(.36,.28,z)
    c=Cloth(R,F,bend=C['bend'],shear=C['shear'],mass=C['mass']); X=X+np.random.default_rng(lv).normal(size=X.shape)*(1e-3,1e-4,5e-5)[lv]; X=c.run(X,body,(400,300,160)[lv],10,dt=1/600,pull=pull,target=Tg,thick=th,mu=(.05,.15,.3)[lv],selfr=(0,.008,.0055)[lv],log=f'level {lv}')
Hb=skin(X,w,M,True); save('legs_'+name,v=Hb,f=Tq,w=w,b0=V,posed=X); pickle.dump((GV,GF,I),open(f'{W}/legs_{name}.pkl','wb')); print('saved',len(V),flush=True)
if 'render' in sys.argv:
    studio(); o=mesh('j',X,F); c=mesh('body',bp,px['f']); o.data.materials.append(mat('c',(.33,.29,.2))); c.data.materials.append(mat('e',(.6,.45,.4))); m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=1; o.data.polygons.foreach_set('use_smooth',np.ones(len(o.data.polygons),bool)); sheet('siml_'+name,[((0,2.2,.7),(0,0,.52),32),((1.6,-1.5,.8),(0,0,.52),32)],size=(560,620),spp=5,cols=2)
