// Materials for the forest: colour and light (the shapes, wind and distance fades are in forest-grow.js). All are
// MeshStandardMaterial with small patches, so sun, sky light, shadows and fog come from the renderer like for everything
// else. Extra things here: light shining through leaves, leaf coverage that survives mipmapping, and far trees as pictures.
// Bark is solid and never throws a pixel away; leaves do, and are drawn after everything solid.
import * as THREE from 'three';
import * as GROW from './forest-grow.js';
const { noise, vTree, vProp, vFall, vImp, vFree } = GROW;

const fPars = `
varying vec4 vL; varying vec3 vT; varying vec2 vU; varying float vH; varying vec3 vCtr; uniform vec3 uCam; uniform vec4 uMan; uniform float uGlow,uFrame;      // vL: x share of pixels while detail changes, y 1 = the other half, z own shade, w sun; vH metres above the foot; vCtr away from the crown's middle
#ifndef IMPOSTOR
varying float vKind; varying float vRnd; varying float vNear;                     // vNear < 1: a leaf right in front of the eye melts away
#endif
float gDots=0.,gAO=1.,gSun=1.,gThru=0.,gGlint=0.,gNeed=0.; vec3 gThruCol=vec3(0.); ${noise}
#if defined( TLEAF ) || defined( PLANT ) || defined( IMPOSTOR )
#define LEAF
#endif
#define OWN_WET
uniform float mipBias;
// Dead leaves in October: photographs of single leaves on white are too bright and too coloured for a crown. Shared by crowns, plants and the far pictures.
float needle(vec3 c){ return smoothstep(.0,.30,(c.g-c.r)/max(c.g,.01)); }          // green in October: needles and ferns, thick and dark; they let little light through
vec3 leafAlbedo(vec3 c){ float l=dot(c,vec3(.2126,.7152,.0722)),g=needle(c); c=max(mix(vec3(l),c,mix(1.10,.74,g)),0.); c*=mix(vec3(.50,.478,.455),vec3(.392,.375,.300),g); float q=max(c.r/.50,max(c.g/.40,c.b/.30)); return c/pow(1.+q*q*q,.3333)+mix(vec3(.010,.012,.016),vec3(.007,.009,.004),g); }      // WOODS: evergreens at a distance are olive black, not blue
vec3 thruLeaf(vec3 d){ return d*pow(d/max(d.r,max(d.g,.02)),vec3(.18,.18,.6))*vec3(1.22,1.26,.80); }      // light that has gone through a leaf. FILM: an autumn leaf lets through about as much red and green as it throws back, and hardly any blue: gold. A power on all three took the green away too and made every maple against the sun copper
float leafy(vec3 c){ float h=max(c.r,max(c.g,c.b)); return smoothstep(.55,.74,(h-min(c.r,min(c.g,c.b)))/max(h,.01)); }      // 0 a grey twig: wood lets no light through, however thin it is on the picture
float vn2(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); highp uvec3 q=uvec3(ivec3(i))*uvec3(1597334677u,3812015801u,2798796415u); highp uvec4 h=uvec4(q.x,q.x+1597334677u,q.x,q.x+1597334677u)^uvec4(q.yy,q.yy+3812015801u),u=(h^q.z)*1597334677u,w=(h^(q.z+2798796415u))*1597334677u; vec4 c=mix(vec4(u>>8),vec4(w>>8),f.z)*(1./16777216.); return mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y); }
// Mips average thin leaves away; lift alpha by mip level so crowns stay as full far away as they are up close.
// Past the point where single leaves blur together the cut-off is dithered, so a crown stays airy instead of closing into blobs.
float cutA(float m){ float h=ign(gl_FragCoord.xy+vec2(11.,47.)+5.588238*uFrame); return mix(.45,.08+.84*h,smoothstep(.6,2.6,m)); } float gLod=0.;
float lod2(vec2 px){ vec2 a=dFdx(px),b=dFdy(px); return max(0.,.5*log2(max(dot(a,a),dot(b,b)))); }`;
const fAtlas = `
#if defined(TLEAF)||defined(PLANT)
uniform sampler2D uLeaf,uLeafN;
#endif
#ifdef TWOOD
uniform highp sampler2DArray uBark,uBarkN;
#endif
#ifdef PLANT
uniform sampler2D uGround;
#endif
#ifdef ROCK
uniform sampler2D uProps,uPropsN; varying vec3 vObj; vec4 gGrain=vec4(0.);
float h3(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
vec4 n3(vec3 p){ vec3 i=floor(p),f=fract(p),u=f*f*(3.-2.*f),du=6.*f*(1.-f); float a=h3(i),b=h3(i+vec3(1,0,0)),c=h3(i+vec3(0,1,0)),d=h3(i+vec3(1,1,0)),e=h3(i+vec3(0,0,1)),g=h3(i+vec3(1,0,1)),h=h3(i+vec3(0,1,1)),k=h3(i+vec3(1,1,1));
  float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+k; return vec4(du*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y),a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z)-vec4(0.,0.,0.,.5); }
#endif
#if defined(PLANT)||defined(ROCK)
varying vec2 vTop;
#endif`;
// alpha only, shared by colour and shadow passes
const cut = `
#ifdef CUTFADE
  if(vL.x<1.){ gDots=1.; float hsh=ign(gl_FragCoord.xy+5.588238*uFrame); if(vL.y<.5?hsh>=vL.x:hsh<vL.x) discard; }
#endif
#if defined(CUTFADE)&&defined(TWOOD)
  if(uMan.w>0.){ vec3 cm=(viewMatrix*vec4(uMan.xyz,1.)).xyz,cq=-vViewPosition; float ct=clamp(dot(cq,cm)/max(dot(cm,cm),.01),0.,1.),cd=length(cq-cm*ct),cr=mix(.26,.55,ct); gDots=1.; if(ign(gl_FragCoord.xy+5.588238*uFrame)*.98>max(.18,max(smoothstep(cr*.65,cr*1.3,cd),smoothstep(.80,.96,ct)))) discard; }      /* THIRD: a thin trunk before the man, only drawn with this while it stands there */
#endif`;
const fAlpha = `
float soft1(float m){ return .7*smoothstep(.4,1.4,m); }      // FILM: twigs finer than a point: read them a little softer, so that the dotted cut makes a veil and not dots
float leafA(vec2 uv){
#ifdef TLEAF
  float m=gLod=lod2(uv*vec2(2048.,4096.)); return texture2D(uLeaf,uv,soft1(m)).a*(1.+min(m,3.)*.14);
#endif
#ifdef PLANT
  if(vKind>5.5){ float m=gLod=lod2(uv*2048.); return texture2D(uGround,uv,soft1(m)).a*(1.+min(m,3.)*.2); } float m=gLod=lod2(uv*vec2(2048.,4096.)); return texture2D(uLeaf,uv,soft1(m)).a*(1.+min(m,3.)*.14);
#endif
  return 1.; }`;
