// Vertex half of the forest: where every trunk, twig, leaf and blade is, how it leans, bends in the wind, gets out of
// the way of someone running past, and which picture a far tree shows. The fragment half (colour and light) is forest-shaders.js.
//
// Tree and plant data live in one float texture, two texels each (packTree / packPlant below); an instance is only a number:
// whole part = row in that texture, fraction = how far a change of detail has got (0 = none; under .5 coming in; over .5 going out).

import { manyGLSL } from './gfx/many.js';
export const DW = 2048;                                                                                                    // texture width: 1024 entries per row
const q = (x, n) => Math.max(0, Math.min((1 << n) - 1, Math.round(x * ((1 << n) - 1)))), wrap = (a, n) => ((Math.round(a / 6.2831853 * (1 << n)) % (1 << n)) + (1 << n)) % (1 << n);
export const tint = (r, g, b) => Math.round(Math.max(0, Math.min(2, r)) * 127.5) * 65536 + Math.round(Math.max(0, Math.min(2, g)) * 127.5) * 256 + Math.round(Math.max(0, Math.min(2, b)) * 127.5);
// girth: trunk thickness against the model (.25..2.25); lean 0..1 = 0..35 degrees; bow 0..1 = bends over by up to a third of its height; keep 0..1 leaves still on; char 0..1 burnt
export const packTree = (d, o, x, y, z, s, yaw, girth, col, dir, lean, bow, keep, char, kind) => { d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = wrap(yaw, 10) * 1024 + q((girth - .25) / 2, 10); d[o + 5] = col; d[o + 6] = ((wrap(dir, 6) * 32 + q(lean, 5)) * 32 + q(bow, 5)) * 256 + q(keep, 5) * 8 + q(char, 3); d[o + 7] = kind; };
// q: rotation (x y z w, w >= 0); sky 0..1 light from above; reach in metres, step 1/2; inner likewise; high: its height against its width
export const packPlant = (d, o, x, y, z, s, qx, qy, qz, qw, col, sky, inner, reach, high = 1) => { const f = qw < 0 ? -1 : 1; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = s; d[o + 4] = (q((qx * f + 1) / 2, 8) * 256 + q((qy * f + 1) / 2, 8)) * 256 + q((qz * f + 1) / 2, 8); d[o + 5] = col; d[o + 6] = (q(sky, 8) * 256 + Math.min(255, Math.round(inner * 2))) * 256 + Math.min(255, Math.round(reach * 2)); d[o + 7] = high; };

export const noise = `float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }`;

// One wind for everything: slow gust fronts that travel over the land. uWind = direction xz, strength, metres travelled so far.
export const WIND = `
uniform vec4 uWind; uniform sampler2D uAir;
float gust(vec2 p){ vec2 t=textureLod(uAir,(p-uWind.xy*uWind.w)/236.,0.).rg; return smoothstep(.30,.78,t.r*.62+t.g*.38); }`;

const head = `
attribute vec4 aN; attribute vec4 aD; uniform vec3 uCam; uniform float uTime; uniform vec4 uLod; uniform vec4 uStir[6]; uniform vec4 uStirV[6];
varying vec4 vL; varying vec3 vT; varying vec2 vU; varying float vKind; varying float vRnd; varying float vH; varying float vNear; varying vec3 vCtr;
// THIRD: in the view from behind the leaves between the camera and the man melt away. uMan: his chest, w 1 = that view. 1 = stays, .1 = nearly gone
uniform vec4 uMan; float tube(vec3 p){ if(uMan.w<=0.) return 1.; vec3 m=uMan.xyz-uCam,q=p-uCam; float t=clamp(dot(q,m)/max(dot(m,m),.01),0.,1.),d=length(q-m*t),r=mix(.30,.62,t); return max(.1,max(smoothstep(r*.65,r*1.3,d),smoothstep(.80,.96,t))); }
${WIND}
vec3 unpackT(float f){ return vec3(floor(f/65536.),floor(mod(f,65536.)/256.),mod(f,256.))/127.5; }
vec4 fadeOf(float id){ float f=fract(id); return f<.004?vec4(1.,0.,1.,1.):f<.5?vec4(f*2.,0.,1.,1.):vec4(f*2.-1.,1.,1.,1.); }
// Somebody ran past or a shot went by: things swing away and settle. uStir = x z radius start; uStirV = push x z, height it reaches, how long
vec2 stir(vec2 xz,float y,float k){ vec2 o=vec2(0.); for(int i=0;i<6;i++){ float t=uTime-uStir[i].w; if(t<0.||t>uStirV[i].w) continue; float d=distance(xz,uStir[i].xy),w=(1.-smoothstep(uStir[i].z*.35,uStir[i].z,d))*step(y,uStirV[i].z); if(w<=0.) continue; float e=exp(-t*2.6)*w; o+=uStirV[i].xy*e*cos(t*(11.+k*7.))+vec2(sin(t*31.+k*40.),cos(t*27.+k*23.))*e*.18*length(uStirV[i].xy); } return o; }`;

