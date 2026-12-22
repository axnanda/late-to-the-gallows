# Step 2b: our own parts of the humanoid: sensor head, armour, radio, pads, hats, repairs.
import sys; sys.path.insert(0,__file__.rsplit("/",1)[0])
from kit import *
def sec(y,rx,rz,cz=0,n=40,p=3.): e=ell(rx,rz,n,(0,cz),p); return np.c_[e[:,0],np.full(n,y),e[:,1]]
def arc(rx,rz,cz,y,a0,a1,n=15,p=3.,k=1.):
    a=np.radians(np.linspace(a0,a1,n)); f=lambda x:np.sign(x)*np.abs(x)**(2/p); return np.stack([k*rx*f(np.sin(a)),np.full(n,y),cz-k*rz*f(np.cos(a))],1)
def head():
    h=Part('biped/head','head',2300,1.7)
    S=[(1.630,.040,.050,-.022),(1.640,.054,.066,-.028),(1.662,.068,.082,-.036),(1.70,.0765,.094,-.042),(1.735,.0775,.095,-.043),(1.757,.074,.090,-.042),(1.774,.064,.077,-.040),(1.782,.050,.060,-.038),(1.785,.030,.036,-.038)]
    h.add(loft([sec(*s) for s in S]),'shell')
    V=[(1.664,.060,.078,-.052),(1.668,.066,.085,-.053),(1.70,.0690,.0905,-.0545),(1.738,.0695,.0905,-.0540),(1.7455,.067,.088,-.053),(1.749,.060,.080,-.051)]
    h.add(loft([sec(*s,p=3.4) for s in V]),'glass')
    h.band(arc(.0765,.098,-.0465,1.7555,-60,60,k=1.0),.0075,.006,'lamp',False)                                   # status bar over the eyes
    for x,y,r,z in((-.032,1.7145,.0165,-.1445),(.0085,1.7165,.0085,-.1475),(.036,1.7145,.0115,-.1435)):               # wide eye, long eye, heat eye: uneven on purpose
        d=(x*1.1,0,-1); k=r/.0155; h.turn([(.0155*k,-.012),(.0155*k,.001),(.0145*k,.003),(.0125*k,.0032),(.0118*k,-.002)],(x,y,z),d,'black' if r!=.0115 else 'alu',28); h.turn([(.0119*k,-.003),(.0119*k,-.001),(.008*k,.0012),(0,.0022)],(x,y,z),d,'glass' if r!=.0115 else 'copper',24)
    h.box((.10,.0030,.004),(0,1.6885,-.1425),'black',.001); h.box((.030,.0045,.004),(.006,1.6885,-.1438),'copper',.001); h.box((.0035,.0035,.004),(-.045,1.735,-.137),'glow',.001)
    for m in(1,-1):                                                                                             # ears: microphones and joint covers
        h.turn([(.0,-.004),(.0315,-.004),(.0315,.009),(.029,.0115),(.026,.0115),(.0245,.009),(.012,.009),(.011,.0125),(0,.0125)],(m*.0735,1.708,-.022),(m,0,0),'nylon',32)
        for a in range(5): t=a*2*np.pi/5+.3; h.bolt((m*.0845,1.708+.0277*np.sin(t),-.022+.0277*np.cos(t)),(m,0,0),.0026,'steel')
        for q in range(5): h.box((.003,.0022,.013),(m*.0835,1.700+q*.0040,-.022),'black',.0008,small=True)
    h.cyl((.0835,1.73,.0),(.0885,1.83,.012),.0036,'black',r2=.0026,n=10); h.cyl((.082,1.722,.0),(.0832,1.738,.0008),.0062,'black',n=14)
    h.box((.030,.012,.085),(0,1.787,-.030),'nylon',.003); 
    for q in range(5): h.box((.032,.004,.006),(0,1.7935,-.062+q*.016),'nylon',.0012)
    h.turn([(0,0),(.012,0),(.012,.007),(.0095,.0135),(.004,.0165),(0,.017)],(0,1.792,.018),(0,1,0),'glow',20)                 # strobe
    for x,z,r in((-.018,.050,.0052),(.0,.053,.0065),(.019,.050,.0045)): h.tube([(x*.8,1.735,z-.012),(x*1.3,1.728,z+.022),(x*1.2,1.68,z+.034),(x,1.63,z+.022),(x*.7,1.585,z+.004)],r,'cable',9,6)
    h.tie((0,1.655,.083),(0,1,-.2),.0205,'white',a0=1.2,tail=.022); h.box((.056,.03,.018),(0,1.742,.047),'nylon',.004)
    b=arc(.079,.1005,-.049,0,-68,68,17); v=[]                                                                    # rain brim, bent from sheet
    top=np.c_[b[:,0]*1.0,np.full(17,1.766),b[:,2]]; out=np.c_[b[:,0]*1.10,1.7585-.004*np.abs(np.linspace(-1,1,17))**2,b[:,2]-.026*np.cos(np.radians(np.linspace(-68,68,17)))**.6]
    pts=np.r_[top,out,top+[0,.0012,0],out+[0,.0012,0]]; n=17; F=[]
    for k in range(n-1): F+=[(n+k,n+k+1,k+1),(n+k,k+1,k),(2*n+k,2*n+k+1,3*n+k+1),(2*n+k,3*n+k+1,3*n+k),(n+k,3*n+k,3*n+k+1),(n+k,3*n+k+1,n+k+1)]
    h.mesh(pts,np.array(F),'galv'); h.mesh(pts,np.array(F)[:,::-1],'galv')
    return h.out()
