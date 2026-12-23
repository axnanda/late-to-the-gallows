# The surfaces of the machines as tiles that repeat, and one sheet of labels. All drawn here, nothing downloaded.
# python grain.py  ->  assets/models/robots/grain0..8.webp (R G slope, B height / wear), labels.webp
import sys,os; sys.dont_write_bytecode=True; import numpy as np; from PIL import Image,ImageDraw,ImageFont,ImageFilter
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=HERE+'/../../assets/models/robots/'; N=1024
fx=np.fft.fftfreq(N)[:,None]; fy=np.fft.fftfreq(N)[None]; FQ=np.hypot(fx,fy)+1e-6
def band(r,lo,hi,p=0,ax=1.,ay=1.):
    f=np.hypot(fx*ay,fy*ax)+1e-6; x=np.fft.ifft2(np.fft.fft2(r.normal(size=(N,N)))*np.exp(-(f/hi)**2)*(1-np.exp(-(f/lo)**2))/f**p).real; return (x-x.mean())/x.std()
def soft(h,s): return np.fft.ifft2(np.fft.fft2(h)*np.exp(-2*(np.pi*s*FQ)**2)).real
def scratches(r,n,lo,hi,ang=None,w=(.4,1.)):
    h=np.zeros((N,N))
    for _ in range(n):
        a=r.random()*np.pi if ang is None else ang+r.normal()*.12; x,y=r.random(2)*N; L=int(lo+r.random()**2*(hi-lo)); t=np.arange(L); c=r.normal()*8; X=x+np.cos(a)*t-np.sin(a)*c*np.sin(np.pi*t/L); Y=y+np.sin(a)*t+np.cos(a)*c*np.sin(np.pi*t/L); k=np.sin(np.pi*(t+1)/(L+1))**.5*r.uniform(*w); np.maximum.at(h,(Y.astype(int)%N,X.astype(int)%N),k)
    return h
def save(i,h,b,g):
    """h height for the slope, b third channel 0..1, g strength"""
    gx=(np.roll(h,-1,1)-np.roll(h,1,1))/2*g; gy=(np.roll(h,-1,0)-np.roll(h,1,0))/2*g; a=np.stack([.5-gx*.5,.5-gy*.5,b],2); print(i,'slope rms %.3f'%np.sqrt((gx**2+gy**2).mean()),'b %.2f..%.2f'%(b.min(),b.max())); Image.fromarray((np.clip(a,0,1)*255+.5).astype(np.uint8)).save(OUT+f'grain{i}.webp',quality=84,method=6)
