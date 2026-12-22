# fingerless ragg-wool gloves with the bare fingers showing
import sys; sys.path.insert(0,sys.path[0]); from handlib import *
reset(); G=Glove(18); x=G.x; V0=G.V0; F0=G.F0; s=G.s; f=G.fi; fin=G.fin; th=f==0
end=np.where(th,s[:,2]+.009,s[:,1]+.0045); wr=smoothstep(.012,-.004,x); h=2.4*mm+.55*G.folds(.6)+wr*(1.0*mm*np.sin(x*300+noise(V0,30,2,11)*4)*smoothstep(-.02,-.03,x)+1.0*mm*smoothstep(-.01,-.05,x))+.5*mm*np.exp(-((end+.004)/.0035)**2)*fin
V1=lap(G.V+G.n*h[:,None],F0,2); on=(G.on>.5); Vg,Fg,uvg,wg,src=G.cut(V1,(x>-.056)&~(on&(end>0))); 
P=Piece('hands-wool',(2048,1024)); lps=sorted(loops(Fg,len(Vg)),key=len); lps=[l for l in lps if len(l)>12]; print('loops',[len(l) for l in lps]); q=1.5*mm; U_=lambda v:v/np.linalg.norm(v)
idx=src.copy(); hemf=np.zeros(len(Vg))
for l in lps:
    c=Vg[l].mean(0); 
    if (c-Hw)@fa<-.04: co,no=Hw-fa*.057,fa
    else:
        fi=np.bincount(f[idx[l]]).argmax(); k=2 if fi==0 else 1; p0,p1=b[f'R_Finger{fi}{["","1","2"][k-1]}'],b[f'R_Finger{fi}{k}']; no=U_(p1-p0); co=p1-no*(.009 if fi==0 else .0045)
    Vg=G.even(Vg,Fg,l,co,no,.007,50)
for l in lps: n0=len(Vg); Vg,Fg,uvg,wg,sr=hem(Vg,Fg,uvg,wg,l,[(.35*q,.4*q),(.05*q,.85*q),(-.7*q,1.0*q),(-1.4*q,.7*q),(-1.6*q,-.2*q),(-1.7*q,-3*mm),(-1.8*q,-9*mm)]); idx=idx[sr]; hemf=np.r_[hemf,np.ones(len(Vg)-n0)]
P.add(Vg,Fg,uvg,wg,detail=1,tag='glove',dens=.8)
ks=on&(end>-.013); Vs,Fs,us,ws,ss=G.cut(V0,ks); P.add(Vs,Fs,us,ws,detail=7,skin=1,tag='skin'); idx=np.r_[idx,ss]; hemf=np.r_[hemf,np.zeros(len(Vs))]
P.build(rays=64,aod=.04,pad=8); g=HF(P,idx); p=P.P; sk=P.part==1; col,hh,rough=skin_paint(P,g); sdm=P.feat(G.sd[idx]); en=P.feat(end[idx]); cv=P.feat(np.r_[convex(Vg,Fg,30),np.zeros(len(Vs))])
# knitting: rows go round the hand, columns run to the fingers
ang=np.arctan2(g.lat,g.dd); u=np.where(g.on>.5,ang*np.maximum(g.r,.006),g.a+np.where(g.N@D>0,0,.1)+.6*np.abs(g.d)*np.sign(g.a)*0); v=np.where(g.on>.5,g.s[...,0],g.x); w0=noise(p,120,2,41)*.5*mm; kh,kr=knit(u+w0,v+.6*w0,2.9*mm,2.25*mm); 
rib=np.clip(smoothstep(-.014,-.017,g.x)+smoothstep(-.0065,-.0055,en)*(g.on>.5),0,1); ra=np.where(g.on>.5,ang*7/(2*np.pi),np.arctan2((p-Hw)@A,(p-Hw)@D)/(2*np.pi)*24); rb=np.cos(ra*2*np.pi); ribh=smoothstep(-.35,.35,rb); kh=mix(kh,kh*(.35+.65*ribh),rib)
fz=noise(p,1500,2,43); fz2=noise(np.stack([u*500,v*2600,0*u],-1),1,2,44); gh=.75*mm*kh+rib*.8*mm*ribh+.10*mm*fz+.07*mm*fz2
char,mid,lt=S(74,72,68),S(96,93,87),S(124,119,109); yarn=mix(np.broadcast_to(char,p.shape),mid,smoothstep(.2,.55,kr+.25*fz2)); yarn=mix(yarn,lt,smoothstep(.66,.8,kr+.2*fz)*.85); gc=yarn*(.42+.75*kh)[...,None]*(1+.16*fz+.12*fz2)[...,None]; gr=smoothstep(.05,.6,noise(p,36,4,33)+.2*g.pm+.15*g.dn); gc=mix(gc,S(60,47,34),.42*gr); gc*=(1-.22*rib*(1-ribh))[...,None]
gc*=mix(np.ones(3)*.3,np.ones(3),np.clip(P.ao,0,1)**1.2); m=~sk; col=np.where(m[...,None],gc,col); hh=np.where(m,gh,hh); rough=np.where(m,.95,rough); k2=sk*smoothstep(-.004,.004,-en); col=mix(col,col*.6,k2)
P.finish(col,hh,rough,13000,lods=(.24,.07),mirror=[0,1],err=(.003,.012,.03))
