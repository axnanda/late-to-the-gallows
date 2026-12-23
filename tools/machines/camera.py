# The yard camera that turns: assets/farm/camera.glb (node "camera", front = +Z, stands on y 0). All ours. python camera.py [preview.jpg]
# One mesh, two draws: body (colours on the points, a strip of 16 kinds of surface as picture) and glass with the lamps.
from cadin import *; import json, struct, io; from PIL import Image; from mats import T as TAB; from view import soft
TILT=.32          # site.js leans the whole thing by this much while it lives: the foot is built leaning back by the same, so it stands upright
S=.44
OWN=dict(shell=(196,197,190),shell2=(96,99,97),frame=(52,54,56))
def pieces():
    b=Build('camera/body'); R=euler(-np.degrees(TILT),0,0); O=R@np.array([0,-.165,.175])          # in front of the post or wall, on an arm; the middle of the housing is level with the point the game shoots at
    b.T=M(R,R@np.array([0,-.165,0])); b.turn([(.040,-.012),(.052,-.012),(.052,.050),(.040,.050)],(0,0,0),(0,1,0),'shell2',16); [b.box((.022,.022,.050),(s*.056,.019,0),'shell2',.003) for s in(1,-1)]; [b.cyl((s*.058,.019,-.030),(s*.058,.019,.030),.0045,'steel',.001,7) for s in(1,-1)]; b.box((.058,.012,.150),(0,-.006,.115),'shell2',.003); b.box((.012,.040,.090),(0,.006,.088),'shell2',.002); b.box((.060,.052,.010),(0,.019,.052),'shell2',.003); b.screws([(x*.021,.019+y*.016,.0575) for x in(1,-1) for y in(1,-1)],(0,0,1),.004)
    b.T=M(R,O)
    # foot: flange with bolts, column with the turning ring, cable gland, drip loop to the wall
    b.turn([(.062,-.004),(.062,.006),(.054,.010),(.050,.010),(.046,.030),(.046,.056),(.052,.060),(.052,.074),(0,.074)],(0,0,0),(0,1,0),'shell2',20); b.turn([(.0535,.0625),(.0535,.0660)],(0,0,0),(0,1,0),'rubber',20); b.screws([(.055*np.sin(a),.007,.055*np.cos(a)) for a in np.arange(6)*np.pi/3],(0,1,0),.0045)
    b.cyl((0,.018,-.046),(0,.018,-.070),.011,'nylon',.002,8); b.cable([(0,.018,-.066),(0,.012,-.095),(.012,-.040,-.098),(.016,-.110,-.080)],.0055,ends=False,n=6,sm=3); b.pl(slot(.030,.012),.0012,(0,.043,.0462),(0,0,0),'label')
    # yoke: two cheeks on a turning plate
    b.T=M(R,O+R@np.array([0,.010,0])); b.turn([(.050,.062),(.054,.066),(.054,.080),(.048,.086),(0,.086)],(0,0,0),(0,1,0),'shell',20)
    for s in(1,-1): b.add(plate(chamfer(.062,.120,.018),.012,(),.0025),'shell',(s*.079-.006,.140,.0),(0,90,0)); b.turn([(.026,0),(.026,.006),(.021,.009),(0,.009)],(s*.085,.160,.0),(s,0,0),'frame',14); b.screws([(s*.0945,.160+.014*np.cos(a),.014*np.sin(a)) for a in(.5,2.6,4.7)],(s,0,0),.0035)
    b.box((.170,.014,.056),(0,.086,0),'shell',.004)
    # housing: a long box with broken edges, seam, front ring, sun roof on standoffs, cooling ribs behind
    y=.160; b.T=M(np.eye(3),O+R@np.array([0,.170,0])-np.array([0,y,0])); b.box((.128,.106,.205),(0,y,.020),'shell',.010,seg=2); b.box((.1295,.1075,.0022),(0,y,-.030),'rubber',.0004); b.box((.120,.098,.016),(0,y,.128),'frame',.004); b.box((.112,.090,.010),(0,y,.1375),'black',.003)
    b.add(plate(chamfer(.150,.262,.016),.0026,(),.0008),'shell',(0,y+.066,.034),(-90,0,0)); [b.box((.0026,.026,.240),(s*.0745,y+.054,.034),'shell',.0008) for s in(1,-1)]; [b.cyl((s*.045,y+.050,z),(s*.045,y+.068,z),.0045,'alu',.0005,7) for s in(1,-1) for z in(-.040,.090)]; b.screws([(s*.045,y+.0688,z) for s in(1,-1) for z in(-.040,.090)],(0,1,0),.0045)
    [b.box((.104,.0035,.020),(0,y-.036+k*.012,-.091),'shell2',.0008) for k in range(7)]; b.cyl((.030,y-.030,-.083),(.030,y-.030,-.112),.009,'nylon',.002,8); b.cable([(.030,y-.030,-.108),(.034,y-.060,-.128),(.030,.085,-.100),(.014,.074,-.045)],.0055,ends=False,n=6,sm=3)
    b.screws([(sx*.052,y+sy*.041,.1365) for sx in(1,-1) for sy in(1,-1)],(0,0,1),.0036)
    # face: eye behind a deep hood, heat eye beside it, wiper, two lamp fields for the dark
    b.eye((-.020,y+.004,.1430),(0,0,1),.0235,depth=.010,hood=.012); b.eye((.036,y+.020,.1430),(0,0,1),.0115,mat='copper',depth=.006,hood=.006); b.cyl((.012,y-.036,.143),(.012,y-.036,.153),.006,'black',.001,8); b.box((.0035,.050,.004),(-.003,y-.016,.153),'black',.0008,(0,0,30)); b.box((.0025,.044,.006),(-.004,y-.014,.150),'rubber',.0006,(0,0,30))
    for s in(1,-1): b.box((.030,.074,.034),(s*.090,y-.004,.104),'black',.005); b.box((.024,.066,.0014),(s*.090,y-.004,.1216),'lens',.0004); [b.box((.0060,.0060,.0012),(s*.090+(i-1)*.0075,y-.004+(j-3.5)*.0080,.1210),'alu',.0003) for i in range(3) for j in range(8) if (i+j)%2]; b.box((.010,.020,.030),(s*.072,y-.004,.096),'frame',.002)
    b.box((.0100,.0050,.0030),(.038,y-.012,.1435),'red',.0008); b.box((.036,.018,.0008),(.0640,y+.004,-.062),'label',.0002,(0,90,0)); b.box((.030,.014,.0008),(-.0640,y-.026,.060),'vest',.0002,(0,90,0))
    return [b.out()]