// SPEED: the number of this copy. MANY (gfx/many.js): all shapes in one draw, the number comes out of the last rows of the sheet; else a number for each copy, as before (far trees, test stands)
const ID = `
#ifdef MANY
${manyGLSL}
float aId;
#else
attribute float aId; uniform highp sampler2D uData;
#endif`;

// ---- trees. kind of vertex aD.x: 0 card, else bark layer + 1; aD.y how freely it moves; aD.z random; aD.w 255 a card with leaves (may have fallen), 0 always there.
export const vTree = `${head}
${ID}
attribute float aR;
#ifdef HTREE
uniform float uHt[VARS];
#endif
void grow(out vec3 P,out vec3 Nw){
#ifdef MANY
  aId=manyId();
#endif
  int id=int(floor(aId)); ivec2 c=ivec2((id%1024)*2,id/1024); vec4 a=texelFetch(uData,c,0),b=texelFetch(uData,c+ivec2(1,0),0);
  float yw=floor(b.x/1024.)*.0061359232,gi=mod(b.x,1024.)/511.5+.25,m=b.z; float ch=mod(m,8.)/7.; m=floor(m/8.); float keep=mod(m,32.)/31.; m=floor(m/32.); float bow=mod(m,32.)/31.; m=floor(m/32.); float lean=mod(m,32.)/31.*.6109; m=floor(m/32.); float ld=m*.09817477;
  float cs=cos(yw),sn=sin(yw); vec3 p=(position+aN.xyz/127.*aR*(gi-1.))*a.w; p=vec3(cs*p.x+sn*p.z,p.y,-sn*p.x+cs*p.z); vec3 n=aN.xyz/127.; Nw=normalize(vec3(cs*n.x+sn*n.z,n.y,-sn*n.x+cs*n.z));
#ifdef HTREE
  float H=uHt[int(b.w+.5)]*a.w;
#else
  float H=18.*a.w;
#endif
  vec2 l2=vec2(cos(ld),sin(ld)); float h=max(p.y,0.),k=h/H; vH=p.y; vCtr=vec3(p.x,p.y-H*.62,p.z);
  float r1=fract(aD.z*.02745+float(id)*.6180); bool leafy=aD.w>127.&&aD.x<.5;
#ifndef STILL
  float st=uWind.z*(.45+.85*gust(a.xz)),ph=float(id%97),fr=1.9+14./max(H,5.);                                                // .3 to .7 swings a second, tall trees slower
  float sw=sin(uTime*fr+ph)+.35*sin(uTime*fr*1.73+ph*1.7); vec2 across=vec2(-uWind.y,uWind.x);
  p.xz+=(uWind.xy*(1.+.55*sw)+across*.30*sin(uTime*fr*.83+ph*2.3))*st*H*.016*k*k*(1.35-.35*k);
  #ifndef FARSWAY
  float bend=aD.y/255.,rn=aD.z/255.,q=dot(p,vec3(.42,.55,.33))+ph*2.1,bf=(3.9+fract(ph*.37)*2.2)*(H<7.?1.5:1.);      // WOODS: a bough swings as a whole (.6 to 1.5 times a second), what hangs on it goes along; q makes the next bough follow later
  vec3 br=vec3(sin(uTime*bf+q),sin(uTime*bf*1.13+q*1.4)*.6,cos(uTime*bf*.87+q*1.2))+.38*vec3(sin(uTime*bf*2.3+q*2.6),cos(uTime*bf*2.7+q*2.2),sin(uTime*bf*2.1-q*2.4));
  p+=((br*.115+vec3(uWind.x,-.25,uWind.y)*.16)*(.35+.65*st)+vec3(sin(uTime*7.+rn*39.),cos(uTime*8.3+rn*71.),sin(uTime*7.6+rn*57.))*.022)*bend*bend*st;
  if(aD.x<.5){ float nr=1.-smoothstep(12.,30.,distance(a.xyz+p,uCam)); if(nr>0.){ float lf=19.+rn*17.; p+=vec3(sin(uTime*lf+position.x*9.),cos(uTime*lf*.87+position.z*9.),sin(uTime*lf*1.1+position.y*7.))*.010*st*bend*nr; } }
  vec2 sh=stir(a.xz+p.xz,p.y,rn); p.xz+=sh*(.03+bend); p.y-=dot(sh,sh)*.12*bend;
  #endif
#endif
  float ca=cos(lean); p.xz+=l2*(sin(lean)*p.y+bow*H*.33*k*k); p.y=p.y*ca-bow*H*.06*k*k*k;
  if(leafy&&r1>keep) p=vec3(0.,-3.,0.);                                                                                      // this one has let go
  P=a.xyz+p; vRnd=aD.z/255.; vNear=aD.x<.5?smoothstep(.35,1.05,distance(P,uCam)):1.; if(aD.x<.5) vNear=min(vNear,tube(P)); vL=fadeOf(aId); vL.z=clamp(aN.w/127.,0.,1.);
  vT=unpackT(b.y); if(aD.w>40.&&!leafy) vT=mix(vec3(dot(vT,vec3(.333))),vT,.2); if(ch>0.) vT*=mix(1.,.16,ch); vU=aD.x<.5?uv:uv*32.; vKind=aD.x; }`;          // bare twigs do not take the colour of the leaves

