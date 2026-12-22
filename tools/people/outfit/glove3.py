# tactical gloves: stretch back, moulded knuckles, suede palm, strap at the wrist
import sys; sys.path.insert(0,sys.path[0]); from handlib import *
reset(); G=Glove(24); x,a_=G.x,G.a; V0=G.V0; F0=G.F0; s=G.s; f=G.fi; fin=G.fin; Vb=G.V; mm=1e-3
box=lambda u,v,hu,hv,r: np.hypot(np.maximum(np.abs(u)-hu+r,0),np.maximum(np.abs(v)-hv+r,0))-r+np.minimum(np.maximum(np.abs(u)-hu+r,np.abs(v)-hv+r),0)
pad=np.full(len(V0),9.); seg=np.full(len(V0),9.); u_=lambda v:v/np.linalg.norm(v)
for k in range(1,5):
    J=b[f'R_Finger{k}']; d=u_(b[f'R_Finger{k}1']-J)*.55+X*.45; d=u_(d-D*(d@D)); l=np.cross(D,d); q=V0-J; uu,vv=q@d,q@l; e=box(uu+.001,vv,.0095,.0082,.0045); e=np.where(q@D>-.002,e,9); pad=np.minimum(pad,e)
    m=(f==k)&(G.on>.6); e=box(s[:,0]-.0215,G.lat,.0052,.0058,.003); seg=np.where(m&(G.cos>.2),np.minimum(seg,e),seg); L2=np.linalg.norm(b[f'R_Finger{k}2']-b[f'R_Finger{k}1']); e=box(s[:,1]-L2*.52,G.lat,L2*.22,.0050,.0028); seg=np.where(m&(G.cos>.2),np.minimum(seg,e),seg)
