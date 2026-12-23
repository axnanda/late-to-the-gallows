# What the machines are made of: name -> (layer of the grain stack, colour 0..255, roughness, metal, tint: 0 own colour, 1 first livery colour, 2 second, grain strength, takes paint badly/dust 0..1)
# layers: 0 moulded plastic, 1 powder coat, 2 machined metal, 3 rubber, 4 braided sleeve, 5 carbon, 6 webbing, 7 smear and blotches, 8 water
import numpy as np, cad_pieces
import geo; MAT=geo.MAT
for k in('red_wire','yellow_wire'): MAT.setdefault(k,max(MAT.values())+1)
T=dict(shell=(0,(255,255,255),.50,0,1,.7),shell2=(1,(255,255,255),.54,0,2,.8),frame=(1,(38,39,41),.56,0,0,.9),alu=(2,(168,170,172),.38,1,0,1.),steel=(2,(126,126,128),.40,1,0,.8),black=(0,(24,24,26),.46,0,0,.8),rubber=(3,(26,26,27),.86,0,0,1.),nylon=(0,(40,41,43),.60,0,0,1.),glass=(8,(4,4,6),.06,0,0,0.),cable=(4,(20,20,21),.62,0,0,1.),
 accent=(6,(116,66,34),.85,0,0,1.),battery=(1,(58,61,63),.55,0,0,1.),lamp=(8,(60,62,64),.30,0,0,0.),vest=(0,(196,158,24),.55,0,0,.8),canvas=(6,(92,84,62),.92,0,0,1.),tape=(6,(150,150,150),.5,0,0,.4),wool=(6,(90,80,60),.95,0,0,1.),copper=(8,(92,34,22),.12,1,0,0.),screen=(8,(20,40,60),.2,0,0,0.),wood=(3,(128,100,70),.82,0,0,.8),tarp=(6,(56,62,48),.72,0,0,1.),white=(0,(205,205,200),.5,0,0,.7),carbon=(5,(38,39,41),.42,0,0,1.),label=(8,(200,200,192),.6,0,0,.2),brown=(3,(64,44,30),.8,0,0,.8),glow=(8,(210,208,200),.16,0,0,0.),fabric=(6,(38,40,36),.93,0,0,1.),galv=(2,(150,153,156),.52,1,0,.7),foam=(3,(20,20,21),.95,0,0,1.),red=(8,(120,14,10),.2,0,0,0.),skin=(3,(120,80,60),.7,0,0,.3),paper=(8,(180,174,156),.85,0,0,.3),button=(0,(150,16,12),.38,0,0,.4),
 anod=(2,(42,43,46),.44,1,0,.8),ceramic=(0,(198,198,190),.52,0,0,.6),web=(6,(48,50,42),.9,0,0,1.),lens=(8,(3,3,5),.05,0,0,0.),plug=(1,(30,44,32),.5,0,0,.8),paintsteel=(1,(255,255,255),.60,0,1,1.),red_wire=(0,(130,16,12),.4,0,0,.2),yellow_wire=(0,(168,130,20),.4,0,0,.2),flag=(6,(226,84,14),.70,0,0,.6))
FLAG=dict(lamp=1,glow=2,screen=3,red=9,lens=10,copper=10)
N=max(MAT.values())+1; assert N<=48
lin=lambda c:np.where(np.asarray(c)/255.<=.04045,np.asarray(c)/255./12.92,((np.asarray(c)/255.+.055)/1.055)**2.4)
A=lin(np.array([0x6f,0x75,0x58])); B=lin(np.array([0x3d,0x41,0x38]))
def table():
    """two rows of four numbers for every material, for the shader"""
    a=np.zeros((N,4)); b=np.zeros((N,4))
    for k,i in MAT.items(): l,c,r,m,t,g=T[k]; a[i]=[*lin(c),t]; b[i]=[l,r,m,g]
    return a.round(4).tolist(),b.tolist()
def colour(m,ta=A,tb=B):
    a=np.array(table()[0]); c=a[:,:3].copy(); c[a[:,3]==1]*=ta; c[a[:,3]==2]*=tb; c[MAT['lamp']]=(.1,.3,1.2); c[MAT['glow']]=(1.,.95,.8); c[:]=np.maximum(c,.012); return c[m]
