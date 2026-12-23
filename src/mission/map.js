// The paper map in your two hands, with a compass and a watch clipped to it. Hold N to read it, let go and it is gone; a tap keeps it up. Aim brings your eyes close,
// then the mouse wanders over the sheet and fire makes a pencil cross (or rubs one out). North is always up. How well it says where you are depends on the difficulty.
//   const map = createMap(ctx, M)    map.keys(dt)  before the player moves    map.update(dt)  after the camera is final    map.marks [{x, z, text, kind}]
import * as THREE from 'three';
import { drawMap, paperMap, paperPos } from '../topo.js';
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), SIZE = .47, RES = 1536;
// uv of the sheet (0..1, from the upper left) <-> metres of the hill
const O0 = paperPos(1, 0, 0), O1 = paperPos(1, 1000, 1000), KX = (O1[0] - O0[0]) / 1000, KZ = (O1[1] - O0[1]) / 1000;
export const toSheet = (x, z) => [O0[0] + x * KX, O0[1] + z * KZ], fromSheet = (u, v) => ({ x: (u - O0[0]) / KX, z: (v - O0[1]) / KZ });

// Two folds down, one across, as the wear on the print has them, and the bend of paper held at two edges.
function sheetGeometry() {
  const n = 36, g = new THREE.PlaneGeometry(SIZE, SIZE, n, n), p = g.attributes.position; const ridge = (v, f, w, h) => { const d = (v - f) / w; return h * Math.exp(-d * d); };
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / SIZE + .5, v = .5 - p.getY(i) / SIZE; let z = -.030 * (2 * u - 1) ** 2 + .012; z += ridge(u, 1 / 3, .05, .007) - ridge(u, 2 / 3, .05, .006) + ridge(v, .5, .045, .006); z += Math.sin(u * 9 + v * 4) * .0014 + Math.sin(v * 13 - u * 3) * .0011 - .016 * clamp((.14 - v) / .14) ** 2; p.setZ(i, z); }
  g.computeVertexNormals(); return g;
}
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function dial(paint) { const c = canvas(256, 256), g = c.getContext('2d'); g.translate(128, 128); paint(g); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// A small round instrument: ring, dial, glass. hands turn on its face.
function instrument(r, face, ring, setup) {
  const o = new THREE.Group(), rim = new THREE.Mesh(new THREE.TorusGeometry(r, r * .13, 12, 40), setup(new THREE.MeshStandardMaterial({ color: ring, roughness: .42, metalness: .85 }))), base = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.02, r * .3, 40), rim.material), disc = new THREE.Mesh(new THREE.CircleGeometry(r * .97, 40), setup(new THREE.MeshStandardMaterial({ map: face, roughness: .7 })));
  base.rotation.x = Math.PI / 2; base.position.z = r * .13; rim.position.z = r * .3; disc.position.z = r * .281; const glass = new THREE.Mesh(new THREE.CircleGeometry(r * .97, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: .07, roughness: .08, metalness: 0, depthWrite: false })); glass.position.z = r * .4; o.add(base, rim, disc, glass); return o;
}
const bar = (w, l, back, color, setup, z) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, 0, l, 0, -w * .8, -back, 0, w * .8, -back, 0, w, 0, 0, -w, 0, 0, -w * .8, -back, 0, w, 0, 0], 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, setup(new THREE.MeshStandardMaterial({ color, roughness: .5, metalness: .1, side: THREE.DoubleSide }))); m.position.z = z; return m; };

