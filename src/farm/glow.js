// What shines in the buildings: bulbs, tubes, status lights, heater bars and WARDEN's screens. One mesh for the plain ones, one for the screens;
// real lamps come from gfx.light when the renderer has it. Everything goes dark with the building's power.
import * as THREE from 'three';
import { wpos, wquat } from '../matter/things.js';
import { V, Q } from '../matter/math.js'; import { openAt } from './rooms.js';
const KIND = { led: 5, bulb: 13, heater: 3.2, beacon: 9, screen: 1 }, kindOf = t => { for (const k in KIND) if (t.has(k)) return k; return null; }, m4 = new THREE.Matrix4(), p3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), s3 = new THREE.Vector3(), col = new THREE.Color(), A = V(), B = Q(), time = { value: 0 };
const SCREEN = `
float sh2(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float sn2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(sh2(i),sh2(i+vec2(1,0)),f.x),mix(sh2(i+vec2(0,1)),sh2(i+vec2(1,1)),f.x),f.y); }
vec3 screenPic(vec2 u, float s, float t){
  vec3 c=vec3(0.); vec2 a=vec2(u.x*1.7,u.y);
  if(s<.5){ // through the eyes of a machine walking in the woods
    float w=t*(.5+s)+s*90., bob=.012*sin(w*5.); vec2 q=vec2(u.x-.5+.03*sin(w*.7),u.y-.47-bob); float d=q.y<0.?.05/(-q.y+.004):9.; float g=q.y<0.?sn2(vec2(q.x*d*22.,d*6.+w*3.))*.16+.05:.34-.35*q.y+.05*sn2(a*9.);
    for(int i=0;i<9;i++){ float k=float(i), z=fract(sh2(vec2(k,s))+w*.035), x=(sh2(vec2(k*3.1,s))-.5)*.35/(1.02-z)*(.6+z); float r=.004/(1.03-z); if(abs(q.x-x)<r&&q.y>-.055/(1.03-z)) g=mix(.03,.2,1.-z)+.03*sn2(u*60.); }
    c=vec3(.72,1.,.8)*g*1.5; vec2 e=abs(u-vec2(.5,.5)); if((abs(e.x-.05)<.0016&&e.y<.05&&e.y>.025)||(abs(e.y-.05)<.0026&&e.x<.05&&e.x>.025)) c+=vec3(.5,.9,.6);
    vec2 bx=vec2(.32+.25*sin(w*.21+s*7.),.44); vec2 f=abs(u-bx)-vec2(.03,.09); if(max(f.x,f.y)<0.&&max(f.x+.002,f.y+.004)>0.&&fract(t*.25+s)>.45) c=vec3(1.,.55,.1); if(u.y>.93||u.y<.05) c*=.25; if(u.y>.94&&u.y<.985&&sh2(floor(u*vec2(90.,22.))+floor(s*50.))>.55&&u.x<.32) c+=.5;
  } else if(s<.8){ // the valley from above
    vec2 q=a*3.+s*20.; float h=sn2(q)*.6+sn2(q*2.3)*.28+sn2(q*5.)*.1; float l=abs(fract(h*11.)-.5)/fwidth(h*11.+1e-4); c=vec3(.01,.035,.04)+vec3(.06,.26,.24)*(1.-smoothstep(.3,1.1,l)); vec2 g=abs(fract(a*6.)-.5); if(min(g.x,g.y)>.49) c+=.03;
    for(int i=0;i<11;i++){ float k=float(i); vec2 o=vec2(sh2(vec2(k,s*3.)),sh2(vec2(s*7.,k)))*vec2(1.6,.9)+.02*vec2(sin(t*.2+k),cos(t*.17+k*2.)); float r=length(a-o-.03); if(r<.011) c=k<2.?vec3(1.,.35,.1):vec3(.3,1.,.6); else if(abs(r-.03)<.0025&&k<2.&&fract(t*.8)<.6) c=vec3(1.,.35,.1); }
  } else { // lists and curves
    vec2 r=u*vec2(64.,26.), i=floor(r); float row=sh2(vec2(i.y,s*9.+floor(t*.3*step(20.,i.y)))); float on=step(i.x,8.+row*38.)*step(.4,sh2(i+s*30.))*step(.25,fract(r.y))*step(2.,i.x); c=vec3(.008,.012,.02)+on*mix(vec3(.25,.5,.55),vec3(.9,.6,.2),step(.93,row)); if(u.x>.68){ vec2 v=vec2((u.x-.7)/.28,fract(u.y*4.)); float id=floor(u.y*4.), y=.2+.6*sn2(vec2(v.x*7.+t*.6,id*9.+s)); c=vec3(.01,.02,.03)+vec3(.2,.8,.6)*smoothstep(.05,.0,abs(v.y-y))*step(0.,v.x)*step(v.x,1.); }
  }
  return c*(.94+.06*sin(u.y*700.));
}`;
const tint = c => Array.isArray(c) ? col.setRGB(c[0], c[1], c[2]) : col.set(c);
export class Glow {
  constructor(root, gfx, id) { this.root = root; this.gfx = gfx; this.id = id; this.parts = []; this.plain = null; this.screen = null; this.lit = false; this.dirty = true; this.lamps = []; this.near = false; }
  add(p) { const k = kindOf(p.tags); if (!k) return; this.parts.push({ p, k }); this.dirty = true; }
  // FILM: lamps out in the open have an eye for the dusk and are off by day (light.js L.dusk); what burns inside goes on burning
  night(q) { if (q.k !== 'bulb') return true; if (q.out === undefined) { wpos(q.p, A); q.out = openAt(A.x, A.y - .3, A.z) > .5; } return !q.out || this.gfx?.light_?.dusk !== false; }
  drop(p) { const i = this.parts.findIndex(q => q.p === p); if (i >= 0) { const q = this.parts[i]; q.lamp?.free?.(); this.parts.splice(i, 1); this.dirty = true; } }
  build() {
    this.dirty = false; for (const k of ['plain', 'screen']) if (this[k]) { this.root.remove(this[k]); this[k].geometry.dispose(); this[k].dispose(); this[k] = null; } const S = this.parts.filter(q => q.k === 'screen'), L = this.parts.filter(q => q.k !== 'screen'), g = new THREE.BoxGeometry(1, 1, 1);
    const make = (l, mat) => { if (!l.length) return null; const m = new THREE.InstancedMesh(g.clone(), mat, l.length); l.forEach(({ p, k }, i) => { wpos(p, A); wquat(p, B); m.setMatrixAt(i, m4.compose(p3.set(A.x, A.y, A.z), q4.set(B.x, B.y, B.z, B.w), s3.set(p.size[0] + (k === 'screen' ? -.004 : .002), p.size[1] + (k === 'screen' ? -.004 : .002), p.size[2] + .003))); if (k !== 'screen') m.setColorAt(i, tint(k === 'heater' ? '#ff5a14' : p.color || '#fff1d0').multiplyScalar(this.night(l[i]) ? KIND[k] : .16 /* glass that does not burn */)); }); m.computeBoundingSphere(); m.castShadow = false; m.frustumCulled = true; m.matrixAutoUpdate = false; m.userData.cast = [0, 0, 0]; m.name = 'farm glow'; this.root.add(m); return m; };
    this.plain = make(L, PLAIN); this.screen = make(S, GLASS); if (this.screen) this.screen.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(Float32Array.from(S, ({ p }) => (p.seed * 7.31 + p.nr * .137) % 1), 1)); g.dispose(); this.show();
  }
  show() { const v = this.lit && this.near; if (this.plain) this.plain.visible = v; if (this.screen) this.screen.visible = v; }
  update(lit, near) { const dusk = this.gfx?.light_?.dusk !== false; if (dusk !== this.dusk) { this.dusk = dusk; if (this.parts.some(q => q.k === 'bulb' && (this.night(q), q.out))) this.dirty = true; } if (lit !== this.lit || near !== this.near) { this.lit = lit; this.near = near; if (!this.dirty) this.show(); this.light(); } if (this.dirty && near && lit) { this.build(); this.light(); } }
  // one lamp per bulb; a pair of flood heads on one stand is one wide beam
  light() {
    if (!this.gfx?.light) return; const on = this.lit && this.near, had = new Set(); for (const q of this.parts) {
      if (q.k !== 'bulb' && q.k !== 'heater') continue; const flood = q.p.tags.has('flood'), t = q.p.thing; if (flood) { if (had.has(t)) { q.lamp?.free?.(); q.lamp = null; continue; } had.add(t); }
      if (on && this.night(q) && !q.lamp) { wpos(q.p, A); tint(q.k === 'heater' ? '#ff7a30' : flood ? '#ffe0b8' /* FILM: the light has the colour of the lamp one sees */ : q.p.color || '#ffe2b0'); if (flood) { wquat(q.p, B); p3.set(0, 0, -1).applyQuaternion(q4.set(B.x, B.y, B.z, B.w)); q.lamp = this.gfx.light({ kind: 'spot', x: A.x + p3.x * .12, y: A.y + p3.y * .12, z: A.z + p3.z * .12, dir: [p3.x, p3.y, p3.z], colour: col.getHex(), power: 620, angle: .92, soft: .7, reach: 46 }); } else q.lamp = this.gfx.light({ kind: 'point', x: A.x, y: A.y - .12, z: A.z, colour: col.getHex(), power: q.k === 'heater' ? 4 : Math.max(...q.p.size) > .5 ? 16 : 11, reach: 8 }); }
      else if (!(on && this.night(q)) && q.lamp) { q.lamp.free?.(); q.lamp = null; } } }
  free() { this.lit = false; this.light(); for (const k of ['plain', 'screen']) if (this[k]) { this.root.remove(this[k]); this[k].dispose(); } }
}
const PLAIN = new THREE.MeshBasicMaterial({ toneMapped: false }), GLASS = new THREE.MeshBasicMaterial({ toneMapped: false });
GLASS.onBeforeCompile = s => { s.uniforms.scT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSeed; varying float vSd; varying vec2 vSu;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSd=aSeed; vSu=normal.z>.5?uv:vec2(-1.);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float scT; varying float vSd; varying vec2 vSu;' + SCREEN).replace('#include <color_fragment>', 'diffuseColor.rgb=vSu.x<-.5?vec3(.004):screenPic(vSu,vSd,scT)*1.6;'); }; GLASS.customProgramCacheKey = () => 'farm-screen';
// One of each, for the warm-up behind the loading screen: otherwise their shaders are built when somebody first comes near the yard.
export const glowSamples = () => { const g = new THREE.Group(); for (const mat of [PLAIN, GLASS]) { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(.01, .01, .01), mat, 1); m.setMatrixAt(0, m4.identity()); if (mat === GLASS) m.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); else m.setColorAt(0, col.set('#fff')); m.castShadow = false; m.name = 'farm glow'; g.add(m); } return g; };
export const glowTime = time, glows = t => !!t && kindOf(t) !== null;