def tiles():
    r=np.random.default_rng(31)
    h=band(r,.03,.13)*.6+band(r,.10,.30)*.25; s=scratches(r,260,20,160); save(0,h-soft(s,.8)*3,np.clip(.5+band(r,.004,.03,.8)*.12+s*.35,0,1),.10)                                   # spark-eroded plastic with hairlines
    h=band(r,.008,.035)*1.6+band(r,.05,.20)*.18; s=scratches(r,170,20,220); save(1,h-soft(s,.9)*3,np.clip(.5+band(r,.004,.02,.8)*.13+s*.4,0,1),.13)                                # powder coat: orange peel
    h=band(r,.02,.40,0,14.,.8)*.5; s=scratches(r,420,30,320); save(2,h-soft(s,.7)*2.5,np.clip(.5+band(r,.004,.05,.8,5.,1.)*.15-s*.3,0,1),.09)                                       # machined, faint lines one way
    h=band(r,.05,.28)*.5; p=(band(r,.02,.09)>2.1)*1.; save(3,h-soft(p,1.5)*4,np.clip(.55+band(r,.004,.03,.9)*.16-p*.2,0,1),.16)                                                      # rubber with pits
    y,x=np.mgrid[0:N,0:N]/N; k=16; u=(x+y)*k; v=(x-y)*k; w=np.floor(u)+np.floor(v); a=np.where(w%2<1,np.sin(np.pi*(u%1)),np.sin(np.pi*(v%1))); t=np.where(w%2<1,np.sin(u*np.pi*2*0+v*np.pi*8),np.sin(u*np.pi*8)); save(4,a*9+t*.8+band(r,.08,.3)*.3,np.clip(.25+.6*a,0,1),.11)                          # braided sleeve
    k=32; u=x*k; v=y*k; i,j=np.floor(u),np.floor(v); warp=((i+j)%4)<2; a=np.where(warp,np.sin(np.pi*(u%1)),np.sin(np.pi*(v%1))); f=np.where(warp,np.sin(u*np.pi*12),np.sin(v*np.pi*12)); save(5,a*2.2+f*.30,np.clip(np.where(warp,.36,.62)+f*.04+.1*(a-.6),0,1),.12)                                          # carbon twill under resin
    k=24; u=x*k; v=y*k*1.6; v=y*40; i,j=np.floor(u),np.floor(v); o=((i+j)%2)<1; a=np.where(o,np.sin(np.pi*(u%1))*(.6+.4*np.sin(np.pi*(v%1))),np.sin(np.pi*(v%1))*(.5+.3*np.sin(np.pi*(u%1)))); save(6,a*7+band(r,.1,.3)*.5,np.clip(.2+.65*a+band(r,.01,.1)*.05,0,1),.12)                                     # woven strap
    # 7: R blotches, G runs and spatter, B clods
    R=np.clip(.5+band(r,.002,.02,1.2)*.17+band(r,.02,.12,.6)*.06,0,1); G=np.zeros((N,N)); im=Image.new('L',(N*2,N*2)); d=ImageDraw.Draw(im)
    for _ in range(520):
        x0,y0=r.random(2)*N*2; q=2+r.random()**4*18; 
        for ox in(-N*2,0,N*2):
            for oy in(-N*2,0,N*2): d.ellipse((x0+ox-q,y0+oy-q*r.uniform(.8,1.3),x0+ox+q,y0+oy+q*r.uniform(.8,1.3)),fill=int(150+r.random()*105)); 
        if q>9:
            L=q*r.uniform(1,7); [d.line((x0+ox,y0+oy,x0+ox,y0+oy+L),fill=200,width=int(q*.6)) for ox in(-N*2,0,N*2) for oy in(-N*2,0,N*2)]
    G=np.asarray(im.resize((N,N),Image.BOX)).astype(float)/255; B=np.clip(.5+band(r,.006,.05,.7)*.16+band(r,.05,.25,.3)*.07,0,1); a=np.stack([R,G,B],2); Image.fromarray((a*255+.5).astype(np.uint8)).save(OUT+'grain7.webp',quality=84,method=6)
    # 8: drops of rain
    h=np.zeros((N,N)); m=np.zeros((N,N)); yy,xx=np.mgrid[-40:41,-40:41]
    for _ in range(1500):
        q=2.2+r.random()**5*22; x0,y0=(r.random(2)*N).astype(int); a=np.hypot(xx,yy*r.uniform(.8,1.1)); k=np.sqrt(np.clip(1-(a/q)**2,0,1))*q; Y=(yy+y0)%N; X=(xx+x0)%N; h[Y,X]=np.maximum(h[Y,X],k); m[Y,X]=np.maximum(m[Y,X],(k>0)*1.)
    save(8,h,np.clip(soft(m,.7),0,1),.42)
    for i in range(9): print(f'grain{i}',os.path.getsize(OUT+f'grain{i}.webp')//1000,'kB',end=' ')
F=lambda n,s:ImageFont.truetype('/usr/share/fonts/truetype/'+n,s)
SANS='dejavu/DejaVuSans-Bold.ttf'; COND='liberation/LiberationSansNarrow-Bold.ttf'; MONO='dejavu/DejaVuSansMono.ttf'
if not os.path.exists('/usr/share/fonts/truetype/'+COND): COND='liberation/LiberationSans-Bold.ttf'
# name: (x, y, w, h) in steps of 8 picture points; kept in one place for pack.py
SHEET=dict(stop=(0,0,32,12),pinch=(32,0,32,16),volt=(64,0,32,16),plate=(96,0,40,20),service=(136,0,32,20),lift=(168,0,20,20),keep=(188,0,60,12),stripes=(188,12,60,8),charge=(0,12,32,10),batt=(0,22,48,26),tread=(48,20,40,10),arrow=(88,20,16,10),check=(104,20,24,12),qr=(136,20,20,20),strip=(156,20,60,8),cap=(216,20,20,12),
 scuffA=(0,56,64,32),scuffB=(64,56,48,32),smear=(112,56,48,40),tapeA=(160,40,40,14),tapeB=(200,40,48,12),torque=(236,20,8,8),stencil1=(160,56,88,16),stencil2=(160,72,64,14),chalk=(160,86,56,20),drip=(216,86,32,34),patch=(0,96,40,30),fuse=(40,96,32,18),port=(72,96,32,14),tally=(104,100,48,16),light=(72,112,32,14),grime=(0,48,8,8),screen0=(0,128,80,40),screen1=(80,128,80,40),screen2=(160,128,80,40))
def screens(put):
    """what the operators see: the unit's own grey camera, the map of the farm, the list of units. G light, B colour (0 the grey-green of the feed, .5 amber, 1 red)"""
    w,h=640,320; T=lambda d,x,y,t,s=13,c=(255,235,0): d.text((x,y),t,font=F(MONO,s),fill=c); r=np.random.default_rng(5)
    g=np.zeros((h,w)); y=np.arange(h)[:,None]; x=np.arange(w); hz=122+12*np.sin(x/70.)+5*np.sin(x/23.); g+=np.where(y<hz,.78-y*.0012,.34-(y-hz)*.0009)
    for q in r.integers(0,w,64):
        b=int(r.integers(2,13)); top=int(r.integers(0,70)); foot=int(126+b*9); g[top:foot,q:q+b]=.14+r.random()*.10
        for _ in range(7): a=int(r.integers(top,max(top+2,foot-40))); L=int(r.integers(6,38)); s=1 if r.random()<.5 else -1; [g.__setitem__((min(h-1,max(0,a-k//2)),(q+s*k)%w),.20) for k in range(L)]
    g[96:170,404:520]=.30; g[80:97,396:528]=.44; g[118:170,446:470]=.10; g[110:126,416:434]=.86; n=np.asarray(Image.fromarray((r.random((40,80))*255).astype(np.uint8)).resize((w,h),3)).astype(float)/255; g=g*(.62+n*.7)+r.normal(0,.030,(h,w)); g=np.asarray(Image.fromarray((g.clip(0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))).astype(float)/255; g*=1-.35*(((x-w/2)/(w/2))**2+((y-h/2)/(h/2))**2)/2
    i=Image.fromarray((np.stack([np.ones_like(g),g,np.zeros_like(g)],2).clip(0,1)*255).astype(np.uint8)); d=ImageDraw.Draw(i); c=(255,245,0); [d.line(l,fill=c,width=2) for l in((w/2-22,h/2,w/2-7,h/2),(w/2+7,h/2,w/2+22,h/2),(w/2,h/2+7,w/2,h/2+18))]; d.rectangle((424,138,446,186),outline=(255,240,128),width=2); T(d,450,140,'MOVEMENT 0.61',12,(255,240,128)); T(d,14,10,'UNIT 07   OPERATOR HAS CONTROL   LINK 41 ms',14); T(d,14,h-26,'BATT 63%    0.4 m/s    HDG 214    GRIP OPEN',14); d.ellipse((w-32,12,w-20,24),fill=(255,235,255)); put('screen0',i)
    i=Image.new('RGB',(w,h),(255,30,0)); d=ImageDraw.Draw(i); [d.line((a,0,a,h),fill=(255,58,0)) for a in range(0,w,40)]; [d.line((0,a,w,a),fill=(255,58,0)) for a in range(0,h,40)]
    for q in range(11): d.line([(a,30+q*27+20*np.sin(a/85+q*.7)+9*np.sin(a/33+q)) for a in range(0,w+8,8)],fill=(255,92,0),width=1)
    d.line([(0,262),(130,230),(250,186),(360,160),(500,128),(640,70)],fill=(255,170,0),width=5); d.rectangle((318,150,372,186),outline=(255,225,0),width=2); d.rectangle((400,176,452,204),outline=(255,225,0),width=2); d.polygon([(470,90),(520,80),(536,118),(486,130)],outline=(255,225,0))
    for q in range(24): a,b=int(r.integers(30,w-50)),int(r.integers(24,h-24)); k=q%6; C=(255,235,0) if k<4 else (255,235,128) if k==4 else (255,220,255); d.ellipse((a-4,b-4,a+4,b+4),fill=C); T(d,a+7,b-7,'%02d'%(q+1),11,(255,175,0))
    put('screen1',i)
    i=Image.new('RGB',(w,h),(255,26,0)); d=ImageDraw.Draw(i); T(d,14,8,'UNITS 31/38 AWAKE     OPERATORS 3 AT DESK',16)
    for q in range(12): b=38+q*23; d.rectangle((10,b,w-11,b+18),fill=(255,52,0)); T(d,16,b+2,'%02d'%(q+1)); l=int(r.integers(24,170)); d.rectangle((60,b+5,60+l,b+13),fill=(255,170,0 if l>70 else 128)); m=['LOOP','LOOP','DRIVEN BY WARDEN','OPERATOR','ON DOCK','NO LINK'][int(r.integers(0,6))]; T(d,250,b+2,m,13,(255,225,0) if m!='NO LINK' else (255,225,255)); T(d,470,b+2,'%4.1f C   %3d m'%(r.uniform(-2,31),r.integers(12,460)),13,(255,150,0))
    put('screen2',i)
def labels():
    """R how much of it is there, G how light, B colour: 0 none, .5 yellow, 1 red"""
    im=Image.new('RGB',(2048,1344)); 
    def cell(n):
        x,y,w,h=SHEET[n]; return Image.new('RGB',(w*8,h*8)),w*8,h*8
    def put(n,i): x,y,w,h=SHEET[n]; im.paste(i,(x*8,y*8))
    def fit(d,box,t,font,fill,al='c'):
        x0,y0,x1,y1=box; s=int((y1-y0)*1.25)
        while s>6:
            f=F(font,s); b=d.textbbox((0,0),t,font=f)
            if b[2]-b[0]<=x1-x0 and b[3]-b[1]<=y1-y0: break
            s-=1
        X=(x0+x1-(b[2]-b[0]))/2 if al=='c' else x0; d.text((X-b[0],(y0+y1-(b[3]-b[1]))/2-b[1]),t,font=f,fill=fill)
    WH=(255,225,0); BK=(255,14,0); YE=(255,190,128); RE=(255,70,255); GR=(255,130,0)
    def sticker(n,bg,draw,rad=8): i,w,h=cell(n); d=ImageDraw.Draw(i); d.rounded_rectangle((3,3,w-4,h-4),rad,fill=bg); draw(d,w,h); put(n,i)
    sticker('stop',YE,lambda d,w,h:(d.rectangle((10,10,w-11,h-11),outline=BK,width=3),fit(d,(20,16,w-20,h*.60),'EMERGENCY STOP',COND,BK),fit(d,(20,h*.64,w-20,h-18),'TWIST TO RELEASE',COND,BK)))
    def tri(d,x,y,s,mark='!'): d.polygon([(x,y-s),(x-s*1.05,y+s*.8),(x+s*1.05,y+s*.8)],fill=BK); d.polygon([(x,y-s*.70),(x-s*.78,y+s*.64),(x+s*.78,y+s*.64)],fill=YE); fit(d,(x-s*.4,y-s*.38,x+s*.4,y+s*.56),mark,SANS,BK)
    sticker('pinch',YE,lambda d,w,h:(tri(d,58,h/2,40),fit(d,(112,16,w-14,50),'MOVING PARTS',COND,BK),fit(d,(112,56,w-14,82),'KEEP HANDS',COND,BK),fit(d,(112,86,w-14,112),'CLEAR',COND,BK)))
    sticker('volt',YE,lambda d,w,h:(tri(d,58,h/2,40),fit(d,(112,18,w-14,62),'48 V DC',SANS,BK),fit(d,(112,72,w-14,106),'ISOLATE FIRST',COND,BK)))
    def plate_(d,w,h):
        fit(d,(16,14,w-90,40),'MACHINE DATA',COND,BK,'l'); 
        for k,t in enumerate(('TYPE     4 / B','SERIAL   31-0417','MASS     62 KG','SUPPLY   48 V 22 AH')): d.text((18,48+k*22),t,font=F(MONO,17),fill=BK)
        r=np.random.default_rng(4); x=w-92; 
        while x<w-20: q=int(r.integers(1,5)); d.rectangle((x,16,x+q,64),fill=BK); x+=q+int(r.integers(2,5))
        d.rectangle((6,6,w-7,h-7),outline=BK,width=2); [d.ellipse((a-5,b-5,a+5,b+5),fill=GR) for a in(16,w-17) for b in(h-17,)]
    sticker('plate',(255,170,0),plate_,4)
    sticker('service',WH,lambda d,w,h:(fit(d,(14,14,w-14,44),'SERVICE DUE',COND,BK),[d.line((14,56+k*22,w-14,56+k*22),fill=BK,width=2) for k in range(5)],[d.text((18,58+k*22),t,font=F(MONO,17),fill=(255,40,0)) for k,t in enumerate(('06 MAY   OK','19 JUL   OK','02 SEP   OK','       ','       '))]),5)
    sticker('lift',(0,0,0),lambda d,w,h:(d.polygon([(w/2,12),(w/2-44,64),(w/2-18,64),(w/2-18,92),(w/2+18,92),(w/2+18,64),(w/2+44,64)],fill=WH),fit(d,(10,104,w-10,144),'LIFT',SANS,WH)))
    sticker('keep',(0,0,0),lambda d,w,h:fit(d,(10,12,w-10,h-12),'STAY BACK 2 M',SANS,WH))
    i,w,h=cell('stripes'); d=ImageDraw.Draw(i); d.rectangle((0,0,w,h),fill=YE); [d.polygon([(x,h),(x+30,h),(x+30+h,0),(x+h,0)],fill=BK) for x in range(-90,w,60)]; put('stripes',i)
    sticker('charge',(255,30,0),lambda d,w,h:(d.polygon([(34,12),(18,44),(32,44),(26,68),(48,34),(33,34),(42,12)],fill=YE),fit(d,(62,16,w-12,h-16),'CHARGE',COND,WH)))
    def bat(d,w,h):
        d.rectangle((3,3,w-4,58),fill=(255,30,0)); fit(d,(16,14,w-16,50),'LITHIUM ION BATTERY PACK',COND,WH)
        for k,t in enumerate(('48.1 V   22 AH   1058 WH','CHARGE 0..45 C   DO NOT OPEN','DO NOT CRUSH OR BURN','MADE 2030-11')): d.text((18,68+k*27),t,font=F(MONO,20),fill=BK)
        tri(d,w-52,150,34)
    sticker('batt',WH,bat,6)
    sticker('tread',(0,0,0),lambda d,w,h:fit(d,(8,8,w-8,h-8),'NO STEP',SANS,WH)); sticker('arrow',(0,0,0),lambda d,w,h:d.polygon([(8,h/2),(56,8),(56,30),(w-10,30),(w-10,h-30),(56,h-30),(56,h-8)],fill=WH)); sticker('check',(255,120,0),lambda d,w,h:(d.ellipse((12,14,80,82),outline=BK,width=5),fit(d,(24,28,68,70),'QC',SANS,BK),fit(d,(90,20,w-10,48),'PASS',SANS,BK),fit(d,(90,54,w-10,80),'B-SHIFT',COND,BK)))
    r=np.random.default_rng(8); q=(r.random((15,15))<.5); 
    for a,b in((0,0),(0,10),(10,0)): q[a:a+5,b:b+5]=1; q[a+1:a+4,b+1:b+4]=0; q[a+2,b+2]=1
    i,w,h=cell('qr'); d=ImageDraw.Draw(i); d.rectangle((2,2,w-3,h-3),fill=WH); [d.rectangle((12+x*9,12+y*9,12+x*9+8,12+y*9+8),fill=BK) for y in range(15) for x in range(15) if q[y,x]]; put('qr',i)
    sticker('strip',(255,40,0),lambda d,w,h:fit(d,(14,14,w-14,h-14),'REMOTELY OPERATED - MAY MOVE AT ANY TIME',COND,WH),4); sticker('cap',WH,lambda d,w,h:(fit(d,(10,10,w-10,50),'MAX',COND,BK),fit(d,(10,50,w-10,88),'25 KG',COND,BK)))
    sticker('fuse',(255,170,0),lambda d,w,h:[d.text((14,12+k*31),t,font=F(MONO,21),fill=BK) for k,t in enumerate(('F1 DRIVE  60A','F2 LOGIC   5A','F3 RADIO   3A','F4 LAMPS  10A'))],4); sticker('port',(255,30,0),lambda d,w,h:(fit(d,(12,12,w-12,54),'DATA',SANS,WH),fit(d,(12,62,w-12,98),'AUTHORISED ONLY',COND,WH)),4); sticker('light',(255,170,0),lambda d,w,h:(fit(d,(12,14,w-12,54),'DO NOT WASH',COND,BK),fit(d,(12,60,w-12,96),'UNDER PRESSURE',COND,BK)),4)
    i,w,h=cell('torque'); d=ImageDraw.Draw(i); d.rectangle((26,0,38,64),fill=YE); put('torque',i)
    # sprayed through a stencil, in a hurry: bridges in the letters, soft edges, holes
    def stencil(n,t,s):
        i,w,h=cell(n); m=Image.new('L',(w,h)); d=ImageDraw.Draw(m); fit(d,(10,8,w-10,h-8),t,SANS,255); [d.rectangle((x,0,x+3,h),fill=0) for x in range(0)]; m=m.filter(ImageFilter.GaussianBlur(2.1)); g=np.random.default_rng(s); z=np.asarray(Image.fromarray((g.random((h//10,w//10))*255).astype(np.uint8)).resize((w,h),3)).astype(float)/255; a=np.clip(np.asarray(m)/255*1.5-.25*(1-z)-.12,0,1)+.05*(z>.72)*(g.random((h,w))<.06); put(n,Image.fromarray((np.stack([np.clip(a,0,1),np.full((h,w),.92),np.zeros((h,w))],2)*255).astype(np.uint8)))
    stencil('stencil1','DO NOT APPROACH',1); stencil('stencil2','LEASED UNIT',2)
    def noise(w,h,s,k): g=np.random.default_rng(s); return np.asarray(Image.fromarray((g.random((max(2,h//k),max(2,w//k)))*255).astype(np.uint8)).resize((w,h),3)).astype(float)/255
    def scuff(n,s,L):
        i,w,h=cell(n); m=Image.new('L',(w*2,h*2)); d=ImageDraw.Draw(m); g=np.random.default_rng(s); a0=g.uniform(-.25,.25)
        for _ in range(L):
            x,y=(.5+g.normal()*.18)*w*2,(.5+g.normal()*.18)*h*2; l=g.uniform(20,w*.8); a=a0+g.normal()*.16; d.line((x-np.cos(a)*l/2,y-np.sin(a)*l/2,x+np.cos(a)*l/2,y+np.sin(a)*l/2),fill=int(g.uniform(90,255)),width=int(g.choice([1,1,2,2,3,5])))
        m=np.asarray(m.resize((w,h),Image.BOX)).astype(float)/255; e=np.minimum(np.minimum(*np.meshgrid(np.r_[np.linspace(0,1,w//2),np.linspace(1,0,w-w//2)],np.r_[np.linspace(0,1,h//2),np.linspace(1,0,h-h//2)]))*5,1); m=np.clip(m*(.5+noise(w,h,s,9))*e,0,1); put(n,Image.fromarray((np.stack([m,.45+.5*noise(w,h,s+1,14),np.zeros((h,w))],2)*255).clip(0,255).astype(np.uint8)))
    scuff('scuffA',3,120); scuff('scuffB',5,80)
    i,w,h=cell('smear'); y,x=np.mgrid[0:h,0:w]; m=sum(np.exp(-(((x-w*(.18+.16*k)-10*np.sin(y/40+k))/(w*.055))**2))*np.clip(1-abs(y-h*(.45+.04*k))/(h*(.38-.03*k)),0,1) for k in range(5)); put('smear',Image.fromarray((np.stack([np.clip(m*(.3+noise(w,h,7,7)*.9),0,1),np.full((h,w),.10),np.zeros((h,w))],2)*255).astype(np.uint8)))
    for n,g0,s in(('tapeA',.30,11),('tapeB',.72,12)):
        i,w,h=cell(n); y,x=np.mgrid[0:h,0:w]; z=noise(w,h,s,8); a=((x>8+z*10)&(x<w-9-z*10)&(y>5)&(y<h-6))*1.; ribs=.5+.5*np.sin(x*1.25); put(n,Image.fromarray((np.stack([a,g0*(.82+.10*ribs+.16*z)*(1-.35*np.exp(-((x-w*.62)/3)**2)),np.zeros((h,w))],2)*255).clip(0,255).astype(np.uint8)))
    i,w,h=cell('chalk'); d=ImageDraw.Draw(i); d.text((14,20),'KEEP',font=F(SANS,64),fill=WH); d.text((190,60),'4 U',font=F(SANS,74),fill=WH); d.line((18,100,170,112),fill=WH,width=7); a=np.asarray(i).astype(float); a[...,0]*=np.clip(noise(w,h,21,3)*1.7-.35,0,1); put('chalk',Image.fromarray(a.astype(np.uint8)))
    i,w,h=cell('tally'); d=ImageDraw.Draw(i); [d.line((20+k*24,24+(k%3)*4,14+k*24,102),fill=WH,width=9) for k in range(4)]; d.line((6,92,112,36),fill=WH,width=9); [d.line((150+k*24,24+(k%2)*6,146+k*24,102),fill=WH,width=9) for k in range(3)]; a=np.asarray(i).astype(float); a[...,0]*=np.clip(noise(w,h,23,4)*1.6-.2,0,1); put('tally',Image.fromarray(a.astype(np.uint8)))
    i,w,h=cell('drip'); m=Image.new('L',(w,h)); d=ImageDraw.Draw(m); g=np.random.default_rng(9)
    for k in range(16): x=g.uniform(20,w-20); l=g.uniform(40,h-20); q=g.uniform(3,9); d.line((x,0,x,l),fill=int(g.uniform(120,230)),width=int(q)); d.ellipse((x-q*.7,l-q,x+q*.7,l+q),fill=235)
    m=np.asarray(m.filter(ImageFilter.GaussianBlur(1.4))).astype(float)/255; put('drip',Image.fromarray((np.stack([m*(.4+.6*noise(w,h,3,12)),np.full((h,w),.08),np.zeros((h,w))],2)*255).astype(np.uint8)))
    i,w,h=cell('patch'); y,x=np.mgrid[0:h,0:w]; z=noise(w,h,31,30)*.6+noise(w,h,32,8)*.4; e=np.minimum(np.minimum(x,w-1-x)/(w*.22),np.minimum(y,h-1-y)/(h*.22)); put('patch',Image.fromarray((np.stack([np.clip((e-.9*z)*3,0,1),np.full((h,w),.5),np.zeros((h,w))],2)*255).astype(np.uint8)))
    screens(put)
    im.save(OUT+'labels.webp',quality=88,method=6); print('labels',os.path.getsize(OUT+'labels.webp')//1000,'kB')
if __name__=='__main__': os.makedirs(OUT,exist_ok=True); 'labels' in sys.argv or tiles(); labels()
