# smooth body colliders and garment blanks (bind pose). usage: proxy.py <jacket faces> <trouser faces>
import sys; sys.path.insert(0,sys.path[0]); from lib import *
reset(); B=base(); V,F=B['v'],B['f']; NJ,NK=int(sys.argv[1]),int(sys.argv[2])
isl=islands(B); keep=(isl!=9)&(isl!=10)&(B["mat"]==0)|(B["mat"]==1); o=mesh("p",V,F[keep]); fill_holes(o); remesh(o,.007,14); P=verts(o); T=tris(o); print('proxy',len(P)); save('proxy',v=P,f=T,w=surf_weights(P,B,smooth_it=6,F=T))
def blank(name,off,voxel=.008,sm=20): 
    q=mesh(name,P,T); n=lap(vnormals(P,T),T,10); n/=np.linalg.norm(n,axis=1,keepdims=True); put(q,P+n*off); remesh(q,voxel,sm); return q
b=B['bones']; J=blank('jacket',.014); a0=sum(p.area for p in J.data.polygons); K=blank('pants',.009,.006,14)
pl=[]
for s in 'LR':
    m=-1 if s=='L' else 1; h=Vector(b[s+'_Hand']); d=(h-Vector(b[s+'_Forearm'])).normalized(); pl.append((h-d*.012,d,lambda c,m=m:c.x*m>.35))
nb=Vector((0,-.075,1.522)); nf=Vector((0,.075,1.470)); up=(nf-nb).normalized(); no=Vector((1,0,0)).cross(up); no=no if no.z>0 else -no
pl+=[((0,0,.845),(0,0,-1),lambda c:abs(c.x)<.35),(nb,no,lambda c:(c.x/.098)**2+((c.y+.0)/.115)**2<1 and c.z>1.38)]
quadriflow(J,int(NJ*1.45),seed=1); trim(J,pl); biggest(J); print('jacket',len(J.data.vertices)); save('jacket_blank',v=verts(J),f=qf(J))
quadriflow(K,int(NK*2.1),seed=1); trim(K,[((0,0,1.03),(0,0,1),None),((0,0,.135),(0,0,-1),None)]); biggest(K); print('pants',len(K.data.vertices)); save('pants_blank',v=verts(K),f=qf(K))
for o in (J,K): m=o.modifiers.new('w','WIREFRAME'); m.thickness=.0012; m.use_replace=False; m.material_offset=1
for o in (J,K): o.data.materials.append(mat('c',(.4,.36,.3))); o.data.materials.append(mat('k',(.02,.02,.02)))
studio(); J.data.materials.append(mat('c',(.4,.36,.3))); K.data.materials.append(mat('d',(.3,.3,.34))); bpy.data.objects['p'].data.materials.append(mat('e',(.6,.45,.4)))
sheet('proxy',[((0,-2.6,1.2),(0,0,.95),40),((1.6,2.0,1.3),(0,0,.95),40)],spp=10)
