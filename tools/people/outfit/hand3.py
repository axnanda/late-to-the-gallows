# Step H3: bare hand pictures and light mesh
import sys; sys.path.insert(0,sys.path[0]); from bake import *
reset(); H=load('hand_fine'); FR=load('hand_base')['frame']; X,A,D=FR.T; B=base(); b=B['bones']; Hw=b['R_Hand']; V,F=H['v'],H['f']; w=H['w']; TOP=int(sys.argv[1]) if len(sys.argv)>1 else 26000
uv=metric(V,F,H['uv']); P=Piece('hands-bare',(2048,1024)); P.add(V,F,uv,w,mat=0,skin=1,detail=7,tag='hand'); P.build(rays=64,aod=.05,pad=8,grid=4)
f=lambda k:P.feat(H[k]); s=P.feat(H['s']); dd,lat,r,on,nail,vein,x,a,d=(f(k) for k in ('dd','lat','r','on','nail','vein','x','a','d')); fi=np.rint(P.feat(H['fi'])).astype(int); p=P.P; N=P.N
fin=smoothstep(.45,.8,on); cosd=np.clip(dd/np.maximum(r,1e-4),-1,1); up=smoothstep(.15,.6,cosd)*fin; dn=smoothstep(.05,.5,-cosd)*fin; bk=smoothstep(.0,.45,N@D)*(1-fin); pm=smoothstep(.0,.45,-(N@D))*(1-fin); mm=1e-3; nail_=smoothstep(.35,.65,nail)
n1=noise(p,120,3,1); n2=noise(p,420,2,2); n3=noise(p,40,3,3); h=np.zeros_like(x)
def line(t,wd): return gauss(t,wd)
jw=.35*mm*n1*2+.25*mm*n2
# backs of the finger joints: loose skin folded across
cr=0
for j,(k,sp_) in enumerate(((1,(-5.2,-3.5,-2.1,-.8,.5,1.8,3.2,4.8)),(2,(-3.0,-1.7,-.5,.7,1.9)))):
    for i,q in enumerate(sp_): t=s[...,k]-(q*mm)*(1+(lat/.011)**2*.55)+jw*1.6+.0005*np.sin(lat*900+i*2.1); cr=cr+line(t,.24*mm)*(.6+.4*np.sin(i*2.7+j))*smoothstep(.0115,.005,np.abs(lat)+0*x)
h-=.42*mm*cr*up; swell=(line(s[...,1],.0052)+.8*line(s[...,2],.0036))*up; h+=.25*mm*swell*noise(p,260,2,5)
# knuckles: a net of short creases
kn=0
for q in range(1,5): J=b[f'R_Finger{q}']; dl=np.linalg.norm((p-J)-((p-J)@D)[...,None]*D,axis=-1); kn=np.maximum(kn,gauss(dl,.0085))
# skin net everywhere on the back: cells stretched across the hand
q=np.stack([(p-Hw)@X*1.25,(p-Hw)@A*.75,(p-Hw)@D],-1); w1,w2=worley(q,820,3); net=np.clip((w2-w1)*2.2,0,1); w3,w4=worley(q,330,4); net2=np.clip((w4-w3)*2.6,0,1); backs=np.clip(bk+up+.55*(1-bk-up-dn-pm),0,1)*(1-nail_)
h+=backs*(.055*mm*net+.075*mm*net2*(.7+.9*kn+.6*swell)); h-=.14*mm*kn*bk*np.clip(noise(q,300,2,8)*2.5,0,1)
wr=0
for i,q in enumerate((-.007,-.0045,.0,.004)): wr=wr+line(x-q+.0016*np.sin(a*130+i)+jw,.45*mm)*(1,.6,1,.5)[i]
h-=wr*(.2*mm*pm+.03*mm*bk)*(.5+.5*np.clip(n3*3+.5,0,1))
# palm side: joint creases, the three big lines, a scatter of small ones
pc=0
for k,qs in ((1,(-1.0,1.3)),(2,(-.5,))):
    for i,q in enumerate(qs): t=s[...,k]-q*mm+jw+.0005*np.sin(lat*260+i); pc=pc+line(t,.42*mm)*(1 if i==0 else .35)
web=.021; pc=pc+.45*line(s[...,0]-web+jw*2+.0008*np.sin(lat*200),.45*mm)*(fi>0); h-=.42*mm*pc*dn
hp=np.stack([x,a,0*x],-1); pal=0
for c_,wd,am in (([(.083,.036),(.070,.014),(.0615,-.010),(.060,-.036)],.6,.8),([(.064,.040),(.056,.018),(.044,-.006),(.030,-.034)],.6,.75),([(.064,.041),(.050,.020),(.030,.010),(.006,.009)],.65,1.),([(.052,-.004),(.030,-.002),(.010,.002)],.4,.45),([(.030,.030),(.022,.022),(.012,.020)],.35,.4),([(.074,-.012),(.066,-.020),(.050,-.026)],.35,.4)):
    dl,_=polydist(hp+np.stack([jw*2,jw*2,0*x],-1),curve([(u,v,0) for u,v in c_],24)); pal=pal+am*line(dl,wd*mm)