def occl(V,Nn,R,n=40,far=.16):
    t,b=frame(Nn); o=V+Nn*.0012; s=np.zeros(len(V))
    for h in hemi(n,3): T,D,_,_=R.hit(o,t*h[0]+b*h[1]+Nn*h[2]); s+=np.where(T<0,1.,np.clip(D/far,0,1)**1.2)
    return s/n
def bake():
    q=pieces()[0]; n=soft(q['v'],q['f']); V=q['v'][q['f'].reshape(-1)]; Nn=n.reshape(-1,3); m=np.repeat(q['m'],3); R=Rays(q['v'],q['f']); K=np.round(np.c_[V/1e-5,Nn*50]).astype(np.int64); _,a,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); ao=occl(V[a],Nn[a],R,48,.10)[inv.reshape(-1)]
    names={i:k for k,i in MAT.items()}; kinds=[]; C=np.zeros((len(V),3)); U=np.zeros((len(V),2)); glass=np.zeros(len(V),bool)
    for i in np.unique(m):
        k=names[i]; t=TAB[k]; w=m==i; r,met=t[2],t[3]; c=np.array(OWN.get(k,t[1]),float)/255; key=(round(r,2),met); glass[w]=k in('lens','copper','red')
        if key not in kinds: kinds.append(key)
        C[w]=np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4); U[w]=((kinds.index(key)+.5)/16,.5)
        if k=='red': C[w]=(.9,.02,.01)
        if k=='label': C[w]=(.62,.60,.50)
    # weather: dust lies on what looks up, rain runs grey under the edges, corners are rubbed
    noise=lambda p,s:.5+.5*np.sin(p[:,0]*s*1.7+np.sin(p[:,1]*s*2.3)*1.6)*np.cos(p[:,2]*s*1.9+np.sin(p[:,0]*s)*1.3); up=np.clip(Nn[:,1],0,1); g=noise(V,38.)*.5+noise(V,91.)*.5; dirt=np.clip((1-ao)*.9+up*.28*g+.10*g,0,.62)*(~glass); C=C*(1-dirt[:,None])+dirt[:,None]*np.array([.060,.052,.040]); C*=(.55+.45*ao)[:,None]
    return V,Nn,C,U,glass,kinds,q
