import sys; sys.path.insert(0,sys.path[0]); from garb import *
reset(); B=base(); t=time.time(); V,F,I=top(B); V2,F2,I2=pants(B); print('built',time.time()-t,len(V),len(V2)); studio(); px=load('proxy'); b=mesh('b',px['v'],px['f']); b.data.materials.append(mat('e',(.6,.45,.4)))
for V_,F_,c in ((V,F,(.4,.36,.3)),(V2,F2,(.3,.3,.34))): o=mesh('g',V_,F_,smooth=False); o.data.materials.append(mat('c',c)); wire(o)
sheet('blanks',[((0,-2.6,1.2),(0,0,.95),40),((1.6,2.0,1.3),(0,0,.95),40),((1.3,-1.2,1.7),(.1,0,1.3),28)],spp=10)
