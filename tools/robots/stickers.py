# Printed things: warning labels, plates, stickers from bored locals, screens, leaves; and a hand-written marker alphabet for names and numbers.
import numpy as np, os; from PIL import Image, ImageDraw, ImageFont, ImageFilter
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; FM='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
def font(p,s): 
    try: return ImageFont.truetype(p,s)
    except OSError: return ImageFont.load_default(s)
def sheet(w,h,bg): i=Image.new('RGBA',(w,h),bg); return i,ImageDraw.Draw(i)
def fit(d,box,t,f,fill,al='c'):
    x0,y0,x1,y1=box; s=int(y1-y0)
    while s>5:
        F=font(f,s); b=d.textbbox((0,0),t,font=F)
        if b[2]-b[0]<=x1-x0 and b[3]-b[1]<=y1-y0: break
        s-=1
    x=(x0+x1-(b[2]-b[0]))/2 if al=='c' else x0; d.text((x-b[0],(y0+y1-(b[3]-b[1]))/2-b[1]),t,font=F,fill=fill)
def caution():
    i,d=sheet(384,192,(238,186,18,255)); d.rectangle((0,0,383,58),fill=(20,20,20)); fit(d,(16,8,368,52),'CAUTION',FB,(238,186,18)); fit(d,(16,68,368,104),'MOVES WITHOUT WARNING',FB,(20,20,20)); fit(d,(16,110,368,140),'KEEP HANDS OUT OF JOINTS',FR,(20,20,20)); fit(d,(16,148,368,180),'STAND CLEAR 2 M WHEN LAMP IS LIT',FR,(20,20,20)); return i
def plate():
    i,d=sheet(384,192,(214,214,206,255)); d.rectangle((6,6,377,185),outline=(40,40,40),width=3); fit(d,(18,16,366,50),'WARDEN SITE SERVICES',FB,(25,25,30)); 
    for k,t in enumerate(('UNIT BODY  TYPE 4','48 VDC  IP65  NOT FOR RESALE','RETURN TO DOCK IF FOUND')): fit(d,(18,60+k*26,366,80+k*26),t,FM,(40,40,40),'l')
    r=np.random.default_rng(4); x=18
    while x<360: w=int(r.integers(1,5)); d.rectangle((x,144,x+w,178),fill=(20,20,20)); x+=w+int(r.integers(2,6))
    return i
def batt():
    i,d=sheet(384,192,(30,32,34,255)); d.rectangle((0,0,383,40),fill=(214,84,20)); fit(d,(12,6,372,36),'SWAP PACK 48 V 12 Ah',FB,(20,20,20)); fit(d,(12,52,372,84),'CHARGE ABOVE 0 C ONLY',FB,(220,220,215)); fit(d,(12,92,372,116),'keep dry - keep warm - do not drop',FR,(190,190,185)); d.rectangle((12,130,250,176),outline=(200,200,200),width=2); fit(d,(260,130,372,176),'Li-ion',FB,(200,200,200)); return i
def maple():
    i,d=sheet(256,256,(0,0,0,0)); d.ellipse((4,4,252,252),fill=(150,24,16,255)); d.ellipse((14,14,242,242),outline=(240,230,205),width=4); leaf(d,128,112,78,(240,230,205)); fit(d,(40,190,216,220),'EAT MORE MAPLE',FB,(240,230,205)); return i
def bumper():
    i,d=sheet(512,128,(236,232,220,255)); fit(d,(20,14,492,66),'MY OTHER BODY',FB,(28,50,96)); fit(d,(20,66,492,116),'IS A PICKUP',FB,(170,26,20)); return i
def moose():
    i,d=sheet(256,256,(0,0,0,0)); d.polygon([(128,4),(252,128),(128,252),(4,128)],fill=(240,176,20,255)); d.polygon([(128,14),(242,128),(128,242),(14,128)],outline=(20,20,20)); fit(d,(50,92,206,126),'BRAKE FOR',FB,(20,20,20)); fit(d,(40,128,216,166),'ROBOTS',FB,(20,20,20)); return i
def smile():
    i,d=sheet(192,192,(0,0,0,0)); d.ellipse((4,4,188,188),fill=(244,204,30,255)); d.ellipse((58,58,78,90),fill=(20,20,20)); d.ellipse((114,58,134,90),fill=(20,20,20)); d.arc((46,56,146,146),20,160,fill=(20,20,20),width=8); return i
def leafpts(cx,cy,r,a0=0):
    L=[(0,1.0),(8,.62),(20,.74),(26,.52),(47,.95),(56,.60),(74,.66),(80,.42),(100,.80),(112,.45),(134,.50),(160,.24),(176,.30),(180,.95)]; L=[(180-a if False else a,b) for a,b in L]; P=[(a,b) for a,b in L]+[(-a,b) for a,b in L[::-1]]; return [(cx+r*b*np.sin(np.radians(a+a0)),cy-r*b*np.cos(np.radians(a+a0))) for a,b in P]