def write(path):
    V,Nn,C,U,glass,kinds,q=bake(); im=np.zeros((1,16,3),np.uint8); im[...,1]=140
    for i,(r,met) in enumerate(kinds): assert i<16; im[0,i]=(255,round(r*255),255 if met else 0)
    png=io.BytesIO(); Image.fromarray(im).save(png,'PNG'); png=png.getvalue(); blob=b''; views=[]; acc=[]; prim=[]
    def put(x,target,comp,typ,norm=False,mm=False,stride=None):
        nonlocal blob; blob+=b'\0'*(-len(blob)%4); d=x.tobytes(); views.append(dict(buffer=0,byteOffset=len(blob),byteLength=len(d),target=target,**({'byteStride':stride} if stride else {}))); blob+=d; a=dict(bufferView=len(views)-1,componentType=comp,count=len(x),type=typ)
        if norm: a['normalized']=True
        if mm: a['min']=[float(v) for v in x[:,:3].min(0)]; a['max']=[float(v) for v in x[:,:3].max(0)]
        acc.append(a); return len(acc)-1
    for part,mat in((~glass,0),(glass,1)):
        v,n,c,u=V[part],Nn[part],C[part],U[part]; P=np.zeros((len(v),4),np.int16); assert np.abs(v).max()<S; P[:,:3]=np.round(v*32767/S); K=np.c_[P,np.round(n*127),np.round(np.clip(c,0,1)*65535),np.round(u*65535)].astype(np.int64); _,first,inv=np.unique(K,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1).astype(np.uint32); ok=np.array([len(set(t))==3 for t in inv.reshape(-1,3)]); I=np.ascontiguousarray(inv.reshape(-1,3)[ok].reshape(-1),np.uint32); o=np.zeros_like(I); mo.optimize_vertex_cache(o,I,len(I),len(first)); N8=np.zeros((len(first),4),np.int8); N8[:,:3]=np.round(n[first]*127); C16=np.full((len(first),4),65535,np.uint16); C16[:,:3]=np.round(np.clip(c[first],0,1)*65535)
        prim.append(dict(attributes=dict(POSITION=put(P[first],34962,5122,'VEC3',True,True,8),NORMAL=put(N8,34962,5120,'VEC3',True,False,4),COLOR_0=put(C16,34962,5123,'VEC4',True),TEXCOORD_0=put(np.round(u[first]*65535).astype(np.uint16),34962,5123,'VEC2',True)),indices=put(o.astype(np.uint16),34963,5123,'SCALAR'),material=mat)); print('triangles',len(o)//3,'points',len(first))
    blob+=b'\0'*(-len(blob)%4); views.append(dict(buffer=0,byteOffset=len(blob),byteLength=len(png))); blob+=png; blob+=b'\0'*(-len(blob)%4); s=S
    j=dict(asset=dict(version='2.0',generator='tools/machines/camera.py'),extensionsUsed=['KHR_mesh_quantization'],extensionsRequired=['KHR_mesh_quantization'],scene=0,scenes=[dict(nodes=[0])],nodes=[dict(name='camera',mesh=0,scale=[s,s,s])],meshes=[dict(name='camera',primitives=prim)],samplers=[dict(magFilter=9728,minFilter=9728)],images=[dict(bufferView=len(views)-1,mimeType='image/png')],textures=[dict(sampler=0,source=0)],
        materials=[dict(name='camera_body',pbrMetallicRoughness=dict(metallicFactor=1,roughnessFactor=1,metallicRoughnessTexture=dict(index=0))),dict(name='camera_glass',pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=.06))],accessors=acc,bufferViews=views,buffers=[dict(byteLength=len(blob))])
    t=json.dumps(j,separators=(',',':')).encode(); t+=b' '*(-len(t)%4); open(path,'wb').write(struct.pack('<III',0x46546C67,2,12+8+len(t)+8+len(blob))+struct.pack('<II',len(t),0x4E4F534A)+t+struct.pack('<II',len(blob),0x4E4942)+blob); print(path,os.path.getsize(path)//1024,'kB')
if __name__=='__main__':
    H=os.path.dirname(os.path.abspath(__file__))+'/../../assets/farm/'; write(H+'camera.glb')
    if len(sys.argv)>1:
        import view; q=pieces(); q[0]['place']=[('body',M(euler(np.degrees(TILT),180,0),(0,.4,0)))]; view.sheet(q,sys.argv[1],[((.45,.50,-.95),(0,.38,-.12),34),((-.55,.65,.55),(0,.38,-.1),36),((.85,.40,-.10),(0,.38,-.1),34),((.1,.20,-.85),(0,.38,-.1),30)],w=600,h=600,cols=2)
