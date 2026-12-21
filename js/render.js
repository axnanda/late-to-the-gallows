// Renderer: flat cel-shaded shapes with ink outlines under coloured skies, then a print-like final pass.
import * as T from '../vendor/three.module.min.js';
export { T };
export const col = h => new T.Color(h);
const inkRes = { value:new T.Vector2(1,1) }, inkScale = { value:1 };

const ramp = new T.DataTexture(new Uint8Array([70,150,255,255]), 4, 1, T.RedFormat); ramp.minFilter = ramp.magFilter = T.NearestFilter; ramp.needsUpdate = true;
export const toonMat = (o = {}) => new T.MeshToonMaterial({ vertexColors:true, gradientMap:ramp, ...o });
export const glowMat = (o = {}) => new T.MeshBasicMaterial({ vertexColors:true, fog:false, ...o });
export function inkMat(px = 2.2, color = '#140b12'){
  const m = new T.MeshBasicMaterial({ color, side:T.BackSide, fog:true });
  m.onBeforeCompile = s => {
    s.uniforms.uRes = inkRes; s.uniforms.uK = inkScale;
    s.vertexShader = 'attribute vec3 aSm;uniform vec2 uRes;uniform float uK;\n' + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec3 on = aSm;
      #ifdef USE_INSTANCING
        on = mat3(instanceMatrix) * on;
      #endif
      vec4 cn = projectionMatrix * vec4(normalize(normalMatrix * on), 0.);
      float px = ${px.toFixed(2)} * uK * clamp(420. / max(gl_Position.w, 1.), .28, 1.);
      gl_Position.xy += normalize(cn.xy + 1e-5) * px / uRes * gl_Position.w * 2.;`);
  };
  return m;
}
const INK = inkMat(), TOON = toonMat(), GLOW = glowMat();

// ------------------------------------------------ Kit: many primitives in, one mesh out
const M = new T.Matrix4(), Qn = new T.Quaternion(), Eu = new T.Euler(), P3 = new T.Vector3(), S3 = new T.Vector3();
export class Kit {
  constructor(){ this.a = { p:[], n:[], c:[] }; this.g = { p:[], n:[], c:[] }; }
  add(geo, color, { p = [0,0,0], r = [0,0,0], s = 1, glow = false, smooth = false, mirror = false } = {}){
    const g0 = geo.index ? geo.toNonIndexed() : geo.clone(); if (!smooth) g0.computeVertexNormals();
    const put = flip => { const g = g0.clone(); Eu.set(r[0], flip ? -r[1] : r[1], flip ? -r[2] : r[2]); const ss = Array.isArray(s) ? s : [s,s,s];
      M.compose(P3.set(flip ? -p[0] : p[0], p[1], p[2]), Qn.setFromEuler(Eu), S3.set(ss[0] * (flip ? -1 : 1), ss[1], ss[2])); g.applyMatrix4(M);
      const P = g.attributes.position.array, Nn = g.attributes.normal.array, c = col(color), o = glow ? this.g : this.a;
      for (let i = 0; i < P.length; i += 9) for (const v of flip ? [0,2,1] : [0,1,2]) { const k = i + v * 3; o.p.push(P[k],P[k+1],P[k+2]); o.n.push(Nn[k],Nn[k+1],Nn[k+2]); o.c.push(c.r,c.g,c.b); } };
    put(false); if (mirror) put(true); return this;
  }
  geo(o){
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(o.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(o.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(o.c, 3));
    const map = new Map(), key = i => `${Math.round(o.p[i]*50)},${Math.round(o.p[i+1]*50)},${Math.round(o.p[i+2]*50)}`, sm = new Float32Array(o.p.length);
    for (let i = 0; i < o.p.length; i += 3) { const k = key(i); let v = map.get(k); if (!v) map.set(k, v = [0,0,0]); v[0] += o.n[i]; v[1] += o.n[i+1]; v[2] += o.n[i+2]; }
    for (let i = 0; i < o.p.length; i += 3) { const v = map.get(key(i)), l = Math.hypot(...v) || 1; sm[i] = v[0]/l; sm[i+1] = v[1]/l; sm[i+2] = v[2]/l; }
    g.setAttribute('aSm', new T.BufferAttribute(sm, 3)); return g;
  }
  build({ ink = true } = {}){ const G = new T.Group(); if (this.a.p.length) { const g = this.geo(this.a); G.add(new T.Mesh(g, TOON)); if (ink) G.add(new T.Mesh(g, INK)); } if (this.g.p.length) G.add(new T.Mesh(this.geo(this.g), GLOW)); return G; }
  instanced(n){ const g = this.geo(this.a), a = new T.InstancedMesh(g, TOON, n), b = new T.InstancedMesh(g, INK, n); b.instanceMatrix = a.instanceMatrix; a.frustumCulled = b.frustumCulled = false; const G = new T.Group(); G.add(a, b); G.inst = a; return G; }
}
export const box = (w,h,d) => new T.BoxGeometry(w,h,d);
export const cyl = (r1,r2,l,s = 10) => new T.CylinderGeometry(r1,r2,l,s).rotateX(-Math.PI/2);   // r1 is the front (-z)
export const ball = (r,d = 1) => new T.IcosahedronGeometry(r,d);
export const cone = (r,l,s = 8) => new T.ConeGeometry(r,l,s).rotateX(-Math.PI/2);
export const torus = (r,t,a = 8,b = 32) => new T.TorusGeometry(r,t,a,b);
export function taper(wf,hf,wb,hb,l,dy = 0){ // a box whose front face differs from its back face
  const g = new T.BoxGeometry(1,1,l), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const f = p.getZ(i) < 0; p.setX(i, p.getX(i) * (f ? wf : wb)); p.setY(i, p.getY(i) * (f ? hf : hb) + (f ? dy : 0)); } g.computeVertexNormals(); return g; }
export function plate(pts, th){ const s = new T.Shape(pts.map(p => new T.Vector2(p[0], p[1]))); return new T.ExtrudeGeometry(s, { depth:th, bevelEnabled:false }).rotateX(Math.PI/2); } // x, z outline; thickness down y

// ------------------------------------------------ shader bits
const NOISE = `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*n3(p);p=p*2.03+7.1;a*=.5;}return s;}`;

export function makeSky(){
  const m = new T.ShaderMaterial({ side:T.BackSide, depthWrite:false, depthTest:false, fog:false,
    uniforms:{ top:{value:col('#000')}, mid:{value:col('#000')}, low:{value:col('#000')}, cloud:{value:col('#fff')}, sun:{value:col('#fff')}, sunDir:{value:new T.Vector3(0,.2,-1)}, sunR:{value:.06}, cov:{value:.5}, t:{value:0}, stars:{value:1}, slip:{value:0}, seed:{value:0} },
    vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position.z=gl_Position.w*.9999;}',
    fragmentShader:`varying vec3 d;uniform vec3 top,mid,low,cloud,sun,sunDir;uniform float sunR,cov,t,stars,slip,seed;${NOISE}
    vec3 tunnel(vec3 v){float a=atan(v.x,v.y);float r=length(v.xy)/max(abs(v.z),.02);float z=sign(-v.z)/max(r,.04);
      float k=floor(a*18.);float h=h3(vec3(k,3.,7.));float s=fract(z*(.12+.1*h)+t*(.35+h*.8)*sign(-v.z)+h*9.);float w=smoothstep(.62,.64,s)*step(.45,h3(vec3(k,floor(z*(.12+.1*h)+t*(.35+h*.8)*sign(-v.z)+h*9.),1.)));
      float q=fbm(vec3(cos(a)*2.,sin(a)*2.,z*.35+t*.8*sign(-v.z)));vec3 c=mix(top,mid,step(.46,q));c=mix(c,low,step(.6,q));c=mix(c,cloud,w*.9);float core=smoothstep(.09,.0,length(v.xy))*step(v.z,0.);return mix(c,sun,step(.35,core));}
    void main(){vec3 v=normalize(d);if(slip>.5){gl_FragColor=vec4(tunnel(v),1.);return;}
      float y=v.y+.10*(fbm(v*1.7+seed)-.5);float st=6.;float g=clamp(y*.75+.5,0.,1.);float gq=(floor(g*st)+smoothstep(.42,.58,fract(g*st)))/st;
      vec3 c=gq<.5?mix(low,mid,gq*2.):mix(mid,top,gq*2.-1.);
      vec3 q=vec3(v.x*2.2,v.y*5.5,v.z*2.2)+seed;float f=fbm(q+fbm(q*.7)*1.4);
      float b1=smoothstep(cov,cov+.012,f)*smoothstep(.75,.1,abs(v.y+.05));float b2=smoothstep(cov+.09,cov+.1,f)*smoothstep(.6,.1,abs(v.y+.05));
      c=mix(c,mix(c,cloud,.34),b1);c=mix(c,mix(c,cloud,.6),b2);
      vec3 s=v*95.;vec3 id=floor(s);float h=h3(id+seed);vec3 o=fract(s)-.5;float sz=.10+.22*fract(h*71.);float star=step(.972,h)*step(length(o),sz)*(1.-b1*.8)*smoothstep(.2,.75,g);
      c=mix(c,vec3(1.,.95,.84),star*stars);
      float sd=acos(clamp(dot(v,normalize(sunDir)),-1.,1.));float ang=atan(v.x-sunDir.x,v.y-sunDir.y);
      c=mix(c,mix(c,sun,.22),step(sd,sunR*3.4));c=mix(c,mix(c,sun,.42),step(sd,sunR*2.05));float cut=step(.5,fract((v.y-sunDir.y)/sunR*3.2+.2))*step(v.y,sunDir.y-sunR*.1);c=mix(c,sun,step(sd,sunR)*(1.-cut*.55));
      gl_FragColor=vec4(c,1.);}` });
  const s = new T.Mesh(new T.IcosahedronGeometry(10, 4), m); s.frustumCulled = false; s.renderOrder = -10; return s;
}
export function makePlanet({ r = 900, a = '#c96', b = '#a53', c = '#fd9', kind = 'gas', sun = [0,.2,-1], ring = null, rim = '#fff', half = false, seed = 1, tilt = .3 }){
  const G = new T.Group(), kinds = { gas:0, rock:1, ice:2, burnt:3 };
  const m = new T.ShaderMaterial({ fog:false, uniforms:{ a:{value:col(a)}, b:{value:col(b)}, c:{value:col(c)}, rim:{value:col(rim)}, sunDir:{value:new T.Vector3(...sun).normalize()}, t:{value:0}, k:{value:kinds[kind]}, seed:{value:seed}, hf:{value:half ? 1 : 0} },
    vertexShader:'varying vec3 o,n,w;void main(){o=normalize(position);n=normalize(mat3(modelMatrix)*normal);vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`varying vec3 o,n,w;uniform vec3 a,b,c,rim,sunDir;uniform float t,k,seed,hf;${NOISE}
    void main(){ if(hf>.5&&o.x+.13*(fbm(o*4.+seed)-.5)+.06*sin(o.y*14.)>.12)discard; vec3 q=o*3.+seed;vec3 col;
      if(k<.5){float w1=fbm(vec3(o.x*2.,o.y*9.,o.z*2.)+seed+t*.01);float y=o.y*7.+w1*1.5;float s=fract(y);float i=h3(vec3(floor(y),seed,2.));col=i<.36?a:i<.7?b:c;col=mix(col,c,step(.8,s)*.55);vec3 sp=o-normalize(vec3(.45,-.25,.86));sp.y*=1.9;float e=length(sp);col=mix(col,b*.8,step(e,.23));col=mix(col,c,step(e,.17));col=mix(col,b,step(e,.1));}
      else if(k<1.5){float f=fbm(q*1.3);col=f<.42?b:f<.56?a:c;float cr=n3(q*4.);col=mix(col,b*.7,step(.8,cr));}
      else if(k<2.5){float f=fbm(q*1.2+vec3(0.,o.y*2.,0.));col=f<.45?c:f<.55?a:b;col=mix(col,b*.8,step(abs(fbm(q*2.2)-.5),.012));}
      else{float f=fbm(q*1.4);col=f<.5?b:a;float cr=abs(fbm(q*1.9+4.)-.5);col=mix(col,c,step(cr,.016));}
      float l=dot(n,sunDir)+.10*(fbm(o*6.)-.5);col*=l>.32?1.:l>.02?.66:.26;vec3 v=normalize(cameraPosition-w);float fr=1.-max(dot(n,v),0.);if(!gl_FrontFacing){col=c*.28;fr=0.;}
      col=mix(col,rim,step(.72,fr)*step(.0,l)*.55);gl_FragColor=vec4(col,1.);}`, side:half ? T.DoubleSide : T.FrontSide });
  const s = new T.Mesh(new T.SphereGeometry(r, 72, 48), m); G.add(s); G.rotation.z = tilt; G.mat = m;
  if (ring) { const rm = new T.ShaderMaterial({ side:T.DoubleSide, transparent:true, depthWrite:false, fog:false, uniforms:{ a:{value:col(ring[0])}, b:{value:col(ring[1])}, r0:{value:r*1.35}, r1:{value:r*2.3} },
      vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'varying vec2 p;uniform vec3 a,b;uniform float r0,r1;float h(float x){return fract(sin(x*91.7)*4375.5);}void main(){float u=(length(p)-r0)/(r1-r0);float i=floor(u*26.);float k=h(i);if(k<.22)discard;gl_FragColor=vec4(mix(a,b,step(.6,k)),.55+.4*h(i+9.));}' });
    const rr = new T.Mesh(new T.RingGeometry(r*1.35, r*2.3, 128, 1), rm); rr.rotation.x = -Math.PI/2 + .12; rr.renderOrder = 1; G.add(rr); }
  return G;
}

// ------------------------------------------------ the stage
export const R = { flash:0, flashCol:col('#fff'), speed:0, dim:0, fade:0, shake:0, grain:1, quality:1, halftone:1 };
export function initRenderer(canvas){
  const r = new T.WebGLRenderer({ canvas, antialias:false, powerPreference:'high-performance' }); r.autoClear = false; r.outputColorSpace = T.LinearSRGBColorSpace;
  R.r = r; R.scene = new T.Scene(); R.scene.fog = new T.Fog('#000', 600, 4200); R.cam = new T.PerspectiveCamera(62, 1, .5, 9000);
  R.sky = makeSky(); R.scene.add(R.sky); R.sun = new T.DirectionalLight('#fff', 2.6); R.amb = new T.HemisphereLight('#fff', '#333', 1.1); R.scene.add(R.sun, R.sun.target, R.amb);
  R.rt = new T.WebGLRenderTarget(4, 4, { samples:4, type:T.HalfFloatType });
  R.post = new T.ShaderMaterial({ depthTest:false, depthWrite:false, uniforms:{ tx:{value:R.rt.texture}, res:{value:new T.Vector2()}, t:{value:0}, flash:{value:0}, fc:{value:R.flashCol}, speed:{value:0}, dim:{value:0}, fade:{value:0}, grain:{value:1}, dot:{value:3}, ht:{value:1} },
    vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`varying vec2 u;uniform sampler2D tx;uniform vec2 res;uniform float t,flash,speed,dim,fade,grain,dot,ht;uniform vec3 fc;
    float h(vec2 p){return fract(sin(p.x*127.1+p.y*311.7)*43758.5453);}
    void main(){vec2 c=u-.5;vec2 q=u;if(speed>.01){q=.5+c*(1.-speed*.02*dot2(c));}
      vec3 x=texture2D(tx,q).rgb;float ca=speed*.0035;if(ca>.0002){x.r=texture2D(tx,q+c*ca).r;x.b=texture2D(tx,q-c*ca).b;}
      x=max(x,0.);x=mix(x*12.92,1.055*pow(x,vec3(1./2.4))-.055,step(.0031308,x));
      vec2 px=u*res;mat2 rot=mat2(.82,-.57,.57,.82);vec2 g=fract(rot*px/dot)-.5;float lum=.299*x.r+.587*x.g+.114*x.b;float rad=clamp((.34-lum)*1.5,0.,.42);
      x*=1.-.34*ht*step(length(g),rad);
      if(speed>.02){float a=atan(c.y,c.x);float k=floor(a*70.);float n=h(vec2(k,floor(t*18.)));float len=length(c*vec2(res.x/res.y,1.));float ln=step(1.-.13*speed,n)*smoothstep(.42,.85,len)*step(.3,abs(fract(a*70.)-.5)+.28);x=mix(x,vec3(1.,.96,.86),ln*.5*speed);}
      x+=(h(px+fract(t)*97.)-.5)*.045*grain;x*=1.-.42*smoothstep(.45,1.05,length(c*vec2(1.25,1.1))*1.35);
      x=mix(x,fc,flash);x*=1.-dim;float asp=res.x/res.y;float ir=length(c*vec2(asp,1.));float mx=length(vec2(asp,1.))*.52;x*=step(ir,mx*(1.-fade)+.0001*step(fade,.0));if(fade<=0.)x=x;
      gl_FragColor=vec4(x,1.);}`.replace('void main(){vec2 c', 'float dot2(vec2 a){return a.x*a.x+a.y*a.y;}\nvoid main(){vec2 c') });
  R.quad = new T.Mesh(new T.PlaneGeometry(2,2), R.post); R.quad.frustumCulled = false; R.qs = new T.Scene(); R.qs.add(R.quad); R.qc = new T.Camera();
  size(); addEventListener('resize', size); return R;
}
export function size(){ const w = innerWidth || 2, h = innerHeight || 2, dpr = Math.min(devicePixelRatio || 1, 1.5) * R.quality; R.r.setPixelRatio(dpr); R.r.setSize(w, h, false); const W = Math.max(2, Math.floor(w*dpr)), H = Math.max(2, Math.floor(h*dpr)); R.rt.setSize(W, H); R.cam.aspect = w/h; R.cam.updateProjectionMatrix(); inkRes.value.set(W, H); inkScale.value = H / 800; R.post.uniforms.res.value.set(W, H); R.post.uniforms.dot.value = Math.max(3, H / 230); }
export function draw(t, dt){
  const u = R.post.uniforms; R.sky.position.copy(R.cam.position); R.sky.material.uniforms.t.value = t; u.t.value = t % 50; u.flash.value = R.flash; u.speed.value += (R.speed - u.speed.value) * Math.min(1, dt*6); u.dim.value = R.dim; u.fade.value = R.fade; u.grain.value = R.grain; u.ht.value = R.halftone; R.flash = Math.max(0, R.flash - dt * 2.4);
  R.r.setRenderTarget(R.rt); R.r.clear(); R.r.render(R.scene, R.cam); R.r.setRenderTarget(null); R.r.render(R.qs, R.qc);
}
export function flash(c = '#fff', a = .5, allow = true){ if (!allow) a *= .15; R.flashCol.set(c).convertLinearToSRGB(); R.flash = Math.max(R.flash, a); }

// ------------------------------------------------ pooled effects
const tmpM = new T.Matrix4(), tmpQ = new T.Quaternion(), tmpV = new T.Vector3(), Z = new T.Vector3(0,0,1);
export class Puffs {          // cartoon smoke, fire and debris: solid blobs that grow, change colour and shrink
  constructor(scene, n = 420){ this.n = n; this.m = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ fog:true }), n); this.m.frustumCulled = false; this.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n*3).fill(1), 3); this.p = Array.from({ length:n }, () => ({ life:0, pos:new T.Vector3(), vel:new T.Vector3(), c:[], s:1, max:1 })); this.i = 0; scene.add(this.m); this.scene = scene; }
  add(pos, vel, life, size, cols, grow = 1){ const p = this.p[this.i = (this.i + 1) % this.n]; p.pos.copy(pos); p.vel.copy(vel); p.life = p.max = life; p.s = size; p.c = cols; p.g = grow; return p; }
  burst(pos, k, n, spd, size, cols, life = .8, base){ for (let i = 0; i < n; i++) { tmpV.set(Math.random()-.5, Math.random()-.5, Math.random()-.5).normalize().multiplyScalar(spd * (.3 + Math.random())); if (base) tmpV.add(base); this.add(pos, tmpV, life * (.5 + Math.random()*.7), size * (.5 + Math.random()), cols, k); } }
  update(dt){ const c = this._c ||= new T.Color(); for (let i = 0; i < this.n; i++) { const p = this.p[i]; let s = 0; if (p.life > 0) { p.life -= dt; p.pos.addScaledVector(p.vel, dt); p.vel.multiplyScalar(Math.max(0, 1 - dt*1.6)); const u = 1 - Math.max(0, p.life) / p.max; s = p.s * (.35 + p.g * Math.sqrt(u)) * (u > .6 ? (1 - u) / .4 : 1); c.set(p.c[Math.min(p.c.length-1, Math.floor(u * p.c.length))]); this.m.setColorAt(i, c); } tmpM.makeScale(s,s,s).setPosition(p.pos); this.m.setMatrixAt(i, tmpM); } this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true; }
  clear(){ this.p.forEach(p => p.life = 0); }
}
export class Bolts {
  constructor(scene, n = 220){ this.n = n; this.m = new T.InstancedMesh(new T.BoxGeometry(1,1,1), new T.MeshBasicMaterial({ fog:false }), n); this.m.frustumCulled = false; this.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n*3).fill(1), 3); this.b = Array.from({ length:n }, () => ({ life:0, pos:new T.Vector3(), vel:new T.Vector3(), prev:new T.Vector3(), dmg:0, own:null, len:7, w:.32 })); this.i = 0; scene.add(this.m); }
  fire(pos, vel, dmg, own, color, life = 1.5, len = 8, w = .34){ const b = this.b[this.i = (this.i + 1) % this.n]; b.pos.copy(pos); b.prev.copy(pos); b.vel.copy(vel); b.dmg = dmg; b.own = own; b.life = life; b.len = len; b.w = w; this.m.setColorAt(this.i, (this._c ||= new T.Color()).set(color)); this.m.instanceColor.needsUpdate = true; return b; }
  update(dt, hit){ for (let i = 0; i < this.n; i++) { const b = this.b[i]; if (b.life > 0) { b.life -= dt; b.prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt); hit(b); } if (b.life > 0) { tmpQ.setFromUnitVectors(Z, tmpV.copy(b.vel).normalize()); tmpM.compose(b.pos, tmpQ, tmpV.set(b.w,b.w,b.len)); } else tmpM.makeScale(0,0,0); this.m.setMatrixAt(i, tmpM); } this.m.instanceMatrix.needsUpdate = true; }
  clear(){ this.b.forEach(b => b.life = 0); }
}
export class Ribbon {         // engine trail, always turned to face the camera
  constructor(scene, color, w = 1, n = 34, op = .75){ this.n = n; this.w = w; this.pts = []; this.g = new T.BufferGeometry(); this.pos = new Float32Array(n*6); this.g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); const ix = []; for (let i = 0; i < n-1; i++) { const a = i*2; ix.push(a,a+1,a+2,a+1,a+3,a+2); } this.g.setIndex(ix); this.m = new T.Mesh(this.g, new T.MeshBasicMaterial({ color, side:T.DoubleSide, transparent:true, opacity:op, depthWrite:false, fog:true })); this.m.frustumCulled = false; this.scene = scene; scene.add(this.m); this.acc = 0; }
  push(p, dt, on = 1){ this.acc += dt; if (this.acc > .022 || !this.pts.length) { this.acc = 0; this.pts.unshift({ p:p.clone(), w:on }); if (this.pts.length > this.n) this.pts.pop(); } else this.pts[0].p.copy(p); }
  draw(cam){ const a = tmpV, side = this._s ||= new T.Vector3(), d = this._d ||= new T.Vector3(); for (let i = 0; i < this.n; i++) { const k = Math.min(i, this.pts.length-1), p = this.pts[k]; if (!p) return; const q = this.pts[Math.min(k+1, this.pts.length-1)]; d.copy(p.p).sub(q.p); a.copy(cam.position).sub(p.p); side.crossVectors(d, a).normalize().multiplyScalar(this.w * p.w * (1 - i/(this.n-1))); this.pos.set([p.p.x+side.x,p.p.y+side.y,p.p.z+side.z,p.p.x-side.x,p.p.y-side.y,p.p.z-side.z], i*6); } this.g.attributes.position.needsUpdate = true; }
  clear(){ this.pts = []; } dispose(){ this.scene.remove(this.m); this.g.dispose(); this.m.material.dispose(); }
}