const fNormal = `
vec3 bumpN(vec3 n,vec3 m,vec2 uv,float k){ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 a=cross(q1,n),b=cross(n,q0),T=a*s0.x+b*s1.x,B=a*s0.y+b*s1.y; float dt=max(dot(T,T),dot(B,B)); if(dt<=0.) return n; float sc=inversesqrt(dt); m=m*2.-1.; m.xy*=k; return normalize(T*sc*m.x+B*sc*m.y+n*m.z); }`;
const fMap = {
  TLEAF: `
  { float a=leafA(vU); vec4 t=texture2D(uLeaf,vU); diffuseColor.rgb=leafAlbedo(t.rgb*vT*(.82+.36*vRnd)); float lf=leafy(t.rgb); a=mix(a,smoothstep(.15,.62,a),(1.-lf)*smoothstep(.3,1.5,gLod)); /* bare twigs far away: the stronger ones stay whole lines, the hair between them goes, instead of both turning into dots */ if(vNear<.995) gDots=1.; diffuseColor.a=a*step(1.-vNear,ign(gl_FragCoord.xy+5.588238*uFrame)*.98); gNeed=needle(t.rgb*vT); gThru=lf*(1.-.82*gNeed); gThruCol=thruLeaf(diffuseColor.rgb); gGlint=step(.62,vRnd)*.05*lf; }`,
  TWOOD: `
  { vec4 t=texture(uBark,vec3(vU,vKind-1.),mipBias); t.rgb=mix(vec3(dot(t.rgb,vec3(.3,.6,.1))),t.rgb,.75)*(vKind<1.5?.95:vKind<2.5?1.2:vKind<4.5?1.55:vKind<7.5?1.15:1.3); gAO*=1.5; /* above 1: light thrown back and forth between trunks, which six directions of light do not hold */ diffuseColor.rgb=t.rgb*(.82+.36*vRnd); diffuseColor.a=1.; litPlace(vViewPosition);
#define LIT_DONE
    vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); float bl=dot(t.rgb,vec3(.3,.6,.1)),far_=length(vViewPosition),big=vn2(ltP*vec3(1.6,.9,1.6)+vRnd*31.),fine=.5,mid=.5,north=-wn.z,near=1.-smoothstep(30.,70.,far_);
    /* SPEED: patches of 5 cm are smaller than a pixel beyond 30 m, those of 20 cm beyond 90 m */ if(far_<34.) fine=mix(vn2(ltP*vec3(19.,13.,19.)),.5,smoothstep(20.,34.,far_)); if(far_<100.) mid=mix(vn2(ltP*vec3(5.,3.,5.)+7.),.5,smoothstep(70.,100.,far_));
    // moss: thick on the root flare, a sleeve on the north side, thinning upward; it takes the high ridges of the bark last
    float streak=vn2(vec3(ltP.x*9.,ltP.y*.35,ltP.z*9.)),mh=1.-smoothstep(-.1,1.5+1.7*big,vH-.9*max(north,0.)-.5*mid-1.7*(streak-.5)),mossK=ltF.r*smoothstep(.26,.84,mh*(.55+.35*max(north,-.4))+.35*mid+.30*fine+.12*big-.14)*(.55+.45*smoothstep(.02,.16,bl)); vec3 mossC=mix(vec3(.040,.052,.014),vec3(.105,.122,.034),fine*.7+mid*.3)*(1.+.5*lWet.x);
    // grey-green crust of lichen above it
    float lich=smoothstep(.60,.78,mid*.55+big*.3+fine*.3)*smoothstep(.2,1.5,vH)*.42*near; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.225,.245,.205)*(.7+bl*1.6),lich);
    diffuseColor.rgb=mix(diffuseColor.rgb,mossC,mossK*.88);
    // leaves have blown against the foot: earth and litter colour creeping up, and the light dies down there
    float pile=1.-smoothstep(.0,.16+.14*mid,vH-.04); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.066,.040)*(.6+fine*.9),pile*.85); gAO*=mix(1.,.46+.54*smoothstep(-.02,.75,vH),.9);
    float run=smoothstep(.35,.7,streak)*.6+.4,wb=lWet.x*(.35+.65*run)*(1.-.25*ltF.r); ltWet=wb; diffuseColor.rgb*=mix(1.,.55,wb); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.5,.55,.6),min(lWet.z*.6,.92)*(1.-ltF.r*(lWet.z>1.?.5:1.))*smoothstep(.3,.8,wn.y)); }`,
  PLANT: `
  { float a=leafA(vU); vec4 t=vKind>5.5?texture2D(uGround,vU):texture2D(uLeaf,vU); diffuseColor.rgb=leafAlbedo(t.rgb*vT*(.72+.5*vRnd)*(vKind>5.5?1.42:1.12)); diffuseColor.a=a; { float dry=smoothstep(.0,.25,(diffuseColor.r-diffuseColor.b)/max(diffuseColor.r,.01))*step(5.5,vKind); diffuseColor.rgb*=mix(vec3(1.),vec3(.68,.72,.76),dry); } diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.46,.51),lWet.z*(.18+.34*smoothstep(.0,.35,vH))*(.5+vRnd)); if(vNear<.995) gDots=1.; diffuseColor.a*=step(1.-vNear,ign(gl_FragCoord.xy+5.588238*uFrame)*.98+.001); gThru=vKind>5.5?.55:leafy(t.rgb)*(1.-.4*needle(t.rgb*vT)); gThruCol=vKind>5.5?diffuseColor.rgb*vec3(.95,.98,.86):thruLeaf(diffuseColor.rgb);      /* FILM: hay is straw, not leaf: its light stays pale (photographs C* 22 to 24, hue 84 to 90; with the leaf's rule 27 and 80) */ gGlint=.02;
#ifdef LITTER
    { vec3 c=t.rgb*vT; float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,.82)*mix(1.,clamp(l/.105,.4,1.7),.38); diffuseColor.rgb=c*(.74+.64*vRnd)*vec3(1.40,1.42,1.56); } gThruCol=diffuseColor.rgb*vec3(.95,.92,.60); gThru=.35; if(vKind>6.5){ diffuseColor.rgb=vec3(.200,.172,.140)*vT*(.50+1.05*vRnd); gThru=0.; }      /* the same brightness as the litter of the ground it lies on */
#endif
 }`,
  ROCK: `
  { vec4 t=texture2D(uProps,vU); vec3 wn=inverseTransformDirection(normalize(vNormal),viewMatrix); float px=length(fwidth(vObj)),w1=1.-smoothstep(.02,.09,px),w2=1.-smoothstep(.006,.028,px),w3=1.-smoothstep(.002,.009,px); vec4 g1=vec4(0.),g2=g1,g3=g1; if(w1>0.) g1=n3(vObj*9.); if(w2>0.) g2=n3(vObj*31.+7.); if(w3>0.) g3=n3(vObj*110.+3.); /* SPEED: grain finer than a pixel is not worked out */ gGrain=vec4(g1.xyz*.55*w1+g2.xyz*.6*w2+g3.xyz*.45*w3,g1.w*w1*.7+g2.w*w2*.7+g3.w*w3*.9);
    t.rgb*=.72+gGrain.w*1.0; float li=smoothstep(.16,.27,g1.w+g2.w*.45*w2)*w1; t.rgb=mix(t.rgb,vec3(.27,.28,.225)*(1.+g2.w*.6),li*.4); float l=dot(t.rgb,vec3(.3,.6,.1)); float m=smoothstep(.35,.85,wn.y+(l-.22)*1.6)*vTop.y; diffuseColor.rgb=mix(t.rgb*vT,vec3(.075,.092,.026)*(.35+l*4.2),m*.85); diffuseColor.a=1.; float hb=vTop.x+g1.w*.14+g2.w*.06; diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.070,.044,.026)*(1.+g2.w*1.2),(1.-smoothstep(.0,.10,hb))*.9); diffuseColor.rgb*=1.-.35*smoothstep(.0,.35,-g1.w)*w1; gAO*=.40+.60*smoothstep(-.04,.42,vTop.x); ltWet=lWet.x*smoothstep(-.4,.5,wn.y); diffuseColor.rgb*=mix(1.,.55,ltWet); }`,
};
const fNor = {
  TLEAF: `
  { vec3 m=vec3(texture2D(uLeafN,vU).xy,0.); vec2 q=m.xy*2.-1.; m.z=sqrt(max(0.,1.-dot(q,q)))*.5+.5; normal=bumpN(normal,m,vU,.75); vec3 rn=normalize(mat3(viewMatrix)*vCtr); normal=normalize(mix(faceforward(normal,-rn,rn),rn,.45)); }`,
  TWOOD: `normal=bumpN(normal,texture(uBarkN,vec3(vU,vKind-1.),mipBias).xyz,vU,1.25);`,
  PLANT: `if(vKind<5.5){ vec3 m=vec3(texture2D(uLeafN,vU).xy,1.); normal=bumpN(normal,m,vU,.6); }`,
  ROCK: `normal=bumpN(normal,texture2D(uPropsN,vU).xyz,vU,1.15); { vec3 g=(viewMatrix*vec4(gGrain.xyz,0.)).xyz; normal=normalize(normal-(g-normal*dot(g,normal))*.30); }`,
};
const lights = `#include <lights_physical_pars_fragment>
void RE_Direct_Leaf(const in IncidentLight dl,const in vec3 gp,const in vec3 gn,const in vec3 gv,const in vec3 gc,const in PhysicalMaterial mt,inout ReflectedLight rl){
#ifdef LEAF
  // Thin leaves: light spreads over both faces and shines through; looking into the light they glow. No mirror shine except a wet or waxy glint.
  float nl=dot(gn,dl.direction),c=max(dot(gv,-dl.direction),0.),ph=c*c; ph*=ph; vec3 e=dl.color*gSun*RECIPROCAL_PI;
  rl.directDiffuse+=e*(mt.diffuseColor*saturate(nl*.8+.2)+gThruCol*gThru*saturate(-nl*.8+.2)*(.95+.95*ph));
  float g=gGlint+.06*lWet.x; if(g>.01){ vec3 h=normalize(dl.direction+gv); float s=max(dot(faceforward(gn,-gv,gn),h),0.); s*=s; s*=s; s*=s; s*=s; rl.directSpecular+=e*g*s*3.; }
#else
  IncidentLight l=dl; l.color*=gSun; RE_Direct_Physical(l,gp,gn,gv,gc,mt,rl);
#endif
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf`;