def leaf(d,cx,cy,r,c,a0=0): d.polygon([p for p in leafpts(cx,cy,r,a0)],fill=c)
def leafimg(k):
    r=np.random.default_rng(k); c=[(150,62,18),(178,104,26),(104,54,26),(140,34,16),(170,128,52)][k%5]; i,d=sheet(192,192,(0,0,0,0))
    if k%5==4 or k%5==2: # oval leaf (birch, beech)
        P=[(96+38*np.sin(t)*(1+.1*np.sin(t*20)),96-84*np.cos(t)) for t in np.linspace(0,2*np.pi,90)]; d.polygon(P,fill=c+(255,)); d.line((96,16,96,186),fill=tuple(int(x*.6) for x in c)+(255,),width=3); [d.line((96,150-j*20,96+s*30,132-j*20),fill=tuple(int(x*.72) for x in c)+(255,),width=2) for j in range(6) for s in(1,-1)]
    else:
        leaf(d,96,100,88,c+(255,)); [d.line((96,104,96+80*b*np.sin(np.radians(a)),104-84*b*np.cos(np.radians(a))),fill=tuple(int(x*.6) for x in c)+(255,),width=2) for a,b in((0,.95),(47,.88),(-47,.88),(100,.7),(-100,.7),(180,.9))]
    a=np.asarray(i).astype(float); n=np.asarray(Image.fromarray((r.random((24,24))*255).astype(np.uint8)).resize((192,192),3)).astype(float)/255; a[...,:3]*=(.55+.75*n)[...,None]; return Image.fromarray(np.clip(a,0,255).astype(np.uint8))
def screen(k):
    """what the riders see: grey robot camera pictures with thin overlays, a map, a roster"""
    r=np.random.default_rng(20+k); w,h=512,300; i,d=sheet(w,h,(8,12,14,255))
    if k%3==0:
        g=np.zeros((h,w)); y=np.arange(h)[:,None]; g+=np.where(y<120,150-y*.3,70-(y-120)*.12); hz=118+10*np.sin(np.arange(w)/60.); g=np.where(y<hz,g,60-(y-hz)*.1)
        for x in r.integers(0,w,46): ww=int(r.integers(2,12)); top=int(r.integers(10,80)); g[top:int(130+ww*9),x:x+ww]=22+r.integers(0,30)
        g+=r.normal(0,7,(h,w)); n=np.asarray(Image.fromarray((r.random((38,64))*255).astype(np.uint8)).resize((w,h),3)).astype(float); g=g*(.6+n/255*.8); i=Image.fromarray(np.stack([g*.80,g*.98,g*.9,np.full((h,w),255)],2).clip(0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1)); d=ImageDraw.Draw(i); c=(120,235,190,255); d.line((w/2-14,h/2,w/2-4,h/2),fill=c); d.line((w/2+4,h/2,w/2+14,h/2),fill=c); d.rectangle((300,96,336,176),outline=(240,150,40)); d.text((10,8),'BODY 07  RIDDEN   LINK 41 ms',font=font(FM,13),fill=c); d.text((10,h-22),'BATT 63%   0.4 m/s   HDG 214',font=font(FM,13),fill=c)
    elif k%3==1:
        for a in range(0,w,32): d.line((a,0,a,h),fill=(20,34,34)); 
        for a in range(0,h,32): d.line((0,a,w,a),fill=(20,34,34))
        for q in range(9): P=[(x,40+q*28+18*np.sin(x/70+q*.7)+9*np.sin(x/31+q)) for x in range(0,w,8)]; d.line(P,fill=(34,78,64))
        d.line([(0,250),(120,214),(210,170),(300,150),(512,90)],fill=(150,140,110),width=4); d.rectangle((250,130,300,160),outline=(200,200,190),width=2)
        for q in range(22): x,y=r.integers(20,w-20),r.integers(20,h-20); d.ellipse((x-4,y-4,x+4,y+4),fill=[(90,220,170),(90,220,170),(240,160,40),(120,130,130)][q%4]); d.text((x+6,y-6),'%02d'%(q+1),font=font(FM,10),fill=(130,170,160))
    else:
        d.text((12,8),'BODIES 31/38 AWAKE    RIDERS 3',font=font(FM,15),fill=(150,235,200))
        for q in range(13): y=34+q*20; d.rectangle((10,y,w-10,y+16),fill=(16,26,28)); d.text((14,y+1),'%02d'%(q+1),font=font(FM,12),fill=(170,190,185)); d.rectangle((60,y+4,60+int(r.integers(20,150)),y+12),fill=(60,150,110) if q%5 else (190,110,30)); d.text((230,y+1),['LOOP','LOOP','WARDEN','RIDDEN','DOCK','LOST'][int(r.integers(0,6))],font=font(FM,12),fill=(170,190,185)); d.text((330,y+1),'%3d%%  %4.1f C'%(r.integers(12,100),r.uniform(-2,31)),font=font(FM,12),fill=(120,140,140))
    return i
