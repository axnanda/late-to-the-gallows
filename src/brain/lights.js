// Small lights that stay a pixel wide far away: position lights, lens glints, muzzle flashes, and the lamp that tells who is in a machine. One draw call.
import * as THREE from 'three';
export function createLights(root, N = 128) {
  const g = new THREE.BufferGeometry(), lp = new THREE.BufferAttribute(new Float32Array(N * 3), 3), lc = new THREE.BufferAttribute(new Float32Array(N * 4), 4); g.setAttribute('position', lp); g.setAttribute('c', lc); lp.setUsage(THREE.DynamicDrawUsage); lc.setUsage(THREE.DynamicDrawUsage);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 720 } },
    vertexShader: 'attribute vec4 c; uniform float h; varying vec3 k; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); p.xyz+=normalize(-p.xyz)*.06; gl_Position=projectionMatrix*p; float s=h*projectionMatrix[1][1]*c.a/-p.z; k=c.rgb*min(1.,s*s/9.); gl_PointSize=clamp(s,3.,160.); }',
    fragmentShader: 'varying vec3 k; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard; gl_FragColor=vec4(k*(pow(1.-r,3.)*.35+pow(1.-r,10.)*2.),1.); }' }), P = new THREE.Points(g, mat); P.frustumCulled = false; P.renderOrder = 14; root.add(P); let n = 0;
  // size: metres across. h: height of the picture in pixels
  return { points: P, begin() { n = 0; }, add(x, y, z, r, gr, b, size) { if (n < N) { lp.setXYZ(n, x, y, z); lc.setXYZW(n++, r, gr, b, size); } }, end(h) { g.setDrawRange(0, n); lp.needsUpdate = lc.needsUpdate = true; mat.uniforms.h.value = h || 720; }, get count() { return n; } };
}

// What the lamp on a machine's head says, from far away and by day too: the model's own lamp is a few LEDs, a lamp has to outshine a sunlit vest.
// far: metres from the eye. state: idle (a loop: breathes slowly), hand (a question: blinks), warden (dead steady), ridden (a person: the link flickers), red.
export const GLOW = { idle: [.05, 1, .3], hand: [1, .5, .04], warden: [.9, .97, 1.1], ridden: [.08, .36, 1.6], red: [1, .05, .03] }; const M4 = new THREE.Matrix4();
export function lampGlow(light, R, kind, state, t, n, day, far) {
  const C = GLOW[state]; if (!C) return; let x = R.pos.x, y = R.pos.y, z = R.pos.z; const s = Math.sin(R.yaw), c = Math.cos(R.yaw), up = R.state === 'up';
  if (kind === 'humanoid') { const m = far < 45 ? R.socket?.('head', M4) : null; if (m) { x = m.elements[12]; y = m.elements[13] + .03; z = m.elements[14]; } else y += up ? 1.83 : .6; } else if (kind === 'dog') { x -= s * .57; z -= c * .57; y += up ? .85 : .35; } else { x += s * .28; z += c * .28; y += 1.32; }
  const w = state === 'idle' ? .55 + .45 * Math.sin(t * 1.3 + n) : state === 'hand' ? (t * 1.6 + n * .37) % 1 < .55 ? 1 : .08 : state === 'ridden' ? .8 + .2 * Math.sin(t * 23 + n) * Math.sin(t * 7.3) : 1, q = w * (2.6 + 5 * day * day); light(x, y, z, C[0] * q, C[1] * q, C[2] * q, .19 - .07 * day + Math.min(100, far) * .0022);          // by day a hard point, at night a glow; far away it keeps its three pixels
}