export function createMap(ctx, M) {
  const P = ctx.player, H = ctx.hud, input = ctx.input, S = { up: false, k: 0, near: 0, marks: [], group: null, eye: { x: 0, y: 0 }, ready: false }, q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), f = new THREE.Vector3(); let tex = null, cv = null, needle = null, hour = null, minute = null, held = 0, latch = false, key = '', spin = 0, turn = 0, spot = null, known = null, posed = false, t = 0, sheet = null, bob = 0;
  const setup = m => ctx.gfx?.setupMaterial?.(m) || m, flat = () => !!ctx.settings?.flatMap || !!P.vehicle || !P.person?.hands?.pose || !!globalThis.NODRAW;
  function build() {
    if (S.group) return; const G = S.group = new THREE.Group(); G.name = 'map-in-hand'; G.visible = false; cv = canvas(RES, RES); tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    sheet = new THREE.Mesh(sheetGeometry(), setup(new THREE.MeshStandardMaterial({ map: tex, roughness: .93, metalness: 0, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: .012 }))); sheet.receiveShadow = true; sheet.castShadow = false; G.add(sheet);
    const letters = (g, L, R, px) => { g.font = `700 ${px}px "National Park", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; L.forEach((s, i) => { const a = i / L.length * Math.PI * 2; g.fillText(s, Math.sin(a) * R, -Math.cos(a) * R); }); };
    const c = instrument(.021, dial(g => { g.fillStyle = '#e9e3d2'; g.fillRect(-128, -128, 256, 256); g.strokeStyle = g.fillStyle = '#23211d'; for (let i = 0; i < 72; i++) { const a = i * Math.PI / 36, k = i % 9 ? i % 2 ? .93 : .89 : .84; g.lineWidth = i % 9 ? 1.6 : 4; g.beginPath(); g.moveTo(Math.sin(a) * 122, -Math.cos(a) * 122); g.lineTo(Math.sin(a) * 122 * k, -Math.cos(a) * 122 * k); g.stroke(); } letters(g, ['N', '', 'E', '', 'S', '', 'W', ''], 78, 40); }), 0x8f7a48, setup);
    needle = new THREE.Group(); needle.add(bar(.0021, .0165, 0, 0xa8301c, setup, 0), (() => { const b = bar(.0021, .0165, 0, 0x2a2c30, setup, 0); b.rotation.z = Math.PI; return b; })()); needle.position.z = .0074; c.add(needle); c.position.set(-SIZE * .335, -SIZE * .455, .012); G.add(c);
    const w = instrument(.017, dial(g => { g.fillStyle = '#17191a'; g.fillRect(-128, -128, 256, 256); g.strokeStyle = g.fillStyle = '#e8e2cc'; for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, k = i % 5 ? .95 : .87; g.lineWidth = i % 5 ? 2 : 6; g.beginPath(); g.moveTo(Math.sin(a) * 122, -Math.cos(a) * 122); g.lineTo(Math.sin(a) * 122 * k, -Math.cos(a) * 122 * k); g.stroke(); } letters(g, ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'], 84, 32); }), 0x7d8084, setup);
    hour = bar(.0014, .0085, .002, 0xe8e2cc, setup, .0056); minute = bar(.001, .0135, .002, 0xe8e2cc, setup, .006); w.add(hour, minute); w.position.set(-SIZE * .215, -SIZE * .462, .010); G.add(w); S.instruments = [c, w];
    ctx.scene?.add(G); paperMap(ctx).then(() => { S.ready = true; key = ''; }).catch(() => {});
    spot = document.createElement('div'); spot.className = 'h-spot'; document.querySelector('.hud')?.append(spot);
  }
  // Where you reckon you are. Fair: about here, and which way. Hard: about here. Above: the last place that has a name.
  function self() { const d = M.difficulty ?? 1, p = P.vehicle?.pos || P.pos; if (d === 0) return { x: Math.round(p.x / 10) * 10, z: Math.round(p.z / 10) * 10, yaw: Math.round(P.yaw * 6) / 6 }; if (d === 1) return { x: Math.round(p.x / 24) * 24 + 6, z: Math.round(p.z / 24) * 24 - 5 }; return known ? { x: known.x, z: known.z } : null; }
  // MAP: discovered places appear as small italic names on the paper map, so the player builds a picture of the hill as they explore
  const visited = new Set(); let look = 0;
  const placeNotes = () => {
    const P2 = ctx.places?.list || []; const out = [];
    for (const p of P2) { if (visited.has(p.id) && p.name && !p.line) out.push({ x: p.x, z: p.z, text: p.name, kind: 'note' }); }
    return out;
  };
  const lines = () => ({ ctx, player: self() || undefined, rings: M.jobs?.rings?.() || [], marks: [...S.marks, ...(ctx.maker?.marks?.() || []), ...placeNotes()], onReady: () => key = '' });
  function draw() { if (!S.ready) return; const o = lines(), k = JSON.stringify([o.player, o.rings.map(r => [r.x, r.done]), o.marks.map(m => [m.x, m.z, m.text])]); if (k === key) return; if (drawMap(cv, o)) { key = k; tex.needsUpdate = true; } }
  S.lines = lines; S.build = build;
  // The place where your eyes rest: metres of the hill, or null beside the sheet
  S.at = () => { if (!S.group) return null; const c = ctx.eyes || ctx.camera; c.getWorldPosition(v); c.getWorldDirection(f); S.group.updateWorldMatrix(true, false); const m = S.group.matrixWorld.clone().invert(); v.applyMatrix4(m); f.transformDirection(m); if (Math.abs(f.z) < 1e-4) return null; const s = -v.z / f.z, x = v.x + f.x * s, y = v.y + f.y * s; if (s < 0 || Math.abs(x) > SIZE / 2 || Math.abs(y) > SIZE / 2) return null; const p = fromSheet(x / SIZE + .5, .5 - y / SIZE); return Math.abs(p.x) < 1024 && Math.abs(p.z) < 1024 ? p : null; };
  // A cross on the sheet; on an old one: rubbed out. The first cross is where you want to go, and devices that know the way point to it.
  S.mark = (x, z, text = '') => { const i = S.marks.findIndex(m => Math.hypot(m.x - x, m.z - z) < 26); if (i >= 0) { S.marks.splice(i, 1); ctx.audio?.play?.('paper', { gain: .4 }); } else { S.marks.push({ x: Math.round(x), z: Math.round(z), text, kind: 'way' }); if (S.marks.length > 12) S.marks.shift(); ctx.audio?.play?.('pencil', { gain: .5 }); } ctx.events?.emit('map:mark', { x, z, on: i < 0, marks: S.marks }); key = ''; };
  // Something you were told about: a small note in pencil, once.
  S.pencil = (x, z, text = '') => { if (S.marks.some(m => Math.hypot(m.x - x, m.z - z) < 14)) return; S.marks.push({ x: Math.round(x), z: Math.round(z), text, kind: 'note' }); if (S.marks.length > 16) S.marks.splice(S.marks.findIndex(m => m.kind === 'note'), 1); key = ''; };
  S.show = () => show(!S.up);
  const show = on => { if (S.up === on) return; S.up = on; P.holding = on ? 'map' : P.holding === 'map' ? null : P.holding; S.eye.x = S.eye.y = 0; if (!on) S.close = false; ctx.audio?.play?.(on ? 'map_open' : 'map_close'); };
  S.put = () => show(false);
  // Before P.update: keys, and the mouse belongs to your eyes while they are close to the sheet.
  S.keys = dt => {
    if (S.up && P.holding !== 'map') { S.up = false; S.close = false; } const has = M.items?.includes('map'); if (!has || !P.alive || M.drone) { if (S.up) show(false); return; }
    if (input.hit('map')) { input.use?.('map'); if (S.up) { show(false); latch = false; } else { show(true); latch = true; held = 0; } }
    if (S.up && latch) { held += dt; if (!input.is('map')) { latch = false; if (held > .35) show(false); } }
    if (!S.up || flat()) return; S.close = input.is('aim'); input.use?.('aim'); if (S.close) { S.eye.x = clamp(S.eye.x - input.look.x * .5, -.36, .36); S.eye.y = clamp(S.eye.y - input.look.y * .5, -.40, .30); input.look.x = input.look.y = 0; if (input.hit('fire')) { const p = S.at(); if (p) S.mark(p.x, p.z); } } else if (input.hit('fire')) { show(false); return; } input.use?.('fire');
  };
  S.update = dt => {
    t += dt; if ((look -= dt) < 0) { look = .5; for (const p of ctx.places?.near?.(P.pos.x, P.pos.z, 7) || []) if (p.name && !p.line && !visited.has(p.id)) { visited.add(p.id); key = ''; } }       // MAP: you came within a few steps of it: from now on it has its name on your sheet
    const at = ctx.places?.at?.(P.pos.x, P.pos.z), van = M.van; if (at?.name) { known = { x: at.x, z: at.z }; } else if (van && Math.hypot(van.pos.x - P.pos.x, van.pos.z - P.pos.z) < 12) known = { x: van.pos.x, z: van.pos.z }; else if (!known) known = { x: P.pos.x, z: P.pos.z };
    const three = S.up && !flat(); if (H) H.held = three; if (three) build(); if (!S.group) return; S.k = damp(S.k, three ? 1 : 0, three ? 7 : 11, dt); if (S.k < .01 && !three) { if (S.group.visible) { S.group.visible = false; /* SPEED: 13 MB on the chip */ tex?.dispose(); spot?.classList.remove('on'); } if (posed) { P.person?.hands?.pose?.('map', 0); posed = false; } S.near = 0; return; }
    draw(); S.group.visible = S.ready; if (P.person?.hands?.pose) { P.person.hands.pose('map', S.k > .02 && three ? 1 : 0); posed = true; } S.near = damp(S.near, S.close ? 1 : 0, 8, dt);
    // in front of the eyes, a little late behind every turn, breathing with you
    const c = ctx.eyes || ctx.camera; c.updateMatrixWorld(); bob = damp(bob, clamp((P.speed || 0) / 3), 4, dt); const low = 1 - S.k; v.set(Math.sin(t * .8) * .0016 + Math.sin(t * 6.1) * .004 * bob, -.012 - low * .5 + Math.sin(t * 1.35) * .002 + Math.abs(Math.sin(t * 6.1)) * -.006 * bob, -.405 + low * .1).applyQuaternion(c.quaternion).add(c.position); S.group.position.copy(v); q.setFromEuler(e.set(-.10 - low * .9 + Math.sin(t * 1.1) * .004, Math.sin(t * .7) * .006, Math.sin(t * .9) * .004 + .012)); S.group.quaternion.copy(c.quaternion).multiply(q); S.group.updateMatrixWorld(true);
    // the needle swings before it settles
    const want = -(P.vehicle?.yaw ?? P.yaw), d = Math.atan2(Math.sin(want - turn), Math.cos(want - turn)); spin += (d * 30 - spin * 3.2) * Math.min(dt, .04); turn += spin * Math.min(dt, .04); needle.rotation.z = turn; const h = ctx.clock?.hour ?? 12; hour.rotation.z = -h / 12 * Math.PI * 2; minute.rotation.z = -(h % 1) * Math.PI * 2;
    // eyes close: the head comes down to the sheet, the look wanders over it
    if (S.near > .01) { c.fov = c.fov + (27 - c.fov) * S.near; c.quaternion.multiply(q.setFromEuler(e.set(S.eye.y * S.near, S.eye.x * S.near, 0, 'YXZ'))); e.order = 'XYZ'; c.updateProjectionMatrix(); c.updateMatrixWorld(); P.picture?.(0); } spot?.classList.toggle('on', S.near > .6);
  };
  S.reset = () => { S.marks.length = 0; known = null; visited.clear(); S.up = false; S.k = 0; if (S.group) S.group.visible = false; if (H) H.held = false; key = ''; }; S.save = () => ({ marks: S.marks.map(m => ({ ...m })), known: known && { ...known }, visited: [...visited] }); S.load = d => { if (!d) return; S.marks = d.marks.map(m => ({ ...m })); known = d.known; visited.clear(); for (const v of d.visited || []) visited.add(v); key = ''; };
  return S;
}