h-=.5*mm*pal*pm; fine=np.abs(noise(p,170,3,11)); small=smoothstep(.07,.0,fine)*(pm+dn); small=small*.5; h-=.05*mm*small
ridge=np.sin((s[...,2]*np.cos(lat*90)+np.abs(lat)*.35+noise(p,90,1,4)*.6*mm)*2*np.pi/(.62*mm)); h+=.022*mm*ridge*np.clip(dn+pm*.5,0,1)*(1-nail_)
h+=.05*mm*noise(p,2200,1,9)*(1-nail_)
# nails: smooth plate, cuticle, groove
rim=np.clip(1-np.abs(nail-.42)/.26,0,1); h=h*(1-nail_)+nail_*(.02*mm*noise(np.stack([lat*6,s[...,2]*.3,0*x],-1),500,1,6)-.0*mm); h+=.16*mm*np.exp(-((nail-.22)/.1)**2)-.38*mm*rim**2; hang=noise(p,900,2,12)*np.exp(-((nail-.2)/.12)**2); h+=.1*mm*hang
# colour
base_=S(188,142,117); red=S(176,104,84); pale=S(206,166,138); yel=S(196,150,112); blue=S(140,122,122)
col=np.broadcast_to(base_,p.shape).copy(); col=mix(col,pale,np.clip(.5*pm+.45*dn,0,1)*.7); col=mix(col,red,np.clip(.62*kn*bk+.55*swell+.42*smoothstep(.006,.02,s[...,2])*fin*(1-nail_)+.38*smoothstep(.0,.6,-n3)*(pm+dn)*.8+.25*pm*smoothstep(.02,.045,np.abs(a)),0,1)); col=mix(col,blue,np.clip(vein*bk*.17,0,1)); col=mix(col,yel,np.clip(.35*smoothstep(.0,.5,n3),0,1))
col*=(1+.10*n1+.06*n2+.05*noise(p,1500,1,14))[...,None]; frk=smoothstep(.62,.8,1-worley(p,210,21)[0]*1.6)*smoothstep(.1,.5,noise(p,60,2,22)+.15)*backs; col=mix(col,S(140,92,66),frk*.45)
deep=np.clip(cr*up*.45+pc*dn*.42+pal*pm*.36+wr*.12+small*.2,0,1); col=mix(col,S(118,66,50),deep*.40)
dirt=S(52,40,30); lod=smoothstep(.0,.55,noise(p,55,4,31)+.12); grime=np.clip(deep*.75*lod+.22*lod*(1-net2)*backs+.10*lod,0,1)*(1-nail_); col=mix(col,dirt,grime*.62)
nl=smoothstep(.5,.9,nail); up_n=s[...,2]; ncol=mix(np.broadcast_to(S(206,150,132),p.shape),S(214,176,158),np.clip(1-smoothstep(.0085,.0135,up_n),0,1)*.6); tipn=np.array([.0270,.0222,.0232,.0222,.0195])[np.clip(fi,0,4)]; free=smoothstep(-.0012,.0002,up_n-(tipn-.0022)-(lat/.006)**2*.0012); ncol=mix(ncol,S(196,184,160),free*.85); under=np.exp(-((up_n-(tipn-.0004)-(lat/.006)**2*.0012)/.0008)**2); ncol=mix(ncol,S(62,46,34),under*.55+.12*lod); col=mix(col,ncol*(1+.05*n2)[...,None],nl); col=mix(col,S(70,44,34),np.clip(rim**2*.55,0,1))
scar,_=polydist(p,[Hw+X*.045+A*.012+D*.03,Hw+X*.056+A*.005+D*.03]); sm=gauss(scar-0,.0009)*bk*0
aoc=np.clip(P.ao,0,1)**1.1; col*=mix(np.broadcast_to(np.array([.62,.42,.36],np.float32),p.shape),np.array([1.,1,1],np.float32),aoc)
rough=.60-.08*n2-.10*nail_*1.6+.10*(pm+dn)*.4+.14*grime-.05*swell; rough=np.where(nail_>.5,.34+.12*lod,rough); rough=np.clip(rough,.28,.9)
P.finish(col,h,rough,TOP//2,lods=(.22,.06),mirror=[0],err=(.0006,.006,.02))
if 1:
    studio(); J=b['R_Finger2']; preview('hands-bare')
    def vw(p,off,dist,f=30): p=np.array(p); return (tuple(p+np.array(off)/np.linalg.norm(off)*dist),tuple(p),f)
    sheet('hand3',[vw(J-X*.02,D+X*.2,.40),vw(J-X*.01,-D,.40),vw(J-X*.02,A+D*.3,.40),vw(b['R_Finger11']+X*.004,D+A*.4,.15)],size=(700,700),spp=24,cols=2)