def snug(p,off,n,a0=0,a1=None,y=0):
    """a strap pulled tight round the points p (x,z): the hull, a little outside, at n angles"""
    c=np.asarray(p,float)[:,:2]; r=np.linspace(0,2*np.pi,10,endpoint=False); c=np.unique((c[:,None]+off*np.stack([np.cos(r),np.sin(r)],1)[None]).reshape(-1,2).round(5),axis=0)
    def half(q):
        h=[]
        for t in q:
            while len(h)>1 and (h[-1][0]-h[-2][0])*(t[1]-h[-2][1])-(h[-1][1]-h[-2][1])*(t[0]-h[-2][0])<=0: h.pop()
            h.append(t)
        return h[:-1]
    h=np.array(half(c)+half(c[::-1])); m=(h.min(0)+h.max(0))/2; a=np.linspace(a0,a0+2*np.pi,n,endpoint=False) if a1 is None else np.linspace(a0,a1,n); out=[]
    for q in a:
        d=np.array([np.cos(q),np.sin(q)]); A=h-m; B=np.roll(h,-1,0)-m; e=B-A; den=d[0]*e[:,1]-d[1]*e[:,0]; den=np.where(np.abs(den)<1e-12,1e-12,den); t=(A[:,0]*e[:,1]-A[:,1]*e[:,0])/den; u=(A[:,0]*d[1]-A[:,1]*d[0])/den; ok=(t>0)&(u>=-1e-6)&(u<=1+1e-6); out.append(m+d*t[ok].max())
    out=np.array(out); return np.c_[out[:,0],np.zeros(len(out))+y,out[:,1]]