export function forestMaterials(u, opt = {}) {
  const hook = opt.hook || (m => m), a2c = !!opt.a2c;
  function patch(mat, kind, vert, defs, fade) {                  // kind: TLEAF (leaves on a tree), TWOOD (its bark), PLANT, ROCK, IMPOSTOR
    const isDepth = mat.isMeshDepthMaterial, solid = kind === 'ROCK' || kind === 'TWOOD'; mat.defines = { ...(mat.defines || {}), [kind]: 1, ...defs };
    if (fade) mat.defines.CUTFADE = 1; if (mat.defines.MANY) mat.extensions = { multiDraw: true };      // SPEED: gfx/many.js
    const prev = mat.onBeforeCompile;
    mat.onBeforeCompile = function (s, r) {
      prev.call(this, s, r); Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + vert).replace('#include <uv_vertex>', '#include <uv_vertex>\nvec3 ltP,gN; grow(ltP,gN);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal=gN;').replace('#include <begin_vertex>', 'vec3 transformed=ltP;');
      let f = s.fragmentShader.replace('#include <common>', '#include <common>\n' + fPars + (kind === 'IMPOSTOR' ? impPars : fAtlas + fAlpha));
      if (isDepth) f = solid ? f : f.replace('#include <map_fragment>', kind === 'IMPOSTOR' ? 'if(impA()<.5) discard;' : 'if(leafA(vU)<.5) discard;');
      else {
        if (kind !== 'IMPOSTOR') f = f.replace('void main() {', fNormal + '\nvoid main() {');
        const al = solid ? '' : a2c ? 'diffuseColor.a=clamp((diffuseColor.a-.45)/max(fwidth(diffuseColor.a),1e-4)+.5,0.,1.); if(diffuseColor.a<=.01) discard;' : (defs?.QUICK > 1 ? 'if(diffuseColor.a<.28) discard;' : 'if(diffuseColor.a<cutA(gLod)) discard;') + ' diffuseColor.a=1.;';                                                              // a leaf in the air is a few pixels wide: no dotted edge there
        f = f.replace('#include <map_fragment>', cut + '\n gAO=vL.z; gSun=vL.w;\n' + (kind === 'IMPOSTOR' ? impMap : fMap[kind]) + al + (defs?.QUICK === 1 && !a2c ? '\n if(uQuick>.5) gSun*=.6;\n' : ''))      /* a falling crown takes no shadows (the maps of the wood are drawn too seldom for it): it gets their mean */.replace('#include <alphatest_fragment>', '')
          .replace('#include <normal_fragment_begin>', kind === 'IMPOSTOR' ? impNormal : 'float faceDirection=1.; vec3 normal=normalize(vNormal);' + (kind === 'PLANT' ? 'if(dot(normal,vViewPosition)<0.) normal=normalize(normal+normalize(vViewPosition)*.0);' : '') + ' vec3 nonPerturbedNormal=normal;')
          .replace('#include <normal_fragment_maps>', kind === 'IMPOSTOR' ? '' : fNor[kind]).replace('#include <lights_physical_pars_fragment>', lights)
          .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>' + (kind === 'TWOOD' ? '\nmaterial.specularF90=mix(.22,1.,ltWet);' : ''))      // dry bark has no mirror at its edge: white sparks ran along every trunk that stood between you and the sun
          .replace('#include <roughnessmap_fragment>', kind === 'ROCK' ? 'float roughnessFactor=mix(.93-.15*dot(diffuseColor.rgb,vec3(.3,.6,.1)),.35,ltWet);' : kind === 'IMPOSTOR' ? 'float roughnessFactor=1.;' : kind === 'TWOOD' ? 'float roughnessFactor=mix(.92,.42,ltWet);' : 'float roughnessFactor=.74;')
          .replace('#include <aomap_fragment>', (solid ? '' : '{ vec3 bn=inverseTransformDirection(-normal,viewMatrix); reflectedLight.indirectDiffuse+=(gThruCol*gThru*ambSet(bn,ltV.y)+diffuseColor.rgb*gNeed*1.15*max(ambSet(bn,ltV.y)-ambSet(-bn,ltV.y),vec3(0.)))*ltV.x; } ') /* FILM: a spray of needles is a brush, not a sheet: the sky comes in between them, so its underside is dark green and not a black hole in the sky; the sky shines through leaves too, from behind: the shaded side of a crown is deep gold, not grey */ + 'reflectedLight.indirectDiffuse*=gAO;' + (solid ? '{ vec3 R=inverseTransformDirection(reflect(-geometryViewDir,normal),viewMatrix); reflectedLight.indirectSpecular+=ambSet(R,ltV.y)*ltV.x*gAO*ltWet*.10; }' : ''));
      }
      s.fragmentShader = isDepth || a2c ? f : (defs?.QUICK ? 'uniform float uQuick;\n' : '') + f.replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a=' + (defs?.QUICK > 1 ? '.375' : defs?.QUICK ? 'uQuick>.5?.375:gDots>.5?.625:1.' : 'gDots>.5?.625:1.') + ';');      /* FILM: .625: fading in dots, see TAA */       // WOODS: .375 in alpha tells the averaging over frames (TAA in gfx.glsl.js) to show this at once: a leaf in the air, a crown while it falls
    };
    mat.customProgramCacheKey = () => 'forest' + kind + (isDepth ? 'D' : 'C') + JSON.stringify(mat.defines) + a2c; return mat;
  }
  const std = (o = {}) => { const m = new THREE.MeshStandardMaterial({ defines: { STANDARD: '', LIT_ROUGH: '' }, roughness: .9, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 1, ...o }); m.alphaToCoverage = a2c; if (a2c) m.alphaTest = .01; return m; };
  const dep = () => new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  const VAR = { VARS: opt.vars || 1, AZ: opt.az || (vFree ? '8.' : '6.'), ELO: '.087', EHI: '.66' }, MN = opt.many ? { MANY: opt.many } : {}, HT = { HTREE: 1, VARS: opt.vars || 1, ...MN }, solidSide = { side: THREE.FrontSide }, IN = opt.instanced ? { INSTANCED: 1 } : MN;
  return {
    wood: hook(patch(std(solidSide), 'TWOOD', vTree, HT)), woodFade: hook(patch(std(solidSide), 'TWOOD', vTree, HT, true)), leaf: hook(patch(std(), 'TLEAF', vTree, HT, true)),
    woodDepth: patch(dep(), 'TWOOD', vTree, { ...HT, FARSWAY: 1 }), leafDepth: patch(dep(), 'TLEAF', vTree, HT),
    far: hook(patch(std(), 'IMPOSTOR', vImp, { ...VAR, OUTLINE: 1 }, true)), farDepth: patch(dep(), 'IMPOSTOR', vImp, { ...VAR, OUTLINE: 1, SUNVIEW: 1 }),
    stems: hook(patch(std(solidSide), 'TWOOD', vProp, { ...IN, STEMS: 1 })),      // thin wood between the trunks (forest-floor.js)
    plant: hook(patch(std(), 'PLANT', vProp, IN)), litter: hook(patch(std(), 'PLANT', vProp, { ...IN, LITTER: 1 })), plantDepth: patch(dep(), 'PLANT', vProp, IN),
    rockNear: hook(patch(std(solidSide), 'ROCK', vProp, IN, true)), rockFar: hook(patch(std(solidSide), 'ROCK', vProp, { ...IN, FARHALF: 1 }, true)), rockDepth: patch(dep(), 'ROCK', vProp, IN),
    fall: hook(patch(std(), 'PLANT', vFall, { QUICK: 2 }, true)), burst: hook(patch(std(), 'PLANT', vFall, { BURST: 1, QUICK: 2 })),
    logs: hook(patch(std(solidSide), 'TWOOD', vProp, IN)), logsDepth: patch(dep(), 'TWOOD', vProp, IN),                                                     // TREES: logs, stumps
    crownWood: hook(patch(std(solidSide), 'TWOOD', vFree, { QUICK: 1 })), crownLeaf: hook(patch(std(), 'TLEAF', vFree, { QUICK: 1 })), crownLeafDepth: patch(dep(), 'TLEAF', vFree, {}),      // TREES: a crown that falls
  };
}
// Picture sheet of the far trees: colour + alpha, and normal (R G) + leaf share (B). vIm holds the places of the two nearest directions, vMix.x their weight, vMix.y the mip level.
const impPars = `
uniform sampler2D uImp,uImpN; varying vec4 vIm; varying vec3 vMix; varying vec3 vR; varying vec3 vUp; varying vec3 vF; float gM; vec4 gA0,gA1;
float impA(){ gM=clamp(vMix.y-log2(vMix.z/float(textureSize(uImp,0).y))+.5,0.,4.); gA0=textureLod(uImp,vIm.xy,gM); gA1=textureLod(uImp,vIm.zw,gM); return mix(gA0.a,gA1.a,vMix.x)*(1.+gM*.16); }`;
const impMap = `
  float a=impA(); if(a<cutA(gM+.8)) discard; float wq=clamp(vMix.x*gA1.a/max(mix(gA0.a,gA1.a,vMix.x),1e-3),0.,1.); vec3 tc=mix(gA0.rgb,gA1.rgb,wq); vec4 nn=mix(textureLod(uImpN,vIm.xy,max(gM-1.,0.)),textureLod(uImpN,vIm.zw,max(gM-1.,0.)),wq); float lm=smoothstep(.02,.36,nn.b); /* third round: a dot of the picture holds leaves and twigs together and counted mostly as pale bark, so far maples and oaks were pink */ diffuseColor=vec4(mix(mix(vec3(dot(tc,vec3(.3,.6,.1))),tc,.75)*1.30,leafAlbedo(tc*vT),lm),a); gNeed=needle(tc*vT); gThru=nn.b*.8*(1.-.85*gNeed); gThruCol=thruLeaf(diffuseColor.rgb);`;
const impNormal = `
  float faceDirection=1.; vec2 nx=nn.xy*2.-1.; vec3 wn=normalize(vR*nx.x+vUp*nx.y+vF*sqrt(max(.02,1.-dot(nx,nx)))); vec3 normal=normalize((viewMatrix*vec4(wn,0.)).xyz); vec3 nonPerturbedNormal=normal;`;