// ---- plants, litter, sticks, logs: turned any way, shrinking into the ground at the end of their reach.
export const vProp = `${head}
#ifdef INSTANCED
attribute vec4 iP; attribute vec4 iQ; attribute vec4 iT; varying vec2 vTop;
#else
${ID}
varying vec2 vTop;
#endif
#ifdef ROCK
varying vec3 vObj;
#endif
#ifdef STEMS
attribute float aR; uniform float uPixel;
#endif
vec3 rot(vec4 q,vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void grow(out vec3 P,out vec3 Nw){
#ifdef INSTANCED
  vec4 a=iP; vec4 iR=iQ; vec3 tintv=unpackT(iT.x); float sky=iT.y,inn=iT.z,rch=iT.w,rn=aD.z/255.,d=distance(a.xyz,uCam);
#else
#ifdef MANY
  aId=manyId();
#endif
  int id=int(floor(aId)); ivec2 c=ivec2((id%1024)*2,id/1024); vec4 a=texelFetch(uData,c,0),b=texelFetch(uData,c+ivec2(1,0),0); vec3 qv=vec3(floor(b.x/65536.),floor(mod(b.x,65536.)/256.),mod(b.x,256.))/127.5-1.; vec4 iR=vec4(qv,sqrt(max(0.,1.-dot(qv,qv)))); vec3 tintv=unpackT(b.y);
  float sky=floor(b.z/65536.)/255.,inn=floor(mod(b.z,65536.)/256.)*.5,rch=mod(b.z,256.)*.5*uLod.x,d=distance(a.xyz,uCam),rn=aD.z/255.;
#endif
  vec3 p=position*a.w; float k=1.,pale=1.;
#ifndef INSTANCED
  p.y*=b.w;
#endif
#ifdef PLANT
  k=(1.-smoothstep(rch*.74,rch,d+rn*rch*.20))*(inn>0.?smoothstep(inn*.75,inn,d+rn*inn*.1):1.);
  #ifdef LITTER
  if(rn>k*1.02) p=vec3(0.,-.4,0.);
  #else
  p.y*=k; p.xz*=min(1.,k*3.);
  #endif
#else
  #ifdef STEMS
  k=1.-smoothstep(rch*.72,rch,d+rn*rch*.08); p+=aN.xyz/127.*(max(aR*a.w,min(aR*a.w*3.,d*uPixel*.42))*k-aR*a.w); p.xz+=uWind.xy*uWind.z*(gust(a.xz)-.3)*max(p.y-.8,0.)*max(p.y-.8,0.)*.0035; if(k<.02) p=vec3(0.,-2.,0.);      /* no thinner than a pixel until it goes out */
  #elif !defined(INSTANCED)
  k=1.-smoothstep(rch*.9,rch,d); p*=step(.02,k);
  #endif
#endif
  p=rot(iR,p); Nw=normalize(rot(iR,aN.xyz/127.)); vH=p.y;
#if defined(PLANT)&&!defined(LITTER)&&!defined(STILL)
  float bend=aD.y/255.,ph=dot(a.xz,vec2(.21,.17)),gu=gust(a.xz),g=uWind.z*(.38+.92*gu); pale=1.+.34*(gu-.45)*bend*min(uWind.z,1.);      // WOODS: grass laid over shows its pale side: one sees the gust cross the field
  p.xz+=uWind.xy*g*bend*bend*.34*max(p.y,0.)*(1.+.5*sin(uTime*3.2-dot(a.xz,uWind.xy)*1.2+rn*1.6)); p.x+=sin(uTime*(5.+rn*6.)+rn*40.+ph*7.)*bend*bend*.045*g;
  vec2 to=a.xz+p.xz-uCam.xz; float near=(1.-smoothstep(.20,.85,length(to)))*bend; p.xz+=normalize(to+vec2(.001))*near*.28; p.y-=near*.12;
  vec2 sh=stir(a.xz+p.xz,p.y,rn); p.xz+=sh*bend*1.3; p.y-=dot(sh,sh)*.35*bend;
#endif
#ifdef LITTER
  { vec2 sh=stir(a.xz+p.xz,p.y,rn); float e=length(sh); p.xz+=sh*.35*rn; p.y+=e*.22*rn; }
#endif
  P=a.xyz+p; vCtr=vec3(0.,1.,0.); vL=vec4(1.,0.,clamp(aN.w/127.,0.,1.)*sky,1.); vNear=vH>.25?tube(P):1.;
#ifdef ROCK
  #ifdef INSTANCED
  { float e=d*(a.w<.42?2.2:1.); vL=vec4(smoothstep(uLod.x,uLod.y,e),
    #ifdef FARHALF
    0.
    #else
    1.
    #endif
    ,clamp(aN.w/127.,0.,1.),1.); }
  #else
  vL=fadeOf(aId); vL.z=clamp(aN.w/127.,0.,1.);
  #endif
  vObj=position*a.w+a.xyz*.37;
#endif
  vT=tintv*pale; vKind=aD.x;
#ifdef TWOOD
  vU=uv*32.;
#else
  vU=uv;
#endif
  vRnd=rn; vTop=vec2(a.w<.42?p.y+.1:p.y/a.w-.3,sky); }`;