def slab(v,y,h=.02): p=v[np.abs(v[:,1]-y)<h]; return p[:,[0,2]]
def armour():
    from cad_pieces import biped; cad={q['name']:q['v'] for q in biped()[0]}
    out=[]; c=Part('biped/armour','chest',1500,1.)
    c.T=M(euler(4,0,0),(0,1.335,-.158)); o=np.array([(-.115,.115),(-.085,.140),(.085,.140),(.115,.115),(.105,-.10),(.075,-.132),(-.075,-.132),(-.105,-.10)]); c.add(plate(o,.009,b=.0022),'shell2'); 
    for x,y in((-.095,.108),(.095,.108),(.088,-.095),(-.088,-.095)): c.turn([(0,0),(.0085,0),(.0085,.003),(.006,.0055),(0,.006)],(x,y,-.0045),(0,0,-1),'steel',14)
    c.box((.09,.032,.004),(0,.092,-.0055),'label',.001); c.box((.012,.05,.018),(-.05,-.02,-.006),'nylon',.003); c.box((.012,.05,.018),(.05,-.02,-.006),'nylon',.003); c.T=np.eye(4)
    for m in(1,-1):                                                                                             # padded yoke, straps
        c.box((.105,.030,.155),(m*.145,1.468,.012),'foam',.0125); c.strap([(m*.120,1.30,-.158),(m*.128,1.42,-.150),(m*.138,1.487,-.080),(m*.145,1.492,.02),(m*.14,1.475,.12),(m*.12,1.42,.18)],.038,.0035,'fabric'); c.box((.05,.026,.010),(m*.125,1.385,-.157),'nylon',.003,(6,0,0))
    # radio on the back, its coax, and a loop of spare cable
    c.box((.105,.175,.062),(.118,1.375,.215),'nylon',.009); c.box((.088,.05,.004),(.118,1.42,.247),'label',.001); 
    for q in range(6): c.box((.085,.0045,.007),(.118,1.325+q*.011,.247),'nylon',.0015)
    c.cyl((.150,1.46,.215),(.150,1.482,.215),.009,'alu'); c.cyl((.085,1.46,.205),(.085,1.476,.205),.008,'black'); c.tube([(.085,1.476,.205),(.085,1.53,.2),(.04,1.52,.17),(.02,1.45,.12)],.0035,'cable',8)
    # the red stop button everybody on the farm is told about, on a plate under the radio
    c.box((.062,.040,.028),(.118,1.268,.236),'vest',.004); c.turn([(0,0),(.0105,0),(.0105,.008),(.0185,.010),(.0195,.014),(.0165,.019),(0,.0205)],(.118,1.268,.2495),(0,0,1),'button',26); out.append(c.out())
    # the pack: its own bone, it can be pulled out and swapped
    k=Part('biped/pack','pack',620,1.15); k.box((.178,.178,.072),(-.052,1.352,.216),'battery',.011); k.box((.186,.030,.078),(-.052,1.276,.216),'nylon',.006); k.box((.186,.022,.078),(-.052,1.432,.216),'nylon',.006)
    k.tube([(-.105,1.440,.216),(-.104,1.468,.219),(-.090,1.476,.221),(-.014,1.476,.221),(.000,1.468,.219),(.001,1.440,.216)],.0068,'rubber',9,5); k.box((.094,.060,.004),(-.052,1.362,.2532),'label',.0008)
    for q in range(4): k.box((.012,.006,.003),(-.085+q*.022,1.402,.2525),'lamp',.001)
    for m in(1,-1): k.box((.010,.052,.030),(-.052+m*.0925,1.40,.212),'steel',.002); k.box((.007,.018,.022),(-.052+m*.099,1.418,.212),'accent',.002)
    for q in range(5): k.box((.150,.004,.004),(-.052,1.300+q*.0095,.2528),'nylon',.001,small=True)
    k.band(snug(np.r_[slab(cad['biped/chest'],1.225),[(-.146,.255),(.042,.255),(.150,.205)]],.0025,64,y=1.262),.028,.003,'accent'); k.box((.034,.034,.009),(-.090,1.262,.262),'nylon',.003)
    k.tube([(.026,1.300,.235),(.052,1.297,.240),(.060,1.33,.243),(.056,1.40,.236),(.045,1.475,.205),(.02,1.49,.16)],.0055,'cable',9); out.append(k.out())
    w=Part('biped/whip','whip',60,.6); w.cyl((.150,1.482,.215),(.150,1.515,.215),.0065,'black',n=10); w.cyl((.150,1.51,.215),(.150,2.02,.215),.0022,'black',r2=.0012,n=6); w.cyl((.150,2.015,.215),(.150,2.027,.215),.0032,'accent',n=6); out.append(w.out())
    p=Part('biped/pad','upperarm_R',420,1.1,[('upperarm_R',np.eye(4)),('upperarm_L',FLIP)]); S=[]
    for y,rx,rz in((1.395,.030,.066),(1.43,.036,.074),(1.462,.034,.070),(1.482,.022,.054),(1.490,.008,.030)): e=ell(rx,rz,22,(.288,.004),2.6); S.append(np.c_[e[:,0]-(1.49-y)*-.12,np.full(22,y),e[:,1]])
    p.add(loft(S),'shell'); p.band(np.c_[np.full(9,.3265),1.418+0*np.linspace(0,1,9),np.linspace(-.055,.062,9)],.016,.003,'tape',False); p.bolt((.318,1.465,-.03),(1,.4,0),.004,'steel'); p.bolt((.318,1.465,.04),(1,.4,0),.004,'steel'); out.append(p.out())
    k=Part('biped/knee','shin_R',330,.9,[('shin_R',np.eye(4)),('shin_L',FLIP)]); S=[]
    for z,rx,ry in((-.045,.044,.062),(-.062,.044,.062),(-.074,.038,.056),(-.080,.026,.042)): e=ell(rx,ry,20,(.112,.468),3); S.append(np.c_[e[:,0],e[:,1],np.full(20,z)])
    k.add(loft(S),'rubber'); 
    for q in range(4): k.box((.058,.006,.005),(.112,.435+q*.021,-.0795),'rubber',.002)
    k.band([(.070,.455,-.05),(.055,.45,.0),(.075,.445,.06),(.125,.445,.075),(.172,.45,.05),(.180,.455,.0),(.155,.455,-.055)],.024,.003,'fabric',False,8); 
    k.band(snug(slab(cad['biped/shin_R'],.27),.0018,40,y=.27),.034,.0022,'tape'); out.append(k.out())
    a=Part('biped/cuff','forearm_R',200,1.,[('forearm_R',np.eye(4)),('forearm_L',FLIP)]); a.band(snug(slab(cad['biped/forearm_R'],.955),.0018,40,y=.955),.030,.002,'tape'); a.band(snug(slab(cad['biped/forearm_R'],1.0,.016),.0016,40,y=1.0),.026,.0018,'accent'); out.append(a.out())
    g=Part('biped/pouch','pelvis',420,.9); g.box((.058,.135,.115),(.196,.985,.060),'canvas',.016); g.box((.064,.05,.12),(.198,1.033,.060),'canvas',.01); g.box((.010,.022,.022),(.230,1.012,.06),'black',.003); w_=snug(slab(cad['biped/pelvis'],1.045),.0025,56,y=1.048); g.band(w_,.032,.004,'fabric'); g.box((.05,.038,.009),(0,1.048,w_[:,2].min()-.003),'nylon',.003)
    g.tube([(.215,.93,.01),(.225,.90,.005),(.215,.885,.012),(.205,.905,.012),(.214,.932,.01)],.0022,'steel',6); g.box((.004,.045,.012),(.214,.862,.012),'alu',.001,(0,0,6)); g.box((.004,.04,.011),(.219,.860,.006),'copper',.001,(12,0,-6)); out.append(g.out())
    return out