m=(f==0)&(G.on>.5); e=box(s[:,1]-.014,G.lat,.006,.0062,.003); seg=np.where(m&(G.cos>.2),np.minimum(seg,e),seg)
pu=smoothstep(.6*mm,-1.6*mm,pad); su=smoothstep(.5*mm,-1.0*mm,seg); ang=np.arctan2((V0-Hw)@A,(V0-Hw)@D); st=smoothstep(-.0305,-.0295,x)*smoothstep(-.0075,-.0085,x); tab=st*smoothstep(-.62,-.58,ang)*smoothstep(1.32,1.28,ang)
wr=smoothstep(.012,-.004,x); h=1.5*mm+.62*G.folds(.72)*(1-pu)*(1-.6*st)+2.5*mm*pu-.55*mm*smoothstep(.8*mm,.3*mm,np.abs(np.where(pad<-1.2*mm,(pad+3.2*mm),9)))*pu+.95*mm*su+st*1.3*mm+tab*1.1*mm+wr*(1-st)*(.6*mm*np.sin(x*380+noise(V0,30,2,11)*4)*smoothstep(-.02,-.036,x)+1.4*mm*smoothstep(-.01,-.05,x))
V1=lap(Vb+G.n*h[:,None],F0,1); Vg,Fg,uvg,wg,src=G.cut(V1,x>-.056); lp=max(loops(Fg,len(Vg)),key=len); Vg=G.even(Vg,Fg,lp,Hw-fa*.057,fa); q=1.2*mm
Vh,Fh,uvh,wh,sr=hem(Vg,Fg,uvg,wg,lp,[(.35*q,.45*q),(.0,.95*q),(-.8*q,1.1*q),(-1.6*q,.8*q),(-1.8*q,-.2*q),(-1.8*q,-4*mm),(-1.9*q,-14*mm)]); idx=src[sr]
P=Piece('hands-tac',(2048,1024)); P.add(Vh,Fh,uvh,wh,detail=4,tag='glove'); P.build(rays=64,aod=.04,pad=8); g=HF(P,idx); p=P.P; sdm=P.feat(G.sd[idx]); F_=lambda a:P.feat(a[idx]); pd,sg,stm,tb,lb=F_(np.minimum(pad,.02)),F_(np.minimum(seg,.02)),F_(st),F_(tab),F_(G.lab); cv=P.feat(convex(Vh,Fh,10)); hemm=P.feat(np.r_[np.zeros(len(Vg)),np.ones(len(Vh)-len(Vg))]); uvm=P.uvmap
palm=smoothstep(.02,-.02,lb)*(1-smoothstep(.3,.6,stm)); pads=smoothstep(.3*mm,-.3*mm,pd); segs=smoothstep(.3*mm,-.3*mm,sg); along=np.where(g.on>.5,g.s[...,0],g.x); n1,n2,n3=noise(p,60,3,21),noise(p,300,3,22),noise(p,1500,2,23)
hh=.35*mm*np.exp(-(sdm/(1.0*mm))**2)-.3*mm*np.exp(-(sdm/(.3*mm))**2); a1,b1=stitch(sdm,along,2.2*mm,2.4*mm,1.7*mm,.24*mm); k=(1-pads)*(1-smoothstep(.2,.5,stm)); th=a1*k; hh+=b1*k
for ed,off in ((pd,.9*mm),(sg,.8*mm)): a1,b1=stitch(ed,np.where(g.on>.5,g.s[...,0]+g.lat,g.x+g.a),off,2.4*mm,1.7*mm,.22*mm); th=np.maximum(th,a1*(ed<.01)*(1-pads)); hh+=b1*(ed<.01)*(1-pads)
# palm reinforcement
hp=np.stack([g.x,g.a,0*g.x],-1); pe=np.where(g.pm>.2,box(g.x-.062,g.a,.017,.036,.01),.05); rp=smoothstep(.2*mm,-.2*mm,pe)*g.pm; hh+=.35*mm*rp; a1,b1=stitch(-pe,g.x+g.a,1.6*mm,2.4*mm,1.7*mm,.24*mm); th=np.maximum(th,a1*rp); hh+=b1*rp
br=.5+.5*np.sin(uvm[...,0]*2*np.pi/(1.25*mm))*np.sin(uvm[...,1]*2*np.pi/(1.25*mm)); hh+=(1-palm)*(1-pads)*(1-segs)*.07*mm*br+palm*.05*mm*n2+pads*.02*mm*n3; loopv=worley(p,1100,3)[0]; hh+=stm*(1-tb)*.18*mm*loopv+tb*.05*mm*br
cl_back,cl_palm,cl_pad,cl_seg,cl_st=S(66,68,64),S(92,82,66),S(38,39,39),S(54,56,53),S(44,45,44); col=np.broadcast_to(cl_back,p.shape); col=mix(col,cl_palm,palm); col=mix(col,S(70,63,52),rp*.9); col=mix(col,cl_seg,segs); col=mix(col,cl_pad,pads); col=mix(col,cl_st,smoothstep(.2,.6,stm)); col=mix(col,S(34,35,35),smoothstep(-.049,-.052,g.x))
wear=np.clip(smoothstep(.05*mm,.5*mm,cv),0,1)*smoothstep(-.4,.4,n1+.4*n2+.1); col=mix(col,col*1.7+.01,wear*(.35+.2*pads)); col=mix(col,S(110,104,90),th*.6); gr=smoothstep(.0,.6,noise(p,38,4,33)+.2*palm); col=mix(col,S(66,54,40),.38*gr); col=col*(1+.05*n3+.07*n2+(1-palm)*(1-pads)*.12*(br-.5))[...,None]*mix(np.ones(3)*.34,np.ones(3),np.clip(P.ao,0,1)**1.2)
rough=np.clip(.86-.28*pads-.14*segs+.06*n2+.08*gr-.10*wear,.4,.95)
P.finish(col,hh,rough,12500,lods=(.24,.07),mirror=[0],err=(.003,.012,.03))