// ---- a crown on its own (a felled tree on its way down, moved by its own matrix): colours and lost leaves are already in the mesh. Give it lights with the usual three.js matrices.
export const vFree = `${head}
attribute vec3 aT; varying vec2 vTop;
void grow(out vec3 P,out vec3 Nw){ P=position; Nw=aN.xyz/127.; vH=position.y; vCtr=vec3(position.x,position.y*.4,position.z); vL=vec4(1.,0.,clamp(aN.w/127.,0.,1.),1.); vT=aT; vKind=aD.x; vRnd=aD.z/255.; vNear=1.; vTop=vec2(1.); vU=aD.x<.5?uv:uv*32.; }`;

// ---- falling leaves: a box of them that wraps around the camera; how many are let go follows the gusts. BURST: those shaken from one tree.
export const vFall = `${head}
attribute vec4 iP; varying vec2 vTop; uniform vec3 uBox; uniform vec4 uBurst; uniform vec4 uFall; uniform sampler2D uCrown;
void grow(out vec3 P,out vec3 Nw){ float dr=.55+.65*iP.w; vec3 v=vec3(uWind.x*uWind.z*1.3,-(.8+.6*iP.w),uWind.y*uWind.z*1.3); vec3 c=iP.xyz*uBox+vec3(uWind.x*uWind.w*.42*dr,v.y*uTime,uWind.y*uWind.w*.42*dr);
  bool glide=iP.w>.45; float w1=glide?1.6+iP.x*1.3:.9+iP.x; c.xz+=vec2(sin(uTime*w1+iP.x*40.),cos(uTime*w1*.83+iP.z*40.))*(glide?.55:.16);
  vec3 o=uCam-uBox*.5; o.y=uCam.y-uBox.y*.35; vec3 w=mod(c-o,uBox)+o; float on=1.;
#ifdef BURST
  { float t=uTime-uBurst.w-iP.w*1.5; float an=iP.x*6.283; w=vec3(uBurst.x,uBurst.y+3.+iP.y*8.-t*(1.1+iP.w),uBurst.z)+vec3(cos(an),0.,sin(an))*(.4+iP.z*3.+t*.4)+v*vec3(t,0.,t)*.6; if(t<0.||w.y<uBurst.y) w.y=-1e4; }
#else
  { vec4 cr=textureLod(uCrown,w.xz/2048.+.5,0.); float g=gust(w.xz-uWind.xy*9.); on=smoothstep(0.,.10,(.20+.90*g*g*uFall.x)*uFall.y*smoothstep(.12,.6,cr.r)*(1.-.92*cr.g/max(cr.r,.02))-iP.y*.97-.03+.05); }                    // it turns up small and grows, so no leaf jumps into the air
#endif
  float a=uTime*(glide?1.1+iP.w*1.5:5.5+iP.w*5.)+iP.x*50.,b=glide?sin(uTime*w1*1.4+iP.z*50.)*.9:1.2+.3*sin(uTime*2.+iP.y*9.); vec3 p=position*(.8+.5*iP.x)*on; float ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
  mat3 R=mat3(ca,0.,-sa,0.,1.,0.,sa,0.,ca)*mat3(1.,0.,0.,0.,cb,sb,0.,-sb,cb); P=w+R*p; Nw=R*vec3(0.,1.,0.); if(on<.02) P=vec3(0.,-1e4,0.); float d=distance(w,uCam); vNear=1.; vCtr=vec3(0.,1.,0.); vH=9.;
  vL=vec4(1.-smoothstep(uBox.x*.32,uBox.x*.5,d),0.,1.,1.); if(d<.35) P.y=-1e4;
#ifdef BURST
  vL.x=1.;
#endif
  vT=vec3(1.); float n=floor(iP.w*11.999); vU=uv+vec2(mod(n,8.)*.125,-floor(n/8.)*.125); vKind=6.; vRnd=iP.w; vTop=vec2(1.); }`;