def hats():
    out=[]; b=Part('biped/beanie','beanie',700,1.2); S=[]; n=48
    rib=lambda e,k:e*(1+.012*np.cos(np.arange(len(e))*np.pi)[:,None]*k)
    for y,rx,rz,cz,k in((1.742,.081,.099,-.040,1),(1.747,.087,.1055,-.040,1),(1.768,.0875,.106,-.040,1),(1.780,.086,.104,-.040,1),(1.783,.081,.099,-.040,1),(1.800,.080,.097,-.038,.6),(1.826,.070,.085,-.034,.6),(1.844,.050,.061,-.030,.6),(1.852,.024,.030,-.028,.4),(1.853,.004,.005,-.028,0)):
        e=ell(rx,rz,n,(0,0),2.3); e=rib(e,k); S.append(np.c_[e[:,0],y+.012*(e[:,1]/.1)*(y>1.79)-.016*e[:,1]/.1,e[:,1]+cz])
    b.add(loft(S),'wool'); out.append(b.out())
    h=Part('biped/hardhat','hardhat',800,1.2); S=[]
    for y,k in((1.762,1.03),(1.766,1.045),(1.800,1.03),(1.830,.95),(1.856,.80),(1.873,.58),(1.882,.32),(1.884,.05)): e=ell(.098*k,.122*k,40,(0,-.030),2.15); S.append(np.c_[e[:,0],np.full(40,y),e[:,1]])
    h.add(loft(S),'accent'); 
    for x in(-.030,0,.030): h.strap([(x,1.822-abs(x)*.2,-.150),(x*1.0,1.866,-.105),(x,1.890-abs(x)*.12,-.030),(x,1.862,.052),(x,1.80,.098)],.011,.008,'accent',6)
    br=[]; n=40
    for q,(k,dy) in enumerate(((1.03,0),(1.16,-.006),(1.165,-.009),(1.02,-.006))): 
        e=ell(.098,.122,n,(0,0),2.15); f=1+(k-1)*np.where(e[:,1]<0,1+1.4*(-e[:,1]/.122)**2,.55); br.append(np.c_[e[:,0]*f,1.768+dy-.010*(np.maximum(0,-e[:,1])/.122)**2*(k>1.1),e[:,1]*f-.030])
    h.add(loft(br,False),'accent'); h.band(arc(.098,.122,-.03,1.79,-178,178,40,2.15,1.055),.011,.0012,'tape',False); h.box((.034,.026,.003),(0,1.815,-.1475),'label',.001,(-14,0,0)); out.append(h.out()); return out
def pieces(): return [head()]+armour()+hats()
if __name__=='__main__':
    from cad_pieces import biped; from look import show; p=biped()[0]+pieces(); show(p,'bp',views=[((1.5,1.6,-2.1),(0,.95,0),40),((-1.6,1.6,2.0),(0,1.0,0),38),((.35,1.75,-.62),(0,1.68,-.03),30),((-.4,1.75,.6),(0,1.66,0),32)],hide={'biped/hardhat'})
