# leather work gloves
import sys; sys.path.insert(0,sys.path[0]); from handlib import *
reset(); G=Glove(); x=G.x; V0=G.V0; F0=G.F0
wr=smoothstep(.012,-.004,x); f3=np.sin(x*420+noise(V0,38,2,11)*5.5); h=2.1*mm+.7*mm*gauss(G.s[:,2]-.018,.008)*G.fin+G.folds()+wr*(.75*mm*f3*smoothstep(-.045,-.025,x)+1.2*mm*smoothstep(-.01,-.05,x)+.5*mm*noise(V0,60,2,4))-1.35*mm*gauss(x+.012,.0035)*wr
V1=lap(G.V+G.n*h[:,None],F0,2); Vg,Fg,uvg,wg,src=G.cut(V1,x>-.056); lp=max(loops(Fg,len(Vg)),key=len); Vg=G.even(Vg,Fg,lp,Hw-fa*.057,fa); q=1.1*mm; sd=G.sd
Vh,Fh,uvh,wh,sr=hem(Vg,Fg,uvg,wg,lp,[(.35*q,.45*q),(.0,.95*q),(-.8*q,1.1*q),(-1.6*q,.8*q),(-1.8*q,-.2*q),(-1.8*q,-4*mm),(-1.9*q,-14*mm)]); idx=src[sr]
P=Piece('hands-leather',(2048,1024)); P.add(Vh,Fh,uvh,wh,detail=3,tag='glove'); P.build(rays=64,aod=.04,pad=8); g=HF(P,idx); p=P.P; N=P.N; sdm=P.feat(sd[idx]); cv=P.feat(convex(Vh,Fh,10)); cv2_=P.feat(convex(Vh,Fh,60)); ishem=P.feat(np.r_[np.zeros(len(Vg)),np.ones(len(Vh)-len(Vg))]); uvm=P.uvmap
along=np.where(g.on>.5,g.s[...,0],g.x); cufd=g.x+.057
L1=rel(scan('fabric_leather_02',uvm+[.05,.02],.42,crop=(.41,.99))); hgt=0
# welts and stitching
welt=np.exp(-(sdm/(1.15*mm))**2); hh=.55*mm*welt-.38*mm*np.exp(-((sdm-2.0*mm)/(.55*mm))**2)-.25*mm*np.exp(-(sdm/(.28*mm))**2); st,sh=stitch(sdm,along,2.9*mm,2.7*mm,1.8*mm,.26*mm); hh+=sh
# three lines of thread down the back, hem line round the cuff
points=np.zeros_like(st)
for f in (1,2,3):
    e=np.stack([Hw+X*.028+A*(.0095*(2-f)),Hw*.45+(b[f'R_Finger{f}']*.5+b[f'R_Finger{f+1}']*.5)*.55,b[f'R_Finger{f}']*.5+b[f'R_Finger{f+1}']*.5-X*.012]); e=e-np.outer((e-Hw)@D,D); q=p-((p-Hw)@D)[...,None]*D; dl,al=polydist(q,curve(e,24)); m=g.bk*(al>.001)*(al<.0505); hh-=m*.45*mm*np.exp(-(dl/(1.5*mm))**2); hh+=m*.35*mm*np.exp(-(dl/(.5*mm))**2); a1,b1=stitch(dl,al,0*mm,2.6*mm,1.7*mm,.3*mm); st=np.maximum(st,a1*m); hh+=b1*m
a1,b1=stitch(np.abs(cufd-.0065),np.arctan2((p-Hw)@A,(p-Hw)@D)*.034,0,2.7*mm,1.8*mm,.26*mm); m=(g.x<-.03)*(1-ishem); st=np.maximum(st,a1*m); hh+=b1*m; hh-=m*.3*mm*np.exp(-((cufd-.0078)/(.5*mm))**2)
# grain and scuffs
n1,n2,n3=noise(p,60,3,21),noise(p,300,3,22),noise(p,1400,2,23); w1,w2=worley(p,900,5); hh+=.045*mm*np.clip((w2-w1)*2.5,0,1)+.05*mm*n2; crk=np.exp(-(noise(p,210,3,25)/.05)**2)*smoothstep(-.1,.35,n1); hh-=.07*mm*crk
wear=np.clip(smoothstep(.05*mm,.55*mm,cv)*.8+smoothstep(.2*mm,1.3*mm,cv2_)*.35+welt*.45,0,1)*smoothstep(-.45,.4,n1+.4*n2+.15); palm=np.clip(g.pm+g.dn,0,1)
col=np.broadcast_to(S(112,78,48),p.shape)*(L1**1.0)[...,None]; col=mix(col,S(150,112,74)*np.ones(3),wear*.62); col=mix(col,S(64,44,30),np.clip(.42*palm*smoothstep(-.2,.5,n1+.2*n2)+.35*np.clip(-cv/(.7*mm),0,1),0,1)); col=mix(col,S(58,42,28),crk*.35)
grime=smoothstep(.0,.6,noise(p,38,4,33)+.25*palm); col=mix(col,S(46,37,28),.4*grime*(.4+.6*palm)); col=mix(col,S(150,132,98)*(.8+.3*n3)[...,None],st*.85); col=mix(col,S(70,50,34),np.exp(-((sdm-2.0*mm)/(.6*mm))**2)*.35)
col=col*mix(np.ones(3)*.38,np.ones(3),np.clip(P.ao,0,1)**1.2)*(1+.05*n3)[...,None]; rough=np.clip(.66-.12*wear+.12*grime-.10*palm*smoothstep(0,.5,n1)+.05*n2,.35,.95); rough=np.where(st>.5,.85,rough)
P.finish(col,hh,rough,12000,lods=(.24,.07),mirror=[0],err=(.003,.012,.03))
