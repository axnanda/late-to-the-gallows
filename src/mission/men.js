// The bodies of the garrison: what BRAIN decided (u.out) becomes a pose, hands, a lamp in the fist, a voice by the mouth. No decisions here.
import * as THREE from 'three';
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// u.out.act -> a named pose of the hands (people.hands.pose), how low he goes, whether the rifle is put away
const ACT = { handsup: ['handsup'], held: ['handsup'], cower: ['startle', .9], treat: ['treat', .85], drag: ['drag', .35], dragged: ['empty'], reach: ['pickup', .55], stoop: ['pickup', .6], repair: ['tool', .3], wake: ['shove', .75], smoke: ['cup'], phone: ['phone'], read: ['notebook'], teleop: ['teleop'], listen: ['teleop'], tied: ['empty', .55], sithurt: ['press_legL'], douse: ['throw'], vault: ['climb'], kick: ['ready'], stretch: ['empty'], shift: ['empty'], /* RIDERS: off duty in the house */ eat: ['cup'], coffee: ['cup'], sleep: ['empty'], grab: ['shove', .1] };
export function createMen(ctx, M) {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), dir = new THREE.Vector3(), { camera, gfx } = ctx, lamps = new Map(); let tick = 0;
  // The lamp in his fist: a real light for the nearest few, chosen by the picture itself (gfx.light), and a pale lens for all.
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(.021, .015, .15, 10), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: .5, metalness: .4 })), glow = new THREE.Mesh(new THREE.CircleGeometry(.019, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8.4, 7) })); glow.rotation.x = -Math.PI / 2; glow.position.y = .0762; lens.add(glow); lens.rotation.x = 0;
  function lamp(u, p, on, near) {
    let L = lamps.get(u.id); if (!on) { if (L) { L.light?.free?.(); p.hands?.drop?.(L.o); L.o.removeFromParent(); p.hands?.pose?.('torch', 0); lamps.delete(u.id); } return; }
    if (!L) { L = { o: lens.clone(), light: null }; lamps.set(u.id, L); if (p.hands?.carry) { p.hands.carry(L.o, 'left', 'grip', { r: .016 }); p.hands.pose('torch', 1, { side: 'left' }); } }
    const s = u.yaw + (u.scan || 0) * .7 + (u.out.aim ? (p.pose.yaw || 0) : 0), up = u.out.aim ? p.pose.pitch || 0 : -.16; dir.set(-Math.sin(s) * Math.cos(up), Math.sin(up), -Math.cos(s) * Math.cos(up)); a.set(u.x, u.y + 1.25 - (p.pose.crouch || 0) * .45, u.z).addScaledVector(dir, .45);
    if (!near) { L.light?.free?.(); L.light = null; return; } const q = { x: a.x, y: a.y, z: a.z, dir: { x: dir.x, y: dir.y, z: dir.z } }; if (L.light) L.light.set(q); else L.light = gfx.light?.({ kind: 'spot', colour: 0xfff0d8, power: 420, reach: 38, angle: .42, soft: .6, ...q }) || null;
  }
  const S = { lamps }; S.reset = () => { for (const L of lamps.values()) { L.light?.free?.(); L.o.removeFromParent(); } lamps.clear(); };
  function act(u, p, dt) {
    const h = p.hands, name = u.out.act || '', q = ACT[name], want = q?.[0] || ''; if (p.did !== want) { if (p.did && h?.pose) h.pose(p.did, 0); p.did = want; if (want && h?.pose && h.POSES?.includes(want)) h.pose(want, 1); }
    const seat = u.seated || name === 'sithurt' || name === 'tied'; if (u.kind === 'operator' || p.sat || u.seated) { p.sat = seat; p.pose.sit = damp(p.pose.sit || 0, u.seated ? 1 : 0, 7, dt); p.pose.seat = .54; }
    if (name === 'sleep') { p.pose.floor = damp(p.pose.floor || 0, 1, 5, dt); p.pose.recline = 1.45; } else if (name === 'sithurt' || u.out_ === 'hurt') { p.pose.floor = damp(p.pose.floor || 0, 1, 5, dt); p.pose.recline = .5; } else if (p.pose.floor > .01) p.pose.floor = damp(p.pose.floor, 0, 5, dt); if (u.out.lean !== undefined && 'lean' in p.pose) p.pose.lean = u.out.lean;
  }
  S.warm = () => [lens.clone()];
  S.update = dt => {
    const B = ctx.brain, zoom = Math.tan(camera.fov * .00873) / .6; tick++; for (const u of B.units) {
      const p = u.person; if (!p) continue; if (u.alive) B.step(u, dt); else { if (lamps.has(u.id)) lamp(u, p, false); p.update(dt); continue; }
      const o = u.out, c = Math.cos(u.yaw), s = Math.sin(u.yaw), q = p.pose; p.root.position.set(u.x, u.y + (u.rest?.in && u.out.act === 'sleep' ? u.rest.lift || 0 : 0), u.z); p.root.rotation.y = u.yaw; const calm = B.alert < 1 && !u.job; q.moveX = o.moveX * c - o.moveZ * s; q.moveZ = o.moveX * s + o.moveZ * c; q.crouch = damp(q.crouch, Math.max(o.crouch || 0, ACT[o.act]?.[1] || 0), 7, dt); q.prone = damp(q.prone, o.prone || 0, 5, dt); p.flash = Math.max(0, p.flash - dt); q.aim = damp(q.aim, o.aim || p.flash > 0 ? 1 : 0, 9, dt); q.relax = damp(q.relax || 0, calm ? 1 : 0, 4, dt); q.look = u.scan || 0; q.reload = u.reloadT > 0 ? clamp(1 - u.reloadT / 2.6) : 0; q.hurt = u.hp < u.maxHp * .45 ? 1 : 0;
      if (o.aim) { const d = Math.hypot(o.aimPoint.x - u.x, o.aimPoint.z - u.z) || 1; q.pitch = Math.atan2(o.aimPoint.y - u.y - (1.45 - q.crouch * .4), d); q.yaw = clamp(wrap(Math.atan2(-(o.aimPoint.x - u.x), -(o.aimPoint.z - u.z)) - u.yaw), -.7, .7); } else { q.pitch = damp(q.pitch, 0, 5, dt); q.yaw = damp(q.yaw, 0, 5, dt); }
      const far = camera.position.distanceTo(p.root.position), e = far * zoom; if (p.gun) p.gun.visible = e < 85 && u.kind !== 'operator' && !u.rest?.in; p.root.visible = e < 520; if (e < 60) act(u, p, dt); if (o.lamp || lamps.has(u.id)) lamp(u, p, !!o.lamp && e < 300, far < 140);
      p.update(dt); if (o.fire) { p.muzzle(a, dir); if (!(Math.abs(a.x - u.x) < 3 && Math.abs(a.z - u.z) < 3)) a.set(u.x - s * .7, u.y + 1.42 - q.crouch * .4, u.z - c * .7); b.set(o.aimPoint.x - a.x, o.aimPoint.y - a.y, o.aimPoint.z - a.z).normalize(); p.flash = .6; if (far < 60) p.kick(.4); ctx.guns.shoot({ id: 'm4', by: u, origin: a, dir: b, spread: 0, gun: p.gun, flat: true }); }
    } };
  return S;
}
