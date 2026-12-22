// What you carry, on your body: each thing on the strap, pocket or pack where kit.js says it is. For the mirror in the van, for looking down at yourself, and for the field.
//   const W = createWorn(ctx, person);   W.set(now, { main: true })   now = compute(load); main: also the guns that are not in your hands   W.side(true|false) head things off for first person   W.dispose()
import * as THREE from 'three';
import { KIT, GUNS } from './kit.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
// Places on a body in the pose it was made in: x right, y up, front -z, metres. [bone, bind point of the bone, [[x, y, z, out x, out z], ...]]
const B0 = { pelvis: [0, .895, 0], spine1: [0, 1.168, .009], spine2: [0, 1.321, .02], thighL: [-.088, .895, 0], thighR: [.088, .895, 0], head: [0, 1.587, -.008], foreL: [-.416, 1.23, .019] };
const SPOTS = {
  belt: ['pelvis', [[-.115, .985, -.135, -.45, -1], [.095, .985, -.140, .35, -1], [-.185, .975, -.03, -1, -.1], [.185, .975, .055, 1, .5], [-.10, .985, .125, -.4, 1], [.07, .985, .13, .3, 1]]],
  chest: ['spine2', [[-.095, 1.215, -.165, -.25, -1], [.0, 1.205, -.172, 0, -1], [.095, 1.215, -.165, .25, -1], [-.165, 1.17, -.085, -1, -.6], [.165, 1.17, -.085, 1, -.6]]],
  coat: ['pelvis', [[.165, 1.02, -.095, .8, -1], [-.165, 1.02, -.095, -.8, -1]]],
  legs: ['thigh', [[.175, .66, -.02, 1, -.15], [-.175, .66, -.02, -1, -.15]]],
  pack: ['spine2', [[0, 1.44, .30, 0, 1], [0, 1.20, .335, 0, 1], [.19, 1.16, .20, 1, .2], [-.19, 1.16, .20, -1, .2], [0, 1.02, .30, 0, 1]]],
  back: ['spine2', [[.04, 1.22, .165, 0, 1]]],
};
const HEAD = { visor: [[0, 1.683, -.048], [0, 0, 0]], nods: [[0, 1.752, -.105], [-.5, 0, 0]] };
export function createWorn(ctx, person) {
  const W = { on: [], key: '', person, main: false }; let headOff = false, off = null;
  const get = id => { let m = null; try { m = ctx.guns?.model?.(id) || null; } catch { m = null; } if (!m && ctx.stub) m = ctx.stub(id); return m; };
  const rel = (bone, p) => V(p[0] - B0[bone][0], p[1] - B0[bone][1], p[2] - B0[bone][2]);
  function hang(m, bone, p, q, id) { m.traverse(o => { if (o.isMesh) o.castShadow = true; }); person.attach(m, bone, rel(bone, p), q); W.on.push({ id, m, bone }); }
  // The flat side against you, the long side up.
  const bx = new THREE.Box3(), size = V(), mid = V(), ax = [V(), V(), V()], m4 = new THREE.Matrix4();
  function fit(model, out, long = 'up') { const h = new THREE.Group(); model.position.set(0, 0, 0); model.quaternion.identity(); model.updateMatrixWorld(true); bx.setFromObject(model); bx.getCenter(mid); bx.getSize(size); model.position.sub(mid); h.add(model); const s = [size.x, size.y, size.z], i = [0, 1, 2].sort((a, b) => s[b] - s[a]), up = long === 'up' ? V(0, 1, 0) : V(-out.z, 0, out.x), side = V(); ax[i[0]].copy(up); ax[i[2]].copy(out); side.crossVectors(ax[(i[1] + 1) % 3], ax[(i[1] + 2) % 3]); ax[i[1]].copy(side); m4.makeBasis(ax[0], ax[1], ax[2]); return { h, q: new THREE.Quaternion().setFromRotationMatrix(m4), thick: s[i[2]], tall: s[i[0]], wide: s[i[1]] }; }
  W.clear = () => { for (const o of W.on) person.detach?.(o.m); W.on.length = 0; W.key = ''; };
  W.set = (B, { main = true } = {}) => {
    if (!person?.attach || !B?.pockets) return; W.main = main; const key = JSON.stringify([B.load.guns, B.load.kit, B.load.wear.vest, B.load.wear.pack, B.load.put, main]); if (key === W.key) return; W.clear(); W.key = key; const vest = B.load.wear.vest, side = B.load.guns.side, n = {}, next = k => { const S = SPOTS[k], i = n[k] = (n[k] ?? -1) + 1; return [S[0], S[1][i % S[1].length], i >= S[1].length]; };
    if (side) { const m = get(side); if (m) { m.position.set(0, 0, 0); const h = new THREE.Group(), S = m.userData.sockets?.grip; m.updateMatrixWorld(true); const g = S?.isVector3 ? S : S?.isObject3D ? S.getWorldPosition(V()) : V(); m.position.copy(g).negate(); h.add(m); const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + .12, 0, -.06, 'YXZ')); if (GUNS[side].len < .5) hang(h, 'pelvis', [.205, .965, .0], q, side); else hang(h, 'pelvis', [.21, .93, .03], q, side); } }
    if (main) { const long = [B.load.guns.long2, B.load.guns.long].filter(Boolean); long.forEach((id, i) => { const m = get(id); if (!m) return; const f = fit(m, V(0, 0, 1)), pk = B.load.wear.pack !== 'none', heavy = GUNS[id].slot === 'heavy', roll = heavy ? .2 : i ? -.52 : .46, q = f.q.clone().premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), roll)); hang(f.h, 'spine2', heavy ? [.04, 1.37, .32] : [i ? -.02 : .02, 1.20, (pk ? .36 : .185) + i * .06], q, id); }); }
    const done = new Set(); for (const p of B.pockets.places) for (let id of p.items) { id = id.split(':')[0]; const k = KIT[id]; if (!k || done.has(id) || HEAD[id] || id === 'orange' || id === 'phone' || id === 'print' || id === 'map' || id === 'foil' && p.id !== 'pack' || id === 'suit') continue; done.add(id); const m = get(id); if (!m) continue; if (id === 'cuff') { const f = fit(m, V(-.7, .6, 0)); hang(f.h, 'foreL', [-.505, 1.135, -.03], f.q, id); continue; }
      const where = p.id === 'vest' ? vest === 'belt' ? 'belt' : 'chest' : p.id, S = SPOTS[where] || SPOTS.coat; void S; let [bone, at, over] = next(SPOTS[where] ? where : 'coat'); if (over) continue; const out = V(at[3], 0, at[4]).normalize(), f = fit(m, out, where === 'pack' ? 'side' : 'up'), sink = where === 'coat' || where === 'legs' ? -.35 : where === 'pack' ? .5 : .42; if (f.tall > .40 && where !== 'pack') continue; if (bone === 'thigh') bone = at[0] > 0 ? 'thighR' : 'thighL'; hang(f.h, bone, [at[0] + out.x * f.thick * sink, at[1] - (where === 'coat' ? f.tall * .18 : 0), at[2] + out.z * f.thick * sink], f.q, id); }
    for (const id of ['orange', 'print']) if (B.load.kit.includes(id) && ctx.over) { const m = new THREE.Group(); W.on.push({ id, m, bone: 'spine1' }); person.attach(m, 'spine1', rel('spine1', [0, 0, 0])); ctx.over(id).then(o => { if (o) m.add(o); }).catch(() => 0); }
    for (const id in HEAD) if (B.load.kit.includes(id)) { const m = get(id); if (!m) continue; const h = new THREE.Group(); m.position.set(0, 0, 0); m.updateMatrixWorld(true); bx.setFromObject(m); bx.getCenter(mid); m.position.sub(mid); h.add(m); hang(h, 'head', HEAD[id][0], new THREE.Quaternion().setFromEuler(new THREE.Euler(...HEAD[id][1])), id); }
    W.side(headOff);
  };
  // on = seen from the outside (mirror, other cameras); off = through your own eyes
  W.side = first => { headOff = first; for (const o of W.on) if (o.bone === 'head') o.m.visible = !first; };
  // In the field the pockets empty themselves: a thing you used up, or hold in your hand, is not on you.
  W.hide = (id, v = true) => { for (const o of W.on) if (o.id === id) o.m.visible = !v; };
  off = ctx.events?.on?.('kit:changed', e => { if (e?.now) W.set(e.now, { main: W.main }); });
  W.dispose = () => { W.clear(); if (typeof off === 'function') off(); off = null; }; return W;
}