# ---- marker pen letters: polylines on a 4 x 6 grid
G={'A':'04 20 44|13 33','B':'00 04|00 30 31 02|02 32 43 34 04','C':'41 30 10 01 03 14 34 43','D':'00 04|00 30 41 43 34 04','E':'40 00 04 44|02 32','F':'40 00 04|02 32','G':'41 30 10 01 03 14 34 42 22','H':'00 04|40 44|02 42','I':'20 24|10 30|14 34','J':'40 43 34 14 03','K':'00 04|40 02 44','L':'00 04 44','M':'04 00 22 40 44','N':'04 00 44 40','O':'10 30 41 43 34 14 03 01 10','P':'04 00 30 41 32 02','Q':'10 30 41 43 34 14 03 01 10|23 45','R':'04 00 30 41 32 02|22 44','S':'41 30 10 01 02 42 43 34 14 03','T':'00 40|20 24','U':'00 03 14 34 43 40','V':'00 24 40','W':'00 14 22 34 40','X':'00 44|40 04','Y':'00 22 40|22 24','Z':'00 40 04 44','0':'10 30 41 43 34 14 03 01 10|31 13','1':'11 20 24','2':'01 10 30 41 04 44','3':'00 40 22 43 34 14 03','4':'34 30 03 43','5':'40 00 02 32 43 34 04','6':'40 10 02 03 14 34 43 32 02','7':'00 40 14','8':'10 30 41 13 14 34 33 01 10','9':'42 12 01 10 30 41 43 14',' ':''}
NAMES=['GARY','DOT','EARL','BIG RON','LINDA','MOOSE','DUDLEY','TWO FEET','NANA','SPUD','MR 4PM','BOB SR','PEARL','RUSTY','DAWN','LEROY']
def write(d,t,x,y,s,w,rng,fill): 
    for ch in t:
        for st in G[ch].split('|'):
            P=[(x+(int(p[0])+rng.normal(0,.13))*s/4*.78,y+(int(p[1])+rng.normal(0,.13))*s/4) for p in st.split()]
            if len(P)>1: d.line(P,fill=fill,width=w,joint='curve'); [d.ellipse((a-w/2,b-w/2,a+w/2,b+w/2),fill=fill) for a,b in P]
        x+=s*(1.02 if ch!=' ' else .55)
    return x
def names(path):
    """16 rows of masking tape with a name, and stencilled digits: one small picture, picked per robot by the shader"""
    W_,H_=512,512; i=Image.new('L',(W_*2,H_*2),0); d=ImageDraw.Draw(i); r=np.random.default_rng(6)
    for k,n in enumerate(NAMES): c,q=k%2,k//2; s=78 if len(n)<6 else 62 if len(n)<8 else 54; wd=sum(s*(1.02 if ch!=' ' else .55) for ch in n); write(d,n,c*512+(512-wd)/2+4,q*96+10,s*.86,9,r,255)
    for k in range(10): x=k*102+18; F=font(FB,150); b=d.textbbox((0,0),str(k),font=F); d.text((x-b[0]+(66-(b[2]-b[0]))/2,800-b[1]),str(k),font=F,fill=255); d.rectangle((x+28,790,x+36,1000),fill=0)
    i.resize((W_,H_),Image.LANCZOS).save(path,quality=90); return i
def note():
    i,d=sheet(300,420,(226,220,202,255)); r=np.random.default_rng(3); T=['BODY 04 L KNEE STICKS','BODY 11 TAPE CAME OFF','SWAP PACKS BY 0400','DO NOT RIDE IN SLEET','COFFEE','GARY OWES ME 20']; 
    for k in range(18): d.line((0,46+k*21,300,46+k*21),fill=(170,186,204))
    d.line((34,0,34,420),fill=(206,120,120),width=2)
    for k,t in enumerate(T): write(d,t,42,30+k*63,15,2,r,(30,40,96))
    return i
def hazard():
    i,d=sheet(256,128,(236,184,20,255)); 
    for k in range(-1,9): 
        for s in(1,-1): x=128+s*(k*34); d.polygon([(x,0),(x+s*17,0),(x+s*17+s*64,128),(x+s*64,128)],fill=(22,22,22))
    d.rectangle((0,0,255,127),outline=(22,22,22),width=6); return i
ALL=dict(note=note,hazard=hazard,caution=caution,plate=plate,batt=batt,maple=maple,bumper=bumper,moose=moose,smile=smile)
def img(n):
    if n.startswith('leaf'): i=leafimg(int(n[4:]))
    elif n.startswith('screen'): i=screen(int(n[6:]))
    else: i=ALL[n]()
    a=np.asarray(i.convert('RGBA')).astype(np.float32)/255; return np.concatenate([np.where(a[...,:3]<=.04045,a[...,:3]/12.92,((a[...,:3]+.055)/1.055)**2.4),a[...,3:]],2)
if __name__=='__main__':
    o=os.environ.get('NH', '.') + '/robots/out/'; names(o+'names.png'); S=Image.new('RGB',(1560,900),(90,90,90)); x=y=0
    for n in list(ALL)+['leaf0','leaf1','leaf2','leaf4','screen0','screen1','screen2']:
        i=(Image.fromarray((np.clip(img(n),0,1)**(1/2.2)*255).astype(np.uint8))); 
        if x+i.width>1560: x=0; y+=270
        S.paste(i.convert('RGB'),(x,y),i); x+=i.width+6
    S.save(o+'stickers.jpg',quality=88)