// ---- far trees: a flat picture out of AZ directions x 2 heights, turned toward the viewer (or the sun, for shadows). Its outline is an
// eight-sided one fitted to the species (uShape), so few empty pixels are run. The two nearest directions are both handed on, with a weight.
export const vImp = `
attribute float aId; uniform highp sampler2D uData; uniform vec3 uCam; uniform vec4 uLod; uniform vec4 uVar[VARS]; uniform vec4 uShape[VARS*2]; uniform vec4 uTile[VARS]; uniform vec3 uEye; uniform float uPixel; uniform float uTime;
${WIND}
varying vec4 vL; varying vec3 vT; varying vec2 vU; varying vec4 vIm; varying vec3 vMix; varying vec3 vR; varying vec3 vUp; varying vec3 vF; varying float vH; varying vec3 vCtr;
vec3 unpackT(float f){ return vec3(floor(f/65536.),floor(mod(f,65536.)/256.),mod(f,256.))/127.5; }
vec4 fadeOf(float id){ float f=fract(id); return f<.004?vec4(1.,0.,1.,1.):f<.5?vec4(f*2.,0.,1.,1.):vec4(f*2.-1.,1.,1.,1.); }
void grow(out vec3 P,out vec3 Nw){
  int id=int(floor(aId)); ivec2 c=ivec2((id%1024)*2,id/1024); vec4 a=texelFetch(uData,c,0),b=texelFetch(uData,c+ivec2(1,0),0); int k=int(b.w+.5); vec4 v=uVar[k],T=uTile[k];
  float yw=floor(b.x/1024.)*.0061359232,m=floor(b.z/1024.); float bow=mod(floor(b.z/256.),32.)/31.,lean=mod(floor(b.z/8192.),32.)/31.*.6109,ld=floor(b.z/262144.)*.09817477,ch=mod(b.z,8.)/7.;
  vec3 ctr=a.xyz+vec3(0.,v.y*a.w,0.),e=
#ifdef SUNVIEW
   uEye;
#else
   uCam-ctr;
#endif
  float len=length(e); vec3 f=e/len; float el=clamp(asin(clamp(f.y,-1.,1.)),ELO,EHI),az=atan(f.x,f.z),t=step(.5,(el-ELO)/(EHI-ELO)); el=mix(el,mix(ELO,EHI,t),.5); vec3 fh=vec3(sin(az),0.,cos(az)); vec3 r=vec3(fh.z,0.,-fh.x),fw=fh*cos(el)+vec3(0.,sin(el),0.),up=cross(fw,r);
  float hh=mix(v.z,v.w,t); int i=int(position.x+.5); vec2 q=position.yz;
#ifdef OUTLINE
  q*=i<4?uShape[k*2][i]:uShape[k*2+1][i-4];
#endif
  P=ctr+(r*q.x*v.x+up*q.y*hh)*a.w; float y=max(P.y-a.y,0.)/(v.y*2.*a.w); P.xz+=vec2(cos(ld),sin(ld))*(sin(lean)*y+bow*.33*y*y)*v.y*2.*a.w; Nw=fw; vR=r; vUp=up; vF=fw; vH=P.y-a.y; vCtr=P-a.xyz-vec3(0.,v.y*1.24*a.w,0.);
  float air=0.;
#ifndef SUNVIEW
  P+=fw*.3;
  if(len<420.){ // WOODS: far crowns move too, the same swing as the near ones (vTree), and the leaves that turn over in a gust are paler
    float H=v.y*2.*a.w,g=gust(a.xz),st=uWind.z*(.45+.85*g),ph=float(id%97),fr=1.9+14./max(H,5.),sw=sin(uTime*fr+ph)+.35*sin(uTime*fr*1.73+ph*1.7); air=(g-.45)*min(uWind.z,1.)*(1.-smoothstep(260.,420.,len));
    P.xz+=(uWind.xy*(1.+.55*sw)+vec2(-uWind.y,uWind.x)*.30*sin(uTime*fr*.83+ph*2.3))*st*H*.016*y*y*(1.35-.35*y); }
#endif
  float s=mod((az-yw)/6.2831853*AZ+AZ*4.,AZ),s0=floor(s),s1=mod(s0+1.,AZ); vec2 in_=q*.5+.5; vec2 A=vec2(T.x+(s0+t*AZ)*T.y,T.z),B=vec2(T.x+(s1+t*AZ)*T.y,T.z);
  A.y+=floor(A.x/32.); A.x=mod(A.x,32.); B.y+=floor(B.x/32.); B.x=mod(B.x,32.);                                              // 32 half tiles of 128 x 256 pixels to a row
  vIm=vec4((A.x+in_.x*T.y)/32.,1.-(A.y+1.-in_.y)*256./T.w,(B.x+in_.x*T.y)/32.,1.-(B.y+1.-in_.y)*256./T.w);
  vMix=vec3(smoothstep(.12,.88,fract(s)),log2(256.*len*uPixel/(2.*hh*a.w)),T.w);      // z: height of the sheet as it was baked; the chip may hold a smaller one
  vU=in_;
  vL=fadeOf(aId); vT=unpackT(b.y)*(1.+.22*air*(.4+.6*sin(q.y*5.+q.x*4.+uTime*2.1+float(id%31)))); if(ch>0.) vT*=mix(1.,.16,ch); }`;
